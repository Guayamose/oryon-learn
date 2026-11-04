"""Best-of-N con política SFT, reward model y juez independiente.

Ejecuta primero los laboratorios de m20-l15 y m20-l18 y conserva sus salidas.
La prueba QUICK reduce prompts y candidatos, no constituye una evaluación real.
"""
import gc
import hashlib
import json
import math
import os
import random
from collections.abc import Mapping
from pathlib import Path

import numpy as np
import torch
from peft import PeftModel
from safetensors.torch import load_file
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
SFT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
REWARD = Path(os.getenv('ORYON_REWARD_DIR', './oryon-reward'))
OUT = Path(os.getenv('ORYON_BON_DIR', './oryon-best-of-n'))
JUDGE = 'Qwen/Qwen2.5-3B-Instruct'
JUDGE_REV = 'aa8e72537993ba99e69dfaafa59ed015b17504d1'
SEED = 181819
NS = [1, 2, 4] if QUICK else [1, 2, 4, 8, 16]
N_PROMPTS = 2 if QUICK else 16
NEW_TOKENS = 24 if QUICK else 80
torch.set_num_threads(1)

def file_hash(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''): h.update(block)
    return h.hexdigest()

def prompt_hash(text):
    return hashlib.sha256(' '.join(text.split()).casefold().encode('utf-8')).hexdigest()

def kl_bound(n):
    if n < 1: raise ValueError('N debe ser positivo')
    return math.log(n) - (n - 1) / n

def plain(tok, text):
    if any(t and t in text for t in tok.all_special_tokens):
        raise ValueError('Texto ordinario contiene grafías de tokens especiales')
    ids = tok.encode(text, add_special_tokens=False)
    if set(ids) & set(tok.all_special_ids): raise ValueError('Token de control en texto ordinario')
    if tok.decode(ids, skip_special_tokens=False, clean_up_tokenization_spaces=False) != text:
        raise ValueError('El texto no permite ida y vuelta exacta')
    return ids

def sft_prompt(tok, prompt):
    start = tok.convert_tokens_to_ids('<|im_start|>')
    end = tok.convert_tokens_to_ids('<|im_end|>')
    if (start, end) != (1, 2): raise ValueError('La plantilla exige los ID de SmolLM2 de m20-l15')
    return [start] + plain(tok, 'user\n') + plain(tok, prompt) + [end] + plain(tok, '\n') + [start] + plain(tok, 'assistant\n')

def load_prompts():
    report_path = REWARD / 'reward-report.json'
    report = json.loads(report_path.read_text(encoding='utf-8'))
    permitted = set(report['test_prompt_hashes'])
    forbidden = set(report['train_prompt_hashes']) | set(report['validation_prompt_hashes'])
    if permitted & forbidden: raise ValueError('Solapamiento de prompts del reward model')
    prompts, seen = [], set()
    path = REWARD / 'test-prompts.jsonl'
    with path.open(encoding='utf-8') as f:
        for line in f:
            row = json.loads(line)
            key = prompt_hash(row['prompt'])
            if row['prompt_id'] != key or key not in permitted or row['split'] != 'test_prefs':
                raise ValueError('Prompt no corresponde al test declarado en el informe')
            if key not in seen:
                prompts.append(row); seen.add(key)
                if len(prompts) == N_PROMPTS: break
    if len(prompts) != N_PROMPTS: raise ValueError('No hay suficientes prompts test únicos')
    return prompts, report, file_hash(path), file_hash(report_path)

def generate(prompts):
    model_dir = SFT / 'final'
    sft_report_path = SFT / 'sft-report.json'
    sft_report = json.loads(sft_report_path.read_text(encoding='utf-8'))
    if not sft_report.get('checkpoint_saved'): raise ValueError('m20-l15 no guardó su checkpoint')
    weights = sorted(model_dir.glob('*.safetensors'))
    if not weights: raise FileNotFoundError('Faltan los pesos del checkpoint SFT')
    hashes = {p.name: file_hash(p) for p in weights}
    tok = AutoTokenizer.from_pretrained(model_dir, local_files_only=True)
    model = AutoModelForCausalLM.from_pretrained(model_dir, dtype=torch.float32, local_files_only=True).to('cuda').eval()
    samples = []
    with torch.inference_mode():
        for row in prompts:
            prefix = sft_prompt(tok, row['prompt'])
            if len(prefix) + NEW_TOKENS > model.config.max_position_embeddings:
                raise ValueError('Prompt SFT no cabe sin truncamiento')
            x = torch.tensor([prefix], device='cuda')
            candidates = []
            for _ in range(max(NS)):
                y = model.generate(x, attention_mask=torch.ones_like(x), do_sample=True,
                                   temperature=.8, top_p=.9, max_new_tokens=NEW_TOKENS,
                                   eos_token_id=[0, 2], pad_token_id=0)[0, len(prefix):]
                ids = y.tolist()
                text = tok.decode(ids, skip_special_tokens=True, clean_up_tokenization_spaces=False)
                candidates.append({'text':text, 'token_ids':ids})
            samples.append({'prompt_id':row['prompt_id'], 'prompt':row['prompt'], 'candidates':candidates})
    del model, tok; gc.collect(); torch.cuda.empty_cache()
    return samples, hashes, file_hash(sft_report_path), sft_report

def reward_scores(rows, meta):
    tok = AutoTokenizer.from_pretrained(REWARD / 'adapter', local_files_only=True)
    base = AutoModel.from_pretrained(meta['model'], revision=meta['revision'], dtype=torch.float32,
                                     local_files_only=OFFLINE).to('cuda')
    model = PeftModel.from_pretrained(base, REWARD / 'adapter').eval()
    weight = load_file(str(REWARD / meta['head_file']), device='cpu')['weight'].to('cuda').float()
    if tuple(weight.shape) != (1, meta['hidden_size']): raise ValueError('Forma de cabeza inesperada')
    with torch.inference_mode():
        for row in rows:
            for c in row['candidates']:
                if any(t and t in row['prompt'] + c['text'] for t in tok.all_special_tokens):
                    raise ValueError('Grafía de token especial en texto de recompensa')
                ids = tok.apply_chat_template([{'role':'user','content':row['prompt']},
                                               {'role':'assistant','content':c['text']}],
                                              tokenize=True, add_generation_prompt=False)
                if isinstance(ids, Mapping): ids = ids['input_ids']
                if not ids or len(ids) > meta['max_context']: raise ValueError('Respuesta completa no cabe en reward model')
                x = torch.tensor([ids], device='cuda')
                hidden = model(input_ids=x, attention_mask=torch.ones_like(x), use_cache=False,
                               return_dict=True).last_hidden_state[0, -1].float()
                c['reward'] = float((weight @ hidden).item())
                if not math.isfinite(c['reward']): raise ValueError('Recompensa no finita')
    del weight, model, base, tok; gc.collect(); torch.cuda.empty_cache()

def best_indices(candidates):
    # Primer máximo en caso de empate, con candidatos compartidos entre N.
    return {str(n): max(range(n), key=lambda i: candidates[i]['reward']) for n in NS}

def judge_scores(rows):
    if not torch.cuda.is_bf16_supported(): raise RuntimeError('El juez necesita bfloat16 en CUDA')
    tok = AutoTokenizer.from_pretrained(JUDGE, revision=JUDGE_REV, local_files_only=OFFLINE)
    labels = [tok.encode(c, add_special_tokens=False) for c in ('A', 'B')]
    if any(len(ids) != 1 for ids in labels): raise ValueError('A y B no son tokens individuales')
    model = AutoModelForCausalLM.from_pretrained(JUDGE, revision=JUDGE_REV, local_files_only=OFFLINE,
                                                  dtype=torch.bfloat16, device_map={'':0}).eval()
    with torch.inference_mode():
        for row in rows:
            selected = best_indices(row['candidates'])
            row['selected'] = selected
            for n in NS:
                answer = row['candidates'][selected[str(n)]]['text']
                baseline = row['candidates'][0]['text']
                logits = []
                for first, second in ((answer, baseline), (baseline, answer)):
                    q = ('Choose the better answer to the user request. Reply with A or B only.\n'
                         'User request: ' + row['prompt'] + '\nAnswer A:\n' + first + '\nAnswer B:\n' + second)
                    if any(t and t in q for t in tok.all_special_tokens):
                        raise ValueError('Grafía de token especial en entrada del juez')
                    ids = tok.apply_chat_template([{'role':'user','content':q}], tokenize=True,
                                                  add_generation_prompt=True)
                    if isinstance(ids, Mapping): ids = ids['input_ids']
                    if len(ids) > 1024: raise ValueError('Par completo no cabe en el juez')
                    x = torch.tensor([ids], device='cuda')
                    pred = model(input_ids=x, use_cache=False).logits[0, -1]
                    logits.append(float(pred[labels[0][0]].float() - pred[labels[1][0]].float()))
                    if not math.isfinite(logits[-1]): raise ValueError('Salida del juez no finita')
                row.setdefault('judge', {})[str(n)] = {'ab':logits[0], 'ba':logits[1],
                                                      'selected_vs_first':(logits[0]-logits[1])/2}
    del model, tok; gc.collect(); torch.cuda.empty_cache()

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    prompts, reward_report, prompts_sha, reward_report_sha = load_prompts()
    meta_path = REWARD / 'reward-meta.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    OUT.mkdir(parents=True, exist_ok=True)
    rows, sft_hashes, sft_report_sha, sft_report = generate(prompts)
    reward_scores(rows, meta)
    judge_scores(rows)
    summary = []
    for n in NS:
        selected = [r['candidates'][r['selected'][str(n)]] for r in rows]
        margins = [r['judge'][str(n)]['selected_vs_first'] for r in rows]
        summary.append({'n':n, 'mean_reward':sum(c['reward'] for c in selected)/len(rows),
                        'judge_mean_margin':sum(margins)/len(rows),
                        'judge_win_tie_fraction':sum(1 if x > 0 else .5 if x == 0 else 0 for x in margins)/len(rows),
                        'kl_upper_bound_nats':kl_bound(n)})
    report = {'seed':SEED, 'quick':QUICK, 'n_prompts':len(rows), 'ns':NS,
              'generation':{'temperature':.8, 'top_p':.9, 'max_new_tokens':NEW_TOKENS,
                            'candidates_per_prompt':max(NS), 'same_candidates_across_n':True,
                            'tie_policy':'primer máximo'},
              'sft':{'checkpoint_sha256':sft_hashes, 'report_sha256':sft_report_sha,
                     'model':sft_report['model'], 'revision':sft_report['revision']},
              'reward':{'metadata':meta, 'metadata_sha256':file_hash(meta_path),
                        'head_sha256':file_hash(REWARD / meta['head_file']),
                        'adapter_weights_sha256':{p.name:file_hash(p) for p in (REWARD / 'adapter').glob('*.safetensors')},
                        'report_sha256':reward_report_sha},
              'prompts':{'file_sha256':prompts_sha, 'split':'test_prefs', 'source':reward_report['data']},
              'judge':{'model':JUDGE, 'revision':JUDGE_REV, 'dtype':'bfloat16',
                       'protocol':'Diferencia de logits A/B en ambos órdenes, comparado con primer candidato.'},
              'summary':summary, 'rows':rows, 'torch':str(torch.__version__),
              'limitations':'Juez automático, no verdad ni anotación humana. Test pequeño, una semilla; sin KL observada ni garantía de mejora general. La exclusión es por prompt exacto solo respecto al reward model, no prueba ausencia de contaminación del preentrenamiento o SFT.'}
    (OUT / 'best-of-n-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    for row in summary: print(json.dumps(row, ensure_ascii=False), flush=True)
    print('Informe:', OUT / 'best-of-n-report.json', flush=True)

if __name__ == '__main__': main()
