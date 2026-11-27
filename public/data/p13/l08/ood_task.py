"""Condiciones OOD para Push-T. Crear una sola condición por proceso.

El cambio geométrico escala el objeto y la meta; las rutinas de cobertura y
vértices se actualizan a la misma forma. No mezclar con otros entornos del
mismo módulo en un proceso: las constantes geométricas son globales.
"""
import numpy as np
import mujoco
import p13_pusht as base

_SCALE = None


def scaled_object(factor):
    global _SCALE
    if _SCALE == factor:
        return
    if _SCALE is not None:
        raise ValueError('Usa otro proceso para otra escala')
    if not 0.5 <= factor <= 1.0:
        raise ValueError('Escala fuera del intervalo implementado')
    base.CAJAS[:, :] *= factor
    base.VERTICES[:, :] *= factor
    base.CONTORNO[:, :] *= factor
    base.REJILLA = base._rejilla()
    xml = base.PUSHT_XML
    for old, new in [
        ('pos="0 0.015 0" size="0.06 0.015 0.0005"', f'pos="0 {0.015*factor} 0" size="{0.06*factor} {0.015*factor} 0.0005"'),
        ('pos="0 0.075 0" size="0.015 0.045 0.0005"', f'pos="0 {0.075*factor} 0" size="{0.015*factor} {0.045*factor} 0.0005"'),
        ('pos="0 0.015 0" size="0.06 0.015 0.0125"', f'pos="0 {0.015*factor} 0" size="{0.06*factor} {0.015*factor} 0.0125"'),
        ('pos="0 0.075 0" size="0.015 0.045 0.0125"', f'pos="0 {0.075*factor} 0" size="{0.015*factor} {0.045*factor} 0.0125"'),
    ]:
        if old not in xml:
            raise ValueError('El XML de Push-T ha cambiado')
        xml = xml.replace(old, new)
    base.PUSHT_XML = xml
    _SCALE = factor


class OODTask(base.TareaEmpujeT):
    def __init__(self, condition='id', push_speed=.15):
        if condition not in ('id', 'position', 'light', 'object', 'push'):
            raise ValueError('Condición desconocida')
        if condition != 'object' and _SCALE is not None:
            raise ValueError('Usa otro proceso para cada condición')
        if condition == 'object':
            scaled_object(.8)
        super().__init__()
        self.condition = condition
        self.push_speed = push_speed
        self.normal_light = self.env.model.light_diffuse.copy()

    def reiniciar(self, seed):
        super().reiniciar(seed)
        r = np.random.default_rng(seed + 1000000)
        self.step_index = 0
        self.kick_at = int(r.integers(50, 151))
        self.kick_direction = 1 if r.integers(2) else -1
        self.env.model.light_diffuse[:] = self.normal_light
        if self.condition == 'light':
            self.env.model.light_diffuse[:] *= .3
        if self.condition == 'position':
            agent = self.env.agente()
            while True:
                pose = np.array([r.uniform(.06, .09), r.uniform(.1, .4), r.uniform(-np.pi, np.pi)])
                vertices = base.VERTICES @ base.rot(pose[2]).T + pose[:2]
                local = ((agent - pose[:2]) @ base.rot(pose[2]))[None]
                if (vertices.min() >= 0 and vertices.max() <= .512 and
                    not base.dentro_t(local, margen=base.RADIO_AGENTE + .01)[0] and base.cobertura(pose) < .5):
                    break
            self.env.data.qpos[:3] = pose
            mujoco.mj_forward(self.env.model, self.env.data)

    def actuar(self, action):
        if self.condition == 'push' and self.step_index == self.kick_at:
            self.env.data.qvel[0] += self.push_speed * self.kick_direction
        self.step_index += 1
        return super().actuar(action)
