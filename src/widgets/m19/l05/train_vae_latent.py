"""Entrena un VAE pequeño y exporta su decodificador para la figura de m19-l05.

El conjunto y las posiciones son los de la ejecución del AE de m19-l04.
Ejecutar mediante scripts/qa/gpu_run.py; ORYON_MNIST_ROOT apunta a la carpeta
que contiene MNIST/raw. El artefacto generado no depende de .reports.
"""
import json
import os
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, TensorDataset

root = Path(os.environ.get('ORYON_MNIST_ROOT', './data')) / 'MNIST' / 'raw'
images = np.memmap(root / 'train-images-idx3-ubyte', mode='r', dtype=np.uint8, offset=16, shape=(60000, 784))
labels = np.memmap(root / 'train-labels-idx1-ubyte', mode='r', dtype=np.uint8, offset=8, shape=(60000,))
test_images = np.memmap(root / 't10k-images-idx3-ubyte', mode='r', dtype=np.uint8, offset=16, shape=(10000, 784))
indices = np.random.default_rng(29).permutation(len(images))[:6000]
train = torch.tensor(np.asarray(images[indices]) >= 128, dtype=torch.float32)
test = torch.tensor(np.asarray(test_images[:1000]) >= 128, dtype=torch.float32)
torch.manual_seed(53)
if torch.cuda.is_available():
    torch.cuda.manual_seed_all(53)
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

class VAE(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Linear(784, 64)
        self.mu = nn.Linear(64, 2)
        self.logvar = nn.Linear(64, 2)
        self.decoder = nn.Linear(2, 64)
        self.output = nn.Linear(64, 784)

    def encode(self, x):
        h = F.relu(self.encoder(x))
        return self.mu(h), self.logvar(h).clamp(-8, 8)

    def decode(self, z):
        return self.output(F.relu(self.decoder(z)))

    def forward(self, x):
        mu, logvar = self.encode(x)
        z = mu + torch.exp(logvar / 2) * torch.randn_like(mu)
        return self.decode(z), mu, logvar

model = VAE().to(device)
optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
loader = DataLoader(TensorDataset(train), batch_size=128, shuffle=True,
                    generator=torch.Generator().manual_seed(54), num_workers=0)
for epoch in range(15):
    model.train()
    total = n = 0
    for (x,) in loader:
        x = x.to(device)
        logits, mu, logvar = model(x)
        reconstruction = F.binary_cross_entropy_with_logits(logits, x, reduction='none').sum(dim=1)
        kl = 0.5 * (mu.square() + logvar.exp() - 1 - logvar).sum(dim=1)
        loss = (reconstruction + kl).mean()
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        total += loss.item() * len(x)
        n += len(x)
    print('época', epoch + 1, 'ELBO negativo estimado, nats por ejemplo:', round(total/n, 3), flush=True)

model.eval()
with torch.no_grad():
    x = train[:1000].to(device)
    mu, logvar = model.encode(x)
    z = test.to(device)
    test_logits, test_mu, test_logvar = model(z)
    test_recon = F.binary_cross_entropy_with_logits(test_logits, z, reduction='none').sum(dim=1).mean().item()
    test_kl = (0.5*(test_mu.square()+test_logvar.exp()-1-test_logvar).sum(dim=1)).mean().item()

def rounded(x):
    return np.round(x.detach().cpu().numpy().astype(np.float64), 6).tolist()

artifact = {
    'dataset': 'MNIST', 'binarization': 'intensity >= 128', 'seed': 53,
    'split_seed': 29, 'train_count': 6000, 'epochs': 15, 'test_count': 1000,
    'test_reconstruction_nats_mc1': test_recon, 'test_kl_nats': test_kl,
    'points': rounded(mu), 'std': rounded(torch.exp(logvar / 2)),
    'labels': np.asarray(labels[indices[:1000]], dtype=int).tolist(),
    'decoder_w1': rounded(model.decoder.weight), 'decoder_b1': rounded(model.decoder.bias),
    'decoder_w2': rounded(model.output.weight), 'decoder_b2': rounded(model.output.bias),
}
out = Path('src/widgets/m19/l05/vae-latent-data.json')
out.write_text(json.dumps(artifact, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('Dispositivo:', device, '| reconstrucción test (1 muestra):', round(test_recon, 3), '| KL test:', round(test_kl, 3))
print('Posteriores guardadas:', len(mu), '| datos y decodificador:', out)
del model, optimizer, x, mu, logvar, z, test_logits, test_mu, test_logvar
del logits, reconstruction, kl, loss
if device.type == 'cuda':
    torch.cuda.empty_cache()
