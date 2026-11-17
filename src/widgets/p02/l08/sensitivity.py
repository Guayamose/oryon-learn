"""Sensibilidad a confusión omitida para OLS con error estándar clásico."""
import numpy as np
import statsmodels.api as sm

def robustness_value(t,df):
    if df<=0 or not np.isfinite(t):raise ValueError('t o grados de libertad inválidos')
    f=abs(t)/np.sqrt(df)
    return float((np.sqrt(f**4+4*f*f)-f*f)/2)

def adjusted_estimate(beta,se,df,r_t,r_y):
    if df<=0 or se<0 or not 0<=r_t<1 or not 0<=r_y<=1:raise ValueError('Parámetros inválidos')
    bias=se*np.sqrt(df)*np.sqrt(r_t*r_y/(1-r_t))
    return float(beta-np.sign(beta)*bias)

def evalue(rr):
    if not np.isfinite(rr) or rr<=0:raise ValueError('Se requiere riesgo relativo positivo')
    q=max(rr,1/rr)
    return float(q+np.sqrt(q*(q-1)))

def partial_r2(target,candidate,controls):
    x=sm.add_constant(np.asarray(controls,float),has_constant='add')
    a=sm.OLS(target,x).fit().resid;b=sm.OLS(candidate,x).fit().resid
    return float(np.corrcoef(a,b)[0,1]**2)

def ols_summary(frame,outcome,treatment,controls,benchmark):
    cols=[treatment]+controls
    fit=sm.OLS(frame[outcome],sm.add_constant(frame[cols],has_constant='add')).fit()
    t=float(fit.tvalues[treatment]);df=float(fit.df_resid);beta=float(fit.params[treatment]);se=float(fit.bse[treatment])
    rest=[c for c in controls if c!=benchmark]
    rt=partial_r2(frame[treatment],frame[benchmark],frame[rest])
    ry=partial_r2(frame[outcome],frame[benchmark],frame[[treatment]+rest])
    return {'beta':beta,'se_classical':se,'t':t,'df':df,'rv_point_null':robustness_value(t,df),
            'benchmark':benchmark,'benchmark_r_t':rt,'benchmark_r_y':ry}
