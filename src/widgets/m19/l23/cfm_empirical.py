"""Campo exacto de la distribución empírica para t < 1."""
def empirical_field(x,t,points):
    x=np.asarray(x); t=np.asarray(t).reshape(-1,1)
    if x.ndim!=2 or x.shape[1]!=2 or len(x)!=len(t) or np.any(t<0) or np.any(t>=1):
        raise ValueError('Se requieren posiciones 2D y tiempos 0 ≤ t < 1')
    variance=(1-t)**2
    delta=x[:,None,:]-t[:,None,:]*points[None,:,:]
    logweight=-(delta*delta).sum(axis=2)/(2*variance)
    logweight-=logweight.max(axis=1,keepdims=True)
    weight=np.exp(logweight);weight/=weight.sum(axis=1,keepdims=True)
    mean=weight@points
    return (mean-x)/(1-t)

# Comprobación separada por suma escalar, incluida la identidad del extremo t=0.
check_x=test_x[:4];check_t=np.array([[0.],[.2],[.5],[.9]])
measured=empirical_field(check_x,check_t,train_x1)
manual=[]
for point,time in zip(check_x,check_t[:,0]):
    terms=[-float(((point-time*y)**2).sum())/(2*(1-time)**2) for y in train_x1]
    maximum=max(terms);weights_scalar=[np.exp(v-maximum) for v in terms]
    posterior_mean=sum((w*y for w,y in zip(weights_scalar,train_x1)),np.zeros(2))/sum(weights_scalar)
    manual.append((posterior_mean-point)/(1-time))
error=np.max(np.abs(measured-np.asarray(manual)))
assert error<1e-10
assert np.allclose(measured[0],train_x1.mean(axis=0)-check_x[0],atol=1e-12)

# El extremo t=1 es singular para puntos discretos; evaluar antes evita una división por cero.
selected=np.flatnonzero(test_t[:,0]<.95)[:256]
empirical=empirical_field(test_x[selected],test_t[selected],train_x1)
population=marginal(test_x[selected],test_t[selected])
prediction=forward(test_features[selected],weights)[0]
empirical_mse=np.mean((prediction-empirical)**2)
population_mse=np.mean((prediction-population)**2)
gap=np.mean((population-empirical)**2)
print(f'Comprobación por suma escalar: error máximo {error:.2e}; extremo t=0 verificado.')
print(f'Test independiente, {len(selected)} pares con t<0,95: MSE red/campo empírico = {empirical_mse:.6f}')
print(f'Misma selección: MSE red/campo poblacional = {population_mse:.6f}; entre ambos campos = {gap:.6f}')
print('El campo empírico usa los 1024 puntos de train y es singular en t=1; no sustituye al campo poblacional.')
