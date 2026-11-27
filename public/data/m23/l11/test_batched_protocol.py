"""Verifica almacenamiento y reanudación con backend falso, no evalúa modelos."""
import json,sys,tempfile,types
from pathlib import Path
import torch
import evaluate_countdown_vllm as evaluator

class Tokenizer:
    eos_token_id=999
    @classmethod
    def from_pretrained(cls,*a,**kw):return cls()
    def apply_chat_template(self,*a,**kw):return {'input_ids':[1,2,3],'attention_mask':[1,1,1]}
class Generation:
    eos_token_id=[999,998]
    @classmethod
    def from_pretrained(cls,*a,**kw):return cls()
class Params:
    def __init__(self,**kw):self.n=kw['n'];self.seed=kw['seed']
class LLM:
    def __init__(self,**kw):pass
    def generate(self,prompts,params,**kw):
        assert len(prompts)==len(params)
        outputs=[]
        for prompt,param in zip(prompts,params):
            assert prompt['prompt_token_ids']==[1,2,3]
            samples=[types.SimpleNamespace(index=i,text=f'<think>{param.seed}-{i}</think><answer>1+2+3+4</answer>',
                     token_ids=[10,11],finish_reason='stop',stop_reason=999) for i in range(param.n)]
            outputs.append(types.SimpleNamespace(outputs=samples))
        return outputs

def run():
    seeds=[evaluator.group_seed(problem,group)+child for problem in range(200) for group in range(32) for child in range(8)]
    assert len(seeds)==200*256 and len(set(seeds))==len(seeds)
    with tempfile.TemporaryDirectory() as temp:
        base=Path(temp)/evaluator.REV;base.mkdir()
        for name in ('config.json','tokenizer.json','tokenizer_config.json','generation_config.json','model.safetensors'):(base/name).write_text(name)
        dest=Path(temp)/'campaign'
        transformers=types.ModuleType('transformers');transformers.AutoTokenizer=Tokenizer;transformers.GenerationConfig=Generation
        vllm=types.ModuleType('vllm');vllm.LLM=LLM;vllm.SamplingParams=Params
        lora=types.ModuleType('vllm.lora');request=types.ModuleType('vllm.lora.request');request.LoRARequest=lambda *a:None
        saved={k:sys.modules.get(k) for k in ('transformers','vllm','vllm.lora','vllm.lora.request')}
        original_cuda=torch.cuda.is_available;original_name=torch.cuda.get_device_name;original_version=evaluator.importlib.metadata.version
        sys.modules.update({'transformers':transformers,'vllm':vllm,'vllm.lora':lora,'vllm.lora.request':request})
        torch.cuda.is_available=lambda:True;torch.cuda.get_device_name=lambda:'backend simulado';evaluator.importlib.metadata.version=lambda _: 'test'
        sys.argv=['test','--model-path',str(base),'--output',str(dest),'--count','2','--samples','16','--groups-per-call','2']
        try:
            evaluator.main();record=json.loads((dest/'test-0001.json').read_text());assert len(record['samples'])==16
            assert [s['sample_seed'] for s in record['samples']]==[evaluator.group_seed(1,g)+c for g in range(2) for c in range(8)]
            assert all(s['token_ids']==[10,11] and s['tokens_out']==2 for s in record['samples'])
            missing=dest/'group-0001-01.json';before=json.loads(missing.read_text());missing.unlink()
            evaluator.main();assert json.loads(missing.read_text())['samples']==before['samples']
            assert json.loads((dest/'test-0001.json').read_text())==record
        finally:
            torch.cuda.is_available=original_cuda;torch.cuda.get_device_name=original_name;evaluator.importlib.metadata.version=original_version
            for key,value in saved.items():
                if value is None:sys.modules.pop(key,None)
                else:sys.modules[key]=value
    print('Grupos, semillas y reanudación: pruebas sintéticas correctas')

if __name__=='__main__':run()
