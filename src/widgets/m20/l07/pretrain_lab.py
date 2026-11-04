"""Decoder pequeño con datos memmap, WSD y recuperación determinista."""
import copy
import gc
import hashlib
import json
import math
import os
import random
import time
from contextlib import nullcontext
from pathlib import Path

os.environ.setdefault('CUBLAS_WORKSPACE_CONFIG', ':4096:8')
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from tokenizers import Tokenizer

DATA = Path(os.environ.get('ORYON_DATA_DIR', './oryon-data'))
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './oryon-pretrain'))
OUT.mkdir(parents=True, exist_ok=True)
QUICK = os.environ.get('ORYON_QUICK') == '1'
SEED = 2007
torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
ENVIRONMENT = {'torch':torch.__version__, 'cuda':torch.version.cuda, 'device':str(DEVICE),
               'gpu':torch.cuda.get_device_name(DEVICE) if DEVICE.type == 'cuda' else None}


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


manifest_path = DATA / 'manifest.json'
manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
if manifest['version'] != 1 or manifest['dtype'] not in ('<u2', '<u4'):
    raise ValueError('Manifiesto o dtype no compatibles')
manifest_hash = digest(manifest_path)
tokenizer_path = DATA / manifest['tokenizer']['path']
if digest(tokenizer_path) != manifest['tokenizer']['sha256']:
    raise ValueError('El tokenizador no coincide con el manifiesto')
tokenizer = Tokenizer.from_file(str(tokenizer_path))
ORDINARY = int(manifest['tokenizer']['vocab_size'])
EOT = int(manifest['tokenizer']['eot_id'])
V = EOT + 1
if (ORDINARY != tokenizer.get_vocab_size() or EOT != ORDINARY
        or manifest['tokenizer'].get('model_vocab_size',V) != V):
    raise ValueError('Vocabulario o EOT inválidos')
if manifest['dtype'] == '<u2' and V > 65536:
    raise ValueError('uint16 no admite este vocabulario de IDs densos')


class Windows:
    """Ventanas ponderadas por el número de comienzos válidos en cada shard."""
    def __init__(self, root, groups, dtype, context):
        self.data = {}
        self.context = context
        for name, spec in groups.items():
            if not name.endswith('/train'):
                continue
            shards, counts = [], []
            for item in spec['shards']:
                path = root / item['path']
                if path.stat().st_size != item['tokens'] * np.dtype(dtype).itemsize:
                    raise ValueError('Tamaño de shard incompatible: ' + str(path))
                if digest(path) != item['sha256']:
                    raise ValueError('Hash de shard incompatible: ' + str(path))
                arr = np.memmap(path, mode='r', dtype=dtype)
                windows = len(arr) - context
                if windows > 0:
                    shards.append(arr)
                    counts.append(windows)
            if not shards:
                raise ValueError('No hay ventanas en ' + name)
            self.data[name] = (shards, np.cumsum(counts, dtype=np.int64))

    def batch(self, group, step, micro, size):
        key = f'{SEED}:{step}:{micro}'.encode('ascii')
        seed = int.from_bytes(hashlib.sha256(key).digest()[:16], 'little')
        rng = np.random.default_rng(seed)
        shards, cumulative = self.data[group]
        rows = []
        for draw in rng.integers(0, int(cumulative[-1]), size=size):
            index = int(np.searchsorted(cumulative, draw, side='right'))
            offset = int(draw - (cumulative[index-1] if index else 0))
            rows.append(np.asarray(shards[index][offset:offset+self.context+1], dtype=np.int64))
        values = torch.from_numpy(np.stack(rows))
        return values[:,:-1].to(DEVICE), values[:,1:].to(DEVICE)


class RMSNorm(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.weight = nn.Parameter(torch.ones(width))

    def forward(self, x):
        return F.rms_norm(x, (x.shape[-1],), self.weight, 1e-5)


def rotary(x):
    _, _, length, dim = x.shape
    frequencies = 1.0 / (10000.0 ** (torch.arange(0, dim, 2, device=x.device, dtype=torch.float32) / dim))
    angles = torch.arange(length, device=x.device, dtype=torch.float32)[:,None] * frequencies[None,:]
    c, s = angles.cos()[None,None,:,:], angles.sin()[None,None,:,:]
    even, odd = x[...,0::2].float(), x[...,1::2].float()
    return torch.stack((even*c-odd*s, even*s+odd*c), dim=-1).flatten(-2).to(x.dtype)


class Block(nn.Module):
    def __init__(self, width, heads, ff):
        super().__init__()
        self.heads = heads
        self.norm1, self.norm2 = RMSNorm(width), RMSNorm(width)
        self.qkv = nn.Linear(width,3*width,bias=False)
        self.proj = nn.Linear(width,width,bias=False)
        self.up = nn.Linear(width,ff,bias=False)
        self.gate = nn.Linear(width,ff,bias=False)
        self.down = nn.Linear(ff,width,bias=False)

    def forward(self, x):
        b,t,d = x.shape
        q,k,v = self.qkv(self.norm1(x)).chunk(3,dim=-1)
        def split(z): return z.reshape(b,t,self.heads,d//self.heads).transpose(1,2)
        q,k,v = rotary(split(q)), rotary(split(k)), split(v)
        attn = F.scaled_dot_product_attention(q,k,v,is_causal=True)
        x = x + self.proj(attn.transpose(1,2).contiguous().reshape(b,t,d))
        h = self.norm2(x)
        return x + self.down(F.silu(self.gate(h))*self.up(h))


class MiniLlama(nn.Module):
    def __init__(self, vocab, width, layers, heads, ff):
        super().__init__()
        if width % heads or (width//heads) % 2:
            raise ValueError('La dimensión por cabeza debe ser par')
        self.embedding = nn.Embedding(vocab,width)
        self.blocks = nn.ModuleList(Block(width,heads,ff) for _ in range(layers))
        self.norm = RMSNorm(width)
        self.apply(self.initialize)

    @staticmethod
    def initialize(m):
        if isinstance(m,(nn.Linear,nn.Embedding)):
            nn.init.normal_(m.weight,mean=0.0,std=0.02)

    def forward(self, ids):
        x = self.embedding(ids)
        for block in self.blocks:
            x = block(x)
        return F.linear(self.norm(x),self.embedding.weight)


def learning_rate(step, total, warmup, decay, peak, floor):
    if step < warmup:
        return peak * (step+1)/warmup
    if step < total-decay:
        return peak
    progress = min(1.0,(step-(total-decay)+1)/decay)
    return peak * (floor + (1-floor)*(1-progress))


def atomic_save(path, state):
    tmp = path.with_suffix(path.suffix + '.tmp')
    with tmp.open('wb') as f:
        torch.save(state,f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp,path)


def precision():
    return torch.autocast(device_type='cuda',dtype=torch.bfloat16) if DEVICE.type == 'cuda' else nullcontext()


@torch.inference_mode()
def validation(model, group, context, limit):
    filename = DATA / manifest['groups'][group]['validation_jsonl']
    if digest(filename) != manifest['groups'][group]['validation_sha256']:
        raise ValueError('Hash de validación incompatible: ' + str(filename))
    total_loss = 0.0
    total_bytes = docs = 0
    for line in filename.read_text(encoding='utf-8').splitlines():
        obj = json.loads(line)
        text = obj['text']
        if hashlib.sha256(text.encode('utf-8')).hexdigest() != obj['sha256']:
            raise ValueError('Documento de validación corrupto')
        ids = tokenizer.encode(text).ids
        if not ids or tokenizer.decode(ids,skip_special_tokens=False) != text:
            continue
        # Para textos largos se reinicia el contexto en cada bloque con EOT.
        for start in range(0,len(ids),context):
            targets = ids[start:start+context]
            inputs = [EOT] + targets[:-1]
            x = torch.tensor([inputs],device=DEVICE)
            y = torch.tensor(targets,device=DEVICE)
            with precision(): logits = model(x)[0].float()
            total_loss += float(F.cross_entropy(logits,y,reduction='sum'))
        total_bytes += len(text.encode('utf-8'))
        docs += 1
        if docs >= limit: break
    if not total_bytes:
        raise ValueError('Validación sin texto reversible')
    return {'documents':docs,'bytes':total_bytes,'nll_nats':total_loss,
            'bits_per_byte':total_loss/(math.log(2)*total_bytes)}


@torch.inference_mode()
def score_choices(model, context):
    tasks = [('The opposite of hot is',[' cold',' dog'],0),
             ('One plus one equals',[' two',' purple'],0),
             ('She has two',[' cats',' cat'],0)]
    correct = 0
    items = []
    for prompt, options, answer in tasks:
        prefix = tokenizer.encode(prompt).ids
        scores = []
        for option in options:
            # Se verifica la frontera de tokenización antes de puntuar.
            combined = tokenizer.encode(prompt+option).ids
            if combined[:len(prefix)] != prefix or len(combined) <= len(prefix):
                scores.append(None)
                continue
            target = combined[len(prefix):]
            if len(combined) > context:
                scores.append(None)
                continue
            x = torch.tensor([[EOT]+combined[:-1]],device=DEVICE)
            with precision(): logits = model(x)[0].float()
            positions = torch.arange(len(prefix),len(combined),device=DEVICE)
            labels = torch.tensor(target,device=DEVICE)
            scores.append(float(F.log_softmax(logits[positions],dim=-1).gather(1,labels[:,None]).mean()))
        valid = all(x is not None for x in scores)
        choice = int(np.argmax(scores)) if valid else None
        if valid and choice == answer: correct += 1
        items.append({'prompt':prompt,'options':options,'scores_mean_nats':scores,'answer':answer,'chosen':choice})
    evaluated = sum(item['chosen'] is not None for item in items)
    return {'correct':correct,'total':evaluated,'items':items,
            'rule':'log-probabilidad media por token de cada opción'}


@torch.inference_mode()
def generate(model, context, prompt):
    ids = [EOT]+tokenizer.encode(prompt).ids
    result = []
    for _ in range(12):
        x = torch.tensor([ids[-context:]],device=DEVICE)
        with precision(): token = int(model(x)[0,-1].argmax())
        if token == EOT: break
        result.append(token)
        ids.append(token)
    return {'prompt':prompt,'ids':result,'text':tokenizer.decode(result,skip_special_tokens=False)}


def run(total, stop, save_path=None, resume_path=None):
    random.seed(SEED)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(SEED)
    context, width, layers, heads, ff = (32,64,2,4,192) if QUICK else (256,512,8,8,1536)
    micro_batch, accumulation = (2,1) if QUICK else (8,8)
    warmup = min(2 if QUICK else 200,max(1,total//4))
    decay = min(2 if QUICK else 3000,max(1,total//5))
    if warmup + decay > total: raise ValueError('No caben calentamiento y enfriamiento')
    model = MiniLlama(V,width,layers,heads,ff).to(DEVICE)
    optimizer = torch.optim.AdamW(model.parameters(),lr=3e-4,weight_decay=0.1)
    compile_requested = os.environ.get('ORYON_COMPILE') == '1' and not QUICK
    if compile_requested and not hasattr(torch,'compile'):
        raise ValueError('torch.compile no está disponible; usa ORYON_COMPILE=0')
    runner = torch.compile(model) if compile_requested else model
    sampler = Windows(DATA,manifest['groups'],manifest['dtype'],context)
    start = 0
    losses, events = [], []
    if resume_path is not None:
        # Carga únicamente checkpoints generados por ti: contiene objetos Python.
        state = torch.load(resume_path,map_location=DEVICE,weights_only=False)
        if (state['manifest_sha256'] != manifest_hash or state['total'] != total
                or state['config'] != [context,width,layers,heads,ff,micro_batch,accumulation,compile_requested]
                or state['environment'] != ENVIRONMENT):
            raise ValueError('Checkpoint incompatible con datos o configuración')
        model.load_state_dict(state['model'])
        optimizer.load_state_dict(state['optimizer'])
        start = state['step']
        torch.set_rng_state(state['torch_rng'].cpu())
        if DEVICE.type == 'cuda': torch.cuda.set_rng_state_all([x.cpu() for x in state['cuda_rng']])
        random.setstate(state['python_rng'])
        losses = state['losses']
        events = state['events']
    params = sum(p.numel() for p in model.parameters())
    def checkpoint_at(step):
        if save_path is None:
            return
        state = {'model':model.state_dict(),'optimizer':optimizer.state_dict(),'step':step,'total':total,
                 'config':[context,width,layers,heads,ff,micro_batch,accumulation,compile_requested],
                 'environment':ENVIRONMENT,
                 'manifest_sha256':manifest_hash,'torch_rng':torch.get_rng_state(),
                 'cuda_rng':torch.cuda.get_rng_state_all() if DEVICE.type == 'cuda' else [],
                 'python_rng':random.getstate(),'losses':losses,'events':events}
        atomic_save(save_path,state)
    for step in range(start,stop):
        model.train()
        group = 'fineweb/train' if step >= total-decay else ('tiny/train' if step % 2 == 0 else 'fineweb/train')
        lr = learning_rate(step,total,warmup,decay,3e-4,0.1)
        for g in optimizer.param_groups: g['lr'] = lr
        optimizer.zero_grad(set_to_none=True)
        total_loss = total_z = 0.0
        if DEVICE.type == 'cuda': torch.cuda.synchronize()
        started = time.perf_counter()
        for micro in range(accumulation):
            x,y = sampler.batch(group,step,micro,micro_batch)
            with precision():
                logits = runner(x).float()
                ce = F.cross_entropy(logits.reshape(-1,V),y.reshape(-1))
                z = torch.logsumexp(logits,dim=-1).square().mean()
                loss = (ce+1e-5*z)/accumulation
            if not torch.isfinite(loss):
                raise FloatingPointError(f'Pérdida no finita en paso {step}, grupo {group}, micro {micro}; conserva el checkpoint anterior')
            loss.backward()
            total_loss += float(ce.detach())/accumulation
            total_z += float(z.detach())/accumulation
        norm = nn.utils.clip_grad_norm_(model.parameters(),1.0)
        if not torch.isfinite(norm):
            raise FloatingPointError(f'Gradiente no finito en paso {step}; no se aplicó la actualización')
        optimizer.step()
        if DEVICE.type == 'cuda': torch.cuda.synchronize()
        elapsed = time.perf_counter()-started
        losses.append(total_loss)
        after = step+1
        if after == stop or after == total or (not QUICK and after % 1000 == 0):
            model.eval()
            val = {name:validation(model,name,context,2 if QUICK else 20)
                   for name in ('tiny/validation','fineweb/validation')}
            event = {'step':after,'tokens':after*context*micro_batch*accumulation,
                     'phase':'decay' if step >= total-decay else ('warmup' if step < warmup else 'stable'),
                     'group':group,'learning_rate':lr,'train_nll':total_loss,'gradient_norm':float(norm),
                     'mean_logz_squared':total_z,
                     'train_tokens_per_second':context*micro_batch*accumulation/elapsed,
                     'validation':val,'choices':score_choices(model,context),
                     'sample':generate(model,context,'Once upon a time')}
            events.append(event)
            print('Paso',after,'fase',event['phase'],'loss',round(total_loss,6),
                  'bpb', {k:round(v['bits_per_byte'],5) for k,v in val.items()},
                  'opción múltiple',event['choices']['correct'],'/',event['choices']['total'],flush=True)
            checkpoint_at(after)
    return model,optimizer,losses,events,params


if QUICK:
    checkpoint = OUT/'resume-test.pt'
    model_a,opt_a,loss_a,events_a,params = run(4,4)
    reference = {k:v.detach().cpu().clone() for k,v in model_a.state_dict().items()}
    reference_opt = copy.deepcopy(opt_a.state_dict())
    del model_a,opt_a
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    first,opt_first,_,_,_ = run(4,2,save_path=checkpoint)
    del first,opt_first
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    resumed,opt_resumed,loss_b,events_b,_ = run(4,4,resume_path=checkpoint)
    def same(a,b):
        if isinstance(a,torch.Tensor): return torch.equal(a.cpu(),b.cpu())
        if isinstance(a,dict): return a.keys() == b.keys() and all(same(a[k],b[k]) for k in a)
        if isinstance(a,(list,tuple)): return len(a) == len(b) and all(same(x,y) for x,y in zip(a,b))
        return a == b
    equal = (loss_a == loss_b and same(reference_opt,opt_resumed.state_dict())
             and all(torch.equal(v,resumed.state_dict()[k].cpu()) for k,v in reference.items()))
    assert equal, 'La trayectoria reanudada no coincide en este entorno'
    print('Reanudación: pérdidas, parámetros y optimizador idénticos:',equal,flush=True)
    report = {'quick':True,'parameters':params,'manifest_sha256':manifest_hash,'resume_equal':equal,
              'events':events_a,'resumed_events':events_b}
    del resumed,opt_resumed
else:
    context, micro_batch, accumulation = 256,8,8
    total = int(os.environ.get('ORYON_STEPS',math.ceil(500_000_000/(context*micro_batch*accumulation))))
    if total < 5: raise ValueError('El plan completo requiere al menos cinco pasos')
    checkpoint = OUT/'latest.pt'
    resume_requested = os.environ.get('ORYON_RESUME') == '1'
    if resume_requested and not checkpoint.exists():
        raise FileNotFoundError('ORYON_RESUME=1 pero no existe latest.pt')
    if not resume_requested and checkpoint.exists():
        raise FileExistsError('Ya existe latest.pt; usa otro directorio o ORYON_RESUME=1')
    resume = checkpoint if resume_requested else None
    model,opt,losses,events,params = run(total,total,save_path=checkpoint,resume_path=resume)
    report = {'quick':False,'parameters':params,'manifest_sha256':manifest_hash,
              'tokens_plan':total*context*micro_batch*accumulation,'events':events}
    del model,opt
(OUT/'pretrain-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('Informe:',OUT/'pretrain-report.json',flush=True)
