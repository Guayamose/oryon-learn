"""Analiza margen del primer token greedy de los prompts acordados en HF CPU."""
import argparse,json
from pathlib import Path
import torch
from transformers import AutoTokenizer,AutoModelForCausalLM
from countdown import make_tasks,question
from evaluate_countdown_vllm import REV,digest,save

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    base=Path(args.model_path)
    if base.name!=REV:raise ValueError('Revisión incorrecta')
    torch.set_num_threads(1);tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    model=AutoModelForCausalLM.from_pretrained(base,dtype=torch.bfloat16,local_files_only=True).eval()
    tasks,_=make_tasks(300,200);rows=[]
    with torch.inference_mode():
        for task in tasks[:2]:
            ids=tok.apply_chat_template([{'role':'user','content':question(task)}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
            x=torch.tensor([ids]);logits=model(x,attention_mask=torch.ones_like(x)).logits[0,-1].float()
            # Repetition penalty de HF y vLLM actúa también sobre tokens del prompt.
            for token in set(ids):logits[token]=logits[token]*1.1 if logits[token]<0 else logits[token]/1.1
            scores,indices=logits.topk(5)
            rows.append({'numbers':task['numbers'],'target':task['target'],'top_ids':indices.tolist(),
                         'top_logits':scores.tolist(),'margin':float(scores[0]-scores[1])})
    result={'model_sha256':digest(base/'model.safetensors'),'rows':rows};save(Path(args.output),result)
    print(json.dumps(result,indent=2),flush=True)

if __name__=='__main__':main()
