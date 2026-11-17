"""CRF de cadena con dos etiquetas, características solapadas y L-BFGS."""
import numpy as np
from scipy.special import logsumexp
from scipy.optimize import minimize


def corpus(n,seed,heldout=False):
    rng=np.random.default_rng(seed)
    people=['Lucia','Daria','Pablo','Nora'] if heldout else ['Julia','Ana','Mario','Elena','Luis','Clara']
    places=['Astoria','Lisboa','Berlin','Tirana'] if heldout else ['Sofia','Roma','Valencia','Lima','Paris','Praga']
    data=[]
    for _ in range(n):
        person=str(rng.choice(people));place=str(rng.choice(places));kind=int(rng.integers(4))
        if kind==0:tokens=[person,'vive','en',place];tags=[0,0,0,1]
        elif kind==1:tokens=[person,'visita',place];tags=[0,0,1]
        elif kind==2:tokens=['ayer',person,'viaja','a',place];tags=[0,0,0,0,1]
        else:tokens=[person,'llama','a',str(rng.choice(people))];tags=[0,0,0,0]
        data.append((tokens,np.array(tags,int)))
    return data


def features(tokens,mask=(1,1,1)):
    return np.array([[1.,mask[0]*float(w[0].isupper()),
                      mask[1]*float(w.lower().endswith('ia')),
                      mask[2]*float(i>0 and tokens[i-1].lower()=='en')]
                     for i,w in enumerate(tokens)])


def crf_stats(W,C,X):
    T=len(X);em=X@W.T;a=np.empty((T,2));b=np.zeros((T,2));a[0]=em[0]
    for t in range(1,T):a[t]=em[t]+logsumexp(a[t-1,:,None]+C,axis=0)
    logZ=logsumexp(a[-1])
    for t in range(T-2,-1,-1):b[t]=logsumexp(C+em[t+1,None,:]+b[t+1,None,:],axis=1)
    g=np.exp(a+b-logZ)
    xi=np.exp(a[:-1,:,None]+C[None,:,:]+em[1:,None,:]+b[1:,None,:]-logZ)
    return logZ,g,xi,em


def crf_objective(theta,data,mask=(1,1,1),reg=.2):
    W=theta[:8].reshape(2,4);C=theta[8:].reshape(2,2)
    value=0.;gradW=np.zeros_like(W);gradC=np.zeros_like(C)
    for tokens,tags in data:
        X=features(tokens,mask);Z,g,xi,em=crf_stats(W,C,X)
        value+=Z-em[np.arange(len(tags)),tags].sum()-C[tags[:-1],tags[1:]].sum()
        expected=g.T@X;observed=np.zeros_like(W)
        np.add.at(observed,tags,X);gradW+=expected-observed
        gradC+=xi.sum(axis=0)
        np.add.at(gradC,(tags[:-1],tags[1:]),-1)
    value=value/len(data)+.5*reg*(theta@theta)
    grad=np.r_[gradW.ravel(),gradC.ravel()]/len(data)+reg*theta
    return value,grad


def fit_crf(data,mask=(1,1,1),reg=.2):
    return minimize(crf_objective,np.zeros(12),args=(data,mask,reg),
                    jac=True,method='L-BFGS-B',options={'maxiter':200,'ftol':1e-12,'gtol':1e-8})


def decode_scores(em,transition,initial=None):
    T,K=em.shape;back=np.zeros((T,K),int)
    d=em[0]+(np.zeros(K) if initial is None else initial)
    for t in range(1,T):
        scores=d[:,None]+transition;back[t]=np.argmax(scores,axis=0)
        d=em[t]+np.max(scores,axis=0)
    path=np.empty(T,int);path[-1]=np.argmax(d)
    for t in range(T-2,-1,-1):path[t]=back[t+1,path[t+1]]
    return path


def decode_crf(theta,tokens,mask=(1,1,1)):
    W=theta[:8].reshape(2,4);C=theta[8:].reshape(2,2)
    return decode_scores(features(tokens,mask)@W.T,C)


def fit_supervised_hmm(data,smoothing=.25):
    vocab=sorted({w for words,_ in data for w in words})
    lookup={w:i for i,w in enumerate(vocab)};unknown=len(vocab)
    init=np.full(2,smoothing);A=np.full((2,2),smoothing)
    B=np.full((2,len(vocab)+1),smoothing)
    for words,y in data:
        init[y[0]]+=1
        np.add.at(A,(y[:-1],y[1:]),1)
        for w,k in zip(words,y):B[k,lookup[w]]+=1
    init/=init.sum();A/=A.sum(axis=1,keepdims=True);B/=B.sum(axis=1,keepdims=True)
    return lookup,unknown,init,A,B


def decode_hmm(model,tokens):
    vocab,unknown,pi,A,B=model;idx=[vocab.get(w,unknown) for w in tokens]
    return decode_scores(np.log(B[:,idx].T),np.log(A),np.log(pi))


def accuracy(data,predict):
    correct=total=0
    for tokens,y in data:
        z=predict(tokens);correct+=np.sum(z==y);total+=len(y)
    return correct/total
