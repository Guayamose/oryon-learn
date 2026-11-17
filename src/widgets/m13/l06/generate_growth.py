from itertools import permutations
from pathlib import Path
import json, math

rows=[]
for n in range(1,8):
    intervals=[sum(1<<i for i in range(a,b+1)) for a in range(n) for b in range(a,n)]
    best=0
    for perm in permutations(range(n)):
        yintervals=[sum(1<<i for i,y in enumerate(perm) if a<=y<=b) for a in range(n) for b in range(a,n)]
        best=max(best,len({0}|{x&y for x in intervals for y in yintervals}))
    rows.append({'n':n,'intervals':1+n*(n+1)//2,'halfplanes':n*n-n+2,'rect_generic_max':best,'sauer2':sum(math.comb(n,i) for i in range(min(2,n)+1)),'sauer3':sum(math.comb(n,i) for i in range(min(3,n)+1)),'sauer4':sum(math.comb(n,i) for i in range(min(4,n)+1)),'all':2**n,'permutations':math.factorial(n)})
Path('src/widgets/m13/l06/growth.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(rows)
