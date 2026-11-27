"""Fusión y conversión GGUF p08-l08. Pendiente de ejecutar y evaluar en servicio CPU."""
import hashlib
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import torch
from huggingface_hub import hf_hub_download
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
BASE_SHA256 = 'fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
SFT = Path(os.environ['P08_L04_DIR'])
DPO = Path(os.environ.get('P08_DPO_DIR', 'p08-dpo'))
SOURCE = Path(os.environ['P08_LLAMA_SOURCE'])
QUANTIZER = Path(os.environ['P08_LLAMA_QUANTIZE'])
OUT = Path(os.environ.get('P08_EXPORT_DIR', 'p08-export'))
OUT.mkdir(parents=True, exist_ok=True)
DEVICE = os.environ.get('P08_EXPORT_DEVICE', 'cuda')
if DEVICE not in ('cuda', 'cpu'): raise ValueError('P08_EXPORT_DEVICE debe ser cuda o cpu')
CPU_THREADS = int(os.environ.get('P08_EXPORT_THREADS', '2'))
if CPU_THREADS < 1: raise ValueError('P08_EXPORT_THREADS debe ser positivo')
if DEVICE == 'cpu': torch.set_num_threads(CPU_THREADS)

def sha(path):
    digest = hashlib.sha256()
    with Path(path).open('rb') as file:
        for chunk in iter(lambda: file.read(8 * 1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()

def choose_dpo():
    expected = (0.05, 0.1, 0.5)
    paths = [DPO / f'beta-{beta:g}.json' for beta in expected]
    if any(not path.is_file() for path in paths): raise RuntimeError('Falta completar el barrido DPO en desarrollo')
    rows = [json.loads(path.read_text(encoding='utf-8')) for path in paths]
    if any(row['beta'] != beta for row, beta in zip(rows, expected)):
        raise ValueError('Un resultado DPO no coincide con su beta')
    baseline = json.loads((DPO / 'sft-dev.json').read_text(encoding='utf-8'))
    expected_ids = [row['id'] for row in json.loads((SFT / 'dev.json').read_text(encoding='utf-8'))]
    if [row['id'] for row in baseline] != expected_ids or not expected_ids:
        raise ValueError('La referencia SFT no corresponde al desarrollo congelado')
    sft_hash = sha(SFT / 'adaptadores/r64-att-0.0002/adapter_model.safetensors')
    for row in rows:
        provenance, dev = row['provenance'], row['dev']
        if (provenance['model'], provenance['revision'], provenance['base_sha256'], provenance['adapter_sha256']) != (MODEL, REV, BASE_SHA256, sft_hash):
            raise ValueError('El barrido DPO procede de otra base o referencia SFT')
        if [item['id'] for item in dev] != expected_ids:
            raise ValueError('La evaluación DPO no corresponde al desarrollo congelado')
        difference = sum(item['correct'] - ref['correct'] for item, ref in zip(dev, baseline)) / len(dev)
        if not math.isfinite(row['vs_sft']['difference']) or not math.isclose(difference, row['vs_sft']['difference'], abs_tol=1e-12):
            raise ValueError('La diferencia DPO guardada no coincide con las respuestas')
    best = max(rows, key=lambda row: (row['vs_sft']['difference'], -row['beta']))
    return DPO / f"beta-{best['beta']:g}", best['beta']

def compare_logits(before, after, attention_mask):
    """Resume solo tokens reales, sin materializar dos lotes completos en FP32."""
    if before.shape != after.shape or attention_mask.shape != before.shape[:2]:
        raise ValueError('Las formas de logits o máscara no coinciden')
    maximum = 0.0
    absolute_sum = 0.0
    elements = equal_argmax = positions = 0
    mask = attention_mask.to(device='cpu', dtype=torch.bool)
    for index in range(before.shape[0]):
        if not mask[index].any(): continue
        a = before[index, mask[index]].float()
        b = after[index, mask[index]].float()
        if not torch.isfinite(a).all() or not torch.isfinite(b).all():
            raise ValueError('La fusión produjo logits no finitos')
        difference = (a - b).abs()
        maximum = max(maximum, float(difference.max()))
        absolute_sum += float(difference.sum(dtype=torch.float64))
        elements += difference.numel()
        equal_argmax += int((a.argmax(-1) == b.argmax(-1)).sum())
        positions += a.shape[0]
    if not elements or not positions: raise ValueError('No hay tokens reales para comparar')
    return {'max_abs': maximum, 'mean_abs': absolute_sum / elements,
            'same_argmax_fraction': equal_argmax / positions, 'num_positions': positions}


def main():
    adapter, beta = choose_dpo()
    base_weights = hf_hub_download(MODEL, 'model.safetensors', revision=REV, local_files_only=True)
    if sha(base_weights) != BASE_SHA256:
        raise ValueError('La huella de la base no coincide con la revisión fijada')
    destination = OUT / 'merged-bf16'
    if destination.exists(): raise FileExistsError('La fusión existe; no se sobrescribe')
    tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=True)
    base = AutoModelForCausalLM.from_pretrained(MODEL, revision=REV, dtype=torch.bfloat16,
                                                device_map=DEVICE, local_files_only=True)
    model = PeftModel.from_pretrained(base, adapter).eval()
    print('Modelo BF16 y adaptador cargados en', DEVICE, flush=True)
    test = json.loads((SFT / 'dev.json').read_text(encoding='utf-8'))[:8]
    texts = [tokenizer.apply_chat_template([{'role': 'user', 'content': row['prompt']}],
             tokenize=False, add_generation_prompt=True) for row in test]
    tokenizer.padding_side = 'left'
    batch = tokenizer(texts, return_tensors='pt', padding=True, add_special_tokens=False).to(DEVICE)
    with torch.no_grad(): before = model(**batch).logits.cpu()
    print('Logits previos a fusión calculados:', len(texts), 'prompts', flush=True)
    merged = model.merge_and_unload(safe_merge=True).eval()
    print('Fusión BF16 completada; calculando logits fusionados', flush=True)
    with torch.no_grad(): after = merged(**batch).logits.cpu()
    comparison = {**compare_logits(before, after, batch['attention_mask']), 'num_prompts': len(texts), 'dtype': 'bf16'}
    print('Comparación de logits BF16 completada', flush=True)
    del before, after
    destination.mkdir(parents=True)
    merged.save_pretrained(destination, safe_serialization=True)
    tokenizer.save_pretrained(destination)
    del merged, model, base
    if DEVICE == 'cuda': torch.cuda.empty_cache()

    bf16 = OUT / 'merged-bf16.gguf'
    q4 = OUT / 'merged-q4_k_m.gguf'
    converter = SOURCE / 'convert_hf_to_gguf.py'
    quantizer = QUANTIZER
    env = dict(os.environ, PYTHONUTF8='1', HF_HUB_OFFLINE='1')
    with (OUT / 'conversion.log').open('w', encoding='utf-8') as log:
        subprocess.run([sys.executable, str(converter), str(destination), '--outtype', 'bf16', '--outfile', str(bf16)],
                       check=True, stdout=log, stderr=subprocess.STDOUT, env=env)
        subprocess.run([str(quantizer), str(bf16), str(q4), 'Q4_K_M'], check=True,
                       stdout=log, stderr=subprocess.STDOUT, env=env)
    manifest = {'base': MODEL, 'revision': REV, 'base_weights_sha256': BASE_SHA256,
        'base_license': 'Apache-2.0', 'base_card': 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct',
        'dpo_beta_selected_on_dev': beta,
        'adapter_sha256': sha(adapter / 'adapter_model.safetensors'),
        'adapter_config_sha256': sha(adapter / 'adapter_config.json'),
        'merged_model_sha256': sha(destination / 'model.safetensors'),
        'tokenizer_sha256': sha(destination / 'tokenizer.json'), 'merge_check': comparison,
        'merge_device': DEVICE, 'cpu_threads': CPU_THREADS if DEVICE == 'cpu' else None,
        'export_script_sha256': sha(Path(__file__)), 'converter_sha256': sha(converter),
        'quantizer_sha256': sha(quantizer),
        'llama_commit': '9777256c3130fa3201327bfab44bae187f7caea2', 'bf16_sha256': sha(bf16),
        'q4_k_m_sha256': sha(q4), 'note': 'Falta evaluación independiente del GGUF servido; no se afirma equivalencia.'}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(manifest, ensure_ascii=False, indent=2), flush=True)

if __name__ == '__main__': main()
