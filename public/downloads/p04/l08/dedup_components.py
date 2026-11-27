"""Deriva una máscara deduplicada de una auditoría propia de PrimeVul.

Lee solo las secuencias de enteros de pares y padres del checkpoint de audit.py
mediante pickletools; no ejecuta ni deserializa objetos del pickle. Los pares
LSH pueden estar incompletos. La prioridad y el tratamiento de conflictos se
fijan antes de calcular métricas: test > valid > train, menor índice por etiqueta.
"""
import argparse,collections,hashlib,json,mmap,pickletools
from pathlib import Path

p=argparse.ArgumentParser()
for flag in ('full-checkpoint','full-audit','full-splits','cohort-root','eligible','output','report'):
    p.add_argument('--'+flag,type=Path,required=True)
a=p.parse_args()
def sha(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
report=json.loads(a.full_audit.read_text(encoding='utf8'));split_all=json.loads(a.full_splits.read_text(encoding='utf8'))
assignment=json.loads((a.cohort_root/'cohort.splits.json').read_text(encoding='utf8'))
if assignment['full_splits_sha256']!=sha(a.full_splits) or assignment['full_source_sha256']!=split_all['source_sha256'] or split_all['source_sha256']!=report['source_sha256']:
    raise ValueError('Fuentes o particiones completas incompatibles')
rows=[]
for part in ('train','valid','test'):
    source=a.cohort_root/f'primevul_{part}.jsonl'
    if sha(source)!=assignment['source_sha256'][source.name]:raise ValueError(f'Fuente de cohorte alterada: {source.name}')
    with source.open(encoding='utf8') as f:rows.extend(json.loads(line) for line in f)
orig=[int(r['_original_index']) for r in rows]
if len(set(orig))!=len(orig):raise ValueError('Índices originales duplicados')
lookup={v:i for i,v in enumerate(orig)};n=len(split_all['splits']['random'])
if any(i<0 or i>=n for i in orig):raise ValueError('Índice fuera del corpus completo')
with a.full_checkpoint.open('rb') as f:
    with mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as mm:
        kp=b'\x8c\x05pairs\x94';ke=b'\x8c\x05exact\x94';kr=b'\x8c\x07parents\x94'
        pa=mm.rfind(kp);ex=mm.rfind(ke);pp=mm.rfind(kr)
        if not 0<=pa<ex<pp:raise ValueError('Checkpoint no tiene la estructura esperada')
        pair_fragment=mm[pa+len(kp):ex];parent_fragment=mm[pp+len(kr):];file_size=len(mm)
allowed={'EMPTY_LIST','MEMOIZE','MARK','APPENDS','FRAME','STOP'};pairs=[];stack=[]
for op,arg,_ in pickletools.genops(pair_fragment+b'.'):
    if op.name in ('BININT','BININT1','BININT2'):stack.append(arg)
    elif op.name=='TUPLE2':
        if len(stack)<2:raise ValueError('Pares truncados')
        x,y=stack[-2:];del stack[-2:];pairs.append((x,y))
    elif op.name not in allowed:raise ValueError(f'Operación inesperada en pares: {op.name}')
if stack or len(pairs)!=report['verified_near_pairs'] or len(set(pairs))!=len(pairs):raise ValueError('Lista de pares incompatible')
parents=[]
for op,arg,_ in pickletools.genops(parent_fragment):
    if op.name in ('BININT','BININT1','BININT2'):parents.append(arg)
    elif op.name not in allowed|{'SETITEMS'}:raise ValueError(f'Operación inesperada en padres: {op.name}')
if len(parents)!=n or any(i<0 or i>=n for i in parents):raise ValueError('Lista de padres incompatible')
def full_root(i):
    steps=0
    while parents[i]!=i:
        i=parents[i];steps+=1
        if steps>n:raise ValueError('Ciclo en componentes')
    return i
if any(not 0<=x<y<n or full_root(x)!=full_root(y) for x,y in pairs):raise ValueError('Par o componente inválido')
for name,values in split_all['splits'].items():
    if sum(values[x]!=values[y] for x,y in pairs)!=report['partitions'][name]['cross_split_near_pairs']:
        raise ValueError(f'Cruces no coinciden en {name}')
    if assignment['splits'][name]!=[values[i] for i in orig]:raise ValueError(f'Proyección distinta en {name}')
parents_cohort=list(range(len(rows)))
def find(i):
    while parents_cohort[i]!=i:parents_cohort[i]=parents_cohort[parents_cohort[i]];i=parents_cohort[i]
    return i
near=[]
for x,y in pairs:
    if x in lookup and y in lookup:
        x,y=lookup[x],lookup[y];near.append((x,y));rx,ry=find(x),find(y)
        if rx!=ry:parents_cohort[ry]=rx
groups=collections.defaultdict(list)
for i in range(len(rows)):groups[find(i)].append(i)
eligible_list=json.loads(a.eligible.read_text(encoding='utf8'))
if not isinstance(eligible_list,list) or any(type(i) is not int or not 0<=i<len(rows) for i in eligible_list) or eligible_list!=sorted(set(eligible_list)):
    raise ValueError('Índices elegibles inválidos')
eligible=set(eligible_list);split=assignment['splits']['random'];rank={'train':0,'valid':1,'test':2};selected=[];mixed=[];cross=0
for group in groups.values():
    ids=[i for i in group if i in eligible]
    if not ids:continue
    if len({split[i] for i in ids})>1:cross+=1
    if len({int(rows[i]['target']) for i in ids})>1:mixed.append(ids)
    chosen=max((split[i] for i in ids),key=rank.get)
    for label in (0,1):
        candidates=[i for i in ids if split[i]==chosen and int(rows[i]['target'])==label]
        if candidates:selected.append(min(candidates))
selected=sorted(selected);selected_set=set(selected)
if len(selected)!=len(selected_set) or any(len({split[i] for i in group if i in selected_set})>1 for group in groups.values()):
    raise ValueError('Selección duplicada o con componente cruzado')
remaining=[(x,y) for x,y in near if x in selected_set and y in selected_set]
if any(int(rows[x]['target'])==int(rows[y]['target']) or split[x]!=split[y] for x,y in remaining):raise ValueError('Par retenido incompatible')
def counts(indices):
    return {part:{'n':sum(split[i]==part for i in indices),'positive':sum(split[i]==part and int(rows[i]['target'])==1 for i in indices)} for part in ('train','valid','test')}
before=counts(eligible);after=counts(selected)
if any(not 0<r['positive']<r['n'] for r in after.values()):raise ValueError('La selección no conserva ambas clases en cada reparto')
a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(selected),encoding='utf8')
stats={'method':'componentes inducidos en la cohorte; prioridad test>valid>train; índice mínimo por etiqueta en el reparto elegido',
       'cohort_rows':len(rows),'eligible_graphs':len(eligible),'exact_pairs_full_corpus':report['exact_pairs'],'near_pairs_full_corpus':len(pairs),
       'near_pairs_both_cohort':len(near),'near_pairs_both_eligible':sum(x in eligible and y in eligible for x,y in near),
       'cohort_induced_components_multiple':sum(len(v)>1 for v in groups.values()),'eligible_components_crossing_random_splits':cross,
       'eligible_components_mixed_labels':len(mixed),'mixed_components_retaining_both_labels':sum(len({int(rows[i]['target']) for i in ids if i in selected_set})==2 for ids in mixed),
       'verified_near_pairs_retained_same_split_opposite_labels':len(remaining),'selected_detected_components_cross_split':0,
       'random_before':before,'dedup_random_after':after,'selected_count':len(selected),'selected_sha256':sha(a.output),
       'split_sha256':sha(a.cohort_root/'cohort.splits.json'),'eligible_source_sha256':sha(a.eligible),
       'pair_fragment_sha256':hashlib.sha256(pair_fragment).hexdigest(),'parent_fragment_sha256':hashlib.sha256(parent_fragment).hexdigest(),
       'full_pickle_bytes':file_size,'full_report_sha256':sha(a.full_audit),
       'limitations':['LSH puede omitir pares','componentes transitivos no implican similitud directa de todos sus miembros','se conservan etiquetas distintas solo dentro del mismo reparto']}
a.report.parent.mkdir(parents=True,exist_ok=True);a.report.write_text(json.dumps(stats,indent=2,ensure_ascii=False),encoding='utf8');print(json.dumps(stats,ensure_ascii=False))
