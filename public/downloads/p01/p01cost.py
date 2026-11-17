"""Costes ilustrativos de ejecución. No sustituyen una calibración con fills."""
import numpy as np
import pandas as pd

def corwin_schultz(high,low,close):
    h=np.asarray(high,float); l=np.asarray(low,float); c=np.asarray(close,float)
    if not (h.shape==l.shape==c.shape and h.ndim==1): raise ValueError('Series incompatibles')
    if np.any(~np.isfinite(h)) or np.any(~np.isfinite(l)) or np.any(~np.isfinite(c)) or np.any(l<=0) or np.any(h<l) or np.any(c<l) or np.any(c>h): raise ValueError('Barras inválidas')
    h0,l0=h[:-1],l[:-1]; h1,l1=h[1:].copy(),l[1:].copy()
    gap=np.where(l1>c[:-1],l1-c[:-1],np.where(h1<c[:-1],h1-c[:-1],0.))
    h1-=gap;l1-=gap
    beta=np.log(h0/l0)**2+np.log(h1/l1)**2
    gamma=np.log(np.maximum(h0,h1)/np.minimum(l0,l1))**2
    denom=3-2*np.sqrt(2)
    alpha=(np.sqrt(2*beta)-np.sqrt(beta))/denom-np.sqrt(gamma/denom)
    # Convención: valores negativos diarios se truncan a cero antes de agregación.
    return pd.Series(np.r_[np.nan,2*np.tanh(np.maximum(alpha,0)/2)])

def impact(sigma,notional,adv,y=1.):
    if sigma<0 or notional<0 or adv<=0 or y<0: raise ValueError('Parámetros inválidos')
    return y*sigma*np.sqrt(notional/adv)

def trade_cost(notional,adv,sigma,full_spread,commission_bps,slippage_bps,y):
    if min(notional,full_spread,commission_bps,slippage_bps)<0: raise ValueError('Coste inválido')
    return notional*(full_spread/2+(commission_bps+slippage_bps)/10000+impact(sigma,notional,adv,y))

def no_trade_band(target,current,width):
    if width<0: raise ValueError('Ancho negativo')
    return current if abs(target-current)<=width else target

def band_path(target,width):
    result=[]; current=0.
    for x in target:
        current=no_trade_band(x,current,width); result.append(current)
    return np.array(result)

def vector_cost(weights,returns,capital,adv,sigma,spread,commission_bps,slippage_bps,y):
    """Un activo; primer periodo plano y coste sobre cada variación de peso."""
    pos=np.r_[0.,np.asarray(weights,float)[:-1]]
    prior=np.r_[0.,pos[:-1]]
    costs=np.array([trade_cost(abs(p-q)*capital,adv,sigma,spread,commission_bps,slippage_bps,y)/capital for p,q in zip(pos,prior)])
    return pos*np.asarray(returns)-costs,costs,pos

def event_cost(portfolio,symbol,delta,price,adv,sigma,spread,commission_bps,slippage_bps,y):
    notional=abs(delta*price)
    fee=trade_cost(notional,adv,sigma,spread,commission_bps,slippage_bps,y)
    portfolio.fill(symbol,delta,price,fee)
    return fee
