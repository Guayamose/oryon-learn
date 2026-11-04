"""Contraste separado de dos pares reales, si lm-eval es compatible."""
import gc
import json
import torch
import eval_harness as harness

rows, source = harness.get_rows('hellaswag', 2)
pairs = []
for row in rows:
    context, choices, _ = harness.mc_item('hellaswag', row)
    pairs.append((context, choices[0]))
results = []
for name, revision in harness.MODELS:
    print('lm-eval:', name, flush=True)
    model = harness.load_hf(name, revision)
    try:
        comparison = harness.compare_lm_eval(model, pairs)
    except Exception as error:
        comparison = {'status':'falló la comparación', 'detail':f'{type(error).__name__}: {error}'}
    results.append({'name':name, 'revision':revision, 'comparison':comparison})
    del model
    gc.collect()
    if harness.DEVICE.type == 'cuda': torch.cuda.empty_cache()
try:
    import lm_eval
    version = lm_eval.__version__
except ImportError:
    version = None
path = harness.OUT / 'lm-eval-comparison.json'
path.write_text(json.dumps({'source':source, 'lm_eval_version':version, 'results':results},
                           ensure_ascii=False, indent=2), encoding='utf-8')
print('Contraste:',path,flush=True)
