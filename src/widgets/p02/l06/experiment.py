"""Proposición 99 con placebos, comparadores y fuentes fijadas."""
import argparse,json,platform,warnings
from pathlib import Path
import numpy as np
import pandas as pd
import cvxpy
import diff_diff
from diff_diff import SyntheticControl,SyntheticDiD
from synth import STATES,REVISION,SHA256,load_data,fit_sc,fit_sdid

def run(path):
    years,Y=load_data(path);cal=fit_sc(Y,38)
    # La regla simétrica incluye California como donante de cada placebo;
    # una sensibilidad alternativa la excluye para evitar contaminación.
    placebos=[fit_sc(Y,i) for i in range(38)]
    excluded_ca=[fit_sc(Y,i,excluded=[38]) for i in range(38)]
    ranks=sorted([{'state':STATES[x['target']],'ratio':float(x['ratio']),
                   'pre_rmspe':x['pre_rmspe'],'mean_post_gap':x['mean_post_gap']} for x in placebos],
                 key=lambda x:-x['ratio'])
    rank=1+sum(x['ratio']>=cal['ratio'] for x in placebos)
    rank_excluded=1+sum(x['ratio']>=cal['ratio'] for x in excluded_ca)
    fake=fit_sc(Y[:,:19],38,pre=10)
    sd=fit_sdid(Y,38)
    long=pd.DataFrame([(STATES[i],int(t),float(Y[i,j]),int(i==38 and t>=1989),int(i==38))
                       for i in range(39) for j,t in enumerate(years)],columns=['state','year','y','treated','group'])
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter('always')
        sc_ref=SyntheticControl(v_method='custom',custom_v=np.ones(19),standardize='none',
                   inner_max_iter=100000,inner_min_decrease=1e-9).fit(long,'y','treated','state','year',
                   treated_unit='California',pre_period_outcomes='all')
        sd_ref=SyntheticDiD(variance_method='placebo',n_bootstrap=10,seed=601).fit(long,'y','group','state','year',
                    post_periods=list(range(1989,2001)))
    assert abs(sd['estimate']-sd_ref.att)<.05
    assert abs(cal['pre_rmspe']-sc_ref.pre_rmspe)<.03
    keep=lambda x:{k:float(x[k]) for k in ('pre_rmspe','post_rmspe','ratio','mean_post_gap')}
    return {'source':{'revision':REVISION,'sha256':SHA256},'years':years.tolist(),
            'states':STATES,'outcomes':Y.tolist(),'california':{**keep(cal),'weights':cal['weights'].tolist(),
            'donors':cal['donors'],'synthetic':cal['synthetic'].tolist(),'gap':cal['gap'].tolist(),
            'rank':int(rank),'n_placebos_including_ca':39,'permutation_rank_fraction':rank/39},
            'placebos':ranks,'rank_excluding_california_from_placebo_donors':int(rank_excluded),
            'time_placebo_1980_1988':keep(fake),
            'sdid':{'estimate':sd['estimate'],'omega':sd['omega'].tolist(),'lambda':sd['lambda'].tolist(),
                    'donors':sd['donors'],'zeta_omega':sd['zeta_omega'],'zeta_lambda':sd['zeta_lambda'],
                    'omega_intercept':sd['omega_intercept'],'lambda_intercept':sd['lambda_intercept']},
            'reference':{'sc_att':float(sc_ref.att),'sc_pre_rmspe':float(sc_ref.pre_rmspe),
                         'sdid_att':float(sd_ref.att),'warnings':[str(x.message) for x in caught]},
            'versions':{'python':platform.python_version(),'numpy':np.__version__,'pandas':pd.__version__,
                        'cvxpy':cvxpy.__version__,'diff_diff':diff_diff.__version__}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--data',default='data/california_prop99.txt');p.add_argument('--out',default='results.json')
    args=p.parse_args();result=run(args.data)
    with Path(args.out).open('x',encoding='utf8') as f:json.dump(result,f,indent=2)
    print('California:',{k:v for k,v in result['california'].items() if k not in ('weights','donors','synthetic','gap')})
    print('Placebos mayores:',result['placebos'][:2]);print('Placebo temporal:',result['time_placebo_1980_1988'])
    print('SDID:',result['sdid']['estimate'],'referencia:',result['reference'])
