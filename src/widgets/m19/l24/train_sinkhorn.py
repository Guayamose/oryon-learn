entropic,loss_entropic=train('sinkhorn',2413,steps=250)
print('CFM plan entrópico: 250 actualizaciones y 20 iteraciones de Sinkhorn por lote; pérdidas cada 50:',*[f'{v:.6f}' for v in loss_entropic])
print(f'Residual máximo de la marginal de columnas esperada tras normalizar filas: {max(sinkhorn_residuals):.6f}')
