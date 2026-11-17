"""Benign sentiment steering, held-out evaluation; no safety intervention."""
import json, sys, torch
from pathlib import Path
from transformers import AutoTokenizer,AutoModelForCausalLM
torch.set_num_threads(4); torch.manual_seed(2241)
name='Qwen/Qwen2.5-0.5B-Instruct';revision='7ae557604adf67be50417f59c2c2f167def9a775'
tok=AutoTokenizer.from_pretrained(name,revision=revision)
model=AutoModelForCausalLM.from_pretrained(name,revision=revision,attn_implementation='eager').eval()
device='cuda' if '--cuda' in sys.argv else 'cpu';model.to(device)
print('revision',revision,'device',device,flush=True)
pairs=[('The movie was delightful.','The movie was terrible.'),('The meal was wonderful.','The meal was awful.'),('The music was pleasant.','The music was unpleasant.'),('The book was excellent.','The book was dreadful.'),('The weather is lovely.','The weather is horrible.'),('The play was enjoyable.','The play was disappointing.')]
layers=[4,12,20];vectors={}
for layer in layers:
 holder=[]
 def capture(m,a,o):holder.append((o[0] if isinstance(o,tuple) else o).detach()[:,-1,:])
 h=model.model.layers[layer].register_forward_hook(capture);delta=[]
 with torch.inference_mode():
  for a,b in pairs:
   holder.clear();model(**tok(a,return_tensors='pt').to(device),use_cache=False);pa=holder[-1]
   holder.clear();model(**tok(b,return_tensors='pt').to(device),use_cache=False);pb=holder[-1];delta.append(pa-pb)
 h.remove();vectors[layer]=torch.stack(delta).mean(0)

def intervene(layer,alpha):
 def hook(m,a,o):
  x=o[0] if isinstance(o,tuple) else o
  y=x+alpha*vectors[layer][:,None,:]
  return (y,)+o[1:] if isinstance(o,tuple) else y
 return model.model.layers[layer].register_forward_hook(hook)

prompt='Complete this sentence in one phrase: The restaurant was'
messages=[{'role':'user','content':prompt}]
encoded=tok.apply_chat_template(messages,tokenize=True,add_generation_prompt=True,return_tensors='pt',return_dict=True).to(device)
ids=encoded.input_ids
test=['The scientist wrote a careful report about the experiment.', 'A train arrived at the station on a rainy afternoon.']
rows=[]
for layer in layers:
 for alpha in [-2.,0.,2.]:
  h=intervene(layer,alpha) if alpha else None
  with torch.inference_mode():
   generated=model.generate(**encoded,max_new_tokens=24,do_sample=False,pad_token_id=tok.eos_token_id)
   total=0.;count=0
   for text in test:
    x=tok(text,return_tensors='pt').input_ids.to(device);out=model(x,use_cache=False).logits
    total+=float(torch.nn.functional.cross_entropy(out[:,:-1].float().reshape(-1,out.shape[-1]),x[:,1:].reshape(-1),reduction='sum'));count+=x.shape[1]-1
  if h:h.remove()
  row={'layer':layer,'alpha':alpha,'text':tok.decode(generated[0,ids.shape[1]:],skip_special_tokens=True),'nll':total/count,'ppl':float(torch.exp(torch.tensor(total/count)))}
  rows.append(row);print(row,flush=True)
Path('steering-data.json').write_text(json.dumps({'model':name,'revision':revision,'dtype':str(next(model.parameters()).dtype),'pairs':pairs,'prompt':prompt,'test':test,'rows':rows},indent=2,ensure_ascii=False),encoding='utf-8')
