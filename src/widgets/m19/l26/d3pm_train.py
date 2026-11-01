"""Desenmascarador lineal que observa la secuencia y el tiempo."""
def features(xt,t):
    return np.concatenate((np.eye(K)[xt].reshape(len(xt),LENGTH*K),
                           np.broadcast_to(np.eye(T)[t-1],(len(xt),T))),axis=1)

def predict(params,xt,t):
    W,b=params
    logits=(features(xt,t)@W+b).reshape(-1,LENGTH,CLASSES)
    logits-=logits.max(axis=-1,keepdims=True)
    prob=np.exp(logits);return prob/prob.sum(axis=-1,keepdims=True)

def ce(params,xt,t,x0):
    p=predict(params,xt,t)
    return -np.log(np.take_along_axis(p,x0[...,None],axis=-1)[...,0]).mean()

def heldout(params,B,seed):
    rng=np.random.default_rng(seed)
    return np.mean([ce(params,corrupt(rng,test_data,B,t),t,test_data) for t in range(1,T+1)])

def train_model(kind,seed):
    rng=np.random.default_rng(seed);Q=matrices(kind);B=cumulative(Q)
    params=[rng.normal(scale=.01,size=(LENGTH*K+T,LENGTH*CLASSES)),np.zeros(LENGTH*CLASSES)]
    initial=heldout(params,B,2690)
    moments=[np.zeros_like(p) for p in params];squares=[np.zeros_like(p) for p in params]
    for step in range(1,1001):
        x0=train_data[rng.integers(0,len(train_data),128)]
        t=int(rng.integers(1,T+1));xt=corrupt(rng,x0,B,t)
        inp=features(xt,t);prob=predict(params,xt,t)
        prob[np.arange(len(x0))[:,None],np.arange(LENGTH)[None,:],x0]-=1
        delta=prob.reshape(len(x0),-1)/(len(x0)*LENGTH)
        grads=[inp.T@delta,delta.sum(axis=0)]
        for j,(p,g) in enumerate(zip(params,grads)):
            moments[j]=.9*moments[j]+.1*g;squares[j]=.999*squares[j]+.001*g*g
            p-=.025*(moments[j]/(1-.9**step))/(np.sqrt(squares[j]/(1-.999**step))+1e-8)
    final=heldout(params,B,2690)
    print(f'{kind}: CE test por token inicial/final {initial:.6f}/{final:.6f}; 1000 actualizaciones.')
    return params,Q,B

uniform_params,uniform_Q,uniform_B=train_model('uniforme',2610)
