"""Comprueba la procedencia del adaptador STaR Countdown de la tercera ronda."""
import hashlib
import json
from pathlib import Path

REV='7ae557604adf67be50417f59c2c2f167def9a775'
MODEL_SHA='fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def validate_adapter(run,round_id,model_path):
    run,model=Path(run),Path(model_path);adapter=run/f'adapter-{round_id}'
    if round_id not in (1,2,3) or model.name!=REV or digest(model/'model.safetensors')!=MODEL_SHA:
        raise ValueError('Ronda o modelo base incompatibles')
    training=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    required={'revision':REV,'model_sha256':MODEL_SHA,'train_count':300,'test_count':200,
              'rounds':3,'samples_per_problem':8,'rationalization_attempts':1,'examples_per_problem':2,
              'temperature':.8,'top_p':.9,'repetition_penalty':1.1,'max_new_tokens':256}
    is_vllm=training.get('backend')=='vllm'
    if is_vllm:
        required.update({'family':'countdown','pilot':False,'top_k':-1,'groups_per_batch':4,'max_num_seqs':32,'seed_base':3100000,
                         'max_model_len':1024,'kv_cache_mib':512,'gpu_memory_utilization':.35,'eager':False,
                         'seed_rule':'base + round*100000 + problem*16 + test*500000; rationalization +4000000; child +index'})
    else:
        required.update({'top_k':0,'seed_rule':'3100000 + round*10000 + problem + test*500000; rationalization +4000000'})
    if any(training.get(k)!=v for k,v in required.items()):raise ValueError('Protocolo STaR Countdown incompatible')
    l09=Path(__file__).resolve().parents[1]/'l09'
    sources=[('countdown_sha256','countdown.py'),('training_code_sha256','star_local.py')]
    sources+=([('countdown_training_sha256','star_countdown.py'),('generator_sha256','star_vllm_phases.py')]
              if is_vllm else [('code_sha256','star_countdown.py')])
    for key,name in sources:
        if training.get(key)!=digest(l09/name):raise ValueError('Código de entrenamiento diferente')
    meta=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
    config=json.loads((adapter/'run_config.json').read_text(encoding='utf8'))
    peft=json.loads((adapter/'adapter_config.json').read_text(encoding='utf8'))
    examples=json.loads((run/f'training-{round_id-1}.json').read_text(encoding='utf8'))
    weights_sha=digest(adapter/'adapter_model.safetensors')
    example_hash=hashlib.sha256(json.dumps(examples,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest()
    prompt_hash=hashlib.sha256(json.dumps([x['question'] for x in examples],ensure_ascii=False).encode('utf8')).hexdigest()
    seed=42+round_id-1
    if not examples or meta.get('adapter_sha256')!=weights_sha or meta.get('examples')!=len(examples) or meta.get('seed')!=seed:
        raise ValueError('Pesos o ejemplos de la ronda incompatibles')
    expected={'model_sha256':MODEL_SHA,'code_sha256':digest(l09/'star_local.py'),
              'examples_sha256':example_hash,'prompts_sha256':prompt_hash,'seed':seed,
              'batch':4,'lr':2e-4,'max_length':768,'checkpoint_batches':25}
    if any(config.get(k)!=v for k,v in expected.items()):raise ValueError('Configuración de ajuste incompatible')
    if peft.get('r')!=8 or peft.get('lora_alpha')!=16 or peft.get('lora_dropout')!=.05 or set(peft.get('target_modules',[]))!={'q_proj','v_proj'}:
        raise ValueError('Configuración LoRA distinta')
    return {'round':round_id,'adapter_sha256':weights_sha,'examples':len(examples),
            'training_seconds':meta['seconds'],'training_examples_file_sha256':digest(run/f'training-{round_id-1}.json'),
            'run_config_sha256':digest(adapter/'run_config.json'),'completed_sha256':digest(adapter/'completed.json'),
            'protocol_sha256':digest(run/'protocol.json')}
