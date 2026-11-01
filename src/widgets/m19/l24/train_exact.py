exact,loss_exact=train('exact',2412)
print('CFM asignación exacta: 350 actualizaciones; pérdidas cada 50:',*[f'{v:.6f}' for v in loss_exact])
