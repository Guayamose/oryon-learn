"""Muestras de las redes sobre el mismo punto inicial que el control empírico."""
grid=np.geomspace(sigma_max,.05,151)
network_outputs={}
for n,model in [(20,model20),(200,model200),(2000,model2000)]:
    result=ddim(emp_start,grid,lambda x,s:network(x,np.full((len(x),1),s),model)[0])
    network_outputs[n]=result
    print(f'Red {n}: distancia mediana al train correspondiente {np.median(nearest(result,train_pool[:n])):.6f}; '
          f'σ mínimo 0,05, 150 pasos.')
print('Los tres modelos usan el mismo punto inicial qσ máximo de los 20 datos; no se asume prior propio exacto.')
