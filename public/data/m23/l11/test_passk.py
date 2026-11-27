"""Pruebas sintéticas del estimador; no son resultados de modelo."""
import math
from compare_passk import passk,curve

assert abs(passk(256,3,64)-0.5797823066)<1e-10
assert passk(256,0,256)==0 and passk(256,256,1)==1
rows=[]
for i in range(6):
    c=i%4
    rows.append({'samples':[{'correct':int(j<c)} for j in range(256)]})
result=curve(rows,rows,list(range(6)),0,[1,64,256])
for item in result['curve']:
    assert item['base']==item['trained'] and item['difference_ci']==[0.,0.]
assert result['crossing_interval'] is None
print('pass@k y bootstrap pareado: pruebas sintéticas correctas')
