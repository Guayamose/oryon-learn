independent,loss_independent=train('independent',2411)
print('CFM independiente: 350 actualizaciones; pérdidas cada 50:',*[f'{v:.6f}' for v in loss_independent])
