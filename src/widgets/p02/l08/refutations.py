"""Refutadores DoWhy sobre la regresión observacional NSW/PSID."""
import numpy as np
from dowhy import CausalModel
from nsw_data import load_data

COVARIATES=['age','education','black','hispanic','married','nodegree','re74','re75']

def run_refuters(project='causal_project'):
    _,data=load_data(project+'/data')
    model=CausalModel(data=data,treatment='treat',outcome='re78',common_causes=COVARIATES)
    estimand=model.identify_effect()
    estimate=model.estimate_effect(estimand,method_name='backdoor.linear_regression')
    out={}
    for name,kw in [('placebo_treatment_refuter',{'placebo_type':'permute'}),
                    ('random_common_cause',{}),('data_subset_refuter',{'subset_fraction':.8})]:
        ref=model.refute_estimate(estimand,estimate,method_name=name,num_simulations=20,random_seed=801,n_jobs=1,**kw)
        out[name]={'new_effect':float(ref.new_effect),'original_effect':float(ref.estimated_effect),
                   'p_value':float(ref.refutation_result['p_value']) if ref.refutation_result else None}
    return out

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--project',default='causal_project')
    print(run_refuters(parser.parse_args().project))
