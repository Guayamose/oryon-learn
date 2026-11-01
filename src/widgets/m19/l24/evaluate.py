"""Evaluación con ruido y datos nuevos para las cinco redes."""
test_rng=np.random.default_rng(2420)
initial=test_rng.normal(size=(256,2));reference=target(np.random.default_rng(2421),256)
models={'independiente':independent,'asignación':exact,'entrópico':entropic,'reflow 1':reflow1,'reflow 2':reflow2}
measurements={}
for name,model in models.items():
    end,path=solve(model,initial,32,method='midpoint',track=True)
    times=np.arange(33)[:,None,None]/32
    chord=(1-times)*initial[None,:,:]+times*end[None,:,:]
    curvature=np.sqrt(np.mean(np.sum((path-chord)**2,axis=2)))
    one=solve(model,initial,1);two=solve(model,initial,2)
    measurements[name]={'curvature':float(curvature),'w1_1':float(sliced_w1(one,reference)),
                        'w1_2':float(sliced_w1(two,reference)), 'w1_64':float(sliced_w1(end,reference))}
    print(f'{name}: desviación RMS de cuerda {curvature:.6f}; sliced W1 1/2/64 NFE = '
          f'{measurements[name]["w1_1"]:.6f}/{measurements[name]["w1_2"]:.6f}/{measurements[name]["w1_64"]:.6f}')
print('32 proyecciones, 256 muestras independientes, semilla de ruido 2420 y de datos 2421; no prueba un ranking universal.')
