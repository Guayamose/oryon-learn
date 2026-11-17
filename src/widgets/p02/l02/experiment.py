"""Reproducir comparación NSW/PSID/CPS, reestimando modelos en cada bootstrap."""
import argparse
import hashlib
import json
import platform
import urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
import sklearn
from threadpoolctl import threadpool_limits
from nsw_data import load_data, COLUMNS
from estimators import att_scores, fit_nuisance, COVARIATES, METHODS, kish

CPS_URL='https://users.nber.org/~rdehejia/data/cps_controls.txt'
CPS_HASH='dce640066f8bcdf447864b158b2cb0390bd3f8d6cbe3a27576a06926477d51f8'


def load_cps(data_dir, treated):
    path=Path(data_dir)/'cps_controls.txt'
    if not path.exists():
        with urllib.request.urlopen(CPS_URL,timeout=60) as response: content=response.read()
        if hashlib.sha256(content).hexdigest()!=CPS_HASH: raise ValueError('Hash CPS inesperado')
        path.write_bytes(content)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=CPS_HASH: raise ValueError('CPS local modificado')
    controls=pd.read_csv(path,sep=r'\s+',header=None,names=COLUMNS)
    if len(controls)!=15992 or not controls.treat.eq(0).all(): raise ValueError('CPS inesperado')
    return pd.concat([treated,controls],ignore_index=True)


def bootstrap(frame, reps, seed):
    rng=np.random.default_rng(seed)
    treated=np.flatnonzero(frame.treat.to_numpy()==1)
    controls=np.flatnonzero(frame.treat.to_numpy()==0)
    results={key:[] for key in METHODS}; failures=0
    for _ in range(reps):
        indices=np.r_[rng.choice(treated,len(treated),replace=True),rng.choice(controls,len(controls),replace=True)]
        try:
            values,_=att_scores(frame.iloc[indices])
            for key in METHODS: results[key].append(float(values[key]))
        except (ValueError,np.linalg.LinAlgError):
            failures+=1
    return {key:[float(x) for x in np.quantile(values,[.025,.975])] if values else None for key,values in results.items()},failures


def benchmark(frame,reps,seed):
    a=frame.loc[frame.treat==1,'re78'].to_numpy();b=frame.loc[frame.treat==0,'re78'].to_numpy()
    rng=np.random.default_rng(seed)
    samples=[rng.choice(a,len(a),replace=True).mean()-rng.choice(b,len(b),replace=True).mean() for _ in range(reps)]
    return {'estimate':float(a.mean()-b.mean()),'interval':[float(x) for x in np.quantile(samples,[.025,.975])]}


def diagnostics(frame, threshold):
    t,y,x,e,raw=fit_nuisance(frame)
    kept=(e>=threshold)&(e<=1-threshold);tr=(t==1)&kept;co=(t==0)&kept
    if tr.sum()==0 or co.sum()==0:return None
    weights=e[co]/(1-e[co]);values=frame[COVARIATES].to_numpy(float)
    diffs=[]
    for j in range(values.shape[1]):
        a,b=values[tr,j],values[co,j]
        pooled=np.sqrt((np.var(a,ddof=1)+np.var(b,ddof=1))/2)
        if pooled>0:diffs.append(abs((a.mean()-np.average(b,weights=weights))/pooled))
    estimate,_=att_scores(frame,trim=(threshold,1-threshold))
    return dict(threshold=threshold,treated=int(tr.sum()),controls=int(co.sum()),
                ess=float(kish(weights)),mean_abs_smd=float(np.mean(diffs)),aipw=float(estimate['aipw_trim']))


def balance(frame):
    t,_,_,e,_=fit_nuisance(frame)
    a=frame.loc[t==1,COVARIATES].to_numpy(float)
    b=frame.loc[t==0,COVARIATES].to_numpy(float)
    w=e[t==0]/(1-e[t==0])
    scale=np.sqrt((a.var(axis=0,ddof=1)+b.var(axis=0,ddof=1))/2)
    before=np.divide(a.mean(axis=0)-b.mean(axis=0),scale,out=np.zeros_like(scale),where=scale>0)
    after=np.divide(a.mean(axis=0)-np.average(b,axis=0,weights=w),scale,out=np.zeros_like(scale),where=scale>0)
    return {key:{'before':float(x),'weighted':float(y)} for key,x,y in zip(COVARIATES,before,after)}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--project',default='causal_project')
    parser.add_argument('--plan',required=True)
    parser.add_argument('--out',default='causal_results.json')
    parser.add_argument('--bootstrap',type=int,default=200)
    args=parser.parse_args()
    if args.bootstrap<2:raise ValueError('Se requieren al menos dos réplicas')
    plan=Path(args.plan).read_bytes()
    if 'ATT' not in json.loads(plan)['estimand']:raise ValueError('El plan no define ATT')
    project=Path(args.project);data_dir=project/'data'
    with threadpool_limits(limits=1):
        exp,psid=load_data(data_dir)
        treated=exp[exp.treat==1]
        cps=load_cps(data_dir,treated)
        result={'plan_sha256':hashlib.sha256(plan).hexdigest(),'bootstrap':args.bootstrap,'seed':201,
                'versions':{'python':platform.python_version(),'numpy':np.__version__,
                            'pandas':pd.__version__,'scikit_learn':sklearn.__version__},
                'settings':{'propensity':'logística escalada, C=1e6','numerical_clip':[1e-6,1-1e-6],
                            'trim':[.05,.95],'covariates':COVARIATES},
                'benchmark':benchmark(exp,args.bootstrap,201),'datasets':{}}
        for name,frame in [('PSID',psid),('CPS',cps)]:
            values,detail=att_scores(frame)
            intervals,failures=bootstrap(frame,args.bootstrap,201)
            result['datasets'][name]={'n':len(frame),'estimates':{k:float(v) for k,v in values.items()},
                                     'diagnostics':detail,'balance':balance(frame),'intervals':intervals,'failed_replicates':failures}
            print(name,result['datasets'][name],flush=True)
        t,y,x,e,raw=fit_nuisance(psid)
        result['psid_propensity']={'treated':e[t==1].tolist(),'controls':e[t==0].tolist()}
        result['trim_curve']=[diagnostics(psid,threshold) for threshold in (0.,.05,.1,.15,.2)]
    target=Path(args.out)
    with target.open('x',encoding='utf8') as file:json.dump(result,file,indent=2)
    print('Benchmark:',result['benchmark'],'guardado:',target,flush=True)


if __name__=='__main__':main()
