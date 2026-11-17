"""Comparar la implementación NumPy con la referencia PyTorch en 100 pasos."""
import numpy as np
import torch
from researchkit_validation import NumpyAdamW

rng = np.random.default_rng(22)
param = torch.nn.Parameter(torch.tensor([1., -2., .5], dtype=torch.float64))
ref = torch.optim.AdamW([param], lr=.01, betas=(.8, .95), eps=1e-7, weight_decay=.2)
model = NumpyAdamW([1., -2., .5], lr=.01, beta1=.8, beta2=.95, eps=1e-7, weight_decay=.2)
for _ in range(100):
    grad = rng.normal(size=3)
    param.grad = torch.tensor(grad, dtype=torch.float64)
    ref.step()
    np.testing.assert_allclose(model.step(grad), param.detach().numpy(), rtol=1e-10, atol=1e-12)
print('NumPy coincide con torch.optim.AdamW durante 100 pasos')
