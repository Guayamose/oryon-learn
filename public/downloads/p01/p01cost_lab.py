"""Experimento sintético autocontenido; los parámetros no son calibración real."""
import numpy as np
from p01cost import vector_cost,band_path,corwin_schultz

def sharpe(x):
    return float(np.mean(x)/np.std(x,ddof=1)*np.sqrt(252))

def experiment():
    rng=np.random.default_rng(4104); n=756
    u=np.arange(n)
    # Señales conocidas antes del retorno siguiente y ruido de medición independiente.
    slow=np.repeat(rng.choice([-1.,1.],size=36),21)[:n]
    fast=np.where((u//3)%2==0,1.,-1.)
    signals={'Momentum lento':.6*slow+rng.normal(0,.025,n),
             'Reversión rápida':.6*fast+rng.normal(0,.025,n)}
    returns={}
    for name,w in signals.items():
        pos=np.r_[0.,w[:-1]]
        returns[name]=.0007*np.sign(pos)+rng.normal(0,.009,n)
    params=(50_000_000.,.02,.001,1.,1.,.5) # ADV $, sigma, spread completo, bps, bps, Y
    capitals=[1e5,1e6,1e7,1e8,1e9]
    print('Parámetros fijos hipotéticos: ADV $50m, sigma 2%, spread 10 pb, comisión 1 pb, slippage 1 pb, Y=0,5')
    for name,w in signals.items():
        r=returns[name]
        for width in (0.,.1):
            smooth=band_path(w,width)
            position=np.r_[0.,smooth[:-1]]
            turnover=float(np.abs(np.diff(np.r_[0.,position])).mean()*252)
            gross=sharpe(position*r)
            results=[]
            for capital in capitals:
                net,_,_=vector_cost(smooth,r,capital,*params)
                results.append(sharpe(net))
            def avg(k): return np.mean(vector_cost(smooth,r,k,*params)[0])
            lo,hi=1.,1e11
            if avg(lo)<=0: breakeven=0.
            elif avg(hi)>0: breakeven=float('nan')
            else:
                for _ in range(80):
                    mid=(lo+hi)/2
                    if avg(mid)>0: lo=mid
                    else: hi=mid
                breakeven=(lo+hi)/2
            print(name,'banda',width,'rotación anual',round(turnover,3),
                  'peso medio',round(float(smooth.mean()),4),'Sharpe bruto',round(gross,3),
                  'Sharpe neto',np.round(results,3),'capital equilibrio',round(breakeven))
    print('Spread estimado de tres barras sintéticas:',
          np.round(corwin_schultz([101,103,104],[99,101,100],[100,102,102]).to_numpy()*10000,3),'pb')
if __name__=='__main__': experiment()
