"""Objetivo explícito de adaptación de SmolVLA 32D a acciones físicas 2D.

Se llama con el tensor de errores cuadráticos devuelto por VLAFlowMatching,
antes de la reducción predeterminada de LeRobot 0.3.3. No cambia la forma
ni la arquitectura del checkpoint; excluye dimensiones artificiales y pasos
fuera del episodio. La validez del adaptador completo requiere probar el modelo.
"""
import torch

def masked_physical_loss(losses: torch.Tensor, is_pad: torch.Tensor, physical_dims: int = 2):
    if losses.ndim != 3 or is_pad.ndim != 2 or tuple(losses.shape[:2]) != tuple(is_pad.shape):
        raise ValueError('Se esperan pérdidas B×T×D y máscara B×T')
    if is_pad.dtype != torch.bool or not (1 <= physical_dims <= losses.shape[-1]):
        raise ValueError('Máscara booleana y número válido de dimensiones físicas requeridos')
    valid = ~is_pad
    count = valid.sum()
    if count.item() == 0:
        raise ValueError('El lote no contiene pasos físicos válidos')
    return (losses[..., :physical_dims] * valid.unsqueeze(-1)).sum() / (count * physical_dims)
