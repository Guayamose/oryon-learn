"""Red de denoising propia con condición de ruido."""
def net_init(seed):
    r=np.random.default_rng(seed);d=32
    return [r.normal(scale=np.sqrt(1/3),size=(3,d)),np.zeros(d),
            r.normal(scale=np.sqrt(1/d),size=(d,d)),np.zeros(d),
            r.normal(scale=np.sqrt(1/d),size=(d,2)),np.zeros(2)]

def network(x,sigma,p):
    inp=np.concatenate((x,np.log(sigma)/2),axis=1)
    h1=np.tanh(inp@p[0]+p[1]);h2=np.tanh(h1@p[2]+p[3])
    residual=h2@p[4]+p[5]
    return x+sigma*residual,(inp,h1,h2)

def gradient(x,sigma,target,p):
    out,(inp,h1,h2)=network(x,sigma,p);error=out-target
    d=2*error/error.size*sigma
    w3=h2.T@d;b3=d.sum(0)
    d=(d@p[4].T)*(1-h2*h2);w2=h1.T@d;b2=d.sum(0)
    d=(d@p[2].T)*(1-h1*h1)
    return np.mean(error**2),[inp.T@d,d.sum(0),w2,b2,w3,b3]

def train(n,seed):
    r=np.random.default_rng(seed);pool=train_pool[:n];p=net_init(2710)
    m=[np.zeros_like(v) for v in p];s=[np.zeros_like(v) for v in p]
    for step in range(1,1501):
        clean=pool[r.integers(0,n,96)]
        sigma=np.exp(r.uniform(np.log(.05),np.log(1.5),(96,1)))
        x=clean+sigma*r.normal(size=(96,2));_,g=gradient(x,sigma,clean,p)
        for j,(par,grad) in enumerate(zip(p,g)):
            m[j]=.9*m[j]+.1*grad;s[j]=.999*s[j]+.001*grad*grad
            par-=.002*(m[j]/(1-.9**step))/(np.sqrt(s[j]/(1-.999**step))+1e-8)
    return p

def denoise_test(p,data,seed):
    r=np.random.default_rng(seed);sigma=np.exp(r.uniform(np.log(.05),np.log(1.5),(len(data),1)))
    x=data+sigma*r.normal(size=data.shape)
    return float(np.mean((network(x,sigma,p)[0]-data)**2))

probe=net_init(2710);probe_x=test_data[:8]+.1;probe_sigma=np.full((8,1),.3)
_,probe_grad=gradient(probe_x,probe_sigma,test_data[:8],probe);h=1e-5;max_error=0.
for j,p in enumerate(probe):
    index=tuple(0 for _ in p.shape);original=p[index]
    p[index]=original+h;plus=gradient(probe_x,probe_sigma,test_data[:8],probe)[0]
    p[index]=original-h;minus=gradient(probe_x,probe_sigma,test_data[:8],probe)[0]
    p[index]=original
    max_error=max(max_error,abs((plus-minus)/(2*h)-probe_grad[j][index]))
assert max_error<1e-8
print(f'Red: comprobación de gradiente, error máximo {max_error:.2e}.')
model20=train(20,2711)
print(f'Red 20 datos: MSE train={denoise_test(model20,train_pool[:20],2720):.6f}, test={denoise_test(model20,test_data,2721):.6f}.')
