"""Dos variantes adicionales pareadas con un ejemplo, sin repetir las 18 previas."""
import gc
import json
import torch
import eval_harness as harness

test, source = harness.get_rows('mmlu_test', 20)
dev, dev_source = harness.get_rows('mmlu_dev', 5)
hella, _ = harness.get_rows('hellaswag', 2)
comparison_pairs = []
for row in hella:
    prompt, choices, _ = harness.mc_item('hellaswag', row)
    comparison_pairs.append((prompt, choices[0]))
models = []
comparisons = []
for name, revision in harness.MODELS:
    print('Variantes adicionales:', name, flush=True)
    adapter = harness.load_hf(name, revision)
    cases = harness.sensitivity(adapter, test, dev, one_shot_only=True)
    assert len(cases) == 2
    models.append({'name':name, 'revision':revision, 'cases':cases})
    try:
        comparison = harness.compare_lm_eval(adapter, comparison_pairs)
    except Exception as error:
        comparison = {'status':'falló la comparación', 'detail':f'{type(error).__name__}: {error}'}
    comparisons.append({'name':name, 'revision':revision, 'comparison':comparison})
    del adapter
    gc.collect()
    if harness.DEVICE.type == 'cuda': torch.cuda.empty_cache()
path = harness.OUT / 'extra-sensitivity-data.json'
path.write_text(json.dumps({'seed':harness.SEED, 'dataset':source, 'dev_dataset':dev_source,
                            'models':models,'lm_eval_comparisons':comparisons}, ensure_ascii=False, indent=2), encoding='utf-8')
print('Variantes adicionales:', path, flush=True)
