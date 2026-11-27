"""Evaluación pareada por episodio con diario durable y una base en GPU."""
import argparse
import hashlib
import json
import os
import time
from pathlib import Path

from environment import split_tasks
from collect_trajectories import validate_rows
from evaluate_sft import evaluate, compare
from sft_trajectories import SMALL_MODEL, SMALL_REV


def digest(path):
    with Path(path).open('rb') as stream: return hashlib.file_digest(stream, 'sha256').hexdigest()


def append(stream, item):
    stream.write(json.dumps(item, ensure_ascii=False) + '\n'); stream.flush(); os.fsync(stream.fileno())


def validate_event(event, row, tokenizer):
    saved = iter(event['usage']); index = 0
    def replay(messages):
        nonlocal index
        usage = next(saved); index += 1
        prompt = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True)
        if hasattr(prompt, 'keys'): prompt = prompt['input_ids']
        ids = usage['output_ids']
        if (usage['prompt_tokens'] != len(prompt) or usage['completion_tokens'] != len(ids)
                or usage['prompt_sha256'] != hashlib.sha256(json.dumps(prompt, separators=(',', ':')).encode()).hexdigest()
                or len(ids) > 96): raise ValueError('uso alterado')
        stopped = bool(ids and ids[-1] == tokenizer.eos_token_id)
        if usage['end_reason'] != ('eos' if stopped else 'length'): raise ValueError('fin alterado')
        text = tokenizer.decode(ids, skip_special_tokens=True).strip()
        return text, usage
    rebuilt = evaluate([row], replay)[0]
    if index != len(event['usage']) or rebuilt != event: raise ValueError('episodio alterado')


def main():
    import torch
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer
    p = argparse.ArgumentParser(); p.add_argument('--input', required=True); p.add_argument('--adapter', required=True)
    p.add_argument('--output', required=True); args = p.parse_args()
    source = Path(args.input); adapter = Path(args.adapter); output = Path(args.output)
    journal = Path(str(output) + '.calls.jsonl'); report = json.loads((adapter.parent / 'report.json').read_text(encoding='utf8'))
    data_sha = digest(source)
    if (report['model'], report['revision']) != (SMALL_MODEL, SMALL_REV):
        raise ValueError('el adaptador no corresponde al modelo')
    lines = source.read_text(encoding='utf8').splitlines(); collection = json.loads(lines[0])['metadata']
    all_rows = [json.loads(x) for x in lines[1:]]
    if collection['split_sizes'] != [512,64,64] or collection['seed'] != 3030:
        raise ValueError('la partición no corresponde a GRPO')
    validate_rows(all_rows, split_tasks(*collection['split_sizes'], seed=collection['seed']))
    if len(all_rows) != sum(collection['split_sizes']) or len({r['task']['id'] for r in all_rows}) != len(all_rows):
        raise ValueError('colección incompleta o repetida')
    rows = [r for r in all_rows if r['split'] == 'test']
    if len(rows) != collection['split_sizes'][2]: raise ValueError('test incompleto')
    tokenizer = AutoTokenizer.from_pretrained(SMALL_MODEL, revision=SMALL_REV, local_files_only=True)
    meta = {'protocol': 'grpo05-eval-durable-v1', 'model': SMALL_MODEL, 'revision': SMALL_REV,
            'evaluation_dtype': 'bfloat16', 'training_dtype': report.get('dtype'), 'training_tf32': report.get('tf32'),
            'input_sha256': data_sha, 'adapter_sha256': digest(adapter / 'adapter_model.safetensors'),
            'adapter_config_sha256': digest(adapter / 'adapter_config.json'),
            'report_sha256': digest(adapter.parent / 'report.json'), 'evaluator_sha256': digest(Path(__file__)),
            'environment_sha256': digest(Path(__file__).with_name('environment.py')),
            'comparison_sha256': digest(Path(__file__).with_name('evaluate_sft.py')),
            'generation': {'do_sample': False, 'max_new_tokens': 96, 'repetition_penalty': 1.0,
                           'eos_token_id': tokenizer.eos_token_id}, 'conditions': ['base', 'adapted']}
    cached = {}
    if journal.exists() and journal.stat().st_size:
        saved = journal.read_text(encoding='utf8').splitlines()
        if json.loads(saved[0]) != {'metadata': meta}: raise ValueError('diario incompatible')
        by_id = {row['task']['id']: row for row in rows}
        for line in saved[1:]:
            item = json.loads(line); key = (item['condition'], item['episode']['task']['id'])
            if key in cached or key[0] not in meta['conditions'] or key[1] not in by_id:
                raise ValueError('evento duplicado o desconocido')
            validate_event(item['episode'], by_id[key[1]], tokenizer); cached[key] = item['episode']
    if output.exists(): raise ValueError('resultado ya existe')
    if not torch.cuda.is_available(): raise RuntimeError('CUDA requerida')
    model = AutoModelForCausalLM.from_pretrained(SMALL_MODEL, revision=SMALL_REV, local_files_only=True,
                                                dtype=torch.bfloat16).to('cuda').eval()
    torch.cuda.reset_peak_memory_stats()
    def generate(messages):
        prompt = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True)
        if hasattr(prompt, 'keys'): prompt = prompt['input_ids']
        ids = torch.tensor([prompt], device='cuda'); start = time.perf_counter()
        with torch.inference_mode():
            generated = model.generate(input_ids=ids, attention_mask=torch.ones_like(ids), max_new_tokens=96,
                do_sample=False, repetition_penalty=1.0, eos_token_id=tokenizer.eos_token_id,
                pad_token_id=tokenizer.eos_token_id)[0, ids.shape[1]:].tolist()
        torch.cuda.synchronize(); ended = bool(generated and generated[-1] == tokenizer.eos_token_id)
        usage = {'prompt_tokens': len(prompt), 'completion_tokens': len(generated), 'output_ids': generated,
                 'prompt_sha256': hashlib.sha256(json.dumps(prompt, separators=(',', ':')).encode()).hexdigest(),
                 'end_reason': 'eos' if ended else 'length', 'seconds': time.perf_counter()-start,
                 'peak_reserved_bytes': torch.cuda.max_memory_reserved()}
        return tokenizer.decode(generated, skip_special_tokens=True).strip(), usage
    with journal.open('a', encoding='utf8') as stream:
        if stream.tell() == 0: append(stream, {'metadata': meta})
        for condition in meta['conditions']:
            if condition == 'adapted': model = PeftModel.from_pretrained(model, adapter).eval()
            for index, row in enumerate(rows):
                key = (condition, row['task']['id'])
                if key in cached: continue
                event = evaluate([row], generate)[0]
                append(stream, {'condition': condition, 'episode': event}); cached[key] = event
                if index == 0 or (index + 1) % 16 == 0:
                    print(condition, index + 1, 'de', len(rows), 'pico_reservado',
                          torch.cuda.max_memory_reserved(), flush=True)
    base = [cached[('base', row['task']['id'])] for row in rows]
    adapted = [cached[('adapted', row['task']['id'])] for row in rows]
    result = {'metadata': meta, 'summary': compare(base, adapted), 'base': base, 'adapted': adapted,
              'journal_sha256': digest(journal)}
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    print(json.dumps(result['summary'], ensure_ascii=False), flush=True)


if __name__ == '__main__': main()
