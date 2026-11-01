"""Mide bpd por imagen con la implementación vigente de PixelCNN de m19-l03.

Lee las clases de la celda actual de esa lección, manteniendo fija la etiqueta
condicional a cero para ambos conjuntos. ORYON_FASHION_ROOT y ORYON_MNIST_ROOT
pueden apuntar a las carpetas que contienen los datos torchvision respectivos.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, transforms

torch.set_num_threads(1)
torch.manual_seed(13)
np.random.seed(13)
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
width, blocks, mixtures = 16, 3, 5
quick = False
source = Path('src/content/lessons/m19/l03-pixelcnn-wavenet.mdx').read_text(encoding='utf-8')
start = source.index('class CausalConv(nn.Conv2d):')
end = source.index('@torch.no_grad()\ndef generate(', start)
definitions = source[start:end]
exec(compile(definitions, 'm19-l03-pixelcnn-wavenet.mdx', 'exec'), globals())
root_default = os.environ.get('ORYON_DATA_ROOT', './data')
fashion_root = Path(os.environ.get('ORYON_FASHION_ROOT', root_default))
mnist_root = Path(os.environ.get('ORYON_MNIST_ROOT', root_default))
transform = transforms.ToTensor()
fashion_train = datasets.FashionMNIST(fashion_root, train=True, download=True, transform=transform)
fashion_test = datasets.FashionMNIST(fashion_root, train=False, download=True, transform=transform)
mnist_test = datasets.MNIST(mnist_root, train=False, download=True, transform=transform)
n_train, n_test, epochs, batch_size = 4096, 1024, 3, 32
train = DataLoader(Subset(fashion_train, range(n_train)), batch_size=batch_size, shuffle=True,
                   generator=torch.Generator().manual_seed(17), num_workers=0)
model = PixelCNN(1, 'logistica').to(device)
check_causality(model, 1)
optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
for epoch in range(epochs):
    model.train()
    total = 0.0
    for images, _ in train:
        pixels = (images.to(device) * 255).round().clamp(0, 255).long()
        labels = torch.zeros(len(images), dtype=torch.long, device=device)
        raw = model(pixels.float() / 127.5 - 1, labels)
        loss = pixel_nll(raw, pixels, 'logistica').mean()
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        total += loss.item() * len(images)
    print('Época', epoch + 1, 'NLL train nats/píxel', round(total / n_train, 5), flush=True)

@torch.no_grad()
def evaluate(dataset):
    model.eval()
    scores = []
    loader = DataLoader(Subset(dataset, range(n_test)), batch_size=batch_size, shuffle=False, num_workers=0)
    for images, _ in loader:
        pixels = (images.to(device) * 255).round().clamp(0, 255).long()
        labels = torch.zeros(len(images), dtype=torch.long, device=device)
        nll = pixel_nll(model(pixels.float() / 127.5 - 1, labels), pixels, 'logistica')
        scores.extend((nll.mean(dim=(1, 2, 3)) / math.log(2)).cpu().tolist())
    return scores

fashion = evaluate(fashion_test)
mnist = evaluate(mnist_test)
out = {'fashion': fashion, 'mnist': mnist,
       'experiment': {'train_dataset': 'Fashion-MNIST train', 'test_datasets': ['Fashion-MNIST test', 'MNIST test'],
                      'train_count': n_train, 'test_count_each': n_test, 'epochs': epochs,
                      'width': width, 'blocks': blocks, 'mixtures': mixtures, 'seed': 13,
                      'shuffle_seed': 17, 'conditioning_label_fixed': 0, 'image_size': 28,
                      'source': 'src/content/lessons/m19/l03-pixelcnn-wavenet.mdx',
                      'source_definitions_sha256': hashlib.sha256(definitions.encode('utf-8')).hexdigest()}}
Path('src/widgets/m19/l11/ood-data.json').write_text(json.dumps(out, indent=2), encoding='utf-8')
print('Fashion test bpd media', np.mean(fashion), 'MNIST test bpd media', np.mean(mnist), flush=True)
print('Fuga causal: prueba de perturbación superada', flush=True)
del model, optimizer
if torch.cuda.is_available():
    torch.cuda.empty_cache()
