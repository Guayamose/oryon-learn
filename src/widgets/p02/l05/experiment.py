"""Comparación TWFE, cohortes, Bacon y sensibilidad en un panel simulado."""
import argparse,json,platform
from pathlib import Path
import numpy as np
import pandas as pd
import scipy
import differences
import diff_diff
from differences import ATTgt
from diff_diff import BaconDecomposition,CallawaySantAnna,HonestDiD
from did import panel,twfe,bacon,aggregates,bootstrap,att_gt

def run(seed=501,reps=199,slope=4.):
    frame=panel(seed=seed,slope=slope);coefficient,se,weights=twfe(frame);decomp=bacon(frame)
    assert abs(sum(r['weight']*r['estimate'] for r in decomp)-coefficient)<1e-10
    assert all(r['weight']>=0 for r in decomp)
    truth=float(frame.loc[frame.treated==1,'effect'].mean())
    own=bootstrap(frame,reps=reps,seed=seed)
    source=frame.copy();source['cohort']=source.cohort.replace(0,np.nan)
    fit=ATTgt(data=source.set_index(['id','time']),cohort_column='cohort',base_period='universal')
    reference=fit.fit(formula='y',est_method='reg',control_group='not_yet_treated',progress_bar=False).to_pandas()
    diffs=[]
    for cell in own['cells']:
        actual=float(reference.loc[(cell['cohort'],cell['cohort']-1,cell['time']),('ATTgtElements','','ATT')])
        diffs.append(abs(actual-cell['att']))
    assert max(diffs)<1e-8
    check=BaconDecomposition().fit(frame,'y','id','time','cohort')
    assert abs(check.twfe_estimate-coefficient)<1e-8
    sample=frame[frame.cohort.isin([0,6])].copy()
    cs=CallawaySantAnna(control_group='never_treated',estimation_method='reg',base_period='universal',n_bootstrap=0)
    fitted=cs.fit(sample,outcome='y',unit='id',time='time',first_treat='cohort',aggregate='event_study')
    sensitivity=[]
    for M in (0.,.1,.25):
        result=HonestDiD(method='smoothness',M=M,l_vec=np.array([1.,0.])).fit(fitted)
        sensitivity.append({'M':M,'ci':[float(result.ci_lb),float(result.ci_ub)],'method':result.ci_method})
    return {'seed':seed,'slope':slope,'n_units':int(frame.id.nunique()),'periods':8,'truth_treated_cells':truth,
            'twfe':{'estimate':coefficient,'cluster_se_uncorrected':se,'effect_weights':weights.to_dict('records')},
            'bacon':decomp,'cohorts':own,'differences_max_abs_error':max(diffs),
            'sensitivity':{'cohort':6,'control':'never','event':0,'restrictions':'smoothness, second differences bounded by M',
                           'intervals':sensitivity},
            'versions':{'python':platform.python_version(),'numpy':np.__version__,'pandas':pd.__version__,'scipy':scipy.__version__,
                        'differences':differences.__version__,'diff_diff':diff_diff.__version__}}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',default='did_results.json');p.add_argument('--reps',type=int,default=199);args=p.parse_args()
    result=run(reps=args.reps)
    with Path(args.out).open('x',encoding='utf8') as f:json.dump(result,f,indent=2)
    print('TWFE:',result['twfe']['estimate'],'verdad:',result['truth_treated_cells'])
    print('Cohortes:',result['cohorts']['overall'],result['cohorts']['overall_ci'])
    print('Bacon:',result['bacon']);print('HonestDiD:',result['sensitivity'])
