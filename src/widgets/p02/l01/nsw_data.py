"""Descarga verificable de NSW y PSID de la página de Dehejia y Wahba."""
from pathlib import Path
import hashlib
import urllib.request
import pandas as pd

FILES = {
    'nswre74_treated.txt':'e7b742fe0ff07a0f45e129b4ff108bb9611cd83d53604732c48a8a0a3e20eda3',
    'nswre74_control.txt':'a1364cea459d953dc691a667d99194b4ad335d6d550354fe23a5d2dc58d729b5',
    'psid_controls.txt':'73ffcdd8feb7f965f8e1de9bfdb80a095542c7a95ce7f56b2e2b2a9716e858cc',
}
BASE = 'https://users.nber.org/~rdehejia/data/'
COLUMNS = ['treat','age','education','black','hispanic','married','nodegree','re74','re75','re78']


def fetch_data(directory):
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    for name, expected in FILES.items():
        path = directory / name
        if not path.exists():
            with urllib.request.urlopen(BASE+name, timeout=60) as response:
                data = response.read()
            if hashlib.sha256(data).hexdigest() != expected:
                raise ValueError(f'Hash inesperado: {name}')
            path.write_bytes(data)
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f'Archivo local modificado: {name}')
    return directory


def load_data(directory):
    directory = fetch_data(directory)
    treated, controls, psid = [pd.read_csv(directory / n, sep=r'\s+', header=None, names=COLUMNS)
                               for n in ('nswre74_treated.txt','nswre74_control.txt','psid_controls.txt')]
    if (len(treated),len(controls),len(psid)) != (185,260,2490):
        raise ValueError('El número de filas no coincide con la documentación')
    if not (treated.treat.eq(1).all() and controls.treat.eq(0).all() and psid.treat.eq(0).all()):
        raise ValueError('Indicadores de tratamiento inesperados')
    return pd.concat([treated,controls], ignore_index=True), pd.concat([treated,psid], ignore_index=True)
