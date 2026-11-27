# Extraído de p13-l01: simulador, experto, adaptador y lector.
import hashlib, heapq, io, itertools, json, time
from pathlib import Path
import numpy as np
import mujoco
import pyarrow.parquet as pq
import pyarrow.compute as pc
from PIL import Image
def huella(texto):
    return hashlib.sha256(texto.encode("utf-8")).hexdigest()

import heapq, itertools

PUSHT_XML = """
<mujoco model="empuje_t">
  <compiler angle="radian"/>
  <option timestep="0.005" gravity="0 0 -9.81" integrator="implicitfast"/>
  <visual><global offwidth="256" offheight="256"/><quality shadowsize="0"/></visual>
  <default>
    <geom contype="1" conaffinity="1" friction="0.6 0.005 0.0001" solref="0.004 1"/>
  </default>
  <worldbody>
    <light pos="0.256 0.256 1.5" dir="0 0 -1" directional="true" diffuse="0.8 0.8 0.8"/>
    <geom name="mesa" type="plane" pos="0.256 0.256 0" size="0.256 0.256 0.01"
          rgba="0.93 0.93 0.93 1" contype="0" conaffinity="0"/>
    <camera name="arriba" pos="0.256 0.256 0.9" xyaxes="1 0 0 0 1 0" fovy="31.76"/>
    <body name="meta" pos="0.256 0.256 0.0005" euler="0 0 0.7853981634">
      <geom type="box" pos="0 0.015 0" size="0.06 0.015 0.0005" rgba="0.35 0.75 0.45 1" contype="0" conaffinity="0"/>
      <geom type="box" pos="0 0.075 0" size="0.015 0.045 0.0005" rgba="0.35 0.75 0.45 1" contype="0" conaffinity="0"/>
    </body>
    <body name="t" pos="0 0 0.0125">
      <joint name="t_x" type="slide" axis="1 0 0" damping="0.5" frictionloss="0.25"/>
      <joint name="t_y" type="slide" axis="0 1 0" damping="0.5" frictionloss="0.25"/>
      <joint name="t_rot" type="hinge" axis="0 0 1" damping="0.002" frictionloss="0.006"/>
      <geom name="barra" type="box" pos="0 0.015 0" size="0.06 0.015 0.0125" mass="0.06" rgba="0.45 0.55 0.75 1"/>
      <geom name="pie" type="box" pos="0 0.075 0" size="0.015 0.045 0.0125" mass="0.045" rgba="0.45 0.55 0.75 1"/>
    </body>
    <body name="agente" pos="0 0 0.0125">
      <joint name="a_x" type="slide" axis="1 0 0"/>
      <joint name="a_y" type="slide" axis="0 1 0"/>
      <geom name="empujador" type="cylinder" size="0.015 0.0125" mass="1" rgba="0.25 0.35 0.9 1"/>
    </body>
  </worldbody>
  <actuator>
    <position name="obj_x" joint="a_x" kp="100" kv="20"/>
    <position name="obj_y" joint="a_y" kp="100" kv="20"/>
  </actuator>
</mujoco>
"""

META_T = np.array([0.256, 0.256, np.pi / 4])

RADIO_AGENTE = 0.015

CAJAS = np.array([[0.0, 0.015, 0.06, 0.015], [0.0, 0.075, 0.015, 0.045]])

VERTICES = np.array([[-0.06, 0], [0.06, 0], [0.06, 0.03], [-0.06, 0.03],    # mismo orden que
                     [-0.015, 0.03], [0.015, 0.03], [0.015, 0.12], [-0.015, 0.12]])

CONTORNO = np.array([[-0.06, 0], [0.06, 0], [0.06, 0.03], [0.015, 0.03], [0.015, 0.12],
                     [-0.015, 0.12], [-0.015, 0.03], [-0.06, 0.03]])

def rot(th):
    c, s = np.cos(th), np.sin(th)
    return np.array([[c, -s], [s, c]])

def dentro_t(local, margen=0.0):
    """Puntos (n, 2) en el marco de la T: ¿caen dentro, con un margen?"""
    ok = np.zeros(len(local), bool)
    for cx, cy, hx, hy in CAJAS:
        ok |= (np.abs(local[:, 0] - cx) <= hx + margen) & (np.abs(local[:, 1] - cy) <= hy + margen)
    return ok

def _rejilla(h=0.002):
    pts = []
    for cx, cy, hx, hy in CAJAS:
        X, Y = np.meshgrid(np.arange(cx - hx + h / 2, cx + hx, h), np.arange(cy - hy + h / 2, cy + hy, h))
        pts.append(np.c_[X.ravel(), Y.ravel()])
    return np.vstack(pts)

REJILLA = _rejilla()

def cobertura(pose, meta=META_T):
    mundo = REJILLA @ rot(pose[2]).T + pose[:2]
    return float(dentro_t((mundo - meta[:2]) @ rot(meta[2])).mean())

def error_vertices(pose, meta=META_T):
    a = VERTICES @ rot(pose[2]).T + pose[:2]
    b = VERTICES @ rot(meta[2]).T + meta[:2]
    return float(np.linalg.norm(a - b, axis=1).mean())

class EmpujeT:
    hz, subpasos, umbral = 10, 20, 0.95
    ESTADO = mujoco.mjtState.mjSTATE_INTEGRATION

    def __init__(self, lado=96):
        self.model = mujoco.MjModel.from_xml_string(PUSHT_XML)
        self.data = mujoco.MjData(self.model)
        self.lado, self.renderer = lado, None

    def reiniciar(self, semilla):
        rng = np.random.default_rng(semilla)
        mujoco.mj_resetData(self.model, self.data)
        while True:  # T en cualquier orientación, lejos de la meta; empujador fuera de la T
            bloque = np.r_[rng.uniform(0.10, 0.40, 2), rng.uniform(-np.pi, np.pi)]
            agente = rng.uniform(0.05, 0.45, 2)
            local = ((agente - bloque[:2]) @ rot(bloque[2]))[None]
            if not dentro_t(local, margen=RADIO_AGENTE + 0.01)[0] and cobertura(bloque) < 0.5:
                break
        self.data.qpos[:] = [*bloque, *agente]
        self.data.ctrl[:] = agente
        mujoco.mj_forward(self.model, self.data)

    def pose(self):
        return self.data.qpos[:3].copy()

    def agente(self):
        return self.data.qpos[3:5].copy()

    def vertices(self):
        p = self.pose()
        return (VERTICES @ rot(p[2]).T + p[:2]).ravel()

    def paso(self, objetivo):
        aplicado = np.clip(np.asarray(objetivo, float), 0.0, 0.512)
        self.data.ctrl[:] = aplicado
        mujoco.mj_step(self.model, self.data, nstep=self.subpasos)
        return aplicado

    def imagen(self):
        if self.renderer is None:
            self.renderer = mujoco.Renderer(self.model, self.lado, self.lado)
        self.renderer.update_scene(self.data, camera="arriba")
        return np.flipud(self.renderer.render()).copy()  # fila 0 = y = 0, como gym-pusht

    def estado(self):
        s = np.empty(mujoco.mj_stateSize(self.model, self.ESTADO))
        mujoco.mj_getState(self.model, self.data, s, self.ESTADO)
        return s

    def fijar_estado(self, s):
        mujoco.mj_setState(self.model, self.data, np.asarray(s, float), self.ESTADO)
        mujoco.mj_forward(self.model, self.data)

def _candidatos(paso=0.012):
    """Puntos del contorno de la T y su normal exterior, sin rincones cóncavos."""
    out = []
    for i in range(len(CONTORNO)):
        a, b = CONTORNO[i], CONTORNO[(i + 1) % len(CONTORNO)]
        e = b - a
        L = np.linalg.norm(e)
        normal = np.array([e[1], -e[0]]) / L
        k = max(1, int(L / paso))
        for s in (np.arange(k) + 0.5) / k:
            p = a + s * e
            if not dentro_t((p + normal * (RADIO_AGENTE + 0.006))[None], margen=RADIO_AGENTE)[0]:
                out.append((p, normal))
    return out

CANDIDATOS = _candidatos()

class ExpertoEmpujeT:
    """Prueba empujes cortos en una copia del simulador y ejecuta el que más acerca la T a la meta."""

    def __init__(self, env, semilla=0, longitudes=(0.003, 0.008, 0.02, 0.05), angulos=(0.0, -0.4, 0.4), velocidad=0.02):
        self.env, self.copia = env, mujoco.MjData(env.model)
        self.longitudes, self.angulos, self.velocidad = longitudes, angulos, velocidad
        self.plan, self.rng = [], np.random.default_rng(semilla)

    def _simular(self, estado, inicio, objetivos):
        d = self.copia
        mujoco.mj_setState(self.env.model, d, estado, self.env.ESTADO)
        d.qpos[3:5], d.qvel[3:5] = inicio, 0
        for o in objetivos:
            d.ctrl[:] = o
            mujoco.mj_step(self.env.model, d, nstep=self.env.subpasos)
        return d.qpos[:3].copy()

    @staticmethod
    def _empuje(p0, direccion, longitud):
        n = max(2, int(np.ceil((longitud + 0.01) / 0.01)))
        fin = p0 + direccion * (longitud + 0.01)
        return [p0 + direccion * (longitud + 0.01) * (i + 1) / n for i in range(n)] + [fin] * 2

    def _elegir(self):
        pose, estado = self.env.pose(), self.env.estado()
        R = rot(pose[2])
        mejor, coste_mejor = None, error_vertices(pose)
        for p, n in CANDIDATOS:
            n_mundo = R @ n
            inicio = R @ p + pose[:2] + n_mundo * (RADIO_AGENTE + 0.006)
            if np.any(inicio < 0.02) or np.any(inicio > 0.492):
                continue
            for ang, L in itertools.product(self.angulos, self.longitudes):
                objetivos = self._empuje(inicio, rot(ang) @ (-n_mundo), L)
                coste = error_vertices(self._simular(estado, inicio, objetivos))
                if coste < coste_mejor - 1e-4:
                    mejor, coste_mejor = (inicio, objetivos), coste
        return mejor

    def _camino(self, a, b):
        """Camino libre de colisión con la T: segmento directo o A* en una rejilla de 8 mm."""
        pose, margen = self.env.pose(), RADIO_AGENTE + 0.004
        libre = lambda pts: ~dentro_t((pts - pose[:2]) @ rot(pose[2]), margen=margen)
        tramo_libre = lambda p, q: bool(libre(np.linspace(p, q, max(2, int(np.linalg.norm(q - p) / 0.003)))).all())
        if tramo_libre(a, b):
            return [b]
        h = 0.008
        n = int(0.512 / h) + 1
        X, Y = np.meshgrid(np.arange(n) * h, np.arange(n) * h, indexing="ij")
        ocupado = ~libre(np.c_[X.ravel(), Y.ravel()]).reshape(n, n)
        s = tuple(np.clip(np.round(a / h).astype(int), 0, n - 1))
        g = tuple(np.clip(np.round(b / h).astype(int), 0, n - 1))
        ocupado[s] = ocupado[g] = False
        dist, previo, cola = {s: 0.0}, {}, [(0.0, s)]
        while cola:
            _, u = heapq.heappop(cola)
            if u == g:
                break
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    v = (u[0] + dx, u[1] + dy)
                    if (dx or dy) and 0 <= v[0] < n and 0 <= v[1] < n and not ocupado[v]:
                        nd = dist[u] + np.hypot(dx, dy)
                        if nd < dist.get(v, 1e9):
                            dist[v], previo[v] = nd, u
                            heapq.heappush(cola, (nd + np.hypot(v[0] - g[0], v[1] - g[1]), v))
        if g not in previo:
            return [b]
        celdas = [g]
        while celdas[-1] != s:
            celdas.append(previo[celdas[-1]])
        puntos = [np.array(c) * h for c in celdas[::-1]][1:-1] + [b]
        out, actual, i = [], a, 0  # atajos por línea de visión
        while i < len(puntos):
            j = len(puntos) - 1
            while j > i and not tramo_libre(actual, puntos[j]):
                j -= 1
            out.append(puntos[j])
            actual, i = puntos[j], j + 1
        return out

    def __call__(self):
        if not self.plan:
            eleccion, agente = self._elegir(), self.env.agente()
            if eleccion is None:
                self.plan = [np.clip(agente + self.rng.normal(0, 0.02, 2), 0.03, 0.48)]
            else:
                inicio, empuje = eleccion
                ruta, actual = [], agente
                for w in self._camino(agente, inicio):
                    k = max(1, int(np.ceil(np.linalg.norm(w - actual) / self.velocidad)))
                    ruta += [actual + (w - actual) * (i + 1) / k for i in range(k)]
                    actual = w
                self.plan = ruta + [inicio] + list(empuje)
        return self.plan.pop(0)

def f32(n, nombres=None):
    return {"dtype": "float32", "shape": [n], "names": nombres}

def caracteristicas_comunes(n_accion, nombres_accion=None):
    return {"action": f32(n_accion, nombres_accion), "next.reward": f32(1),
            "next.success": {"dtype": "bool", "shape": [1], "names": None},
            "next.done": {"dtype": "bool", "shape": [1], "names": None}}

class TareaEmpujeT:
    nombre, texto, robot, hz, pasos_max, tam_camara = "empuje_t", "Empuja la T hasta la pose verde", "empujador_2d", 10, 300, (96, 96)
    clave_imagen = "observation.image"

    def __init__(self):
        self.env, self.huella = EmpujeT(), huella(PUSHT_XML)
        self.caracteristicas = {"observation.state": f32(2, ["x", "y"]),
                                "observation.environment_state": f32(16),
                                self.clave_imagen: {"dtype": "image", "shape": [96, 96, 3], "names": ["height", "width", "channel"]},
                                **caracteristicas_comunes(2, ["x", "y"])}

    def reiniciar(self, semilla):
        self.env.reiniciar(semilla)

    def observar(self, imagenes=True):
        obs = {"observation.state": self.env.agente() * 1000, "observation.environment_state": self.env.vertices() * 1000}
        if imagenes:
            obs[self.clave_imagen] = self.ultima_imagen = self.env.imagen()
        return obs

    def actuar(self, accion_mm):
        aplicada = np.clip(np.asarray(accion_mm, float), 0, 512).astype(np.float32)  # los bits que se guardan
        self.env.paso(aplicada.astype(np.float64) / 1000)
        c = cobertura(self.env.pose())
        return aplicada, min(c / 0.95, 1.0), c >= self.env.umbral, c >= self.env.umbral

    def estado(self):
        return self.env.estado()

    def fijar_estado(self, s):
        self.env.fijar_estado(s)

    # teleoperación: la pantalla es la imagen ampliada, con y hacia abajo como en gym-pusht
    def punto_control(self):
        return self.env.agente()
    def pantalla_a_mesa(self, px):
        return np.asarray(px, float) / 96 * 0.512
    def accion_desde_punto(self, punto):
        return np.asarray(punto) * 1000

def leer_lerobot(raiz, imagenes=False):
    raiz = Path(raiz)
    info = json.loads((raiz / "meta/info.json").read_text(encoding="utf-8"))
    stats = json.loads((raiz / "meta/stats.json").read_text(encoding="utf-8"))
    eps = pq.read_table(raiz / "meta/episodes/chunk-000/file-000.parquet").to_pylist()
    columnas = [k for k, s in info["features"].items() if imagenes or s["dtype"] != "image"]
    tablas = {}
    episodios = []
    for ep in eps:
        clave = (ep["data/chunk_index"], ep["data/file_index"])
        if clave not in tablas:
            tablas[clave] = pq.read_table(raiz / info["data_path"].format(chunk_index=clave[0], file_index=clave[1]), columns=columnas)
        t = tablas[clave]
        t = t.filter(pc.equal(t["episode_index"], ep["episode_index"]))
        d = {k: np.array(t[k].to_pylist()) if info["features"][k]["dtype"] != "image" else
             np.stack([np.asarray(Image.open(io.BytesIO(x["bytes"]))) for x in t[k].to_pylist()]) for k in columnas}
        assert d["index"].tolist() == list(range(ep["dataset_from_index"], ep["dataset_to_index"]))
        assert d["frame_index"].tolist() == list(range(ep["length"]))
        assert np.allclose(d["timestamp"], d["frame_index"] / info["fps"], atol=1e-6)
        episodios.append(d)
    procedencia = [json.loads(l) for l in (raiz / "meta/atlas_procedencia.jsonl").read_text(encoding="utf-8").splitlines()]
    return info, stats, episodios, procedencia

def wilson(k, n, z=1.96):
    p = k / n
    centro = (p + z * z / (2 * n)) / (1 + z * z / n)
    radio = z / (1 + z * z / n) * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return centro - radio, centro + radio

