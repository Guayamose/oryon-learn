"""Cobertura Monte Carlo fija: 500 muestras, efecto verdadero uno."""
import argparse, json, platform
from pathlib import Path
import numpy as np
import sklearn
import lightgbm
from lightgbm import LGBMRegressor
from dml import dml_plr


def generate(seed,n,complexity):
    rng=np.random.default_rng(seed);x=rng.normal(size=(n,5))
    m=.5*x[:,0]+.3*x[:,1]
    g=.6*x[:,0]-.3*x[:,1]
    if complexity=='nonlinear':m=m+.3*np.sin(x[:,2]);g=g+.3*np.cos(x[:,2])
    t=m+rng.normal(size=n)
    y=t+g+rng.normal(size=n)
    return y,t,x


def run(n=600,reps=500,complexity='linear',seed=201):
    learner=LGBMRegressor(n_estimators=60,max_depth=3,num_leaves=8,learning_rate=.08,verbosity=-1,n_jobs=1,random_state=201)
    outputs={'dml':[],'naive':[]}
    for rep in range(reps):
        y,t,x=generate(seed+rep,n,complexity)
        for name,orth in [('dml',True),('naive',False)]:
            theta,se=dml_plr(y,t,x,learner,k=2,seed=seed,cross_fit=True,orthogonal=orth)
            outputs[name].append([theta,se,abs(theta-1)<=1.96*se])
        if (rep+1)%50==0:print('muestras',rep+1,flush=True)
    result={'seed':seed,'n':n,'reps':reps,'complexity':complexity,'truth':1.,
            'settings':{'folds':2,'n_estimators':60,'max_depth':3,'num_leaves':8,'learning_rate':.08},
            'versions':{'python':platform.python_version(),'numpy':np.__version__,'sklearn':sklearn.__version__,'lightgbm':lightgbm.__version__},'methods':{}}
    for name,rows in outputs.items():
        a=np.array(rows,float)
        result['methods'][name]={'coverage':float(a[:,2].mean()),'mean':float(a[:,0].mean()),
                                 'mc_se':float(np.sqrt(a[:,2].mean()*(1-a[:,2].mean())/reps)),
                                 'intervals':[[float(v) for v in row[:2]] for row in rows]}
    return result


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',default='coverage_results.json');p.add_argument('--reps',type=int,default=500)
    p.add_argument('--n',type=int,default=600);p.add_argument('--complexity',choices=['linear','nonlinear'],default='linear')
    args=p.parse_args();result=run(args.n,args.reps,args.complexity)
    with Path(args.out).open('x',encoding='utf8') as f:json.dump(result,f,indent=2)
    for name,value in result['methods'].items():print(name,'cobertura',value['coverage'],'media',value['mean'],'error Monte Carlo',value['mc_se'])
