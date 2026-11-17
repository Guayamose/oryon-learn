"""Contrastes de bibliotecas: ATT IPW real y efectos sintéticos conocidos."""
import numpy as np
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.preprocessing import StandardScaler
from dowhy import CausalModel
from econml.dml import LinearDML
from econml.dr import DRLearner
from estimators import COVARIATES, att_scores, fit_nuisance
from nsw_data import load_data
from experiment import load_cps

experimental, frame = load_data('causal_project/data')
_, _, _, e, _ = fit_nuisance(frame)
frame = frame.copy()
frame['propensity_score'] = e
model = CausalModel(data=frame, treatment='treat', outcome='re78', common_causes=COVARIATES)
identified = model.identify_effect()
estimate = model.estimate_effect(identified, method_name='backdoor.propensity_score_weighting',
    target_units='att', method_params={'weighting_scheme':'ips_normalized_weight',
    'min_ps_score':1e-6, 'max_ps_score':1-1e-6})
own = att_scores(frame)[0]['ipw']
print('DoWhy ATT IPW:', estimate.value, 'implementación:', own)
assert np.isclose(estimate.value, own, atol=1e-7)

rng = np.random.default_rng(201)
x = rng.normal(size=(4000, 2))
p = 1/(1+np.exp(-0.6*x[:,0]))
t = rng.binomial(1,p)
y = 2*t+x[:,0]+rng.normal(size=len(t))
dml = LinearDML(model_y=LinearRegression(), model_t=LogisticRegression(max_iter=1000),
    discrete_treatment=True, cv=2, random_state=201)
dml.fit(y,t,X=x)
dr = DRLearner(model_propensity=LogisticRegression(max_iter=1000),
    model_regression=LinearRegression(), model_final=LinearRegression(), cv=2, random_state=201)
dr.fit(y,t,X=x)
for name, estimator in [('LinearDML',dml),('DRLearner',dr)]:
    effect = float(np.mean(estimator.effect(x)))
    print(name, 'ATE sintético:', effect, '(verdad 2)')
    assert abs(effect-2)<0.2

# DRLearner modela efectos heterogéneos: promediar en tratados apunta al
# grupo tratado, pero no reproduce algebraicamente la puntuación ATT anterior.
for label, group in [('PSID',frame),('CPS',load_cps('causal_project/data',experimental[experimental.treat==1]))]:
    x_real = StandardScaler().fit_transform(group[COVARIATES])
    dr_real = DRLearner(model_propensity=LogisticRegression(max_iter=1000),
        model_regression=LinearRegression(), model_final=LinearRegression(), cv=2, random_state=201)
    dr_real.fit(group.re78.to_numpy(), group.treat.to_numpy(), X=x_real)
    treated_effect = float(np.mean(dr_real.effect(x_real[group.treat.to_numpy()==1])))
    assert np.isfinite(treated_effect)
    print('EconML DRLearner, media de efectos predichos en tratados',label,':',treated_effect)
