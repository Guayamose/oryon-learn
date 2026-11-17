"""Familia sintética: registro completo, selección y contrastes conjuntos."""
import os
from pathlib import Path
import numpy as np
from p01trials import run_trials,effective_trials,cluster_count,deflated_sharpe,pbo,reality_spa
def experiment():
    rng=np.random.default_rng(4108);t=2520;m=1000
    noise=rng.normal(0,.01,(t,m))
    root=Path(os.environ.get('P01_TRIAL_ROOT','p01_project/trials'))
    for name,signal in [('ruido',False),('senal',True)]:
        x=noise.copy()
        if signal:x[:,0]+=.01*1.5/np.sqrt(252)
        configs=[{'id':i,'generador':'normal sintético','media_plantada':float(.01*1.5/np.sqrt(252)) if signal and i==0 else 0.} for i in range(m)]
        x,manifest=run_trials(root/(name+'.npz'),configs,lambda cfg:x[:,cfg['id']],4108)
        sr=x.mean(axis=0)/x.std(axis=0,ddof=1);winner=int(np.argmax(sr))
        eff=effective_trials(x);clusters=cluster_count(x,.7)
        dsr,threshold=deflated_sharpe(x[:,winner],sr,eff)
        dsr_total,_=deflated_sharpe(x[:,winner],sr,m)
        prob,_=pbo(x,6);pr,ps=reality_spa(x,b=199,mean_block=10,seed=41080)
        print(name,'ensayos',m,'ganadora',winner,'Sharpe anual',sr[winner]*np.sqrt(252),
              'N efectivo proxy',eff,'grupos corr .7',clusters,'DSR proxy',dsr,'DSR N total',dsr_total,
              'umbral por día',threshold,'PBO',prob,'RC p',pr,'SPA p',ps)
        print('Registro',name,'SHA256',manifest['sha256'],'shape',manifest['shape'])
if __name__=='__main__':experiment()
