"""Sensibilidad y descubrimiento: evidencia real y simulación con verdad conocida."""
import argparse,json,platform
from importlib.metadata import version
from pathlib import Path
import numpy as np
import pandas as pd
import sensemakr
from threadpoolctl import threadpool_limits
from linearmodels.datasets import card
from nsw_data import load_data
from sensitivity import ols_summary,robustness_value,evalue
from discovery import simulate,pc,notears,shd_mixed
from graph_eval import cpdag_of_dag,compare_pc
from refutations import run_refuters,COVARIATES

def nsw_and_card(project):
    _,nsw=load_data(str(Path(project)/'data'))
    nsw_result=ols_summary(nsw,'re78','treat',COVARIATES,'re75')
    d=card.load();d['age2']=d.age**2
    cov=['age','age2','black','smsa66']+[f'reg66{i}' for i in range(1,9)]
    d=d[['lwage','educ']+cov].dropna()
    card_result=ols_summary(d,'lwage','educ',cov,'age')
    for row in [nsw_result,card_result]:
        ref=sensemakr.robustness_value(t_statistic=float(row['t']),dof=int(row['df']),q=1,alpha=1.0)
        assert np.isclose(row['rv_point_null'],float(ref.iloc[0]),atol=1e-10)
    return nsw,{'NSW_PSID_OLS':nsw_result,'Card_OLS':card_result}

def real_pc(nsw):
    columns=['age','education','re74','re75','re78']
    X=nsw[columns].to_numpy(float);X=(X-X.mean(axis=0))/X.std(axis=0)
    A,_,_=pc(X,alpha=.05)
    edges=[{'from':columns[i],'to':columns[j],'directed':bool(A[j,i]==0)}
           for i in range(len(columns)) for j in range(len(columns))
           if A[i,j] and (A[j,i]==0 or i<j)]
    W,diagnostics=notears(X)
    notears_edges=[{'from':columns[i],'to':columns[j],'weight':float(W[i,j])}
                   for i,j in zip(*np.where(W!=0))]
    return {'columns':columns,'edges':edges,'notears_edges':notears_edges,
            'notears_diagnostics':diagnostics,'n':len(X),
            'truth':'desconocida; variables no gaussianas y mezcla de grupos'}

def benchmark(repetitions=3):
    rows=[]
    for d in (10,20):
        for n in (200,1000):
            for noise in (.5,1.):
                for rep in range(repetitions):
                    seed=801+rep;X,W=simulate(seed,d,n,noise);truth=cpdag_of_dag(W)
                    result=compare_pc(X,truth);estimate,diag=notears(X)
                    score=shd_mixed(cpdag_of_dag(estimate),truth)
                    rows.append({'d':d,'n':n,'noise':noise,'seed':seed,'true_edges':int(np.count_nonzero(W)),
                        'pc_shd':result['cpdag_shd'],'pc_reference_shd':result['reference_cpdag_shd'],
                        'pc_skeleton_disagreements':result['skeleton_disagreements'],
                        'pc_reference_conflicts':result['reference_conflicts'],'notears_shd':score,**diag})
    return rows

def stepper_data():
    d=4;W=np.zeros((d,d));W[0,2]=.9;W[1,2]=.8;W[2,3]=.9;W[0,3]=.25
    truth=cpdag_of_dag(W);out=[]
    for n in (100,300,1000):
        rng=np.random.default_rng(950);X=np.zeros((n,d))
        for j in range(d):X[:,j]=X@W[:,j]+rng.normal(size=n)
        X=(X-X.mean(axis=0))/X.std(axis=0)
        for alpha in (.01,.05,.1):
            trace=[];A,_,_=pc(X,alpha,trace=trace)
            out.append({'n':n,'alpha':alpha,'trace':trace,'oriented':A.tolist(),
                        'truth':truth.tolist(),'shd':shd_mixed(A,truth)})
    return out

def run(project,repetitions=3):
    with threadpool_limits(limits=1):
        data,sensitivity=nsw_and_card(project)
        refutations=run_refuters(project)
        simulations=benchmark(repetitions)
        return {'sensitivity':sensitivity,'refutations':refutations,'evalue_1_8':evalue(1.8),
                'real_pc':real_pc(data),'simulations':simulations,'stepper':stepper_data(),
                'settings':{'repetitions':repetitions,'pc_alpha':.05,'notears_l1':.05,'threshold':.3},
                'versions':{'python':platform.python_version(),'numpy':np.__version__,'pandas':pd.__version__,
                            'pysensemakr':version('pysensemakr'),'causal_learn':version('causal-learn'),'dowhy':version('dowhy')}}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--project',default='causal_project');parser.add_argument('--out',default='results.json');parser.add_argument('--repetitions',type=int,default=3)
    args=parser.parse_args();result=run(args.project,args.repetitions)
    with Path(args.out).open('x',encoding='utf8') as f:json.dump(result,f,indent=2)
    print('Sensibilidad:',result['sensitivity']);print('Refutaciones:',result['refutations'])
    print('PC real:',result['real_pc']);print('Simulaciones:',result['simulations'])
