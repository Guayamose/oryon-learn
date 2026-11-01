"""Muestras reales de la EDO guiada para el interactivo 2D."""
import json
from pathlib import Path

folder = Path('src/widgets/m19/l21')
scope = {}
for name in ('guidance_setup.py', 'guidance_compare.py'):
    exec(compile((folder/name).read_text(encoding='utf-8'), name, 'exec'), scope)
np = scope['np']
uniforms = np.random.default_rng(2101).random(128)
# La coordenada y no informa sobre la clase y se transporta exactamente como gaussiana.
terminal_var = scope['mixture'](1.)[1]
y_terminal = np.sqrt(terminal_var)*np.random.default_rng(2102).normal(size=128)
y_final = y_terminal*scope['STD']/np.sqrt(terminal_var)
records = []
for w in range(11):
    initial = scope['draw_guided'](1., w, uniforms)
    x, nfe = scope['guided_ode'](initial, w, 1e-9)
    grid, cdf, mean, var = scope['tilted_cdf'](0., w)
    ks = float(scope['kstest'](x, lambda z: np.interp(z, grid, cdf, left=0, right=1)).statistic)
    records.append({'w': w, 'samples': np.column_stack((x,y_final)).tolist(),
                    'mean_tilted': mean, 'variance_tilted': var,
                    'mean_generated': float(x.mean()), 'variance_generated': float(x.var()),
                    'ks': ks, 'nfe': nfe})
result = {'description': 'Ejecución de la EDO guiada con scores exactos; no es muestreo exacto de la inclinada.',
          'centers': scope['CENTERS'].tolist(), 'std': scope['STD'], 'class': scope['CLASS'],
          'beta': '0.1+4.9t', 'seed_x':2101, 'seed_y':2102, 'samples':128,
          'terminal': 'densidad inclinada terminal obtenida por CDF inversa de rejilla',
          'rtol': 1e-9, 'atol': 1e-10, 'records': records}
(folder/'guidance-data.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('Muestras exportadas:',len(records),'niveles,',len(uniforms),'trayectorias por nivel.')
