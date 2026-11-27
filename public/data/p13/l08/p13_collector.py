# Funciones de grabación y escritura extraídas de p13-l01.
import io, json, time
from pathlib import Path
import numpy as np
import mujoco
import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq, pandas as pd
from PIL import Image
def grabar(tarea, semilla, politica, operador, imagenes=True):
    tarea.reiniciar(semilla)
    inicial = tarea.estado()
    filas = {k: [] for k in tarea.caracteristicas}
    marcas_obs, marcas_acc, exito, cancelado = [], [], False, False
    for t in range(tarea.pasos_max):
        t_obs = time.monotonic_ns()
        obs = tarea.observar(imagenes)
        accion = politica(tarea, t)
        if accion is None:
            cancelado = True
            break
        marcas_obs.append(t_obs)
        marcas_acc.append(time.monotonic_ns())
        aplicada, r, exito_t, fin = tarea.actuar(accion)
        exito |= bool(exito_t)
        for k, v in obs.items():
            filas[k].append(v)
        filas["action"].append(aplicada)
        filas["next.reward"].append(r)
        filas["next.success"].append(bool(exito_t))
        filas["next.done"].append(bool(fin) or t == tarea.pasos_max - 1)
        if fin:
            break
    if filas["action"]:
        filas["next.done"][-1] = True
    datos = {k: np.asarray(v) for k, v in filas.items() if len(v)}
    meta = {"semilla": int(semilla), "operador": operador, "exito": exito, "cancelado": cancelado,
            "pasos": len(filas["action"]), "hz": tarea.hz, "mujoco": mujoco.__version__,
            "modelo_sha256": tarea.huella, "estado_inicial": inicial.tolist(),
            "marcas_obs_ns": marcas_obs, "marcas_accion_ns": marcas_acc}
    return {"datos": datos, "meta": meta}

CUANTILES = (0.01, 0.10, 0.50, 0.90, 0.99)

def estadisticas(x):
    x = np.asarray(x, dtype=np.float64).reshape(len(x), -1)
    s = {"min": x.min(0), "max": x.max(0), "mean": x.mean(0), "std": x.std(0), "count": np.array([len(x)])}
    for q in CUANTILES:
        s[f"q{round(q * 100):02d}"] = np.quantile(x, q, axis=0)
    return s

def estadisticas_imagen(imgs, max_muestras=100):
    idx = np.unique(np.linspace(0, len(imgs) - 1, min(len(imgs), max_muestras)).round().astype(int))
    s = estadisticas(imgs[idx].reshape(-1, 3) / 255.0)
    return {k: (np.array([len(imgs)]) if k == "count" else v.reshape(3, 1, 1)) for k, v in s.items()}

def agregar(lista):
    n = np.array([s["count"][0] for s in lista], float)
    w = n / n.sum()
    media = sum(wi * s["mean"] for wi, s in zip(w, lista))
    var = sum(wi * (s["std"] ** 2 + (s["mean"] - media) ** 2) for wi, s in zip(w, lista))
    out = {"min": np.min([s["min"] for s in lista], 0), "max": np.max([s["max"] for s in lista], 0),
           "mean": media, "std": np.sqrt(var), "count": np.array([int(n.sum())])}
    for q in CUANTILES:
        k = f"q{round(q * 100):02d}"
        out[k] = sum(wi * s[k] for wi, s in zip(w, lista))
    return out

def _png(img):
    b = io.BytesIO()
    Image.fromarray(img).save(b, format="PNG")
    return b.getvalue()

INDICES = {"timestamp": {"dtype": "float32", "shape": [1], "names": None},
           **{k: {"dtype": "int64", "shape": [1], "names": None} for k in ("frame_index", "episode_index", "index", "task_index")}}

class EscritorLeRobot:
    def __init__(self, raiz, tarea, mb_por_fichero=100):
        self.raiz, self.tarea, self.limite = Path(raiz), tarea, mb_por_fichero * 2**20
        self.features = {**tarea.caracteristicas, **INDICES}
        if self.raiz.exists():
            raise FileExistsError(f"{self.raiz} ya existe: elige otro destino")
        (self.raiz / "meta").mkdir(parents=True)
        self.episodios, self.stats_ep, self.buffer, self.bytes_buffer = [], [], [], 0
        self.fichero, self.total = 0, 0
        self.procedencia = (self.raiz / "meta" / "atlas_procedencia.jsonl").open("w", encoding="utf-8")

    def _hf_feature(self, spec):
        if spec["dtype"] == "image":
            return {"_type": "Image"}
        if spec["shape"] == [1]:
            return {"dtype": spec["dtype"], "_type": "Value"}
        return {"feature": {"dtype": spec["dtype"], "_type": "Value"}, "length": spec["shape"][0], "_type": "List"}

    def _columna(self, k, valores):
        spec = self.features[k]
        if spec["dtype"] == "image":
            tipo = pa.struct([("bytes", pa.binary()), ("path", pa.string())])
            return pa.array([{"bytes": b, "path": None} for b in valores], type=tipo)
        tipo = {"float32": pa.float32(), "int64": pa.int64(), "bool": pa.bool_()}[spec["dtype"]]
        v = np.asarray(valores)
        if spec["shape"] == [1]:
            return pa.array(v.reshape(-1), type=tipo)
        return pa.FixedSizeListArray.from_arrays(pa.array(v.reshape(-1), type=tipo), spec["shape"][0])

    def _volcar(self):
        if not self.buffer:
            return
        cols = {k: [] for k in self.features}
        for fila in self.buffer:
            for k in self.features:
                cols[k].extend(fila[k])
        tabla = pa.table({k: self._columna(k, v) for k, v in cols.items()})
        hf = {"info": {"features": {k: self._hf_feature(s) for k, s in self.features.items()}}}
        tabla = tabla.replace_schema_metadata({b"huggingface": json.dumps(hf).encode()})
        ruta = self.raiz / f"data/chunk-{self.fichero // 1000:03d}/file-{self.fichero % 1000:03d}.parquet"
        ruta.parent.mkdir(parents=True, exist_ok=True)
        pq.write_table(tabla, ruta)
        self.buffer, self.bytes_buffer, self.fichero = [], 0, self.fichero + 1

    def anadir(self, episodio):
        d, n, e = episodio["datos"], episodio["meta"]["pasos"], len(self.episodios)
        fila = {k: list(d[k]) for k in self.tarea.caracteristicas if k != self.tarea.clave_imagen}
        fila[self.tarea.clave_imagen] = [_png(im) for im in d[self.tarea.clave_imagen]]
        fila.update(timestamp=list(np.arange(n, dtype=np.float32) / np.float32(self.tarea.hz)),
                    frame_index=list(range(n)), episode_index=[e] * n,
                    index=list(range(self.total, self.total + n)), task_index=[0] * n)
        tam = sum(len(b) for b in fila[self.tarea.clave_imagen]) + 8 * n * sum(
            int(np.prod(s["shape"])) for s in self.features.values() if s["dtype"] != "image")
        if self.buffer and self.bytes_buffer + tam > self.limite:
            self._volcar()
        self.buffer.append(fila)
        self.bytes_buffer += tam
        st = {k: (estadisticas_imagen(d[k]) if k == self.tarea.clave_imagen else estadisticas(fila[k] if k not in d else d[k]))
              for k in self.features}
        self.stats_ep.append(st)
        self.episodios.append({"episode_index": e, "tasks": [self.tarea.texto], "length": n,
                               "data/chunk_index": self.fichero // 1000, "data/file_index": self.fichero % 1000,
                               "dataset_from_index": self.total, "dataset_to_index": self.total + n})
        self.total += n
        meta = {k: v for k, v in episodio["meta"].items() if not k.startswith("marcas")}
        meta.update(episode_index=e, periodo_real_ms=float(np.mean(np.diff(episodio["meta"]["marcas_obs_ns"]))) / 1e6 if n > 1 else None)
        self.procedencia.write(json.dumps(meta, ensure_ascii=False) + "\n")

    def cerrar(self, n_entrenamiento):
        self._volcar()
        self.procedencia.close()
        E = len(self.episodios)
        if not 0 < n_entrenamiento <= E:
            raise ValueError("La partición de entrenamiento debe tener al menos un episodio")
        lista = lambda a: np.asarray(a).tolist()
        filas = []
        for ep, st in zip(self.episodios, self.stats_ep):
            fila = dict(ep)
            for k, s in st.items():
                for nombre, v in s.items():
                    fila[f"stats/{k}/{nombre}"] = lista(v)
            fila["meta/episodes/chunk_index"], fila["meta/episodes/file_index"] = 0, 0
            filas.append(fila)
        ruta_ep = self.raiz / "meta/episodes/chunk-000/file-000.parquet"
        ruta_ep.parent.mkdir(parents=True)
        pq.write_table(pa.Table.from_pylist(filas), ruta_ep)
        pd.DataFrame({"task_index": [0]}, index=pd.Index([self.tarea.texto], name="task")).to_parquet(self.raiz / "meta/tasks.parquet")
        stats = {k: {n: lista(v) for n, v in agregar([s[k] for s in self.stats_ep[:n_entrenamiento]]).items()} for k in self.features}
        (self.raiz / "meta/stats.json").write_text(json.dumps(stats, indent=1), encoding="utf-8")
        info = {"codebase_version": "v3.0", "robot_type": self.tarea.robot, "total_episodes": E, "total_frames": self.total,
                "total_tasks": 1, "chunks_size": 1000, "data_files_size_in_mb": self.limite // 2**20, "video_files_size_in_mb": 200,
                "fps": self.tarea.hz, "splits": {"train": f"0:{n_entrenamiento}", **({"test": f"{n_entrenamiento}:{E}"} if n_entrenamiento < E else {})},
                "data_path": "data/chunk-{chunk_index:03d}/file-{file_index:03d}.parquet", "video_path": None,
                "features": self.features}
        (self.raiz / "meta/info.json").write_text(json.dumps(info, indent=1, ensure_ascii=False), encoding="utf-8")
        return info

