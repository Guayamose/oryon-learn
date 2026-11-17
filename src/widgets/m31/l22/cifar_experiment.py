"""Rejilla pequeña y explícita: no replica la escala del paper AdamW."""
import argparse
import json
import platform
import time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, transforms
import torchvision
from adam_scratch import AdamFromScratch, AdamWFromScratch


def model():
    return nn.Sequential(nn.Conv2d(3, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                         nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                         nn.Flatten(), nn.Linear(32 * 8 * 8, 10))


def evaluate(net, loader, device):
    net.eval()
    total = correct = 0
    with torch.no_grad():
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            correct += (net(x).argmax(1) == y).sum().item()
            total += y.numel()
    return correct / total


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--device', choices=['cpu', 'cuda'], default='cpu')
    parser.add_argument('--data', default='data')
    parser.add_argument('--out', default='results.json')
    parser.add_argument('--epochs', type=int, default=2)
    args = parser.parse_args()
    started = time.perf_counter()
    if args.epochs < 1 or (args.device == 'cuda' and not torch.cuda.is_available()):
        raise ValueError('Épocas positivas y dispositivo disponible requeridos')
    torch.set_num_threads(2)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False
    transform = transforms.Compose([transforms.ToTensor(), transforms.Normalize((.5,)*3, (.5,)*3)])
    training = datasets.CIFAR10(args.data, train=True, download=True, transform=transform)
    testing = datasets.CIFAR10(args.data, train=False, download=True, transform=transform)
    indices = np.random.default_rng(777).permutation(len(training))
    train = Subset(training, indices[:1024].tolist())
    val = Subset(training, indices[1024:1280].tolist())
    test = Subset(testing, list(range(256)))
    val_loader, test_loader = [DataLoader(s, batch_size=128, shuffle=False) for s in (val, test)]
    rows, saved = [], {}
    for name, optimizer_class in [('Adam+L2', AdamFromScratch), ('AdamW', AdamWFromScratch)]:
        for lr in (.0003, .001, .003):
            for wd in (0., .01, .1):
                for seed in (31, 32):
                    torch.manual_seed(seed)
                    if args.device == 'cuda':
                        torch.cuda.manual_seed_all(seed)
                    net = model().to(args.device)
                    opt = optimizer_class(net.parameters(), lr=lr, weight_decay=wd)
                    loader = DataLoader(train, batch_size=128, shuffle=True,
                                        generator=torch.Generator().manual_seed(seed), num_workers=0)
                    for _ in range(args.epochs):
                        net.train()
                        for x, y in loader:
                            opt.zero_grad(set_to_none=True)
                            loss = nn.functional.cross_entropy(net(x.to(args.device)), y.to(args.device))
                            loss.backward()
                            opt.step()
                    score = evaluate(net, val_loader, args.device)
                    key = (name, lr, wd, seed)
                    rows.append(dict(method=name, lr=lr, weight_decay=wd, seed=seed, validation_accuracy=score))
                    saved[key] = {k: v.detach().cpu().clone() for k, v in net.state_dict().items()}
                    Path(args.out).with_suffix('.partial.json').write_text(json.dumps(rows, indent=2), encoding='utf8')
                    print(name, lr, wd, seed, round(score, 4), flush=True)
    best = {}
    for name in ('Adam+L2', 'AdamW'):
        candidates = [(np.mean([r['validation_accuracy'] for r in rows if r['method']==name and r['lr']==lr and r['weight_decay']==wd]), lr, wd)
                      for lr in (.0003,.001,.003) for wd in (0.,.01,.1)]
        mean, lr, wd = max(candidates, key=lambda x: x[0])
        scores = []
        for seed in (31,32):
            net = model().to(args.device)
            net.load_state_dict(saved[(name,lr,wd,seed)])
            scores.append(evaluate(net, test_loader, args.device))
        best[name] = dict(lr=lr, weight_decay=wd, validation_mean=float(mean), test_accuracy=scores)
    result = dict(config=dict(train=1024, validation=256, test=256, split_seed=777,
                              seeds=[31,32], epochs=args.epochs, device=args.device,
                              torch=torch.__version__, torchvision=torchvision.__version__,
                              python=platform.python_version(),
                              gpu=torch.cuda.get_device_name() if args.device == 'cuda' else None,
                              seconds=round(time.perf_counter()-started, 2)), rows=rows, selected=best)
    Path(args.out).write_text(json.dumps(result, indent=2), encoding='utf8')
    print(json.dumps(best, indent=2), flush=True)


if __name__ == '__main__':
    main()
