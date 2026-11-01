"""CFM en una mezcla gaussiana 2D con campo marginal exacto."""
import numpy as np

CENTERS = np.array([[-1.4,0.],[1.4,0.]])
SIGMA = .35
rng = np.random.default_rng(2301)

def draw_target(rng,n):
    component = rng.integers(0,2,size=n)
    return CENTERS[component] + SIGMA*rng.normal(size=(n,2))

def marginal(x,t):
    x=np.asarray(x); t=np.asarray(t).reshape(-1,1)
    variance=(1-t)**2+(SIGMA*t)**2
    delta=x[:,None,:]-t[:,None,:]*CENTERS[None,:,:]
    logits=-(delta**2).sum(axis=-1)/(2*variance)
    logits-=logits.max(axis=1,keepdims=True)
    weights=np.exp(logits); weights/=weights.sum(axis=1,keepdims=True)
    k=(-(1-t)+SIGMA**2*t)/variance
    conditional=CENTERS[None,:,:]+k[:,None,:]*delta
    return (weights[:,:,None]*conditional).sum(axis=1)

def x_and_target(x0,x1,t):
    return (1-t)*x0+t*x1, x1-x0

train_x1=draw_target(np.random.default_rng(2302),1024)
test_rng=np.random.default_rng(2303)
test_x1=draw_target(test_rng,1024); test_x0=test_rng.normal(size=(1024,2))
test_t=test_rng.uniform(size=(1024,1)); test_x,test_velocity=x_and_target(test_x0,test_x1,test_t)
test_features=np.concatenate((test_x,2*test_t-1),axis=1)

width=32
weights=[rng.normal(scale=np.sqrt(1/3),size=(3,width)),np.zeros(width),
         rng.normal(scale=np.sqrt(1/width),size=(width,width)),np.zeros(width),
         rng.normal(scale=np.sqrt(1/width),size=(width,2)),np.zeros(2)]

def forward(inp,params):
    W1,b1,W2,b2,W3,b3=params
    h1=np.tanh(inp@W1+b1); h2=np.tanh(h1@W2+b2)
    return h2@W3+b3,(inp,h1,h2)

def loss_grad(inp,target,params):
    prediction,(inp,h1,h2)=forward(inp,params)
    error=prediction-target; loss=np.mean(error**2)
    d=2*error/error.size
    dW3=h2.T@d; db3=d.sum(axis=0)
    d=(d@params[4].T)*(1-h2*h2)
    dW2=h1.T@d; db2=d.sum(axis=0)
    d=(d@params[2].T)*(1-h1*h1)
    return loss,[inp.T@d,d.sum(axis=0),dW2,db2,dW3,db3]

# Una derivada de cada matriz y sesgo frente a diferencias centrales.
check_in=test_features[:8]; check_target=test_velocity[:8]
_,grad=loss_grad(check_in,check_target,weights); h=1e-5
max_error=0.
for j,param in enumerate(weights):
    index=tuple(0 for _ in param.shape); before=param[index]
    param[index]=before+h; plus=loss_grad(check_in,check_target,weights)[0]
    param[index]=before-h; minus=loss_grad(check_in,check_target,weights)[0]
    param[index]=before
    max_error=max(max_error,abs((plus-minus)/(2*h)-grad[j][index]))
assert max_error < 1e-8

def evaluate():
    pred,_=forward(test_features,weights)
    return np.mean((pred-test_velocity)**2),np.mean((pred-marginal(test_x,test_t))**2)

initial=evaluate(); moments=[np.zeros_like(p) for p in weights]; squares=[np.zeros_like(p) for p in weights]
for step in range(1,1001):
    x1=train_x1[rng.integers(0,len(train_x1),size=96)]
    x0=rng.normal(size=(96,2)); t=rng.uniform(size=(96,1)); xt,target=x_and_target(x0,x1,t)
    inp=np.concatenate((xt,2*t-1),axis=1)
    _,grads=loss_grad(inp,target,weights)
    for j,(param,g) in enumerate(zip(weights,grads)):
        moments[j]=.9*moments[j]+.1*g; squares[j]=.999*squares[j]+.001*g*g
        param-=.003*(moments[j]/(1-.9**step))/(np.sqrt(squares[j]/(1-.999**step))+1e-8)
final=evaluate()
oracle=np.mean((marginal(test_x,test_t)-test_velocity)**2)
print(f'Diferencias finitas, error máximo: {max_error:.2e}')
print(f'Test independiente, MSE CFM inicial/final: {initial[0]:.6f}/{final[0]:.6f}')
print(f'Test independiente, MSE frente al campo marginal poblacional inicial/final: {initial[1]:.6f}/{final[1]:.6f}')
print(f'MSE CFM del campo marginal exacto sobre el mismo test finito: {oracle:.6f}')
print('Semillas 2301/2302/2303; 1024 datos train y 1024 pares de test distintos.')
