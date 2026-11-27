"""Planificador educativo: agrupa decodes con igual longitud de caché."""
import importlib.util, torch
from pathlib import Path
spec=importlib.util.spec_from_file_location('own_qwen',Path(__file__).with_name('qwen_forward.py'))
own=importlib.util.module_from_spec(spec);spec.loader.exec_module(own)

class PagePool:
    def __init__(self,layers,kv_heads,block_size,head_dim,device,dtype):
        self.shape=(layers,2,kv_heads,block_size,head_dim);self.device=device;self.dtype=dtype
        self.pages=[];self.free=[];self.peak=0
    def acquire(self):
        if self.free:i=self.free.pop()
        else:i=len(self.pages);self.pages.append(torch.empty(self.shape,device=self.device,dtype=self.dtype))
        self.peak=max(self.peak,len(self.pages)-len(self.free));return i
    def release(self,ids):self.free.extend(ids)

class PagedCache:
    def __init__(self,pool,layers,capacity):
        self.pool=pool;self.length=[0]*layers;self.capacity=capacity;self.ids=[]
        self.block=pool.shape[3]
    def append(self,layer,k,v,pos):
        n=k.shape[2];assert pos==self.length[layer] and pos+n<=self.capacity
        while len(self.ids)*self.block<pos+n:self.ids.append(self.pool.acquire())
        offset=0
        while offset<n:
            index=pos+offset;page=self.pool.pages[self.ids[index//self.block]]
            within=index%self.block;count=min(n-offset,self.block-within)
            page[layer,0,:,within:within+count]=k[0,:,offset:offset+count]
            page[layer,1,:,within:within+count]=v[0,:,offset:offset+count]
            offset+=count
        self.length[layer]=pos+n
        return self.read(layer)
    def read(self,layer):
        length=self.length[layer];ks=[];vs=[]
        for i,page_id in enumerate(self.ids):
            used=min(self.block,max(0,length-i*self.block))
            if used:
                page=self.pool.pages[page_id];ks.append(page[layer,0,:,:used]);vs.append(page[layer,1,:,:used])
        return torch.cat(ks,dim=1).unsqueeze(0),torch.cat(vs,dim=1).unsqueeze(0)
    def release(self):self.pool.release(self.ids);self.ids=[]

class Engine:
    def __init__(self,W,layers,heads,kv_heads,eps,rope_base,valid_vocab=None,prefill_chunk=128):
        self.W=W;self.layers=layers;self.heads=heads;self.kv_heads=kv_heads
        if prefill_chunk<1:raise ValueError('chunk debe ser positivo')
        self.eps=eps;self.rope_base=rope_base;self.jobs={};self.valid_vocab=valid_vocab;self.prefill_chunk=prefill_chunk
        self.device=W['token_embd.weight'].device;self.dtype=W['token_embd.weight'].dtype
        self.head_dim=W['token_embd.weight'].shape[1]//heads
        self.pool=PagePool(layers,kv_heads,16,self.head_dim,self.device,self.dtype)
    def submit(self,id,prompt,max_new,transition=None,eos=None,temperature=0.,seed=0):
        if id in self.jobs or not prompt or max_new<1:raise ValueError('petición inválida')
        if temperature<0:raise ValueError('temperatura negativa')
        if transition is not None and eos is None:raise ValueError('el DFA requiere EOS')
        cache=PagedCache(self.pool,self.layers,len(prompt)+max_new)
        self.jobs[id]={'prompt':list(prompt),'limit':max_new,'tokens':[],'cache':cache,
                       'transition':transition,'eos':eos,'state':0,'finished':False,
                       'temperature':temperature,'rng':torch.Generator(device=self.device).manual_seed(seed),'offset':0}
    def choose(self,job,logits):
        table=job['transition']
        if self.valid_vocab is not None and self.valid_vocab<len(logits):
            logits=logits.clone();logits[self.valid_vocab:]=float('-inf')
        if table is not None:
            row=table[job['state']]
            if len(row)!=len(logits):raise ValueError('vocabulario del DFA no coincide con logits')
            allowed=torch.as_tensor(row>=0,device=logits.device)
            if not bool(allowed.any()):raise ValueError('estado del DFA sin continuación')
            logits=logits.masked_fill(~allowed,float('-inf'))
        if bool(torch.isnan(logits).any() or torch.isposinf(logits).any()) or not bool(torch.isfinite(logits).any()):
            raise ValueError('logits inválidos o ningún logit finito')
        if job['temperature']==0:token=int(logits.argmax())
        else:token=int(torch.multinomial(torch.softmax(logits/job['temperature'],dim=-1),1,generator=job['rng']))
        if table is not None:job['state']=int(row[token])
        job['finished']=(token==job['eos'])
        job['tokens'].append(token)
        return token
    def cancel(self,id):
        job=self.jobs.pop(id,None)
        if job is not None and self.device.type=='cuda':torch.cuda.synchronize(self.device)
        if job is not None:job['cache'].release()
        return job is not None
    @torch.no_grad()
    def tick(self):
        emitted=[]
        for id,job in list(self.jobs.items()):
            if job['tokens']:continue
            start=job['offset'];end=min(start+self.prefill_chunk,len(job['prompt']))
            ids=torch.tensor([job['prompt'][start:end]],device=self.device)
            logits=own.forward(self.W,ids,self.layers,self.heads,self.kv_heads,self.eps,self.rope_base,job['cache'],start,last_only=True)
            job['offset']=end
            if end==len(job['prompt']):
                token=self.choose(job,logits[0,-1]);emitted.append((id,token))
        groups={}
        for id,job in self.jobs.items():
            if not job['tokens'] or job['finished'] or len(job['tokens'])>=job['limit'] or (id,job['tokens'][-1]) in emitted:continue
            pos=job['cache'].length[0];groups.setdefault(pos,[]).append((id,job))
        for pos,group in groups.items():
            combined=own.Cache(self.layers,len(group),self.kv_heads,pos+1,self.head_dim,self.device,self.dtype)
            for l in range(self.layers):
                for i,(_,job) in enumerate(group):
                    assert job['cache'].length[l]==pos
                    cached_k,cached_v=job['cache'].read(l)
                    combined.k[l][i,:,:pos]=cached_k[0];combined.v[l][i,:,:pos]=cached_v[0]
                combined.length[l]=pos
            ids=torch.tensor([[job['tokens'][-1]] for _,job in group],device=self.device)
            logits=own.forward(self.W,ids,self.layers,self.heads,self.kv_heads,self.eps,self.rope_base,combined,pos,last_only=True)
            for i,(id,job) in enumerate(group):
                for l in range(self.layers):
                    job['cache'].append(l,combined.k[l][i:i+1,:,pos:pos+1],combined.v[l][i:i+1,:,pos:pos+1],pos)
                token=self.choose(job,logits[i,-1]);emitted.append((id,token))
        done=[id for id,job in self.jobs.items() if job['finished'] or len(job['tokens'])>=job['limit']]
        for id in done:self.cancel(id)
        return emitted

