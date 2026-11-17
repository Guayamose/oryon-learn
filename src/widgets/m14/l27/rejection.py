"""Rechazo ABC usando las funciones de abc_smc.py ya definidas."""
rng=np.random.default_rng(71)
for model,obs in [('normal',1.),('lv',simulate(np.array([[1.,.7]]),np.random.default_rng(33),'lv')[0])]:
    theta=prior(rng,20000,model);dist=distance(simulate(theta,rng,model),obs,model)
    for eps in ([.1,.5,1.] if model=='normal' else [2.,5.,10.]):
        accepted=theta[dist<=eps]
        print(model,'epsilon',eps,'aceptadas',len(accepted),'simulaciones',len(theta),'media',accepted.mean(0) if len(accepted) else 'sin aceptadas')
