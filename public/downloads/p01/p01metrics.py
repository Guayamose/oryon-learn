"""Métricas mensuales, incertidumbre y atribución; ejemplos educativos."""
import html
from pathlib import Path
import numpy as np
import pandas as pd
import statsmodels.api as sm

def sharpe(x,periods=12):
    x=np.asarray(x,float); sd=x.std(ddof=1)
    if len(x)<3 or not np.isfinite(x).all() or sd<=0: raise ValueError('Serie insuficiente o inválida')
    return float(np.sqrt(periods)*x.mean()/sd)

def sharpe_hac_se(x,periods=12,lags=5):
    x=np.asarray(x,float); mu=x.mean(); variance=np.mean((x-mu)**2); sd=np.sqrt(variance)
    if len(x)<lags+3 or sd<=0: raise ValueError('Serie insuficiente')
    s=mu/sd; psi=(x-mu)/sd-s*((x-mu)**2-variance)/(2*variance)
    omega=np.dot(psi,psi)/len(x)
    for k in range(1,lags+1):
        omega+=2*(1-k/(lags+1))*np.dot(psi[k:],psi[:-k])/len(x)
    return float(np.sqrt(periods*max(0,omega)/len(x)))

def aggregate_sharpe(x,periods=12):
    x=np.asarray(x,float); n=len(x)
    if n<=periods or not np.isfinite(x).all(): raise ValueError('Serie insuficiente')
    centered=x-x.mean(); gamma=np.array([np.dot(centered[k:],centered[:n-k])/n for k in range(periods)])
    variance=periods*gamma[0]+2*sum((periods-k)*gamma[k] for k in range(1,periods))
    if variance<=0: raise ValueError('Varianza agregada no positiva')
    return float(periods*x.mean()/np.sqrt(variance))

def block_samples(x,rng,replicates=500,block=6):
    x=np.asarray(x,float); n=len(x)
    if n<2 or block<1 or replicates<1: raise ValueError('Parámetros inválidos')
    starts=rng.integers(0,n,size=(replicates,int(np.ceil(n/block))))
    idx=(starts[:,:,None]+np.arange(block))%n
    return x[idx.reshape(replicates,-1)[:,:n]]

def sharpe_interval(x,seed=1,replicates=500,block=6,periods=12):
    samples=block_samples(x,np.random.default_rng(seed),replicates,block)
    s=np.sqrt(periods)*samples.mean(axis=1)/samples.std(axis=1,ddof=1)
    return tuple(float(v) for v in np.quantile(s,[.025,.975]))

def max_drawdown(equity):
    x=np.asarray(equity,float)
    if len(x)<2 or np.any(x<=0) or not np.isfinite(x).all(): raise ValueError('Capital inválido')
    high=np.maximum.accumulate(x); dd=x/high-1; valley=int(np.argmin(dd))
    peak=int(np.argmax(x[:valley+1]))
    later=np.flatnonzero(x[valley+1:]>=x[peak])
    recovery=int(valley+1+later[0]) if len(later) else None
    return float(-dd[valley]),peak,valley,recovery

def tail(x,confidence=.95):
    x=np.asarray(x,float); losses=-x
    if not (0<confidence<1) or not np.isfinite(losses).all(): raise ValueError('Entradas inválidas')
    var=float(np.quantile(losses,confidence))
    return var,float(losses[losses>=var].mean())

def factor_regression(excess,factors,lags=3):
    frame=pd.concat([excess.rename('strategy'),factors],axis=1).dropna()
    fit=sm.OLS(frame['strategy'],sm.add_constant(frame.drop(columns='strategy'))).fit(cov_type='HAC',cov_kwds={'maxlags':lags})
    return fit

def report(path,excess,factors,seed=5):
    fit=factor_regression(excess,factors); values=excess.to_numpy()
    lo,hi=sharpe_interval(values,seed); var,es=tail(values)
    dd=max_drawdown(np.r_[1,np.cumprod(1+values)])
    samples=block_samples(values,np.random.default_rng(seed),500,6)
    tails=np.array([tail(s) for s in samples])
    dd_samples=np.array([max_drawdown(np.r_[1,np.cumprod(1+s)])[0] for s in samples])
    var_ci=np.quantile(tails[:,0],[.025,.975]);es_ci=np.quantile(tails[:,1],[.025,.975]);dd_ci=np.quantile(dd_samples,[.025,.975])
    midpoint=len(values)//2
    rows={'N meses':len(values),'Sharpe convencional':sharpe(values),'SE HAC Sharpe':sharpe_hac_se(values),
          'IC bootstrap Sharpe':f'[{lo:.4f}, {hi:.4f}]','Sharpe agregado Lo':aggregate_sharpe(values),
          'VaR 95% pérdida':var,'IC bootstrap VaR':var_ci,'ES 95% pérdida':es,'IC bootstrap ES':es_ci,
          'Drawdown máximo (fracción, pico, valle, recuperación)':dd,'IC bootstrap drawdown':dd_ci,
          'Sharpe primera mitad':sharpe(values[:midpoint]),'Sharpe segunda mitad':sharpe(values[midpoint:]),
          'Alfa mensual HAC':fit.params['const'],'t alfa HAC':fit.tvalues['const']}
    table=''.join('<tr><th>'+html.escape(str(k))+'</th><td>'+html.escape(str(v))+'</td></tr>' for k,v in rows.items())
    factors_table=fit.summary().as_html()
    equity=np.r_[1,np.cumprod(1+values)]; low,high=equity.min(),equity.max(); span=max(high-low,1e-12)
    points=' '.join(f'{20+560*i/(len(equity)-1):.2f},{190-170*(v-low)/span:.2f}' for i,v in enumerate(equity))
    figure=f'<svg viewBox="0 0 600 210" width="600" role="img" aria-label="Capital acumulado a partir de retornos en exceso"><polyline fill="none" stroke="#176ac2" stroke-width="2" points="{points}"/></svg><p>Capital relativo mínimo {low:.4f}; máximo {high:.4f}; {len(values)} meses.</p>'
    page='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Informe de rendimiento</title><style>body{font:16px system-ui;max-width:900px;margin:2rem auto;padding:0 1rem}svg{max-width:100%;height:auto}th,td{padding:.3rem;text-align:left;border-bottom:1px solid #ddd}</style><body><h1>Informe reproducible</h1><p>Retornos en exceso mensuales. Capital acumulado con retornos en exceso, no valor real de una cuenta. IC circular por bloques: 500 réplicas, longitud 6; HAC: 5 retardos para Sharpe y 3 para regresión. Intervalos dependen de longitud y muestra; no equivalen a garantías.</p>'+figure+'<table>'+table+'</table>'+factors_table+'</body></html>'
    path=Path(path); path.parent.mkdir(parents=True,exist_ok=True);path.write_text(page,encoding='utf-8')
    return rows
