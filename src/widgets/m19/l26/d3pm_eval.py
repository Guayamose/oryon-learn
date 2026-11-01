"""ELBO categórico Monte Carlo y sampler paralelo."""
def reverse_distribution(params,Q,B,xt,t):
    p0=predict(params,xt,t)
    posteriors=[];valid=[]
    for symbol in range(CLASSES):
        candidate=np.full_like(xt,symbol)
        post,possible=posterior(Q,B,candidate,xt,t)
        posteriors.append(post);valid.append(possible)
    posteriors=np.stack(posteriors,axis=-2);valid=np.stack(valid,axis=-1)
    # Se eliminan hipótesis x0 incompatibles con el token observado y se renormaliza.
    weights=p0*valid;normalizer=weights.sum(axis=-1,keepdims=True)
    if np.any(normalizer==0):raise ValueError('No hay hipótesis de origen compatibles')
    result=np.sum(posteriors*(weights/normalizer)[...,None],axis=-2)
    assert np.allclose(result.sum(-1),1)
    return result

def variational_bound(params,Q,B,seed):
    rng=np.random.default_rng(seed);terms=[]
    for t in range(1,T+1):
        xt=corrupt(rng,test_data,B,t)
        model=reverse_distribution(params,Q,B,xt,t)
        if t==1:
            picked=np.take_along_axis(model,test_data[...,None],axis=-1)[...,0]
            value=-np.log(np.maximum(picked,1e-300))
        else:
            truth,valid=posterior(Q,B,test_data,xt,t);assert valid.all()
            value=np.sum(np.where(truth>0,truth*(np.log(np.maximum(truth,1e-300))-
                                 np.log(np.maximum(model,1e-300))),0),axis=-1)
        terms.append(float(value.sum(axis=1).mean()))
    # beta_T=1 hace que el prior declarado coincida exactamente con q(x_T|x_0).
    return np.array(terms)

def sample(params,Q,B,kind,seed,n):
    rng=np.random.default_rng(seed)
    xt=(rng.integers(0,K,size=(n,LENGTH)) if kind=='uniforme' else np.full((n,LENGTH),MASK))
    for t in range(T,0,-1):xt=categorical(rng,reverse_distribution(params,Q,B,xt,t))
    return xt

for kind,params,Q,B in [('uniforme',uniform_params,uniform_Q,uniform_B),
                         ('absorbente',absorb_params,absorb_Q,absorb_B)]:
    terms=variational_bound(params,Q,B,2620)
    generated=sample(params,Q,B,kind,2621,256)
    coherent=np.mean((generated[:,0]==generated[:,2])&(generated[:,1]==generated[:,3]))
    assert np.all(generated<CLASSES)
    print(f'{kind}: términos de −ELBO Monte Carlo por secuencia {np.round(terms,4)}; suma {terms.sum():.6f} nats.')
    print(f'{kind}: {coherent:.3f} de 256 muestras cumplen [a,b,a,b]; primeras 4 {generated[:4].tolist()}.')
print('Las cadenas y corruptelas test usan semillas separadas; −ELBO se estima, no es una NLL exacta.')
