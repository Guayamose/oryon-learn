"""Regenera los pesos del laboratorio para el widget del mapa de error."""
import json
from pathlib import Path

folder = Path(__file__).resolve().parent
namespace = {}
for name in ('ncsn_setup.py', 'ncsn_train.py'):
    exec(compile((folder / name).read_text(encoding='utf-8'), name, 'exec'), namespace)
payload = {
    'description': 'Ejecución corta del laboratorio de la lección, no un modelo convergido',
    'architecture': 'tanh([x,y,log(sigma)] @ W1 + b1) @ W2 + b2 = sigma * score',
    'centers': namespace['CENTERS'].tolist(),
    'data_std': namespace['DATA_STD'],
    'sigmas': namespace['SIGMAS'].tolist(),
    'train_seed': 1610,
    'test_seed': 1611,
    'init_seed': 1612,
    'optimizer_seed': 1613,
    'updates': namespace['UPDATES'],
    'batch_size': namespace['BATCH'],
    'learning_rate': 0.003,
    'weights': [p.tolist() for p in namespace['multi']],
}
(folder / 'ncsn-short.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
