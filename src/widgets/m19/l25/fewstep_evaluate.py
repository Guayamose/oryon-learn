"""Evaluación sobre trayectorias que no aparecen en el entrenamiento."""
test_rng=np.random.default_rng(2530);test_clean=data_sample(test_rng,1024)
ones=np.ones((len(test_clean),1));zeros=np.zeros_like(ones);half=ones*.5
test_noisy=state(test_clean,ones)
c_one=consistency(test_noisy,ones,cons_ema)[0]
# Control de dos llamadas: el maestro exacto proyecta la primera predicción a t=0,5.
c_half=state(c_one,half);c_two=consistency(c_half,half,cons_ema)[0]
u_one=test_noisy-meanfield(test_noisy,zeros,ones,mean_params)[0]
u_half=test_noisy-.5*meanfield(test_noisy,half,ones,mean_params)[0]
u_two=u_half-.5*meanfield(u_half,zeros,half,mean_params)[0]
def mse(x):return np.mean((x-test_clean)**2)
print(f'Test independiente (1024): consistencia 1/2 llamadas MSE {mse(c_one):.6f}/{mse(c_two):.6f}; '
      'el control de dos llamadas usa además una proyección exacta del maestro.')
print(f'Test independiente (1024): MeanFlow 1/2 NFE MSE {mse(u_one):.6f}/{mse(u_two):.6f}.')
probe_t=test_rng.uniform(.02,1,(1024,1));probe_r=test_rng.uniform(size=(1024,1))*probe_t
probe_x=state(test_clean,probe_t)
pred=meanfield(probe_x,probe_r,probe_t,mean_params)[0]
true=exact_mean(probe_x,probe_r,probe_t)
print(f'Test independiente: MSE velocidad media contra mapa exacto {np.mean((pred-true)**2):.6f}.')
print('Una muestra finita y un maestro explícito no establecen un ranking general ni calidad de imágenes.')
