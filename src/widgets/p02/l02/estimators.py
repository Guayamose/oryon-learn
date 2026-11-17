"""Estimadores ATT para NSW: modelos explícitos, sin garantía de identificación."""
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

COVARIATES = ['age','education','black','hispanic','married','nodegree','re74','re75']
METHODS = ('naive','regression','matching','ipw','aipw','aipw_trim')


def fit_nuisance(frame):
    t = frame.treat.to_numpy(int)
    y = frame.re78.to_numpy(float)
    x = frame[COVARIATES].to_numpy(float)
    if set(np.unique(t)) != {0,1}: raise ValueError('Se necesitan tratados y controles')
    scaler = StandardScaler().fit(x)
    xs = scaler.transform(x)
    raw = LogisticRegression(C=1e6, max_iter=1000).fit(xs,t).predict_proba(xs)[:,1]
    # Protección numérica, no recorte de observaciones; reportar extremos sin protección.
    propensity = np.clip(raw, 1e-6, 1-1e-6)
    return t,y,xs,propensity,raw


def att_scores(frame, trim=(.05,.95)):
    t,y,x,e,raw = fit_nuisance(frame)
    treated,control = t==1,t==0
    x1 = np.column_stack([np.ones(len(t)),t,x])
    regression = np.linalg.lstsq(x1,y,rcond=None)[0][1]
    order = np.argsort(e[control],kind='stable')
    sorted_e = e[control][order]
    sorted_y = y[control][order]
    positions = np.searchsorted(sorted_e,e[treated])
    left = np.clip(positions-1,0,len(sorted_e)-1)
    right = np.clip(positions,0,len(sorted_e)-1)
    match = np.where(abs(sorted_e[left]-e[treated])<=abs(sorted_e[right]-e[treated]),left,right)
    matching = np.mean(y[treated]-sorted_y[match])
    odds = e[control]/(1-e[control])
    ipw = y[treated].mean()-np.average(y[control],weights=odds)
    design = np.column_stack([np.ones(len(t)),x])
    beta = np.linalg.lstsq(design[control],y[control],rcond=None)[0]
    mu0 = design@beta
    aipw = (np.sum(y[treated]-mu0[treated])-np.sum(odds*(y[control]-mu0[control])))/treated.sum()
    retained = (e>=trim[0]) & (e<=trim[1])
    tr,co = treated & retained,control & retained
    if tr.sum()==0 or co.sum()<=design.shape[1]: raise ValueError('Sin soporte suficiente tras recortar')
    beta_trim = np.linalg.lstsq(design[co],y[co],rcond=None)[0]
    mu_trim = design@beta_trim
    odds_trim=e[co]/(1-e[co])
    aipw_trim=(np.sum(y[tr]-mu_trim[tr])-np.sum(odds_trim*(y[co]-mu_trim[co])))/tr.sum()
    ess=(odds.sum()**2)/np.sum(odds**2)
    return dict(naive=y[treated].mean()-y[control].mean(), regression=regression,
                matching=matching, ipw=ipw, aipw=aipw, aipw_trim=aipw_trim), dict(
                min_e=float(raw.min()),max_e=float(raw.max()),ess_control=float(ess),
                treated_retained=int(tr.sum()),control_retained=int(co.sum()))


def aipw_ate(y,t,mu0,mu1,e):
    y,t,mu0,mu1,e = [np.asarray(v,float) for v in (y,t,mu0,mu1,e)]
    if not (y.shape == t.shape == mu0.shape == mu1.shape == e.shape) or y.ndim != 1 or len(y)<2:
        raise ValueError('Se requieren vectores de igual longitud y al menos dos unidades')
    if not all(np.isfinite(x).all() for x in (y,t,mu0,mu1,e)) or not np.isin(t,[0,1]).all() or np.any((e<=0)|(e>=1)):
        raise ValueError('Datos no finitos, tratamiento no binario o falta de positividad')
    pseudo=mu1-mu0+t*(y-mu1)/e-(1-t)*(y-mu0)/(1-e)
    estimate=float(pseudo.mean())
    se=float(pseudo.std(ddof=1)/np.sqrt(len(y)))
    return estimate,se


def kish(weights):
    w=np.asarray(weights,float)
    if w.ndim!=1 or not len(w) or not np.isfinite(w).all() or np.any(w<0) or not w.sum():
        raise ValueError('Pesos finitos no negativos y suma positiva requeridos')
    return float(w.sum()**2/np.sum(w**2))
