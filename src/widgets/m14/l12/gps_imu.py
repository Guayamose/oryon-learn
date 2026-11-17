"""Fusión 1D sintética: acelerómetro con sesgo y GPS cada 10 pasos."""
def gps_imu_demo(seed=42):
    rng=np.random.default_rng(seed);T=180;dt=1.;t=np.arange(T)
    acc=.06*np.sin(t/12);bias=.12;imu_sd=.03;gps_sd=.5
    imu=acc+bias+rng.normal(0,imu_sd,T)
    truth=np.zeros((T,2));gps=np.full(T,np.nan)
    for k in range(1,T):
        truth[k,0]=truth[k-1,0]+dt*truth[k-1,1]+.5*dt**2*acc[k-1]
        truth[k,1]=truth[k-1,1]+dt*acc[k-1]
    gps[::10]=truth[::10,0]+rng.normal(0,gps_sd,len(gps[::10]))
    outputs=[]
    for with_bias in (False,True):
        if with_bias:
            F=np.array([[1,dt,-.5*dt**2],[0,1,-dt],[0,0,1.]])
            B=np.array([[.5*dt**2],[dt],[0.]])
            H=np.array([[1.,0.,0.]])
            Q=imu_sd**2*(B@B.T)+np.diag([1e-6,1e-6,1e-6])
            m=np.array([0.,0.,0.]);P=np.diag([1.,1.,.25])
        else:
            F=np.array([[1.,dt],[0.,1.]])
            B=np.array([[.5*dt**2],[dt]])
            H=np.array([[1.,0.]])
            Q=imu_sd**2*(B@B.T)+np.diag([1e-6,1e-6])
            m=np.array([0.,0.]);P=np.diag([1.,1.])
        positions=[];bias_est=[]
        for k in range(T):
            if k:m,P=predict(m,P,F,Q,np.array([imu[k-1]]),B)
            m,P,_,_,_=update(m,P,np.array([gps[k]]),H,np.array([[gps_sd**2]]))
            positions.append(m[0]);bias_est.append(m[2] if with_bias else np.nan)
        outputs.append((np.array(positions),np.array(bias_est)))
    rmse=[float(np.sqrt(np.mean((o[0]-truth[:,0])**2))) for o in outputs]
    print('GPS/IMU: RMSE sin y con sesgo',rmse,'sesgo verdadero / final estimado',bias,outputs[1][1][-1])
    return truth,gps,imu,outputs,rmse
