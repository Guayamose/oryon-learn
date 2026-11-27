"""Agrupa el experimento de nombres y descripciones del banco sintético."""
import json
from collections import defaultdict
from statistics import mean
import sys

def analyze(rows,expected=32):
    groups=defaultdict(list)
    for r in rows:groups[(r['size'],r['opaque'],r['ambiguous'],r['similar'])].append(r)
    configurations=[(size,opaque,ambiguous,similar) for size in (8,60)
        for opaque in (False,True) for ambiguous in (False,True)
        for similar in ((False,) if size==8 else (False,True))]
    if set(groups)!=set(configurations):raise ValueError('incomplete configurations')
    output=[]
    for condition in configurations:
        data=groups[condition]
        if len(data)!=expected or {x['id'] for x in data}!=set(range(expected)):
            raise ValueError('incomplete task set')
        output.append({'size':condition[0],'opaque':condition[1],'ambiguous':condition[2],
            'similar':condition[3],'n':expected,
            'valid':mean(int(r['initial']['valid']) for r in data),
            'correct_name':mean(int(r['initial']['correct_name']) for r in data),
            'exact':mean(int(r['initial']['exact']) for r in data)})
    return {'conditions':output,'limitation':'repeated synthetic templates; opaque names with generic descriptions may be indistinguishable'}

if __name__=='__main__':
    with open(sys.argv[1],encoding='utf8') as f:lines=[json.loads(line) for line in f]
    metadata=lines[0]['metadata']
    result=analyze(lines[1:],expected=metadata['n']);result['metadata']=metadata
    print(json.dumps(result,ensure_ascii=False,indent=2))
