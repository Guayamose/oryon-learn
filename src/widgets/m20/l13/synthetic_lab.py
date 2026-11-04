"""Generación didáctica con docente local y ablación de preentrenamiento pareada.

Requiere la salida de la lección m20-l07, torch, transformers, tokenizers,
numpy y accelerate. ORYON_QUICK=1 comprueba el recorrido con presupuestos diminutos.
"""
import gc
import hashlib
import json
import math
import os
import re
import unicodedata
from pathlib import Path

os.environ.setdefault('TOKENIZERS_PARALLELISM', 'false')
import numpy as np
import torch
import transformers
from torch import nn
from torch.nn import functional as F
from tokenizers import Tokenizer
from transformers import AutoModelForCausalLM, AutoTokenizer
from transformers.utils.hub import cached_file

QUICK = os.getenv('ORYON_QUICK') == '1'
DATA = Path(os.getenv('ORYON_DATA_DIR', './oryon-data'))
OUT = Path(os.getenv('ORYON_SYNTH_DIR', './oryon-synthetic'))
TEACHER = os.getenv('ORYON_SYNTH_TEACHER', 'Qwen/Qwen2.5-0.5B-Instruct')
REVISION = os.getenv('ORYON_SYNTH_REVISION', '7ae557604adf67be50417f59c2c2f167def9a775')
TARGET_TOKENS = int(os.getenv('ORYON_SYNTH_TOKENS', '400' if QUICK else '2000000'))
MAX_ATTEMPTS = int(os.getenv('ORYON_SYNTH_ATTEMPTS', '16' if QUICK else '50000'))
STEPS = int(os.getenv('ORYON_SYNTH_STEPS', '8' if QUICK else '20000'))
CONTEXT, BATCH, ACCUM = (32, 2, 1) if QUICK else (128, 2, 4)
WIDTH, LAYERS, HEADS, FF = (64, 2, 4, 192) if QUICK else (384, 8, 6, 1024)
SEEDS = (2013,) if QUICK else (2013, 2014)
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
GEN_SEED = 2037
TOPICS = ('fractions', 'geometric patterns', 'probability', 'water cycle', 'plant cells',
          'electric circuits', 'energy conservation', 'sound waves', 'logical inference',
          'computer variables', 'algorithms', 'measurement', 'ecosystems', 'gravity',
          'chemical reactions', 'maps', 'astronomy', 'materials', 'graphs', 'statistics',
          'climate', 'motion', 'light', 'simple machines')
AUDIENCES = ('curious children', 'secondary school students', 'beginning adult learners', 'new undergraduate students')
ANGLES = ('an everyday analogy', 'a short worked example', 'a common misconception', 'a conceptual explanation')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_hash(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def normalized(text):
    return ' '.join(unicodedata.normalize('NFC', text).casefold().split())


def shingles(text):
    words = re.findall(r'\w+', normalized(text), flags=re.UNICODE)
    return {' '.join(words[i:i+5]) for i in range(len(words)-4)}


def keys(shingle_set):
    # Solo cuatro huellas seleccionadas: búsqueda candidata aproximada, no exhaustiva.
    return sorted(int.from_bytes(hashlib.sha256(s.encode('utf-8')).digest()[:8], 'big') for s in shingle_set)[:4]


class Deduper:
    def __init__(self):
        self.hashes, self.items, self.index = set(), [], {}

    def add(self, text):
        norm = normalized(text)
        h = digest(norm.encode('utf-8'))
        grams = shingles(text)
        if h in self.hashes:
            return False, 'exacto'
        if not grams:
            return False, 'sin 5-gramas'
        candidates = set()
        for key in keys(grams):
            candidates.update(self.index.get(key, ()))
        for i in candidates:
            other = self.items[i]
            if len(grams & other) / len(grams | other) >= .8:
                return False, 'casi duplicado candidato'
        self.hashes.add(h)
        i = len(self.items)
        self.items.append(grams)
        for key in keys(grams):
            self.index.setdefault(key, []).append(i)
        return True, 'retenido'


def validate_data():
    manifest_path = DATA/'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    tokenizer_path = DATA/manifest['tokenizer']['path']
    if manifest['version'] != 1 or manifest['dtype'] not in ('<u2', '<u4'):
        raise ValueError('Manifiesto incompatible con m20-l07')
    if file_hash(tokenizer_path) != manifest['tokenizer']['sha256']:
        raise ValueError('Hash del tokenizador incorrecto')
    tokenizer = Tokenizer.from_file(str(tokenizer_path))
    eot = int(manifest['tokenizer']['eot_id'])
    if tokenizer.get_vocab_size() != eot:
        raise ValueError('EOT o vocabulario incompatibles')
    validation = {}
    for domain in ('tiny', 'fineweb'):
        spec = manifest['groups'][domain+'/validation']
        path = DATA/spec['validation_jsonl']
        if file_hash(path) != spec['validation_sha256']:
            raise ValueError('Hash de validación incorrecto')
        rows = []
        for line in path.read_text(encoding='utf-8').splitlines():
            row = json.loads(line); text = row['text']
            if digest(text.encode('utf-8')) != row['sha256']:
                raise ValueError('Documento de validación alterado')
            ids = tokenizer.encode(text, add_special_tokens=False).ids
            if ids and tokenizer.decode(ids, skip_special_tokens=False) == text:
                rows.append((text, ids))
            if len(rows) >= (2 if QUICK else 20):
                break
        if not rows:
            raise ValueError(f'No hay validación reversible para {domain}')
        validation[domain] = rows
    return manifest, tokenizer, eot, validation, {'manifest_sha256':file_hash(manifest_path),
        'tokenizer_sha256':file_hash(tokenizer_path), 'source':manifest['sources'],
        'validation_sha256':{d:manifest['groups'][d+'/validation']['validation_sha256'] for d in validation}}


def generate_textbook(tokenizer, validation):
    if TARGET_TOKENS <= 0 or MAX_ATTEMPTS <= 0:
        raise ValueError('Los presupuestos de generación deben ser positivos')
    config_path = Path(cached_file(TEACHER, 'config.json', revision=REVISION))
    snapshot = config_path.parent
    snapshot_revision = snapshot.name if snapshot.parent.name == 'snapshots' else None
    if snapshot_revision and re.fullmatch(r'[0-9a-f]{40}',REVISION) and snapshot_revision != REVISION:
        raise ValueError('La revisión resuelta no coincide con la solicitada')
    teacher_tokenizer = AutoTokenizer.from_pretrained(TEACHER, revision=REVISION)
    dtype = torch.bfloat16 if DEVICE.type == 'cuda' and torch.cuda.is_bf16_supported() else torch.float32
    options = {'revision':REVISION, 'dtype':dtype}
    if DEVICE.type == 'cuda':
        options['device_map'] = {'':'cuda:0'}
    model = AutoModelForCausalLM.from_pretrained(TEACHER, **options).eval()
    if DEVICE.type != 'cuda': model.to(DEVICE)
    loaded_revision = getattr(model.config, '_commit_hash', None)
    if loaded_revision and loaded_revision != REVISION:
        raise ValueError('La revisión del docente cargado no coincide')
    tokenizer_revision = teacher_tokenizer.init_kwargs.get('_commit_hash')
    if tokenizer_revision and tokenizer_revision != REVISION:
        raise ValueError('La revisión del tokenizador del docente no coincide')
    weight_files = sorted(snapshot.glob('*.safetensors')) or sorted(snapshot.glob('pytorch_model*.bin'))
    if not weight_files:
        raise ValueError('No se encontraron los archivos de pesos del snapshot cargado')
    teacher_info = {'id':TEACHER, 'revision_requested':REVISION, 'revision_loaded':loaded_revision,
        'tokenizer_revision_loaded':tokenizer_revision, 'snapshot_revision':snapshot_revision,
        'config_sha256':file_hash(config_path), 'weights_sha256':{p.name:file_hash(p) for p in weight_files},
        'dtype':str(dtype), 'torch':torch.__version__,
        'transformers':transformers.__version__,
        'seed':GEN_SEED, 'temperature':.8, 'top_p':.9, 'max_new_tokens':64 if QUICK else 192,
        'topics':list(TOPICS), 'audiences':list(AUDIENCES), 'angles':list(ANGLES)}
    torch.manual_seed(GEN_SEED)
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(GEN_SEED)
    deduper = Deduper()
    # Los documentos reservados solo sirven para rechazar coincidencias; nunca se incorporan al entrenamiento.
    for rows in validation.values():
        for text, _ in rows: deduper.add(text)
    records, total, reasons = [], 0, {}
    for i in range(MAX_ATTEMPTS):
        topic = TOPICS[i % len(TOPICS)]
        audience = AUDIENCES[(i // len(TOPICS)) % len(AUDIENCES)]
        angle = ANGLES[(i // (len(TOPICS)*len(AUDIENCES))) % len(ANGLES)]
        prompt = (f'Write a short educational textbook passage about {topic} for {audience}. '
                  f'Use {angle}. Explain the concept clearly without referring to tests or benchmarks.')
        messages = [{'role':'user','content':prompt}]
        inputs = teacher_tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True,
                         return_dict=True, return_tensors='pt').to(DEVICE)
        with torch.inference_mode():
            output = model.generate(**inputs, max_new_tokens=teacher_info['max_new_tokens'], do_sample=True,
                         temperature=.8, top_p=.9, pad_token_id=teacher_tokenizer.eos_token_id)
        text = teacher_tokenizer.decode(output[0, inputs['input_ids'].shape[1]:], skip_special_tokens=True).strip()
        del inputs, output
        if len(text) < 40 or 'as an ai language model' in text.casefold():
            reason = 'formato o longitud'
        else:
            accepted, reason = deduper.add(text)
            if accepted:
                ids = tokenizer.encode(text, add_special_tokens=False).ids
                if ids and tokenizer.decode(ids, skip_special_tokens=False) == text:
                    records.append({'topic':topic,'audience':audience,'angle':angle,'text':text,
                                    'sha256':digest(text.encode('utf-8')), 'student_tokens':len(ids)})
                    total += len(ids)
                else:
                    reason = 'tokenización no reversible'
        reasons[reason] = reasons.get(reason, 0)+1
        if (i+1) % (4 if QUICK else 100) == 0:
            print('Generación:',i+1,'intentos,',total,'/',TARGET_TOKENS,'tokens retenidos',flush=True)
        if total >= TARGET_TOKENS:
            break
    del model, teacher_tokenizer
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    if total < TARGET_TOKENS:
        raise RuntimeError(f'Solo se obtuvieron {total}/{TARGET_TOKENS} tokens tras {MAX_ATTEMPTS} intentos; revise calidad o presupuesto')
    path = OUT/'textbook-train.jsonl'
    with path.open('w', encoding='utf-8') as stream:
        for record in records: stream.write(json.dumps(record, ensure_ascii=False)+'\n')
    return records, {'teacher':teacher_info,'attempts':sum(reasons.values()),'filter_counts':reasons,
        'retained_documents':len(records),'retained_student_tokens':total,'sha256':file_hash(path),
        'near_duplicate_method':'candidatos que comparten uno de los cuatro mínimos SHA-256 de 5-gramas; Jaccard ≥ 0,8; no exhaustivo',
        'limitation':'el filtro es superficial y no verifica la exactitud; el docente puede haber visto datos reservados en su preentrenamiento'}


class RMSNorm(nn.Module):
    def __init__(self, width): super().__init__(); self.weight=nn.Parameter(torch.ones(width))
    def forward(self, x): return F.rms_norm(x, (x.shape[-1],), self.weight, 1e-5)


def rotary(x):
    _,_,length,dim=x.shape
    freq=1/(10000.**(torch.arange(0,dim,2,device=x.device,dtype=torch.float32)/dim))
    angle=torch.arange(length,device=x.device,dtype=torch.float32)[:,None]*freq[None,:]
    c,s=angle.cos()[None,None,:,:],angle.sin()[None,None,:,:]
    even,odd=x[...,0::2].float(),x[...,1::2].float()
    return torch.stack((even*c-odd*s,even*s+odd*c),dim=-1).flatten(-2).to(x.dtype)


class Block(nn.Module):
    def __init__(self):
        super().__init__(); self.n1,self.n2=RMSNorm(WIDTH),RMSNorm(WIDTH)
        self.qkv,self.proj=nn.Linear(WIDTH,3*WIDTH,bias=False),nn.Linear(WIDTH,WIDTH,bias=False)
        self.up,self.gate,self.down=nn.Linear(WIDTH,FF,bias=False),nn.Linear(WIDTH,FF,bias=False),nn.Linear(FF,WIDTH,bias=False)
    def forward(self,x):
        b,t,d=x.shape; q,k,v=self.qkv(self.n1(x)).chunk(3,dim=-1)
        def split(z): return z.reshape(b,t,HEADS,d//HEADS).transpose(1,2)
        z=F.scaled_dot_product_attention(rotary(split(q)),rotary(split(k)),split(v),is_causal=True)
        x=x+self.proj(z.transpose(1,2).contiguous().reshape(b,t,d)); h=self.n2(x)
        return x+self.down(F.silu(self.gate(h))*self.up(h))


class MiniLlama(nn.Module):
    def __init__(self,vocab):
        super().__init__(); self.embedding=nn.Embedding(vocab,WIDTH)
        self.blocks=nn.ModuleList(Block() for _ in range(LAYERS)); self.norm=RMSNorm(WIDTH)
        self.apply(self.initialize)
    @staticmethod
    def initialize(layer):
        if isinstance(layer,(nn.Linear,nn.Embedding)): nn.init.normal_(layer.weight,0,.02)
    def forward(self,ids):
        x=self.embedding(ids)
        for block in self.blocks: x=block(x)
        return F.linear(self.norm(x),self.embedding.weight)


class Pool:
    def __init__(self,arrays):
        self.arrays=[a for a in arrays if len(a)>CONTEXT]
        self.counts=np.cumsum([len(a)-CONTEXT for a in self.arrays],dtype=np.int64)
        if not self.arrays: raise ValueError('El dominio no contiene ventanas suficientes')
    def window(self, rng):
        draw=int(rng.integers(0,int(self.counts[-1])))
        index=int(np.searchsorted(self.counts,draw,side='right'))
        start=draw-(int(self.counts[index-1]) if index else 0)
        return np.asarray(self.arrays[index][start:start+CONTEXT+1],dtype=np.int64)


def make_pools(manifest,tokenizer,eot,records):
    pools={}
    for domain in ('tiny','fineweb'):
        arrays=[]
        for row in manifest['groups'][domain+'/train']['shards']:
            path=DATA/row['path']; dtype=np.dtype(manifest['dtype'])
            if path.stat().st_size != row['tokens']*dtype.itemsize or file_hash(path)!=row['sha256']:
                raise ValueError('Shard incompatible')
            arrays.append(np.memmap(path,mode='r',dtype=dtype))
        pools[domain]=Pool(arrays)
    synth=[]
    for row in records:
        synth.extend(tokenizer.encode(row['text'],add_special_tokens=False).ids)
        synth.append(eot)
    pools['synth']=Pool([np.asarray(synth,dtype=np.int32)])
    return pools


@torch.inference_mode()
def evaluate(model,validation,eot):
    model.eval(); report={}
    for domain,rows in validation.items():
        total,tokens,byte_count=0.,0,0
        for text,ids in rows:
            byte_count+=len(text.encode('utf-8'))
            for start in range(0,len(ids),CONTEXT):
                target=ids[start:start+CONTEXT]
                x=torch.tensor([[eot]+target[:-1]],device=DEVICE)
                y=torch.tensor(target,device=DEVICE)
                total+=float(F.cross_entropy(model(x)[0].float(),y,reduction='sum')); tokens+=len(target)
        report[domain]={'documents':len(rows),'document_sha256':[digest(text.encode('utf-8')) for text,_ in rows],
            'tokens':tokens,'bytes':byte_count,'nll_nats':total,
            'nats_per_token':total/tokens,'bits_per_byte':total/(math.log(2)*byte_count)}
    return report


def train_arm(arm,seed,pools,validation,eot,vocab):
    torch.manual_seed(seed)
    model=MiniLlama(vocab).to(DEVICE)
    initial_hash=hashlib.sha256(b''.join(v.detach().cpu().numpy().tobytes() for v in model.state_dict().values())).hexdigest()
    parameters=sum(p.numel() for p in model.parameters())
    optimizer=torch.optim.AdamW(model.parameters(),lr=3e-4,weight_decay=.1)
    rngs={domain:np.random.default_rng(seed+offset) for domain,offset in (('tiny',0),('fineweb',1),('synth',2))}
    counts={'tiny':0,'fineweb':0,'synth':0}
    for step in range(STEPS):
        model.train(); optimizer.zero_grad(set_to_none=True)
        for micro in range(ACCUM):
            samples=[]
            for item in range(BATCH):
                i=(step*ACCUM+micro)*BATCH+item
                domain=(('synth','tiny','fineweb','tiny','synth','fineweb','tiny','fineweb')[i%8]
                        if arm=='mixed' else ('tiny' if i%2==0 else 'fineweb'))
                samples.append(pools[domain].window(rngs[domain])); counts[domain]+=CONTEXT
            values=torch.as_tensor(np.stack(samples),device=DEVICE)
            with torch.autocast(device_type=DEVICE.type,dtype=torch.bfloat16,enabled=DEVICE.type=='cuda' and torch.cuda.is_bf16_supported()):
                logits=model(values[:,:-1]).float()
                loss=F.cross_entropy(logits.reshape(-1,vocab),values[:,1:].reshape(-1))/ACCUM
            if not torch.isfinite(loss): raise FloatingPointError('Pérdida no finita')
            loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.)
        optimizer.step()
    val=evaluate(model,validation,eot)
    result={'arm':arm,'seed':seed,'initial_state_sha256':initial_hash,'parameters':parameters,
        'steps':STEPS,'training_tokens':counts,'validation':val}
    del model, optimizer
    gc.collect()
    if DEVICE.type=='cuda': torch.cuda.empty_cache()
    return result


def main():
    if STEPS<=0: raise ValueError('El entrenamiento necesita pasos positivos')
    if STEPS*BATCH*ACCUM % 8:
        raise ValueError('El número de ventanas debe ser múltiplo de 8 para mantener exactamente la mezcla 25/37,5/37,5')
    OUT.mkdir(parents=True,exist_ok=True)
    if (OUT/'textbook-train.jsonl').exists() or (OUT/'synthetic-report.json').exists():
        raise FileExistsError('Usa una carpeta ORYON_SYNTH_DIR nueva para no sobrescribir un ensayo')
    torch.set_num_threads(1)
    manifest,tokenizer,eot,validation,source=validate_data()
    records,synthetic=generate_textbook(tokenizer,validation)
    pools=make_pools(manifest,tokenizer,eot,records)
    runs=[]; differences=[]
    for seed in SEEDS:
        pair=[train_arm(arm,seed,pools,validation,eot,eot+1) for arm in ('real','mixed')]
        assert pair[0]['initial_state_sha256']==pair[1]['initial_state_sha256']
        assert sum(pair[0]['training_tokens'].values())==sum(pair[1]['training_tokens'].values())
        runs.extend(pair)
        differences.append({'seed':seed,'mixed_minus_real_bits_per_byte':{
            domain:pair[1]['validation'][domain]['bits_per_byte']-pair[0]['validation'][domain]['bits_per_byte']
            for domain in validation}})
        print('Semilla',seed,'bpb real y mezcla',[(r['arm'],{d:round(v['bits_per_byte'],5) for d,v in r['validation'].items()}) for r in pair],flush=True)
    report={'quick':QUICK,'source':source,'synthetic':synthetic,'runs':runs,'paired_differences':differences,
        'protocol':{'target_synthetic_fraction':.25,'sampling':'ventanas por posiciones fijas; proporciones iguales entre dominios reales y RNG separado por dominio',
                    'same_initial_state_and_steps':True,'validation':'documentos reales reservados de m20-l07, sin benchmarks; contexto reiniciado con EOT',
                    'no_test_prompts':'semillas temáticas escritas para este laboratorio; sin usar textos ni preguntas reservadas',
                    'architecture':{'width':WIDTH,'layers':LAYERS,'heads':HEADS,'ff':FF,'context':CONTEXT},
                    'optimizer':{'name':'AdamW','learning_rate':3e-4,'weight_decay':.1,'batch':BATCH,'accumulation':ACCUM},
                    'byte_metric':'NLL total en nats dividida por ln(2) y bytes UTF-8 completos de los documentos reversibles'},
        'limitations':['El docente puede haber visto los documentos reservados en su preentrenamiento.',
                       'La validación se consulta para filtrar duplicados, aunque no para construir prompts; la separación no garantiza ausencia de coincidencias semánticas ni corrección factual.',
                       'No se compara el texto sintético contra los textos originales de entrenamiento real.',
                       'QUICK prueba el recorrido, no demuestra mejora ni calidad ni significación estadística.',
                       'La distribución de ventanas y las exposiciones a documentos dependen de las longitudes y del muestreo con reemplazo.']}
    path=OUT/'synthetic-report.json'
    path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Datos retenidos:',synthetic['retained_documents'],'documentos,',synthetic['retained_student_tokens'],'tokens; informe:',path,flush=True)


if __name__=='__main__': main()
