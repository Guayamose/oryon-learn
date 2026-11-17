import torch
from adam_scratch import AdamFromScratch, AdamWFromScratch

torch.manual_seed(22)
for ours, reference in ((AdamFromScratch, torch.optim.Adam), (AdamWFromScratch, torch.optim.AdamW)):
    for wd in (0, .1):
        a = torch.nn.Parameter(torch.tensor([.4, -1.2], dtype=torch.float64))
        b = torch.nn.Parameter(a.detach().clone())
        options = dict(lr=.003, betas=(.8,.95), eps=1e-7, weight_decay=wd)
        left, right = ours([a], **options), reference([b], **options)
        for step in range(100):
            grad = torch.randn_like(a) * (1 + step / 100)
            a.grad, b.grad = grad.clone(), grad.clone()
            left.step(); right.step()
            torch.testing.assert_close(a, b, rtol=1e-10, atol=1e-12)
        print(ours.__name__, 'weight_decay', wd, '100 pasos: coincide')

# Si falta gradiente, PyTorch no actualiza ni aplica decay al parámetro.
p = torch.nn.Parameter(torch.tensor([2.]))
optimizer = AdamWFromScratch([p], lr=.1, weight_decay=.2)
optimizer.step()
assert p.item() == 2
p.grad = torch.zeros_like(p)
optimizer.step()
torch.testing.assert_close(p, torch.tensor([1.96]))
print('Gradiente ausente y gradiente cero: comportamiento verificado')
