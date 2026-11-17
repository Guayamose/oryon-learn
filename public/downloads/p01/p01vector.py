"""Backtest vectorizado: señales al cierre, posición desde la apertura siguiente."""
from pathlib import Path
import numpy as np
import pandas as pd
import pyarrow.parquet as pq

def _aligned(a,b):
    return a.index.equals(b.index) and a.columns.equals(b.columns)

def backtest(weights,returns,cost_bps=0.):
    """weights[t] se decide al cierre t; returns[t] cubre apertura t a apertura t+1."""
    w=pd.DataFrame(weights).astype(float); r=pd.DataFrame(returns).astype(float)
    if not _aligned(w,r) or w.index.has_duplicates or not w.index.is_monotonic_increasing:
        raise ValueError("Paneles o fechas incompatibles")
    if not np.isfinite(w.to_numpy()).all() or not np.isfinite(r.to_numpy()).all() or not np.isfinite(cost_bps) or cost_bps<0:
        raise ValueError("Valores no finitos o costes negativos")
    position=w.shift(1).fillna(0.)
    previous=position.shift(1).fillna(0.)
    turnover=(position-previous).abs().sum(axis=1)
    gross=(position*r).sum(axis=1)
    net=gross-turnover*cost_bps/10000.
    return net,turnover,position

def momentum_weights(close,eligible,lookback=252,skip=21):
    """Deciles equiponderados: +0,5 y −0,5; fechas al cierre."""
    close=pd.DataFrame(close).astype(float); eligible=pd.DataFrame(eligible).astype(bool)
    if not _aligned(close,eligible) or not 0<=skip<lookback:
        raise ValueError("Paneles o ventanas incompatibles")
    scores=close.shift(skip)/close.shift(lookback)-1
    scores=scores.where(eligible & np.isfinite(scores))
    n=scores.notna().sum(axis=1); k=(n//10).where(n>=10,0)
    ranks=scores.rank(axis=1,method="first",ascending=True)
    low=ranks.le(k,axis=0); high=ranks.gt(n-k,axis=0)
    den=k.replace(0,np.nan)
    return high.div(den,axis=0).fillna(0.)*.5-low.div(den,axis=0).fillna(0.)*.5

def past_unchanged(signal_fn,data,cut,lag=1):
    """Perturba la observación cut y el futuro; compara posiciones hasta cut inclusive."""
    x=pd.DataFrame(data).copy()
    if not 0<cut<len(x): raise ValueError("Corte inválido")
    alt=x.copy(); alt.iloc[cut:]=-alt.iloc[cut:]+.137
    p=signal_fn(x).shift(lag).fillna(0.)
    q=signal_fn(alt).shift(lag).fillna(0.)
    return bool(np.allclose(p.iloc[:cut+1],q.iloc[:cut+1],equal_nan=True))

def load_panel(price_path,membership_path,start="2006-01-01",end="2010-01-05"):
    cols=["date","ticker","open","close","adj_close"]
    filt=[("date",">=",pd.Timestamp(start)),("date","<=",pd.Timestamp(end))]
    data=pq.read_table(price_path,columns=cols,filters=filt).to_pandas()
    if data.duplicated(["date","ticker"]).any(): raise ValueError("Precios duplicados")
    data=data[(data.open>0)&(data.close>0)&(data.adj_close>0)].copy()
    data["open_adj"]=data.open*data.adj_close/data.close
    close=data.pivot(index="date",columns="ticker",values="adj_close").sort_index()
    op=data.pivot(index="date",columns="ticker",values="open_adj").reindex(index=close.index,columns=close.columns)
    membership=pd.read_parquet(membership_path); membership["end"]=membership.end.fillna(pd.Timestamp("2100-01-01"))
    eligible=pd.DataFrame(False,index=close.index,columns=close.columns)
    for row in membership.itertuples():
        if row.ticker in eligible.columns:
            active=(eligible.index>=row.start)&(eligible.index<row.end)
            eligible.loc[active,row.ticker]=True
    return close,op,eligible
