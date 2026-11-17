"""Sistema de cuatro estados y dos medidas, datos sintéticos."""
rng=np.random.default_rng(81);T=80;d=4
trueA=np.array([[.85,.05,.2,0],[0,.8,0,.25],[0,0,.7,.08],[0,0,0,.65]])
H=np.array([[1.,0,0,0],[0,1.,0,0]])
trueQ=np.diag([.04,.03,.02,.01]);trueR=np.diag([.1,.12])
m0v=np.zeros(d);P0v=np.eye(d);x=np.zeros((T,d));x[0]=rng.multivariate_normal(m0v,P0v)
for t in range(1,T):x[t]=trueA@x[t-1]+rng.multivariate_normal(np.zeros(d),trueQ)
obs=x@H.T+rng.multivariate_normal(np.zeros(2),trueR,size=T)
A4=trueA+np.array([[0,.03,-.04,0],[.02,0,0,-.04],[0,0,.05,0],[0,0,0,.04]])
Q4=.1*np.eye(d);R4=.2*np.eye(2)
history4=[]
def block4():
    global A4,Q4,R4,history4
    A4,Q4,R4,h=em_matrix(obs,m0v,P0v,A4,Q4,H,R4,steps=4)
    if history4:assert abs(history4[-1]-h[0])<1e-8
    history4.extend(h if not history4 else h[1:])
    assert np.min(np.diff(h))>-1e-8
    print('iteración',len(history4)-1,'log evidencia',h[-1],'mínimo incremento',np.min(np.diff(h)))
