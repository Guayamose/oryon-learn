"""Caso Card y cobertura de instrumentos débiles; semillas y valores guardados."""
import argparse,json,platform
from pathlib import Path
import numpy as np
import pandas as pd
import scipy
import linearmodels
from scipy.stats import t as student_t
from linearmodels.datasets import card
from linearmodels.iv import IV2SLS
from iv import iv2sls,ar_set

def first_stage_f(d,z,X):
    zr=z-X@np.linalg.lstsq(X,z,rcond=None)[0]
    dr=d-X@np.linalg.lstsq(X,d,rcond=None)[0]
    coef=zr@dr/(zr@zr);err=dr-coef*zr
    df=len(d)-X.shape[1]-1
    return float(coef*coef*(zr@zr)/((err@err)/df)),float(coef)

def card_case():
    frame=card.load();frame['age2']=frame.age**2
    controls=['age','age2','black','smsa66']+[f'reg66{i}' for i in range(1,9)]
    data=frame[['lwage','educ','nearc4']+controls].dropna()
    y=data.lwage.to_numpy(float);d=data.educ.to_numpy(float);z=data.nearc4.to_numpy(float)
    X=np.column_stack((np.ones(len(data)),data[controls].to_numpy(float)))
    beta,se=iv2sls(y,d,z,X);first_f,first_coef=first_stage_f(d,z,X)
    ref=IV2SLS(y,X,d,z).fit(cov_type='robust',debiased=False)
    assert np.allclose(beta,ref.params.to_numpy()) and np.allclose(se,ref.std_errors.to_numpy())
    ols=np.linalg.lstsq(np.column_stack((X,d)),y,rcond=None)[0][-1]
    sets=[[None if not np.isfinite(a) else float(a),None if not np.isfinite(b) else float(b)] for a,b in ar_set(y,d,z,X)]
    return {'n':len(data),'controls':controls,'ols':float(ols),'iv':float(beta[-1]),'se_hc0':float(se[-1]),
            'wald_95':[float(beta[-1]-1.96*se[-1]),float(beta[-1]+1.96*se[-1])],
            'ar_homoskedastic_95':sets,'first_stage_f_classical':first_f,'first_stage_nearc4_coefficient':first_coef}

def simulation(n=300,reps=2000,seed=401):
    rng=np.random.default_rng(seed)
    z=rng.normal(size=(reps,n));v=rng.normal(size=(reps,n));eps=rng.normal(size=(reps,n))
    z-=z.mean(axis=1,keepdims=True);zz=np.sum(z*z,axis=1)
    rows=[];crit=student_t.ppf(.975,n-2)
    for rho in [0.,.5,.9]:
        u=rho*v+np.sqrt(1-rho*rho)*eps
        for strength in [0.,.08,.2,.5]:
            d=strength*z+v;y=d+u
            dc=d-d.mean(axis=1,keepdims=True);yc=y-y.mean(axis=1,keepdims=True)
            zd=np.sum(z*dc,axis=1);zy=np.sum(z*yc,axis=1)
            beta=zy/zd;ols=np.sum(dc*yc,axis=1)/np.sum(dc*dc,axis=1)
            resid=yc-beta[:,None]*dc
            se=np.sqrt(np.sum((z*resid)**2,axis=1))/np.abs(zd)
            wald=np.abs(beta-1)<=1.96*se
            w=yc-dc;coef=np.sum(z*w,axis=1)/zz;err=w-coef[:,None]*z
            tstat=np.abs(coef)*np.sqrt(zz/((err*err).sum(axis=1)/(n-2)))
            ar=tstat<=crit
            first=zd/zz;firsterr=dc-first[:,None]*z
            f=first**2*zz/((firsterr**2).sum(axis=1)/(n-2))
            rows.append({'rho':rho,'strength':strength,'n':n,'reps':reps,'mean_f':float(f.mean()),
                         'median_f':float(np.median(f)),'iv_median':float(np.median(beta)),
                         'ols_median':float(np.median(ols)),'wald_coverage':float(wald.mean()),'ar_coverage':float(ar.mean()),
                         'iv':beta.tolist(),'ols':ols.tolist()})
    return rows

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',default='iv_results.json');p.add_argument('--reps',type=int,default=2000)
    args=p.parse_args();rows=simulation(reps=args.reps);case=card_case()
    result={'seed':401,'versions':{'python':platform.python_version(),'numpy':np.__version__,'scipy':scipy.__version__,
            'pandas':pd.__version__,'linearmodels':linearmodels.__version__},'case':case,'simulation':rows}
    with Path(args.out).open('x',encoding='utf8') as f:json.dump(result,f,indent=2)
    print('Card:',case)
    for row in rows:print({k:v for k,v in row.items() if k not in ('iv','ols')})
