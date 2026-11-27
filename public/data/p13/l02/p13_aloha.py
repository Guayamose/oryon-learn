# Extraído de p13-l01: ALOHA, experto y adaptador.
import hashlib, io, os, urllib.request, zipfile
from pathlib import Path
import numpy as np
import mujoco
from p13_pusht import EmpujeT, f32, caracteristicas_comunes
BASE = Path(os.environ.get("ATLAS_LAB_DIR", Path.home() / "atlas-lab")) / "p13-l01"
import urllib.request, zipfile

RUEDA = ("https://files.pythonhosted.org/packages/2b/8a/1c6ce361b4a8c36458bb83efc528aa5f06e74ab2a311510c9f1d56e9aacc/"
         "gym_aloha-0.1.5-py3-none-any.whl")

RUEDA_SHA256 = "1794dd9a1146268a9b56f4a4931bcba69ca27714c2ac9ac146e471801bf0c7b3"

def modelos_aloha(destino=BASE / "aloha_assets"):
    if (destino / "scene.xml").exists():
        return destino
    datos = urllib.request.urlopen(RUEDA, timeout=60).read()
    if hashlib.sha256(datos).hexdigest() != RUEDA_SHA256:
        raise ValueError("La rueda descargada no coincide con la huella publicada en PyPI")
    destino.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(datos)) as z:
        for nombre in z.namelist():
            if nombre.startswith("gym_aloha/assets/") and not nombre.endswith("/"):
                (destino / Path(nombre).name).write_bytes(z.read(nombre))
    return destino

POSE_INICIAL = np.array([0, -0.96, 1.16, 0, -0.3, 0, 0.02239, -0.02239] * 2)

PINZA_ABIERTA, PINZA_CERRADA = 0.05800, 0.01844

norm_pinza = lambda x: (x - PINZA_CERRADA) / (PINZA_ABIERTA - PINZA_CERRADA)

desnorm_pinza = lambda x: x * (PINZA_ABIERTA - PINZA_CERRADA) + PINZA_CERRADA

FICHEROS = {"transferencia": ("bimanual_viperx_end_effector_transfer_cube.xml", "bimanual_viperx_transfer_cube.xml"),
            "insercion": ("bimanual_viperx_end_effector_insertion.xml", "bimanual_viperx_insertion.xml")}

def qmul(a, b):
    w1, x1, y1, z1 = a
    w2, x2, y2, z2 = b
    return np.array([w1*w2 - x1*x2 - y1*y2 - z1*z2, w1*x2 + x1*w2 + y1*z2 - z1*y2,
                     w1*y2 - x1*z2 + y1*w2 + z1*x2, w1*z2 + x1*y2 - y1*x2 + z1*w2])

def qeje(eje, grados):
    h = np.deg2rad(grados) / 2
    return np.r_[np.cos(h), np.sin(h) * np.asarray(eje, float)]

def objetos_iniciales(tarea, semilla):
    rng = np.random.RandomState(semilla)  # mismos rangos que gym-aloha
    if tarea == "transferencia":
        return np.r_[rng.uniform([0.0, 0.4, 0.05], [0.2, 0.6, 0.05]), 1, 0, 0, 0]
    clavija = np.r_[rng.uniform([0.1, 0.4, 0.05], [0.2, 0.6, 0.05]), 1, 0, 0, 0]
    enchufe = np.r_[rng.uniform([-0.2, 0.4, 0.05], [-0.1, 0.6, 0.05]), 1, 0, 0, 0]
    return np.r_[clavija, enchufe]

def recompensa_aloha(tarea, m, d):
    pares = {frozenset((m.geom(c.geom1).name, m.geom(c.geom2).name)) for c in d.contact[:d.ncon]}
    hay = lambda a, b: frozenset((a, b)) in pares
    if tarea == "transferencia":
        izq = hay("red_box", "vx300s_left/10_left_gripper_finger")
        der = hay("red_box", "vx300s_right/10_right_gripper_finger")
        mesa = hay("red_box", "table")
        return 4 if izq and not mesa else 3 if izq else 2 if der and not mesa else 1 if der else 0
    paredes = [f"socket-{i}" for i in range(1, 5)]
    izq = any(hay(s, "vx300s_left/10_left_gripper_finger") for s in paredes)
    der = hay("red_peg", "vx300s_right/10_right_gripper_finger")
    en_mesa = hay("red_peg", "table") or any(hay(s, "table") for s in paredes)
    if hay("red_peg", "pin"):
        return 4
    if any(hay("red_peg", s) for s in paredes) and not en_mesa:
        return 3
    return 2 if izq and der and not en_mesa else 1 if izq and der else 0

class Aloha:
    DT, SUBPASOS = 0.02, 10                                # 50 Hz, 10 pasos de 2 ms
    ESTADO = mujoco.mjtState.mjSTATE_INTEGRATION

    def __init__(self, modelos, tarea, modo, alto=120, ancho=160):
        self.tarea, self.modo = tarea, modo
        self.model = mujoco.MjModel.from_xml_path(str(modelos / FICHEROS[tarea][modo == "articular"]))
        if modo == "efector":   # copia que solo hace de cinemática inversa: sin fricción seca en los brazos
            self.model.dof_frictionloss[:16] = 0
        self.data = mujoco.MjData(self.model)
        self.tam, self.renderer = (alto, ancho), None
        assert abs(self.model.opt.timestep * self.SUBPASOS - self.DT) < 1e-12

    def reiniciar(self, objetos):
        m, d = self.model, self.data
        mujoco.mj_resetData(m, d)
        d.qpos[:16] = POSE_INICIAL
        d.qpos[16:16 + len(objetos)] = objetos
        if self.modo == "efector":
            d.mocap_pos[0], d.mocap_quat[0] = [-0.31718881, 0.5, 0.29525084], [1, 0, 0, 0]
            d.mocap_pos[1], d.mocap_quat[1] = [0.31718881, 0.49999888, 0.29525084], [1, 0, 0, 0]
            d.ctrl[:] = [PINZA_CERRADA, -PINZA_CERRADA, PINZA_CERRADA, -PINZA_CERRADA]
        else:
            d.ctrl[:] = POSE_INICIAL
        mujoco.mj_forward(m, d)

    def qpos14(self):
        q = self.data.qpos
        return np.r_[q[:6], norm_pinza(q[6]), q[8:14], norm_pinza(q[14])]

    def paso(self, accion):
        d = self.data
        if self.modo == "efector":  # [xyz, cuaternio, pinza] por brazo
            d.mocap_pos[0], d.mocap_quat[0] = accion[:3], accion[3:7]
            d.mocap_pos[1], d.mocap_quat[1] = accion[8:11], accion[11:15]
            gi, gd = desnorm_pinza(accion[7]), desnorm_pinza(accion[15])
            d.ctrl[:] = [gi, -gi, gd, -gd]
        else:                       # 6 articulaciones + pinza normalizada por brazo
            gi, gd = desnorm_pinza(accion[6]), desnorm_pinza(accion[13])
            d.ctrl[:] = np.r_[accion[:6], gi, -gi, accion[7:13], gd, -gd]
        mujoco.mj_step(self.model, d, nstep=self.SUBPASOS)
        return recompensa_aloha(self.tarea, self.model, d)

    def imagen(self, camara="top"):
        if self.renderer is None:
            self.renderer = mujoco.Renderer(self.model, *self.tam)
        self.renderer.update_scene(self.data, camera=camara)
        return self.renderer.render().copy()

    estado, fijar_estado = EmpujeT.estado, EmpujeT.fijar_estado

class PuntosDePaso:
    """El experto programado de ACT: poses de cada pinza en instantes fijos, interpoladas linealmente."""

    def __init__(self, tarea, objetos, izq0, der0):
        W = lambda t, xyz, q, g: dict(t=t, xyz=np.asarray(xyz, float), q=np.asarray(q, float), g=g)
        I0, D0 = W(0, izq0[:3], izq0[3:], 0), W(0, der0[:3], der0[3:], 0)
        if tarea == "transferencia":
            cubo, coger = objetos[:3], qmul(der0[3:], qeje([0, 1, 0], -60))
            q_enc, enc = qeje([1, 0, 0], 90), np.array([0, 0.5, 0.25])
            self.izq = [I0, W(100, enc + [-0.1, 0, -0.02], q_enc, 1), W(260, enc + [0.02, 0, -0.02], q_enc, 1),
                        W(310, enc + [0.02, 0, -0.02], q_enc, 0), W(360, enc + [-0.1, 0, -0.02], [1, 0, 0, 0], 0),
                        W(400, enc + [-0.1, 0, -0.02], [1, 0, 0, 0], 0)]
            self.der = [D0, W(90, cubo + [0, 0, 0.08], coger, 1), W(130, cubo + [0, 0, -0.015], coger, 1),
                        W(170, cubo + [0, 0, -0.015], coger, 0), W(200, enc + [0.05, 0, 0], coger, 0),
                        W(220, enc, coger, 0), W(310, enc, coger, 1), W(360, enc + [0.1, 0, 0], coger, 1),
                        W(400, enc + [0.1, 0, 0], coger, 1)]
        else:
            clavija, enchufe = objetos[:3], objetos[7:10]
            qd, qi = qmul(der0[3:], qeje([0, 1, 0], -60)), qmul(der0[3:], qeje([0, 1, 0], 60))
            enc, sube, fin = np.array([0, 0.5, 0.15]), 0.00715, 0.04   # ACT usa fin = 0.05
            self.izq = [I0, W(120, enchufe + [0, 0, 0.08], qi, 1), W(170, enchufe + [0, 0, -0.03], qi, 1),
                        W(220, enchufe + [0, 0, -0.03], qi, 0), W(285, enc + [-0.1, 0, 0], qi, 0),
                        W(340, enc + [-fin, 0, 0], qi, 0), W(400, enc + [-fin, 0, 0], qi, 0)]
            self.der = [D0, W(120, clavija + [0, 0, 0.08], qd, 1), W(170, clavija + [0, 0, -0.03], qd, 1),
                        W(220, clavija + [0, 0, -0.03], qd, 0), W(285, enc + [0.1, 0, sube], qd, 0),
                        W(340, enc + [fin, 0, sube], qd, 0), W(400, enc + [fin, 0, sube], qd, 0)]
        self.t = 0

    @staticmethod
    def _en(ruta, t):
        for a, b in zip(ruta, ruta[1:]):
            if a["t"] <= t < b["t"]:
                f = (t - a["t"]) / (b["t"] - a["t"])
                return np.r_[a["xyz"] + (b["xyz"] - a["xyz"]) * f, a["q"] + (b["q"] - a["q"]) * f, a["g"] + (b["g"] - a["g"]) * f]
        u = ruta[-1]
        return np.r_[u["xyz"], u["q"], u["g"]]

    def __call__(self):
        a = np.r_[self._en(self.izq, self.t), self._en(self.der, self.t)]
        self.t += 1
        return a

def ordenes_experto_aloha(modelos, tarea, semilla, pasos=400):
    """Fase 1: el experto mueve los efectores en la copia con mocap; se leen las articulaciones resultantes."""
    objetos = objetos_iniciales(tarea, semilla)
    ee = Aloha(modelos, tarea, "efector")
    ee.reiniciar(objetos)
    d = ee.data
    experto = PuntosDePaso(tarea, objetos, np.r_[d.mocap_pos[0], d.mocap_quat[0]], np.r_[d.mocap_pos[1], d.mocap_quat[1]])
    ordenes = []
    for _ in range(pasos):
        q = ee.qpos14()
        q[6], q[13] = norm_pinza(d.ctrl[0]), norm_pinza(d.ctrl[2])  # la orden de la pinza, no su posición
        ordenes.append(q)
        ee.paso(experto())
    return objetos, np.array(ordenes)

MODELOS_ALOHA = modelos_aloha()

class TareaAloha:
    hz, pasos_max, robot, tam_camara = 50, 400, "aloha_viperx_sim", (120, 160)
    clave_imagen = "observation.images.top"
    TEXTOS = {"transferencia": "Pasa el cubo rojo de la pinza derecha a la izquierda",
              "insercion": "Inserta la clavija roja en el enchufe azul"}

    def __init__(self, tarea):
        self.tarea, self.nombre, self.texto = tarea, f"aloha_{tarea}", self.TEXTOS[tarea]
        self.env = Aloha(MODELOS_ALOHA, tarea, "articular")
        self.huella = hashlib.sha256((MODELOS_ALOHA / FICHEROS[tarea][1]).read_bytes()).hexdigest()
        n_obj = 7 if tarea == "transferencia" else 14
        brazo = ["cintura", "hombro", "codo", "giro_antebrazo", "muneca", "giro_muneca", "pinza"]
        nombres = [f"izq_{n}" for n in brazo] + [f"der_{n}" for n in brazo]
        self.caracteristicas = {"observation.state": f32(14, nombres), "observation.environment_state": f32(n_obj),
                                self.clave_imagen: {"dtype": "image", "shape": [120, 160, 3], "names": ["height", "width", "channel"]},
                                **caracteristicas_comunes(14, nombres)}

    def reiniciar(self, semilla):
        self.env.reiniciar(objetos_iniciales(self.tarea, semilla))

    def observar(self, imagenes=True):
        obs = {"observation.state": self.env.qpos14(), "observation.environment_state": self.env.data.qpos[16:].copy()}
        if imagenes:
            obs[self.clave_imagen] = self.ultima_imagen = self.env.imagen()
        return obs

    def actuar(self, accion):
        aplicada = np.asarray(accion, np.float32)
        r = self.env.paso(aplicada.astype(np.float64))
        return aplicada, float(r), r == 4, False   # ACT graba siempre los 400 pasos

    def estado(self):
        return self.env.estado()

    def fijar_estado(self, s):
        self.env.fijar_estado(s)

