"""Auditoría textual por conjuntos; no detecta paráfrasis ni preentrenamiento."""
import json
import os
import re
from pathlib import Path
from datasets import load_dataset

ROOT = Path(os.environ['P08_L04_DIR'])
OUT = Path(os.environ.get('P08_FINAL_DIR', 'p08-final'))
OUT.mkdir(parents=True, exist_ok=True)
words = lambda s: tuple(re.findall(r'\w+', s.casefold()))
sft = [r['evidence'] for r in json.loads((ROOT / 'train.json').read_text(encoding='utf8'))]
cwe = [r['text'] for r in json.loads((ROOT / 'test.json').read_text(encoding='utf8'))]
gsm = load_dataset('openai/gsm8k', 'main', revision='740312add88f781978c0658806c59bc2815b9866')
gsm_train = [r['question'] for r in gsm['train']]
gsm_test = [gsm['test'][i]['question'] for i in range(500)]
ifeval = load_dataset('google/IFEval', revision='966cd89545d6b6acfd7638bc708b98261ca58e84', split='train')
ifeval_test = [r['prompt'] for r in ifeval]
arc = load_dataset('allenai/ai2_arc', 'ARC-Easy', revision='210d026faf9955653af8916fad021475a3f00453', split='test')
hs = load_dataset('Rowan/hellaswag', revision='218ec52e09a7e7462a5400043bb9a69a41d06b76', split='validation')
arc_test = [r['question'] for r in arc]
hs_test = [hs[i]['ctx_a'] + ' ' + hs[i]['ctx_b'] for i in range(2000)]

def audit(train, test):
    left, right = list(map(words, train)), list(map(words, test))
    exact = set(left)
    grams = {text[i:i+13] for text in left for i in range(max(0,len(text)-12))}
    exact_ids = [i for i, text in enumerate(right) if text in exact]
    near_ids = [i for i, text in enumerate(right) if any(text[j:j+13] in grams for j in range(max(0,len(text)-12)))]
    return {'train_n': len(left), 'test_n': len(right), 'exact_ids': exact_ids, 'ngram13_ids': near_ids,
            'test_shorter_than_13': sum(len(text)<13 for text in right)}

result = {}
for source, train in [('sft_cwe', sft), ('grpo_gsm8k', gsm_train)]:
    result[source] = {}
    for name, test in [('cwe',cwe), ('gsm8k',gsm_test), ('ifeval',ifeval_test), ('arc_easy',arc_test), ('hellaswag',hs_test)]:
        print(source, name, flush=True)
        result[source][name] = audit(train, test)
path = OUT / 'auditoria-cruzada.json'
if path.exists(): raise FileExistsError(path)
path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
print(json.dumps(result, ensure_ascii=False), flush=True)
