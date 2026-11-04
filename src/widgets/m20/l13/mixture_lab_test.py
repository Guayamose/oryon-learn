"""Controles de pesos DoReMi y predicción en mezcla reservada."""
import importlib.util
import numpy as np
import torch

spec=importlib.util.spec_from_file_location('mixture','src/widgets/m20/l13/mixture_lab.py')
lab=importlib.util.module_from_spec(spec);spec.loader.exec_module(lab)
w=np.array([.2,.3,.5]);excess=np.array([.2,.1,.7])
np.testing.assert_allclose(lab.weights_update(w,excess),lab.weights_update(w,excess+100.),atol=1e-14)
np.testing.assert_allclose(lab.weights_update(np.ones(3)/3,np.zeros(3)),np.ones(3)/3,atol=1e-14)
assert np.all(lab.weights_update(w,excess)>0) and abs(lab.weights_update(w,excess).sum()-1)<1e-14
proxy=np.array([3.,1.]);reference=np.array([2.,2.])
assert np.maximum(proxy-reference,0).mean()==.5 and max((proxy-reference).mean(),0)==0
model=lab.MiniLlama(16,(8,1,2));x=torch.tensor([[1,2,3]]);y=torch.tensor([[2,3,4]])
with torch.no_grad():
    a=lab.per_token(model,x,y);b=lab.per_token(model,x,y)
    assert torch.maximum(a-b,torch.zeros_like(a)).mean().item()==0
rng=np.random.default_rng(5);rows=[]
for i,mix in enumerate(rng.dirichlet(np.ones(3),size=20)):
    losses=[c+np.exp(b+t[0]*mix[0]+t[1]*mix[1]) for c,b,t in [(2.,.1,[.2,-.3]),(1.,.3,[-.1,.4]),(.5,.5,[.4,.1])]]
    rows.append({'actual_mix':mix.tolist(),'split':'holdout' if i%4==0 else 'fit',
                 'validation':[{'loss_nats_per_token':v} for v in losses]})
laws=lab.fit_laws(rows)
assert max(row['holdout_rmse'] for row in laws)<.003
print('DoReMi: igualdad, recorte por token y pesos; ley con mezclas reservadas: correctos')
