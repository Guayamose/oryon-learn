"""Segunda matriz pareada, sin volver a ejecutar el resto del harness."""
import gc
import json
from pathlib import Path
import torch
import eval_harness as harness

test, source = harness.get_rows('mmlu_test', int(__import__('os').environ.get('ORYON_EVAL_MMLU', '20')))
dev, dev_source = harness.get_rows('mmlu_dev', 5)
name, revision = harness.MODELS[1]
adapter = harness.load_hf(name, revision)
cases = harness.sensitivity(adapter, test, dev)
payload = {'seed': harness.SEED, 'dataset': source, 'dev_dataset': dev_source,
           'models': [{'name': name, 'revision': revision, 'cases': cases}]}
path = harness.OUT / 'qwen-sensitivity-data.json'
path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
print('Matriz de sensibilidad Qwen:', path, flush=True)
del adapter
gc.collect()
if harness.DEVICE.type == 'cuda': torch.cuda.empty_cache()
