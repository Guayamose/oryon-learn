"""Senado: RD, selectores, falsos umbrales y diagnósticos."""
import argparse,hashlib,json,platform,urllib.request
from importlib.metadata import version
from pathlib import Path
import numpy as np
import pandas as pd
import scipy
from scipy.stats import norm
import rdrobust as rdpackage
import rddensity as densitypackage
from rdrobust import rdrobust
from rddensity import rddensity
from rd import local_linear_rd,bandwidth_cv,bandwidth_mse_grid

REVISION='a9e62bf776d42c8284aabf16916860cd1fe867df'
URL=f'https://raw.githubusercontent.com/rdpackages/rdrobust/{REVISION}/Python/rdrobust_senate.csv'
SHA256='def1fc6b8ae5af273f2140aa449c81b3ecfe1d0f325aa80ceccb0d9638a2ad44'

def load_data(path):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    if not path.exists():
        with urllib.request.urlopen(URL,timeout=90) as r:data=r.read()
        if hashlib.sha256(data).hexdigest()!=SHA256:raise ValueError('Hash inesperado')
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=SHA256:raise ValueError('Archivo modificado')
    data=pd.read_csv(path).dropna(subset=['vote','margin']).copy()
    if len(data)!=1297:raise ValueError('Tamaño inesperado')
    return data

def run(path):
    d=load_data(path);x=d.margin.to_numpy(float);y=d.vote.to_numpy(float)
    ref=rdrobust(y,x,vce='hc0');h=float(ref.bws.loc['h','left']);b=float(ref.bws.loc['b','left'])
    own=local_linear_rd(x,y,h=h,b=b)
    assert np.allclose([own['estimate'],own['bias_corrected'],own['se_robust'],*own['ci_robust']],
        [ref.coef.loc['Conventional','Coeff'],ref.coef.loc['Robust','Coeff'],ref.se.loc['Robust','Std. Err.'],
         ref.ci.loc['Robust','CI Lower'],ref.ci.loc['Robust','CI Upper']],atol=1e-8)
    cv,scores=bandwidth_cv(x,y,[10,15,20,25,30],validation_radius=10.)
    mse,mse_scores=bandwidth_mse_grid(x,y,[10,15,20,25,30],pilot=30.)
    density=rddensity(x)
    cluster=rdrobust(y,x,h=h,b=b,cluster=d.state.to_numpy(),vce='cr1')
    controls={}
    for name,arr in [('class3',(d['class']==3).to_numpy(float)),('year',d.year.to_numpy(float))]:
        r=rdrobust(arr,x,h=h,b=b,vce='hc0')
        controls[name]={'estimate':float(r.coef.loc['Robust','Coeff']),
                        'p':float(r.pv.loc['Robust','P>|z|'])}
    placebos=[]
    for cutoff in (-15.,15.):
        mask=x<0 if cutoff<0 else x>0
        r=rdrobust(y[mask],x[mask],c=cutoff,h=8,b=8,vce='hc0')
        placebos.append({'cutoff':cutoff,'estimate':float(r.coef.loc['Robust','Coeff']),
                         'p':float(r.pv.loc['Robust','P>|z|']),
                         'ci':[float(r.ci.loc['Robust','CI Lower']),float(r.ci.loc['Robust','CI Upper'])]})
    return {'source':{'revision':REVISION,'sha256':SHA256},'n':len(d),'h_cct':h,'b_cct':b,
            'cv':{'candidates':[10,15,20,25,30],'validation_radius':10.,'choice':cv,'scores':scores},
            'mse_grid':{'candidates':[10,15,20,25,30],'pilot':30.,'choice':mse,'scores':mse_scores},
            'own':own,'reference_p':float(ref.pv.loc['Robust','P>|z|']),
            'cluster_cr1':{'se':float(cluster.se.loc['Robust','Std. Err.']),
                           'ci':[float(cluster.ci.loc['Robust','CI Lower']),float(cluster.ci.loc['Robust','CI Upper'])]},
            'density':{'stat':float(density.test['t_jk']),'p':float(density.test['p_jk'])},
            'controls':controls,'placebos':placebos,'x':x.tolist(),'y':y.tolist(),
            'versions':{'python':platform.python_version(),'numpy':np.__version__,'pandas':pd.__version__,
                        'scipy':scipy.__version__,'rdrobust':version('rdrobust'),'rddensity':version('rddensity')}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--data',default='data/rdrobust_senate.csv');p.add_argument('--out',default='rd_results.json')
    args=p.parse_args();result=run(args.data)
    with Path(args.out).open('x',encoding='utf8') as f:json.dump(result,f,indent=2)
    print({k:v for k,v in result.items() if k not in ('x','y')})
