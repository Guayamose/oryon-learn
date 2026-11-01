"""Euler y punto medio con igual número de evaluaciones de campo."""
def model_field(x,t):
    inp=np.concatenate((x,np.full((len(x),1),2*t-1)),axis=1)
    return forward(inp,weights)[0]

def solve(initial,steps,method):
    x=initial.copy(); dt=1/steps; evaluations=0
    for k in range(steps):
        t=k*dt
        v=model_field(x,t); evaluations+=1
        if method=='midpoint':
            v=model_field(x+.5*dt*v,t+.5*dt); evaluations+=1
        elif method!='euler':
            raise ValueError('Método desconocido')
        x=x+dt*v
    return x,evaluations

def sliced_w1(a,b):
    angles=np.arange(32)*np.pi/32
    directions=np.stack((np.cos(angles),np.sin(angles)),axis=0)
    return np.mean(np.abs(np.sort(a@directions,axis=0)-np.sort(b@directions,axis=0)))

initial=np.random.default_rng(2304).normal(size=(512,2))
reference=draw_target(np.random.default_rng(2305),512)
for method,steps in [('euler',1),('euler',64),('midpoint',32)]:
    generated,nfe=solve(initial,steps,method)
    assert np.isfinite(generated).all()
    print(f'{method}, {steps} pasos, {nfe} NFE: sliced W1 empírica = {sliced_w1(generated,reference):.6f}')
print('W1 es una media de 32 proyecciones, 512 muestras por grupo y una sola semilla; no establece un ranking universal.')
