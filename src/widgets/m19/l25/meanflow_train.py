"""MeanFlow con JVP central y objetivo detenido, todo en float64."""
mrng=np.random.default_rng(2520);mean_data=data_sample(mrng,2048)
mean_params=initialize(2521,4)
moments=[np.zeros_like(p) for p in mean_params];squares=[np.zeros_like(p) for p in mean_params]
mean_loss=[];jvp_step=1e-4
for step in range(1,1601):
    clean=mean_data[mrng.integers(0,len(mean_data),96)]
    t=mrng.uniform(.02,1,size=(96,1));r=mrng.uniform(size=(96,1))*t
    r=np.where(mrng.uniform(size=(96,1))<.25,0.,r)
    xt=state(clean,t);vt=velocity(xt,t)
    prediction,cache=meanfield(xt,r,t,mean_params)
    # Derivada total d/dt con r fijo y dz_t/dt=v_t; objetivo sin gradiente.
    plus=meanfield(xt+jvp_step*vt,r,t+jvp_step,mean_params)[0]
    minus=meanfield(xt-jvp_step*vt,r,t-jvp_step,mean_params)[0]
    jvp=(plus-minus)/(2*jvp_step)
    detached_target=vt-(t-r)*jvp
    error=prediction-detached_target;loss=np.mean(error**2)
    grads=grad(cache,2*error/error.size,mean_params)
    adam(mean_params,grads,moments,squares,step)
    if step%400==0:mean_loss.append(float(loss))
print('MeanFlow: 1600 actualizaciones, JVP central h=1e−4 y objetivo detenido; pérdidas cada 400:',*[f'{v:.6f}' for v in mean_loss])
