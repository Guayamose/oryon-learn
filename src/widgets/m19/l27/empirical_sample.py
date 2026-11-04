"""Integración finita: medir convergencia sin declarar copias exactas."""
sample_rng=np.random.default_rng(2703);n_samples=128;sigma_max=1.5
index=sample_rng.integers(0,len(points),size=n_samples)
noise=sample_rng.normal(size=(n_samples,2))
emp_start=points[index]+sigma_max*noise
empirical_results={}
for sigma_min in (.4,.1,.02):
    grid=np.geomspace(sigma_max,sigma_min,401)
    out=ddim(emp_start,grid,lambda x,s:denoise(x,s,points))
    empirical_results[str(sigma_min)]=out
    d=nearest(out,points)
    print(f'Empírico, σ mínimo={sigma_min:g}: distancia mediana/máxima al vecino {np.median(d):.6f}/{d.max():.6f}.')
fine=empirical_results['0.02'];coarse=ddim(emp_start,np.geomspace(sigma_max,.02,201),lambda x,s:denoise(x,s,points))
print(f'Refinamiento 200/400 pasos: diferencia máxima {np.max(np.linalg.norm(fine-coarse,axis=1)):.6f}.')

bandwidth=.3
smooth_start=points[index]+np.sqrt(sigma_max**2+bandwidth**2)*noise
smoothed=ddim(smooth_start,np.geomspace(sigma_max,.02,401),lambda x,s:denoise(x,s,points,bandwidth))
local_index=sample_rng.integers(0,len(points),size=(n_samples,2))
local_clean=np.column_stack((points[local_index[:,0],0],points[local_index[:,1],1]))
local_start=local_clean+sigma_max*noise
local=ddim(local_start,np.geomspace(sigma_max,.02,401),lambda x,s:local_denoise(x,s,points))
print(f'Suavizado h={bandwidth}: distancia mediana al conjunto {np.median(nearest(smoothed,points)):.6f}.')
print(f'Producto local de marginales: distancia mediana al conjunto {np.median(nearest(local,points)):.6f}.')
print('σ mínimo es positivo y la integración finita no produce copias exactas; los controles no son redes entrenadas.')
