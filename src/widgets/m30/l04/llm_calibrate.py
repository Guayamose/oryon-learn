import json,os,re,collections,numpy as np
from scipy.stats import beta
from pathlib import Path
rows=json.loads(Path(os.environ.get('ORYON_OUT','llm_outputs.json')).read_text(encoding='utf8'))
def norm(s):
    s=s.lower(); s=re.sub(r'[^\w\s]',' ',s); s=re.sub(r'\b(a|an|the)\b',' ',s)
    return ' '.join(s.split())

def first_claim(s):
    # Aproximación mecánica: una oración no tiene por qué ser atómica.
    parts=[p.strip() for p in re.split(r'(?<=[.!?])\s+',s.strip()) if p.strip()]
    return parts[0] if parts else ''

for row in rows:
    claims=[first_claim(s) for s in row['candidates']]
    keys=[norm(s) for s in claims]; counts=collections.Counter(keys)
    key=max(counts,key=lambda k:(counts[k],-keys.index(k))); i=keys.index(key)
    row['claim']=claims[i]; row['agreement']=counts[key]/len(keys)
    row['correct_exact']=bool(key and key in {norm(x) for x in row['references']})
    row['fraction_words_kept']=len(claims[i].split())/max(1,len(row['candidates'][i].split()))
assert len(rows)>=300, 'Genera al menos 300 preguntas para este reparto.'
cal,test=rows[:200],rows[200:300]; levels=[.25,.5,.75,1.]; delta=.05; valid=[]
for threshold in levels:
    accepted=[x for x in cal if x['agreement']>=threshold]; m=len(accepted); errors=sum(not x['correct_exact'] for x in accepted)
    upper=1. if m==0 or errors==m else beta.ppf(1-delta/len(levels),errors+1,m-errors)
    print('umbral',threshold,'aceptadas',m,'errores',errors,'cota simultánea',round(upper,4))
    if m and upper<=.1: valid.append(threshold)
print('exactitud global test',np.mean([x['correct_exact'] for x in test]))
if not valid:
    print('retención test',0.)
    print('Ningún umbral certificado: se abstiene siempre; no hay precisión condicional observable.')
else:
    threshold=min(valid); chosen=[x for x in test if x['agreement']>=threshold]
    print('umbral elegido',threshold,'retención test',len(chosen)/len(test),'exactitud test',sum(x['correct_exact'] for x in chosen)/len(chosen) if chosen else float('nan'))
    print('fracción media de palabras retenidas en respuestas aceptadas',np.mean([x['fraction_words_kept'] for x in chosen]) if chosen else float('nan'))
