"""Auditoría reproducible de PrimeVul v0.1: nunca ejecuta código del corpus.

Instala datasketch en un entorno propio. Ejemplo:
 python audit.py --root ~/.cache/oryon/datasets/PrimeVul --output audit.json
MinHash LSH es aproximado: pares que no sean candidatos no se comprueban.
"""
import argparse, collections, hashlib, json, pickle, random, re, sys
from pathlib import Path
import datasketch
from datasketch import MinHash, MinHashLSH

TOKENS=re.compile(r'[A-Za-z_][A-Za-z_0-9]*|\d+|[^\s]', re.UNICODE)
def tokens(code):
    return TOKENS.findall(code)
def shingles(ts,k=3):
    return set(' '.join(ts[i:i+k]) for i in range(max(0,len(ts)-k+1))) or set(ts)
def signature(items,num_perm=128):
    m=MinHash(num_perm=num_perm,seed=14)
    for t in sorted(items): m.update(t.encode('utf-8'))
    return m
class Union:
    def __init__(self,n): self.p=list(range(n))
    def find(self,x):
        while self.p[x]!=x:
            self.p[x]=self.p[self.p[x]]; x=self.p[x]
        return x
    def join(self,a,b):
        a,b=self.find(a),self.find(b)
        if a!=b:self.p[b]=a

def metrics(rows,split,pairs,exact_pairs):
    keys=['train','valid','test']; counts={}
    for name in keys:
        ids=[i for i in range(len(rows)) if split[i]==name]
        counts[name]={'n':len(ids),'positive':sum(rows[i]['target']==1 for i in ids)}
    return {'counts':counts,'cross_split_near_pairs':sum(split[a]!=split[b] for a,b in pairs),
            'cross_split_exact_pairs':sum(split[a]!=split[b] for a,b in exact_pairs)}

def group_split(groups,seed):
    unique=list(dict.fromkeys(groups))
    if len(unique)<3: raise ValueError('Se necesitan al menos tres grupos distintos')
    random.Random(seed).shuffle(unique)
    n=len(unique); ntrain=max(1,min(n-2,round(.8*n))); nvalid=max(1,min(n-ntrain-1,round(.1*n)))
    assignments={g:('train' if i<ntrain else 'valid' if i<ntrain+nvalid else 'test') for i,g in enumerate(unique)}
    return [assignments[g] for g in groups]

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--root',type=Path,required=True); ap.add_argument('--output',type=Path,default=Path('audit.json')); ap.add_argument('--threshold',type=float,default=.8); ap.add_argument('--seed',type=int,default=14); ap.add_argument('--checkpoint',type=Path,default=Path('audit-checkpoint.pkl'));ap.add_argument('--checkpoint-every',type=int,default=10000);ap.add_argument('--resume',action='store_true'); args=ap.parse_args()
    if not 0<args.threshold<=1: raise ValueError('threshold debe estar entre 0 y 1')
    if args.checkpoint_every<1:raise ValueError('checkpoint-every debe ser positivo')
    rows=[]; hashes={}
    for part in ('train','valid','test'):
        path=args.root/f'primevul_{part}.jsonl'
        with path.open('rb') as stream: hashes[path.name]=hashlib.file_digest(stream,'sha256').hexdigest()
        with path.open(encoding='utf-8') as f:
            for line in f:
                row=json.loads(line); row['_official']=part; rows.append(row)
    n=len(rows); lsh=MinHashLSH(threshold=args.threshold,num_perm=128); index=[]; pairs=[]; exact={}; exact_cross=[]; conflict=0; uf=Union(n);start=0
    identity={'source_sha256':hashes,'threshold':args.threshold,'seed':args.seed,'rows':n,'num_perm':128,'python':sys.version,'datasketch':datasketch.__version__}
    if args.resume:
        # Pickle solo debe cargarse desde un checkpoint propio y de confianza.
        with args.checkpoint.open('rb') as stream:saved=pickle.load(stream)
        if saved['identity']!=identity:raise ValueError('El checkpoint no corresponde al corpus o configuración')
        start=saved['completed'];lsh=saved['lsh'];index=saved['index'];pairs=saved['pairs'];exact=saved['exact'];exact_cross=saved['exact_cross'];conflict=saved['conflict'];uf.p=saved['parents']
        if len(index)!=start or len(uf.p)!=n:raise ValueError('Checkpoint de auditoría incompleto')
    def save_checkpoint(completed):
        args.checkpoint.parent.mkdir(parents=True,exist_ok=True);tmp=args.checkpoint.with_name(args.checkpoint.name+'.tmp')
        with tmp.open('wb') as stream:pickle.dump({'identity':identity,'completed':completed,'lsh':lsh,'index':index,'pairs':pairs,'exact':exact,'exact_cross':exact_cross,'conflict':conflict,'parents':uf.p},stream,protocol=pickle.HIGHEST_PROTOCOL)
        tmp.replace(args.checkpoint)
    for i in range(start,n):
        row=rows[i]
        ts=tokens(row['func']); digest=hashlib.sha256(' '.join(ts).encode()).hexdigest(); prev=exact.get(digest,[])
        for j in prev:
            uf.join(i,j); conflict+=rows[j]['target']!=row['target']; exact_cross.append((j,i))
        exact.setdefault(digest,[]).append(i)
        # Empty signatures would collide automatically; compute their exact Jaccard too.
        sh=shingles(ts); sig=signature(sh)
        for key in lsh.query(sig):
            j=int(key); other=index[j]; union=sh|other
            similarity=len(sh&other)/len(union) if union else 1.0
            if similarity>=args.threshold: pairs.append((j,i)); uf.join(i,j)
        lsh.insert(str(i),sig); index.append(sh)
        if (i+1)%args.checkpoint_every==0 or i+1==n:
            save_checkpoint(i+1);print('auditadas',i+1,'de',n,flush=True)
    official=[r['_official'] for r in rows]
    ids=list(range(n)); random.Random(args.seed).shuffle(ids); random_split=['test']*n
    for rank,i in enumerate(ids): random_split[i]='train' if rank<int(.8*n) else ('valid' if rank<int(.9*n) else 'test')
    groups=[uf.find(i) for i in range(n)]; dedup=group_split(groups,args.seed)
    projects=[r.get('project') or '__missing__' for r in rows]
    byproject=group_split(projects,args.seed)
    commits=[(projects[i],r.get('commit_id') or '__missing__') for i,r in enumerate(rows)]
    bycommit=group_split(commits,args.seed)
    splits={'random':random_split,'grouped_near':dedup,'official_temporal':official,'project':byproject,'commit':bycommit}
    report={'source_sha256':hashes,'seed':args.seed,'threshold':args.threshold,'num_perm':128,'normalization':'C-like token regex, retaining identifiers and literals','exact_pairs':len(exact_cross),'exact_label_conflicts':conflict,'verified_near_pairs':len(pairs),'limitations':['LSH can miss near duplicates','PrimeVul is already deduplicated','official temporal split supplied by authors; individual dates are absent','group splits target proportions of groups, not functions'], 'partitions':{k:metrics(rows,v,pairs,exact_cross) for k,v in splits.items()}}
    args.output.write_text(json.dumps(report,indent=2),encoding='utf-8')
    args.output.with_suffix('.splits.json').write_text(json.dumps({'source_sha256':hashes,'splits':splits}),encoding='utf-8')
    print(json.dumps(report,indent=2),flush=True)
if __name__=='__main__': main()
