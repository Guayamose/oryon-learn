"""Evaluación IFEval emparejada de base y checkpoint SFT, sin reentrenar."""
import gc, hashlib, json, os, random
from pathlib import Path

import torch
import transformers
import langdetect
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer
from instruction_following_eval import evaluation_lib, instructions, instructions_registry, instructions_util

OUT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
CODE_REVISION = 'e6890f85757dd84e27ca6df2dd30651dafad28e0'
EXPECTED_CODE_HASHES = {
    'evaluation_lib.py': '35decc06000718487f44d7deafa6d3f48a8ec0886281edf40162c0265b7d248c',
    'instructions.py': '60e086f5342a03ce8e18b64bbcccf86308f523c08aa826707a562150a52f3edf',
    'instructions_registry.py': 'ec92d72c264f6d906978613085db262356174300370a3fffe6fefd5969ce9cfc',
    'instructions_util.py': 'a73797261eee5bf447e279d82a2b700b1bdd3cb1193412dbab1270a85832bc6b',
}

def file_hash(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for part in iter(lambda: f.read(1024 * 1024), b''): h.update(part)
    return h.hexdigest()

def json_hash(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                    separators=(',', ':')).encode('utf-8')).hexdigest()

def atomic_json(path, value):
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
    os.replace(temporary, path)

def plain_ids(tok, text):
    special = [(i, item.content) for i, item in tok.added_tokens_decoder.items() if item.special]
    if any(marker and marker in text for _, marker in special):
        raise ValueError('El prompt contiene la grafía de un token de control')
    ids = tok.encode(text, add_special_tokens=False)
    if any(i in {key for key, _ in special} for i in ids):
        raise ValueError('El texto ordinario produjo un token especial')
    if tok.decode(ids, skip_special_tokens=False, clean_up_tokenization_spaces=False) != text:
        raise ValueError('El prompt no es reversible')
    return ids

def build_prompt(tok, prompt):
    if tok.convert_tokens_to_ids('<|im_start|>') != 1 or tok.convert_tokens_to_ids('<|im_end|>') != 2:
        raise ValueError('Los ID no corresponden a la plantilla utilizada en SFT')
    return ([1] + plain_ids(tok, 'user\n') + plain_ids(tok, prompt) + [2]
            + plain_ids(tok, '\n') + [1] + plain_ids(tok, 'assistant\n'))

def stop_reason(ids, max_new_tokens, eos_ids):
    if ids and ids[-1] in eos_ids: return 'eos'
    if len(ids) >= max_new_tokens: return 'limite'
    return 'otro'

def ifeval_generation(report):
    config = report.get('ifeval_generation', report['generation'])
    budget = config['max_new_tokens']
    if not isinstance(budget, int) or isinstance(budget, bool) or budget < 1:
        raise ValueError('El límite de generación IFEval debe ser un entero positivo')
    return config

def load_cases(report):
    source = report['ifeval_source']
    if source['kind'] == 'jsonl local':
        local = os.getenv('ORYON_IFEVAL_JSONL', '')
        if not local or file_hash(local) != source['sha256']:
            raise ValueError('Se necesita el JSONL original con el mismo hash del informe')
        with open(local, encoding='utf-8') as f:
            rows = [json.loads(line) for line in f if line.strip()]
    elif source['kind'] == 'Hugging Face':
        rows = load_dataset(source['id'], split='train', revision=source['revision'], streaming=True)
    else:
        raise ValueError('Fuente IFEval desconocida')
    wanted = report['ifeval_keys']
    if not wanted or len(set(wanted)) != len(wanted):
        raise ValueError('Se necesitan claves IFEval distintas y no vacías')
    seen = {}
    for row in rows:
        if row['key'] in wanted:
            if row['key'] in seen: raise ValueError('Clave IFEval repetida')
            seen[row['key']] = row
    if len(seen) != len(wanted): raise ValueError('Faltan preguntas del informe original')
    return [seen[key] for key in wanted]

@torch.inference_mode()
def evaluate_case(model, tok, row, generation):
    model.eval()
    seed = int(json_hash([generation['seed'], row['key']])[:8], 16)
    random.seed(seed); langdetect.DetectorFactory.seed = seed
    input_ids = torch.tensor([build_prompt(tok, row['prompt'])], device=DEVICE)
    if input_ids.shape[1] + generation['max_new_tokens'] > model.config.max_position_embeddings:
        raise ValueError('Prompt y límite IFEval superan el contexto del modelo')
    output = model.generate(input_ids, do_sample=False,
                max_new_tokens=generation['max_new_tokens'],
                eos_token_id=generation['eos_token_ids'], pad_token_id=0)
    ids = output[0, input_ids.shape[1]:].tolist()
    text = tok.decode(ids, skip_special_tokens=True)
    kwargs = [{k: v for k, v in obj.items() if v is not None} for obj in row['kwargs']]
    example = evaluation_lib.InputExample(key=row['key'], prompt=row['prompt'],
                instruction_id_list=row['instruction_id_list'], kwargs=kwargs)
    lookup = {row['prompt']: text}
    strict = evaluation_lib.test_instruction_following_strict(example, lookup)
    loose = evaluation_lib.test_instruction_following_loose(example, lookup)
    return {'key': row['key'], 'response': text, 'token_ids': ids,
            'stop_reason': stop_reason(ids, generation['max_new_tokens'], generation['eos_token_ids']),
            'instruction_ids': row['instruction_id_list'],
            'strict': strict.follow_instruction_list, 'loose': loose.follow_instruction_list}

def summarize(results):
    summary = {'rows': results, 'truncated_at_limit': sum(r['stop_reason'] == 'limite' for r in results)}
    for mode in ('strict', 'loose'):
        prompt_correct = sum(all(r[mode]) for r in results)
        instruction_correct = sum(sum(r[mode]) for r in results)
        instruction_total = sum(len(r[mode]) for r in results)
        summary[mode + '_prompt_correct'] = prompt_correct
        summary[mode + '_prompt_total'] = len(results)
        summary[mode + '_instruction_correct'] = instruction_correct
        summary[mode + '_instruction_total'] = instruction_total
        summary[mode + '_prompt_accuracy'] = prompt_correct / len(results)
        summary[mode + '_instruction_accuracy'] = instruction_correct / instruction_total
    return summary

def main():
    modules = [evaluation_lib, instructions, instructions_registry, instructions_util]
    code_hashes = {Path(m.__file__).name: file_hash(m.__file__) for m in modules}
    if code_hashes != EXPECTED_CODE_HASHES:
        raise ValueError('Los archivos del verificador no coinciden con la revisión fijada')
    report_path = OUT / 'sft-report.json'
    report = json.loads(report_path.read_text(encoding='utf-8'))
    if report.get('checkpoint_saved') is False:
        raise ValueError('Este informe se creó con ORYON_SFT_SKIP_SAVE=1 y no tiene checkpoint; repite el ajuste sin esa opción para evaluar IFEval.')
    if not (OUT / 'final' / 'model.safetensors').is_file():
        raise FileNotFoundError('Falta final/model.safetensors: se necesita el checkpoint del ajuste para evaluar IFEval.')
    cases = load_cases(report)
    generation = ifeval_generation(report)
    identity = {'source_report_sha256': file_hash(report_path), 'dataset': report['ifeval_source'],
                'cases_sha256': json_hash(cases), 'keys': report['ifeval_keys'],
                'model': report['model'], 'revision': report['revision'],
                'sft_checkpoint_sha256': file_hash(OUT / 'final' / 'model.safetensors'),
                'verifier_revision': CODE_REVISION, 'verifier_files_sha256': code_hashes,
                'generation': generation, 'torch': str(torch.__version__),
                'transformers': transformers.__version__, 'device': str(DEVICE),
                'verifier_seed_rule': 'primeros 32 bits SHA-256 de [semilla, clave] para random y langdetect'}
    progress_path = OUT / 'sft-ifeval-progress.json'
    progress = {'identity': identity, 'rows': {'base': {}, 'sft': {}}}
    if progress_path.exists():
        progress = json.loads(progress_path.read_text(encoding='utf-8'))
        if progress.get('identity') != identity:
            raise ValueError('El progreso IFEval pertenece a otra ejecución; usa otra carpeta de salida')
        expected = {str(row['key']) for row in cases}
        if set(progress['rows']) != {'base', 'sft'} or any(not set(rows).issubset(expected) for rows in progress['rows'].values()):
            raise ValueError('Claves inesperadas en el progreso IFEval')
    torch.manual_seed(generation['seed'])
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(generation['seed'])
    tok = AutoTokenizer.from_pretrained(report['model'], revision=report['revision'], local_files_only=OFFLINE)
    for label, identifier in [('base', report['model']), ('sft', str(OUT / 'final'))]:
        pending = [row for row in cases if str(row['key']) not in progress['rows'][label]]
        if not pending: continue
        options = {'local_files_only': OFFLINE if label == 'base' else True,
                   'dtype': torch.float32, 'attn_implementation': 'sdpa'}
        if label == 'base': options['revision'] = report['revision']
        model = AutoModelForCausalLM.from_pretrained(identifier, **options).to(DEVICE).eval()
        model.config.use_cache = False
        for row in pending:
            progress['rows'][label][str(row['key'])] = evaluate_case(model, tok, row, generation)
            atomic_json(progress_path, progress)
            print('IFEval', label, len(progress['rows'][label]), '/', len(cases), flush=True)
        del model; gc.collect()
        if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    outputs = {label: summarize([progress['rows'][label][str(row['key'])] for row in cases])
               for label in ('base', 'sft')}
    result = {**identity, 'generation_source': 'ifeval_generation' if 'ifeval_generation' in report else 'generation (informe anterior)', 'results': outputs,
              'limitation': 'Solo las claves registradas y una generación greedy por modelo; no demuestra calidad general.'}
    path = OUT / 'sft-ifeval-report.json'
    if path.exists():
        previous = json.loads(path.read_text(encoding='utf-8'))
        if any(previous.get(key) != value for key, value in identity.items()):
            raise ValueError('El informe IFEval existente pertenece a otra ejecución; usa otra carpeta de salida')
    atomic_json(path, result)
    for label, output in outputs.items():
        print(label, 'prompts/instrucciones estrictos:', f"{output['strict_prompt_correct']}/{output['strict_prompt_total']}",
              f"{output['strict_instruction_correct']}/{output['strict_instruction_total']}",
              'laxos:', f"{output['loose_prompt_correct']}/{output['loose_prompt_total']}",
              f"{output['loose_instruction_correct']}/{output['loose_instruction_total']}",
              'truncados:', output['truncated_at_limit'], '/', len(cases), flush=True)
    print('Evaluación:', path, flush=True)

if __name__ == '__main__':
    main()
