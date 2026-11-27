"""MNIST iterative magnitude pruning; transparent local reproduction.

Five seeds, nine pruning rounds, 50,000 optimizer steps per round.
At round 7 compare original-initialized ticket and same mask with a fresh
initialization. The margin is fixed before seeing results: half a percentage
point. This is an endpoint comparison, not the original paper's retrospective
validation-loss early stopping protocol.
"""
import copy, gzip, json, os, pathlib, struct, time, urllib.request
import numpy as np
import torch
from torch import nn

torch.set_num_threads(1)
ROOT = pathlib.Path(__file__).parent
DATA = ROOT / 'mnist'
DATA.mkdir(parents=True, exist_ok=True)
BASE = 'https://storage.googleapis.com/cvdf-datasets/mnist/'
def load(name):
    path = DATA / (name + '.gz')
    if not path.exists():
        urllib.request.urlretrieve(BASE + name + '.gz', path)
    with gzip.open(path, 'rb') as f:
        magic, n = struct.unpack('>II', f.read(8))
        if magic == 2051:
            rows, cols = struct.unpack('>II', f.read(8))
            return np.frombuffer(f.read(), np.uint8).copy().reshape(n, rows * cols)
        assert magic == 2049
        return np.frombuffer(f.read(), np.uint8).copy()

class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = nn.ModuleList([nn.Linear(784, 300), nn.Linear(300, 100), nn.Linear(100, 10)])
        for layer in self.layers:
            nn.init.xavier_normal_(layer.weight)
            nn.init.zeros_(layer.bias)
    def forward(self, x):
        return self.layers[2](torch.relu(self.layers[1](torch.relu(self.layers[0](x)))))

def train(initial, masks, seed, x, y, xt, yt, steps=50000, progress_key='default'):
    torch.manual_seed(seed)
    model = Net().to(x.device)
    model.load_state_dict(initial)
    with torch.no_grad():
        for layer, mask in zip(model.layers, masks): layer.weight.mul_(mask)
    optimizer = torch.optim.Adam(model.parameters(), lr=.0012)
    generator = torch.Generator(device=x.device).manual_seed(seed + 12345)
    progress = ROOT / ('lottery-progress-' + progress_key + '.pt')
    saved = torch.load(progress, map_location=x.device, weights_only=False) if progress.exists() else None
    start = saved['step'] if saved else 0
    if saved:
        model.load_state_dict(saved['model'])
        optimizer.load_state_dict(saved['optimizer'])
        generator.set_state(saved['generator'].cpu())
        torch.set_rng_state(saved['torch_rng'].cpu())
    for step in range(start, steps):
        idx = torch.randint(len(y), (60,), generator=generator, device=x.device)
        loss = nn.functional.cross_entropy(model(x[idx]), y[idx])
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        for layer, mask in zip(model.layers, masks): layer.weight.grad.mul_(mask)
        optimizer.step()
        with torch.no_grad():
            for layer, mask in zip(model.layers, masks): layer.weight.mul_(mask)
        if (step + 1) % 5000 == 0 or step + 1 == steps:
            temporary = progress.with_suffix('.tmp')
            torch.save({'step': step + 1, 'model': model.state_dict(),
                        'optimizer': optimizer.state_dict(), 'generator': generator.get_state(),
                        'torch_rng': torch.get_rng_state()}, temporary)
            temporary.replace(progress)
            print('checkpoint', progress_key, step + 1, flush=True)
    with torch.no_grad():
        acc = (model(xt).argmax(1) == yt).float().mean().item()
    return model, acc

def prune(model, masks):
    result = []
    for i, (layer, mask) in enumerate(zip(model.layers, masks)):
        active = torch.nonzero(mask.flatten(), as_tuple=False).flatten()
        count = int(len(active) * (.1 if i == 2 else .2))
        chosen = active[torch.argsort(layer.weight.detach().abs().flatten()[active])[:count]]
        new = mask.flatten().clone()
        new[chosen] = 0
        result.append(new.reshape_as(mask))
    return result

def main():
    device = torch.device(os.environ.get('LOTTERY_DEVICE', 'cuda' if torch.cuda.is_available() else 'cpu'))
    x = torch.tensor(load('train-images-idx3-ubyte'), device=device, dtype=torch.float32) / 255
    y = torch.tensor(load('train-labels-idx1-ubyte'), device=device, dtype=torch.long)
    xt = torch.tensor(load('t10k-images-idx3-ubyte'), device=device, dtype=torch.float32) / 255
    yt = torch.tensor(load('t10k-labels-idx1-ubyte'), device=device, dtype=torch.long)
    checkpoint = ROOT / 'lottery-checkpoint.pt'
    state = torch.load(checkpoint, map_location=device, weights_only=False) if checkpoint.exists() else None
    out = state['out'] if state else {'device': str(device), 'torch': torch.__version__, 'steps': 50000, 'runs': []}
    first_seed = state['seed'] if state else 0
    for seed in range(first_seed, 5):
        torch.manual_seed(seed)
        model = Net().to(device)
        initial = copy.deepcopy(model.state_dict())
        masks = [torch.ones_like(layer.weight) for layer in model.layers]
        first_round = state['next_round'] if state and seed == first_seed else 0
        if first_round:
            initial, masks = state['initial'], state['masks']
        for round_ in range(first_round, 9):
            t = time.monotonic()
            key = f'{seed}-{round_}-ticket'
            model, acc = train(initial, masks, seed * 100 + round_, x, y, xt, yt, progress_key=key)
            fraction = sum(m.sum().item() for m in masks) / sum(m.numel() for m in masks)
            row = {'seed': seed, 'round': round_, 'fraction': fraction, 'ticket': acc, 'seconds': time.monotonic()-t}
            if round_ == 7:
                torch.manual_seed(seed + 100000)
                fresh = Net().to(device).state_dict()
                _, row['fresh'] = train(fresh, masks, seed * 100 + round_, x, y, xt, yt, progress_key=f'{seed}-{round_}-fresh')
            out['runs'].append(row)
            (ROOT / 'lottery-results.json').write_text(json.dumps(out, indent=2))
            print(json.dumps(row), flush=True)
            masks = prune(model, masks)
            temporary = checkpoint.with_suffix('.tmp')
            torch.save({'seed': seed, 'next_round': round_ + 1, 'initial': initial,
                        'masks': masks, 'out': out}, temporary)
            temporary.replace(checkpoint)
            (ROOT / ('lottery-progress-' + key + '.pt')).unlink(missing_ok=True)
            if round_ == 7:
                (ROOT / f'lottery-progress-{seed}-{round_}-fresh.pt').unlink(missing_ok=True)

if __name__ == '__main__': main()
