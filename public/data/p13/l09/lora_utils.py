"""LoRA explícito para lineales PyTorch y recomputación no reentrante."""
import math
import torch
from torch import nn
from torch.nn import functional as F
from torch.utils.checkpoint import checkpoint


def matching_fingerprints(left, right):
    """Compara nombre y hash en orden, permitiendo mover el árbol de datos."""
    def entries(value):
        if not isinstance(value, dict): return None
        return [(str(path).replace('\\', '/').rsplit('/', 1)[-1], digest) for path,digest in value.items()]
    a,b=entries(left),entries(right)
    return a is not None and b is not None and bool(a) and a==b


class LoRALinear(nn.Module):
    def __init__(self, base, rank=8, alpha=16):
        super().__init__()
        if not isinstance(base, nn.Linear) or rank <= 0:
            raise ValueError('Se necesita una capa lineal y rango positivo')
        self.base = base
        for p in base.parameters(): p.requires_grad_(False)
        self.a = nn.Parameter(torch.empty(rank, base.in_features, device=base.weight.device, dtype=base.weight.dtype))
        self.b = nn.Parameter(torch.zeros(base.out_features, rank, device=base.weight.device, dtype=base.weight.dtype))
        self.scale = alpha / rank
        nn.init.kaiming_uniform_(self.a, a=math.sqrt(5))

    @property
    def weight(self):
        # Algunas implementaciones inspeccionan el dtype de q_proj.weight.
        return self.base.weight

    @property
    def bias(self):
        return self.base.bias

    @property
    def in_features(self):
        return self.base.in_features

    @property
    def out_features(self):
        return self.base.out_features

    def forward(self, x):
        return self.base(x) + self.scale * F.linear(F.linear(x, self.a), self.b)


def inject_lora(model, names, rank=8, alpha=16):
    """Sustituye exactamente los nombres proporcionados; no elige capas implícitamente."""
    if not names or len(set(names)) != len(names):
        raise ValueError('La lista de capas debe ser no vacía y sin duplicados')
    targets = [(name, model.get_submodule(name)) for name in names]
    if any(not isinstance(layer, nn.Linear) for _, layer in targets):
        raise TypeError('Todas las capas elegidas deben ser lineales')
    for name, layer in targets:
        parent, _, child = name.rpartition('.')
        container = model.get_submodule(parent) if parent else model
        setattr(container, child, LoRALinear(layer, rank=rank, alpha=alpha))
    return names


def recompute(fn, *args, **kwargs):
    """Conserva RNG y admite estructuras anidadas, necesario en políticas multimodales."""
    return checkpoint(fn, *args, use_reentrant=False, preserve_rng_state=True, **kwargs)
