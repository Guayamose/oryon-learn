"""Partes atómicas por episodio para evaluaciones reanudables de LeRobot.

El manifiesto fija el contrato; cada parte incluye huella de su contenido. El
resultado final conserva el formato JSON del evaluador previo y se ensambla
sin cargar todas las trayectorias simultáneamente en memoria.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import statistics
import uuid


def _encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')


def _atomic(path, data):
    path = Path(path)
    temp = path.with_name(path.name + '.tmp-' + uuid.uuid4().hex)
    with temp.open('xb') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temp, path)


class EpisodeStore:
    def __init__(self, output, contract, state_dim, action_dim=14, provenance=None):
        self.output = Path(output)
        self.parts = Path(str(output) + '.parts')
        self.manifest = Path(str(output) + '.protocol.json')
        self.contract = contract
        self.state_dim = state_dim
        self.action_dim = action_dim
        protocol = {'format': 'oryon-episode-parts-v1', 'contract': contract,
                    'state_dim': state_dim, 'action_dim': action_dim, 'provenance': provenance or {}}
        if (self.parts.exists() or self.output.exists()) and not self.manifest.exists():
            raise ValueError('Resultados previos sin manifiesto')
        if self.manifest.exists():
            if json.loads(self.manifest.read_text(encoding='utf-8')) != protocol:
                raise ValueError('Contrato de evaluación parcial distinto')
        else:
            _atomic(self.manifest, _encoded(protocol))
        self.parts.mkdir(parents=True, exist_ok=True)
        self.uncommitted = sorted(self.parts.glob('episode-*.json.tmp-*'))
        if self.uncommitted:
            print(f'{len(self.uncommitted)} fragmentos temporales incompletos conservados; no se reutilizan', flush=True)
        self.uncommitted_outputs = sorted(self.output.parent.glob(self.output.name + '.tmp-*'))
        if self.uncommitted_outputs:
            print(f'{len(self.uncommitted_outputs)} ensamblados temporales incompletos conservados; no se reutilizan', flush=True)
        self.completed = 0
        files = sorted(self.parts.glob('episode-*.json'))
        for index, path in enumerate(files):
            if index >= contract['episodes'] or path.name != f'episode-{index:04d}.json':
                raise ValueError('Partes inesperadas o no contiguas')
            self._read(index)
            self.completed += 1
        if self.output.exists() and self.completed != contract['episodes']:
            raise ValueError('Resultado final sin todas las partes')

    def _check(self, index, payload):
        record, times = payload['record'], payload['times']
        if record['seed'] != self.contract['eval_seed'] + index or type(record['success']) is not bool:
            raise ValueError('Semilla o éxito incompatibles')
        if record['steps'] < 1 or record['steps'] != len(record['trace']) or len(times) != record['steps']:
            raise ValueError('Longitud de episodio incompatible')
        horizon = min(400, self.contract['max_steps']) if self.contract['max_steps'] is not None else 400
        if record['steps'] != horizon:
            raise ValueError('Horizonte de episodio incompatible')
        if not all(isinstance(t, (int, float)) and math.isfinite(t) and t >= 0 for t in times):
            raise ValueError('Latencia inválida')
        for step in record['trace']:
            if len(step['state']) != self.state_dim or len(step['action']) != self.action_dim:
                raise ValueError('Dimensión de estado o acción incompatible')
            if not all(isinstance(v, (int, float)) and math.isfinite(v)
                       for v in step['state'] + step['action'] + [step['reward']]):
                raise ValueError('Traza no finita')
            if not 0 <= step['reward'] <= 4:
                raise ValueError('Recompensa fuera del contrato ALOHA')
        if record['reward'] != record['trace'][-1]['reward']:
            raise ValueError('Recompensa final incompatible')
        if record['success'] != any(step['reward'] == 4 for step in record['trace']):
            raise ValueError('Éxito incompatible con la trayectoria')

    def _read(self, index):
        path = self.parts / f'episode-{index:04d}.json'
        try:
            envelope = json.loads(path.read_text(encoding='utf-8'))
            payload = envelope['payload']
            if hashlib.sha256(_encoded(payload)).hexdigest() != envelope['sha256']:
                raise ValueError('Huella distinta')
            self._check(index, payload)
            return payload
        except (OSError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
            raise ValueError(f'Parte {path.name} inválida; se conserva para inspección') from exc

    def add(self, record, times):
        index = self.completed
        if index >= self.contract['episodes']:
            raise ValueError('No quedan episodios pendientes')
        payload = {'record': record, 'times': times}
        self._check(index, payload)
        envelope = {'sha256': hashlib.sha256(_encoded(payload)).hexdigest(), 'payload': payload}
        _atomic(self.parts / f'episode-{index:04d}.json', _encoded(envelope))
        self.completed += 1

    def assemble(self, wilson):
        if self.completed != self.contract['episodes']:
            raise ValueError('No se puede ensamblar una evaluación incompleta')
        if self.output.exists():
            raise ValueError('El resultado final ya existe; reutilízalo mediante el orquestador')
        successes, times = 0, []
        for index in range(self.completed):
            payload = self._read(index)
            successes += int(payload['record']['success'])
            times.extend(payload['times'])
        lo, hi = wilson(successes, self.completed)
        header = {'contract': self.contract, 'task': self.contract['task'], 'ensemble': self.contract['ensemble'],
                  'successes': successes, 'episodes': self.completed,
                  'wilson95': [max(0., lo), min(1., hi)],
                  'select_action_latency_ms_median': statistics.median(times) * 1000}
        temp = self.output.with_name(self.output.name + '.tmp-' + uuid.uuid4().hex)
        with temp.open('x', encoding='utf-8', newline='\n') as stream:
            stream.write('{')
            for index, (key, value) in enumerate(header.items()):
                if index:
                    stream.write(',')
                stream.write(json.dumps(key) + ':' + json.dumps(value, ensure_ascii=False, allow_nan=False))
            stream.write(',"records":[')
            for index in range(self.completed):
                if index:
                    stream.write(',')
                json.dump(self._read(index)['record'], stream, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
            stream.write(']}\n')
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, self.output)
