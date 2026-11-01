"""Destilación de consistencia con maestro exacto y alumno EMA."""
crng=np.random.default_rng(2510);train_data=data_sample(crng,2048)
cons_params=initialize(2511,3);cons_ema=[p.copy() for p in cons_params]
moments=[np.zeros_like(p) for p in cons_params];squares=[np.zeros_like(p) for p in cons_params]
cons_loss=[]
for step in range(1,1601):
    clean=train_data[crng.integers(0,len(train_data),96)]
    k=crng.integers(1,11,size=(96,1));t=k/10;s=(k-1)/10
    xt=state(clean,t)
    xs=rotate(xt,OMEGA*(s*s-t*t))
    pred,cache=consistency(xt,t,cons_params)
    target,_=consistency(xs,s,cons_ema)
    error=pred-target;loss=np.mean(error**2)
    grads=grad(cache,2*error/error.size*t,cons_params)
    adam(cons_params,grads,moments,squares,step)
    for average,current in zip(cons_ema,cons_params):average*=.995;average+=.005*current
    if step%400==0:cons_loss.append(float(loss))
print('Consistencia: 1600 actualizaciones, maestro exacto, EMA 0,995; pérdidas cada 400:',*[f'{v:.6f}' for v in cons_loss])
