"""Compara dos evaluaciones ya realizadas en tareas reservadas idénticas."""
import json
import sys
from evaluate_sft import compare

def compare_files(sft_file,grpo_file):
    with open(sft_file,encoding='utf8') as f:sft=json.load(f)
    with open(grpo_file,encoding='utf8') as f:grpo=json.load(f)
    if sft['kind']!='sft' or grpo['kind']!='grpo':raise ValueError('expected SFT and GRPO')
    if (sft['model'],sft['revision'])!=(grpo['model'],grpo['revision']):raise ValueError('different base models')
    if not sft.get('collection_sha256') or sft['collection_sha256']!=grpo.get('collection_sha256'):
        raise ValueError('different trajectory collections')
    result=compare(sft['adapted'],grpo['adapted'])
    return {'model':sft['model'],'revision':sft['revision'],'comparison':'GRPO minus SFT',
            'paired':result,'caveat':'same held-out arithmetic tasks; no broader generalization'}

if __name__=='__main__':print(json.dumps(compare_files(sys.argv[1],sys.argv[2]),ensure_ascii=False,indent=2))
