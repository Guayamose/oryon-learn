import itertools,llama_cpp,torch
class Batch(dict):
 def to(self,device):return self
class TokenizerAdapter:
 def __init__(self,tokenizer,model):self.tokenizer=tokenizer;self.model=model;self.eos_token_id=tokenizer.eos_token_id
 def __getattr__(self,name):return getattr(self.tokenizer,name)
 def __call__(self,*args,**kwargs):
  result=Batch(self.tokenizer(*args,**kwargs))
  if args and isinstance(args[0],str):
   ids=result['input_ids'][0].tolist() if hasattr(result['input_ids'],'shape') else result['input_ids']
   assert ids==self.model.tokenize(args[0].encode(),add_bos=False,special=True),'tokenizadores diferentes'
  return result
class ModelAdapter:
 def __init__(self,model):
  self.model=model;v=llama_cpp.llama_model_get_vocab(model._model.model)
  self.eog={i for i in range(model.n_vocab()) if llama_cpp.llama_vocab_is_eog(v,i)}
 def generate(self,input_ids,attention_mask=None,max_new_tokens=64,do_sample=False,temperature=1,top_p=1,pad_token_id=None,**kwargs):
  if kwargs.get('num_return_sequences',1)!=1:raise ValueError('Adaptador admite una secuencia')
  ids=input_ids[0].tolist();self.model.reset();self.model.set_seed(torch.initial_seed()%(2**32))
  tokens=[]
  gen=self.model.generate(ids,temp=float(temperature) if do_sample else 0,top_p=float(top_p),min_p=0,top_k=50,repeat_penalty=1)
  for token in itertools.islice(gen,max_new_tokens):
   tokens.append(token)
   if token in self.eog:break
  return torch.tensor([ids+tokens],dtype=input_ids.dtype)
