"""Nivel local del Nilo; ejecutar tras ssm.py."""
from statsmodels.datasets import nile
from statsmodels.tsa.statespace.structural import UnobservedComponents
y=nile.load_pandas().data['volume'].to_numpy()/100
m0=10.;P0=100.;q0=.2;r0=1.
fit,path=fit_local(y,m0,P0,q0,r0)
print('L-BFGS éxito:',fit.success,'q,r:',np.exp(fit.x),'log evidencia:',-fit.fun,
      'iteraciones:',len(path)-1,'gradiente:',fit.jac)
ref=UnobservedComponents(y,level='local level')
ref.ssm.initialize_known(np.array([m0]),np.array([[P0]]))
ref.loglikelihood_burn=0;ref.ssm.loglikelihood_burn=0
res=ref.smooth([np.exp(fit.x[1]),np.exp(fit.x[0])])
h=kalman_history(y,np.array([m0]),np.array([[P0]]),np.ones((1,1)),
                 np.array([[np.exp(fit.x[0])]]),np.ones((1,1)),np.array([[np.exp(fit.x[1])]]))
smooth_mean,smooth_cov,cross=rts(h,np.ones((1,1)))
print('Errores statsmodels log evidencia y suavizado:',
      abs(res.llf-h[-1]),np.max(abs(res.smoothed_state[0]-smooth_mean[:,0])))
assert fit.success and abs(res.llf-h[-1])<1e-6
