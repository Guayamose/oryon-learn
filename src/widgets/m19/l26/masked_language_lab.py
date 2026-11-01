"""Difusión absorbente y GPT sobre text8, con evaluación comparable por bloques."""
import copy, hashlib, itertools, json, math, os, urllib.request, zipfile
from pathlib import Path

os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn
torch.set_num_threads(2)

ALPHABET=' abcdefghijklmnopqrstuvwxyz'
MASK=27
BOS=28
VOCAB=len(ALPHABET)


def digest(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()


def load_text8(path):
    if not path.exists():
        path.parent.mkdir(parents=True,exist_ok=True)
        temp=path.with_suffix('.download')
        try:
            print('Descargando text8 a',path,flush=True)
            urllib.request.urlretrieve('https://mattmahoney.net/dc/text8.zip',temp)
            temp.replace(path)
        finally:
            if temp.exists():temp.unlink()
    with zipfile.ZipFile(path) as archive:
        raw=archive.read('text8')
    if len(raw)!=100_000_000:raise ValueError('text8 debe contener 100 000 000 caracteres')
    lookup=np.full(256,255,dtype=np.uint8)
    lookup[np.frombuffer(ALPHABET.encode('ascii'),dtype=np.uint8)]=np.arange(VOCAB,dtype=np.uint8)
    ids=lookup[np.frombuffer(raw,dtype=np.uint8)]
    if np.any(ids==255):raise ValueError('text8 contiene caracteres fuera del vocabulario')
    return ids


class Block(nn.Module):
    def __init__(self,width,heads,causal):
        super().__init__()
        self.heads=heads;self.causal=causal
        self.norm1=nn.LayerNorm(width);self.qkv=nn.Linear(width,3*width)
        self.out=nn.Linear(width,width);self.norm2=nn.LayerNorm(width)
        self.mlp=nn.Sequential(nn.Linear(width,4*width),nn.GELU(),nn.Linear(4*width,width))

    def forward(self,x):
        b,l,d=x.shape;q,k,v=self.qkv(self.norm1(x)).chunk(3,dim=-1)
        def shape(z):return z.reshape(b,l,self.heads,d//self.heads).transpose(1,2)
        y=F.scaled_dot_product_attention(shape(q),shape(k),shape(v),is_causal=self.causal)
        x=x+self.out(y.transpose(1,2).contiguous().reshape(b,l,d))
        return x+self.mlp(self.norm2(x))


class Transformer(nn.Module):
    def __init__(self,width,layers,heads,length,causal):
        super().__init__()
        self.length=length;self.causal=causal
        self.token=nn.Embedding(VOCAB+2,width);self.position=nn.Embedding(length,width)
        self.blocks=nn.ModuleList([Block(width,heads,causal) for _ in range(layers)])
        self.norm=nn.LayerNorm(width)
        self.apply(self._initialize)

    @staticmethod
    def _initialize(module):
        if isinstance(module,(nn.Linear,nn.Embedding)):
            nn.init.normal_(module.weight,mean=0.,std=.02)
            if isinstance(module,nn.Linear) and module.bias is not None:nn.init.zeros_(module.bias)

    def forward(self,tokens):
        if tokens.shape[1]>self.length:raise ValueError('La secuencia supera la ventana')
        x=self.token(tokens)+self.position(torch.arange(tokens.shape[1],device=tokens.device))
        for block in self.blocks:x=block(x)
        return F.linear(self.norm(x),self.token.weight[:VOCAB])


def random_blocks(ids,count,length,generator,device):
    indices=torch.randint(0,len(ids)-length+1,(count,),generator=generator).numpy()
    batch=np.stack([ids[i:i+length] for i in indices]).astype(np.int64)
    return torch.from_numpy(batch).to(device)


def corruption(tokens,generator):
    batch,length=tokens.shape
    count=torch.randint(1,length+1,(batch,),generator=generator,device=tokens.device)
    rank=torch.rand((batch,length),generator=generator,device=tokens.device).argsort(dim=1).argsort(dim=1)
    masked=rank<count[:,None]
    return torch.where(masked,MASK,tokens),masked,count


def ar_input(tokens):
    return torch.cat((torch.full_like(tokens[:,:1],BOS),tokens[:,:-1]),dim=1)


def masked_loss(model,tokens,generator):
    corrupt,mask,count=corruption(tokens,generator)
    ce=F.cross_entropy(model(corrupt).transpose(1,2),tokens,reduction='none')
    return ((ce*mask).sum(dim=1)/count).mean()


def ar_loss(model,tokens):
    return F.cross_entropy(model(ar_input(tokens)).transpose(1,2),tokens)


def verify():
    model=Transformer(32,2,4,12,True).eval()
    ids=torch.tensor([[1,2,3,4,5,6]])
    changed=ids.clone();changed[0,4:]=torch.tensor([8,9])
    with torch.no_grad():
        a=model(ar_input(ids));b=model(ar_input(changed))
    assert torch.allclose(a[:,:5],b[:,:5],atol=1e-6)
    gen=torch.Generator().manual_seed(2600)
    corrupted,mask,n=corruption(ids.repeat(100,1),gen)
    assert torch.all(mask.sum(1)==n) and torch.equal(corrupted[~mask],ids.repeat(100,1)[~mask])
    # Control exhaustivo: promedio por cardinalidades y subconjuntos equivale
    # a la NLL media de las seis órdenes secuenciales de tres símbolos.
    def toy_nll(pos,remaining):return .1*(1+pos+sum(remaining))
    per_order=[]
    for permutation in itertools.permutations(range(3)):
        left=set(range(3));value=0.
        for pos in permutation:
            value+=toy_nll(pos,left);left.remove(pos)
        per_order.append(value)
    mask_mean=0.
    for k in range(1,4):
        subsets=list(itertools.combinations(range(3),k))
        mask_mean+=sum(sum(toy_nll(i,set(m)) for i in m)/k for m in subsets)/len(subsets)
    assert math.isclose(mask_mean,sum(per_order)/len(per_order),rel_tol=1e-12)
    assert mask_mean>=-math.log(sum(math.exp(-nll) for nll in per_order)/len(per_order))
    for causal in (False,True):
        with torch.device('meta'): full=Transformer(512,8,8,128,causal)
        params=sum(p.numel() for p in full.parameters())
        assert 20_000_000<params<40_000_000
        print('Arquitectura',('causal' if causal else 'bidireccional'),params,'parámetros',flush=True)
    print('Comprobados máscara causal, cardinalidad, seis órdenes y cota por Jensen.',flush=True)


def train(kind,train_ids,width,layers,heads,length,device,quick,out):
    torch.manual_seed(2601)
    model=Transformer(width,layers,heads,length,causal=kind=='ar').to(device).train()
    optimizer=torch.optim.AdamW(model.parameters(),lr=3e-4,weight_decay=.01)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    data_gen=torch.Generator().manual_seed(2602)
    mask_gen=torch.Generator(device=device).manual_seed(2603)
    updates=100 if quick else int(os.environ.get('ORYON_UPDATES','50000'))
    batch=8;accumulation=1 if quick else 4
    completed=skipped=0;history=[]
    for step in range(updates):
        optimizer.zero_grad(set_to_none=True);acc=0.
        for _ in range(accumulation):
            tokens=random_blocks(train_ids,batch,length,data_gen,device)
            with torch.autocast(device_type=device.type,enabled=device.type=='cuda'):
                loss=(ar_loss(model,tokens) if kind=='ar' else masked_loss(model,tokens,mask_gen))/accumulation
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss).backward();acc+=float(loss.detach())
        old=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old:skipped+=1
        else:completed+=1
        if step==0 or (step+1)%max(1,updates//10)==0:
            history.append({'attempt':step+1,'loss':acc,'effective_updates':completed,'skipped':skipped})
            print(f'{kind}: intento {step+1}/{updates}; pérdida {acc:.4f}; saltos AMP {skipped}',flush=True)
    result={'model':{k:v.detach().cpu() for k,v in model.state_dict().items()},
        'width':width,'layers':layers,'heads':heads,'length':length,'kind':kind,
        'attempts':updates,'effective_updates':completed,'skipped':skipped,'history':history,
        'batch':batch,'accumulation':accumulation,'data_seed':2602,'mask_seed':2603}
    torch.save(result,out/f'{kind}.pt')
    del optimizer,scaler
    model.cpu()
    if device.type=='cuda':torch.cuda.empty_cache()
    return model,result


@torch.no_grad()
def evaluate(ar,masked,test,device,quick):
    ar.to(device).eval();masked.to(device).eval()
    tokens=test.to(device);N,L=tokens.shape
    ar_ce=F.cross_entropy(ar(ar_input(tokens)).transpose(1,2),tokens,reduction='none')
    nll=float(ar_ce.mean());blocks=ar_ce.mean(dim=1).cpu().numpy()
    reps=32 if quick else int(os.environ.get('ORYON_MC_REPS','64'))
    if reps<2:raise ValueError('Usa al menos dos repeticiones Monte Carlo')
    generator=torch.Generator(device=device).manual_seed(2604)
    mc=[]
    for _ in range(reps):
        corrupt,mask,k=corruption(tokens,generator)
        ce=F.cross_entropy(masked(corrupt).transpose(1,2),tokens,reduction='none')
        mc.append(((ce*mask).sum(1)/k).cpu().numpy())
    draws=np.stack(mc)
    estimate=float(draws.mean())
    mc_se=float(np.sqrt(np.var(draws,axis=0,ddof=1).sum()/(reps*N*N)))
    result={'ar_nll_per_token':nll,'ar_ppl_per_token':math.exp(nll),
        'masked_nelbo_per_token_mc':estimate,'masked_exp_nelbo_mc':math.exp(estimate),
        'masked_conditional_mc_standard_error':mc_se,'mc_repetitions':reps,'mc_seed':2604,
        'ar_first_block_nll':float(blocks[0]*L),'ar_first_block_nll_per_token':float(blocks[0]),
        'masked_first_block_nelbo_mc':float(draws[:,0].mean()*L),
        'masked_first_block_nelbo_mc_se':float(draws[:,0].std(ddof=1)/math.sqrt(reps)*L),
        'blocks':N,'block_length':L}
    return result,ar_ce.cpu().numpy()


def decode(tokens):
    return ''.join(ALPHABET[int(t)] if 0<=int(t)<VOCAB else '·' for t in tokens)


@torch.no_grad()
def masked_generate(model,prompt,length,steps,method,device,seed):
    prompt_ids=[ALPHABET.index(ch) for ch in prompt]
    if len(prompt_ids)>=length or steps<1:raise ValueError('Prompt demasiado largo o número de pasos inválido')
    x=torch.full((1,length),MASK,device=device,dtype=torch.long)
    x[0,:len(prompt_ids)]=torch.tensor(prompt_ids,device=device)
    gen=torch.Generator(device=device).manual_seed(seed)
    remaining=length-len(prompt_ids);trace=[{'nfe':0,'text':decode(x[0].tolist())}]
    steps=min(steps,remaining)
    for i in range(steps):
        probs=F.softmax(model(x).float(),dim=-1)[0]
        available=(x[0]==MASK).nonzero().flatten()
        remaining_after=round(remaining*(steps-i-1)/steps)
        take=len(available)-remaining_after
        if method=='random':
            order=torch.randperm(len(available),device=device,generator=gen)
            chosen=available[order[:take]]
        elif method=='confidence':chosen=available[torch.argsort(probs[available].max(-1).values,descending=True)[:take]]
        else:raise ValueError('Criterio desconocido')
        draws=torch.multinomial(probs[chosen],1,generator=gen).squeeze(1)
        x[0,chosen]=draws
        trace.append({'nfe':i+1,'text':decode(x[0].tolist()),'positions':chosen.cpu().tolist()})
    assert torch.equal(x[0,:len(prompt_ids)],torch.tensor(prompt_ids,device=device))
    assert not torch.any(x==MASK)
    return trace


@torch.no_grad()
def ar_generate(model,prompt,length,device,seed):
    gen=torch.Generator(device=device).manual_seed(seed)
    ids=[ALPHABET.index(ch) for ch in prompt]
    trace=[{'nfe':0,'text':decode(ids)+'·'*(length-len(ids))}]
    for _ in range(length-len(ids)):
        input_ids=torch.tensor([[BOS]+ids],device=device)
        probs=F.softmax(model(input_ids)[0,-1].float(),dim=-1)
        ids.append(int(torch.multinomial(probs,1,generator=gen)))
        trace.append({'nfe':len(ids)-len(prompt),'text':decode(ids)+'·'*(length-len(ids))})
    return trace


@torch.no_grad()
def true_order_trace(ar,masked,block,device):
    block=block.to(device);length=len(block)
    nll=F.cross_entropy(ar(ar_input(block[None]))[0],block,reduction='none').cpu().tolist()
    gen=torch.Generator(device=device).manual_seed(2605)
    order=torch.randperm(length,generator=gen,device=device).tolist()
    x=torch.full((1,length),MASK,device=device,dtype=torch.long);trace=[]
    for i,pos in enumerate(order):
        probs=F.log_softmax(masked(x)[0,pos].float(),dim=-1)
        loss=-float(probs[block[pos]])
        x[0,pos]=block[pos]
        trace.append({'nfe':i+1,'position':pos,'nll':loss,'text':decode(x[0].tolist())})
    return {'sequence':decode(block.tolist()),'random_order_seed':2605,'random_order':order,
        'masked_order_nll':sum(item['nll'] for item in trace),'masked_order_trace':trace,
        'ar_token_nll':nll,'ar_exact_nll':sum(nll)}


@torch.no_grad()
def score_suffix(ar,text,prompt_length,device):
    ids=torch.tensor([[ALPHABET.index(c) for c in text]],device=device)
    logits=ar(ar_input(ids))
    token_nll=F.cross_entropy(logits.transpose(1,2),ids,reduction='none')[0]
    suffix=text[prompt_length:]
    return {'gpt_nll_per_character':float(token_nll[prompt_length:].mean()),
            'distinct_characters':len(set(suffix)),'characters':len(suffix)}


def main():
    quick=os.environ.get('ORYON_QUICK','0')=='1'
    verify();device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    default_cache=Path.home()/'.cache'/'atlas-data'/'text8.zip'
    path=Path(os.environ.get('ORYON_TEXT8_ZIP',str(default_cache)))
    ids=load_text8(path)
    length=32 if quick else 128;width=64 if quick else 512;layers=2 if quick else 8;heads=4 if quick else 8
    train_ids=ids[:200_000] if quick else ids[:90_000_000]
    # Los bloques test comienzan en el límite oficial, sin ejemplos de train ni validación.
    n_test=8 if quick else int(os.environ.get('ORYON_TEST_BLOCKS','128'))
    if n_test<1 or n_test*length>5_000_000:raise ValueError('Cantidad de bloques test inválida')
    test=torch.from_numpy(ids[95_000_000:95_000_000+n_test*length].copy().astype(np.int64)).reshape(n_test,length)
    out=Path(os.environ.get('ORYON_OUTPUT_DIR','oryon-l26'));out.mkdir(parents=True,exist_ok=True)
    ar,ar_ckpt=train('ar',train_ids,width,layers,heads,length,device,quick,out)
    mdlm,mdlm_ckpt=train('masked',train_ids,width,layers,heads,length,device,quick,out)
    evaluation,per_token=evaluate(ar,mdlm,test,device,quick)
    prompt='once upon a time '
    generative={}
    for n in (1,4,8):
        for mode in ('random','confidence'):
            generative[f'{mode}_{n}']=masked_generate(mdlm,prompt,length,n,mode,device,2610)
    generative['ar']=ar_generate(ar,prompt,length,device,2610)
    generated_scores={name:score_suffix(ar,steps[-1]['text'],len(prompt),device)
                      for name,steps in generative.items()}
    trace=true_order_trace(ar,mdlm,test[0],device)
    report={'quick':quick,'source':'text8, Matt Mahoney: https://mattmahoney.net/dc/text8.zip',
        'archive_sha256':digest(path),'vocabulary':ALPHABET,'specials':{'MASK':MASK,'BOS':BOS},
        'split':{'train':'primeros 200000 caracteres' if quick else 'primeros 90000000 caracteres',
                 'validation':'caracteres 90000000 a 94999999, no usados',
                 'test':'desde carácter 95000000, bloques contiguos sin solapamiento'},
        'model':{'width':width,'layers':layers,'heads':heads,'length':length,
                 'ar_parameters':sum(p.numel() for p in ar.parameters()),
                 'masked_parameters':sum(p.numel() for p in mdlm.parameters())},
        'training':{'ar':{k:v for k,v in ar_ckpt.items() if k!='model'},
                    'masked':{k:v for k,v in mdlm_ckpt.items() if k!='model'}},
        'evaluation':evaluation,'first_block':trace,'prompt':prompt,'generation_seed':2610,
        'generation':generative,'generated_suffix_scores':generated_scores,
        'generated_score_note':'NLL bajo el GPT de este mismo ensayo, una muestra por configuración: proxy débil, sesgado hacia ese modelo y no una medida fiable de calidad.',
        'semantics':'NLL AR exacta para bloques con BOS y contexto reiniciado; objetivo enmascarado es cota en esperanza para mezcla uniforme de órdenes secuenciales, no NLL exacta del sampler paralelo ni garantía por realización MC.'}
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Evaluación:',json.dumps(evaluation,ensure_ascii=False),flush=True)
    for name,tr in generative.items():print(name,repr(tr[-1]['text']),generated_scores[name],flush=True)
    print('Informe:',out/'report.json',flush=True)
    del ar,mdlm,ar_ckpt,mdlm_ckpt,ids
    if device.type=='cuda':torch.cuda.empty_cache()


if __name__=='__main__':main()
