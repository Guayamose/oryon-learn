"""Cobertura condicionada exacta para scores Uniforme(0,1) iid."""
from scipy.stats import beta
rg=np.random.default_rng(30);n=100;alpha=.1;k=int(np.ceil((n+1)*(1-alpha)))
scores=rg.random((1000,n));conditional=np.partition(scores,k-1,axis=1)[:,k-1]
print('n',n,'k',k,'media simulada',conditional.mean(),'sd simulada',conditional.std(),'media Beta',beta.mean(k,n+1-k),'sd Beta',beta.std(k,n+1-k))
