"""Datos compactos para reproducir la carrera bajo demanda, sin reentrenar."""
import json
from pathlib import Path
import numpy as np

folder = Path('src/widgets/m19/l20')
model = json.loads(Path('src/widgets/m19/l17/ddpm-short.json').read_text(encoding='utf-8'))
old = json.loads((folder / 'race-data.json').read_text(encoding='utf-8'))
noise = np.random.default_rng(2011).normal(size=(100, 64, 2))
curves = {method: [{'steps': int(k), 'nfe': v['nfe'][-1], 'distance': v['sliced_w1']}
                   for k, v in items.items()] for method, items in old['cases'].items()}
core = {'T': model['T'], 'alpha_bar': model['alpha_bar'], 'weights': model['weights'],
        'initial': old['cases']['ddpm']['100']['trajectory'][0], 'reference': old['data'],
        'directions': old['directions'], 'noise': noise.tolist(), 'curves': curves,
        'grids': {str(n): np.rint(np.linspace(model['T'], 0, n + 1)).astype(int).tolist()
                  for n in range(1, model['T'] + 1)},
        'sample_seed': 2010, 'noise_seed': 2011, 'test_seed': model['seeds']['test'],
        'noise_source': 'NumPy PCG64; primeras 100 matrices 64×2 de semilla 2011',
        'source': 'Pesos y test de src/widgets/m19/l17/ddpm-short.json; preparación en race_core_export.py'}
(folder / 'race-core.json').write_text(json.dumps(core, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
