"""MAF, splines de nflows y FFJORD educativo sobre tablero y Wine.

Dependencias: torch, numpy, scikit-learn, nflows==0.14, torchdiffeq==0.2.5.
ORYON_QUICK=1 comprueba el recorrido; ORYON_OUTPUT_DIR cambia el destino.
En quick, ORYON_QUICK_MODEL=maf|spline|ffjord y ORYON_QUICK_DATASET=tablero|wine
permiten comprobar una rama por proceso. ORYON_QUICK_SKIP_TESTS=1 omite solo
los autotests, si ya se ejecutaron por separado; el modo completo no cambia.
"""
import csv
import math
import os
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from sklearn.datasets import load_wine
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from nflows.distributions.normal import StandardNormal
from nflows.flows.base import Flow
from nflows.transforms.autoregressive import MaskedPiecewiseRationalQuadraticAutoregressiveTransform
from nflows.transforms.base import CompositeTransform
from nflows.transforms.permutations import ReversePermutation
from torchdiffeq import odeint

torch.set_num_threads(2)
LOG2PI = math.log(2 * math.pi)


def board(n, seed):
    # Mismo modelo de tablero que m19-l01, con semillas independientes.
    rng = np.random.default_rng(seed)
    i = rng.integers(0, 4, n)
    j = 2 * rng.integers(0, 2, n) + i % 2
    return (np.column_stack((i, j)) + rng.uniform(size=(n, 2)) - 2).astype('float32')


def datasets(quick):
    board_train, board_val, board_test = ((board(128, 1310), board(64, 1311), board(64, 1312))
                                           if quick else (board(4096, 1310), board(1024, 1311), board(1024, 1312)))
    wine = load_wine().data.astype('float32')
    train, test = train_test_split(wine, test_size=0.2, random_state=1313)
    train, val = train_test_split(train, test_size=0.25, random_state=1314)
    scaler = StandardScaler().fit(train)
    train, val, test = (scaler.transform(x).astype('float32') for x in (train, val, test))
    return {'tablero': (board_train, board_val, board_test), 'wine': (train, val, test)}


class MaskedLinear(nn.Linear):
    def __init__(self, in_features, out_features, mask):
        super().__init__(in_features, out_features)
        self.register_buffer('mask', mask.to(dtype=torch.float32))
    def forward(self, x):
        return nn.functional.linear(x, self.weight * self.mask, self.bias)


class MADE(nn.Module):
    def __init__(self, dimension, width):
        super().__init__()
        if dimension < 2:
            raise ValueError('MADE necesita al menos dos dimensiones en esta implementación')
        inputs = torch.arange(1, dimension + 1)
        hidden = torch.arange(width) % (dimension - 1) + 1
        outputs = inputs.repeat(2)
        self.net = nn.Sequential(MaskedLinear(dimension, width, hidden[:, None] >= inputs[None, :]), nn.Tanh(),
                                 MaskedLinear(width, width, hidden[:, None] >= hidden[None, :]), nn.Tanh(),
                                 MaskedLinear(width, 2 * dimension, outputs[:, None] > hidden[None, :]))
        nn.init.zeros_(self.net[-1].weight)
        nn.init.zeros_(self.net[-1].bias)
    def forward(self, x):
        shift, raw = self.net(x).chunk(2, dim=1)
        return shift, 1.5 * torch.tanh(raw)


class MAF(nn.Module):
    def __init__(self, dimension, width=32, layers=3):
        super().__init__()
        self.dimension = dimension
        self.layers = nn.ModuleList(MADE(dimension, width) for _ in range(layers))
    def encode(self, x):
        total = x.new_zeros(len(x))
        for layer in self.layers:
            shift, scale = layer(x)
            x = (x - shift) * torch.exp(-scale)
            total = total - scale.sum(dim=1)
            x = x.flip(1)
        return x, total
    def decode(self, z):
        for layer in reversed(self.layers):
            z = z.flip(1)
            x = torch.zeros_like(z)
            for index in range(self.dimension):
                shift, scale = layer(x)
                new = z[:, index] * torch.exp(scale[:, index]) + shift[:, index]
                x = torch.cat((x[:, :index], new[:, None], x[:, index + 1:]), dim=1)
            z = x
        return z
    def log_prob(self, x):
        z, logdet = self.encode(x)
        return (-0.5 * (z.square() + LOG2PI)).sum(1) + logdet
    def sample(self, n):
        p = next(self.parameters())
        return self.decode(torch.randn(n, self.dimension, device=p.device, dtype=p.dtype))


def spline_flow(dimension, width, layers):
    transforms = []
    for _ in range(layers):
        transforms.extend((MaskedPiecewiseRationalQuadraticAutoregressiveTransform(
            features=dimension, hidden_features=width, num_bins=8, tails='linear', tail_bound=4.0,
            num_blocks=2, use_batch_norm=False), ReversePermutation(features=dimension)))
    return Flow(CompositeTransform(transforms), StandardNormal([dimension]))


class VectorField(nn.Module):
    def __init__(self, dimension, width):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(dimension + 1, width), nn.Tanh(),
                                 nn.Linear(width, width), nn.Tanh(), nn.Linear(width, dimension))
        nn.init.normal_(self.net[-1].weight, std=0.01)
        nn.init.zeros_(self.net[-1].bias)
    def forward(self, t, x):
        return self.net(torch.cat((x, torch.ones_like(x[:, :1]) * t), dim=1))


class DensityRHS(nn.Module):
    def __init__(self, field, epsilon, create_graph):
        super().__init__()
        self.field, self.epsilon, self.create_graph, self.nfe = field, epsilon, create_graph, 0
    def forward(self, t, state):
        self.nfe += 1
        x, _ = state
        with torch.enable_grad():
            x = x.requires_grad_(True)
            velocity = self.field(t, x)
            jte = torch.autograd.grad(velocity, x, self.epsilon, create_graph=self.create_graph,
                                      retain_graph=True)[0]
            trace = (jte * self.epsilon).sum(1)
        return velocity, trace


class SampleRHS(nn.Module):
    def __init__(self, field):
        super().__init__()
        self.field, self.nfe = field, 0
    def forward(self, t, x):
        self.nfe += 1
        return self.field(t, x)


class FFJORD(nn.Module):
    def __init__(self, dimension, width=32, rtol=1e-4, atol=1e-4):
        super().__init__()
        self.dimension, self.field = dimension, VectorField(dimension, width)
        self.rtol, self.atol, self.nfe = rtol, atol, 0
    def log_prob(self, x, epsilon=None):
        if epsilon is None:
            epsilon = torch.randint(0, 2, x.shape, device=x.device).to(x.dtype) * 2 - 1
        rhs = DensityRHS(self.field, epsilon, create_graph=self.training)
        # Integra datos t=1 hacia base t=0; integral de tr(J) es log|dz/dx|.
        ts = x.new_tensor([1.0, 0.0])
        z, logdet = odeint(rhs, (x, x.new_zeros(len(x))), ts, method='dopri5', rtol=self.rtol, atol=self.atol)
        self.nfe = rhs.nfe
        return (-0.5 * (z[-1].square() + LOG2PI)).sum(1) + logdet[-1]
    def sample(self, n):
        p = next(self.parameters())
        z = torch.randn(n, self.dimension, dtype=p.dtype, device=p.device)
        rhs = SampleRHS(self.field)
        values = odeint(rhs, z, z.new_tensor([0.0, 1.0]), method='dopri5', rtol=self.rtol, atol=self.atol)
        self.nfe = rhs.nfe
        return values[-1]


def verify_models(device):
    torch.manual_seed(1315)
    maf = MAF(3, width=12, layers=2).to(device).double()
    # Hacer no triviales las escalas antes de verificar el jacobiano.
    for layer in maf.layers:
        nn.init.normal_(layer.net[-1].weight, std=0.05)
    x = torch.randn(4, 3, device=device, dtype=torch.float64)
    z, logdet = maf.encode(x)
    assert torch.allclose(maf.decode(z), x, atol=1e-9, rtol=1e-9)
    jac = torch.autograd.functional.jacobian(lambda u: maf.encode(u[None])[0][0], x[0])
    assert torch.allclose(torch.linalg.slogdet(jac)[1], logdet[0], atol=1e-9)
    spl = spline_flow(3, 12, 2).to(device)
    u = torch.randn(5, 3, device=device)
    z, ld = spl._transform(u)
    restored, inverse_ld = spl._transform.inverse(z)
    assert torch.allclose(restored, u, atol=2e-5, rtol=2e-5)
    assert torch.allclose(ld + inverse_ld, torch.zeros_like(ld), atol=2e-5)
    outside = torch.full((2, 3), 6.0, device=device)
    assert torch.isfinite(spl.log_prob(outside)).all()
    class DiagonalField(nn.Module):
        def forward(self, t, v):
            return v * v.new_tensor([0.25, -0.4])
    cnf = FFJORD(2, width=8, rtol=1e-7, atol=1e-7).to(device).double().eval()
    cnf.field = DiagonalField()
    point = torch.tensor([[0.7, -0.2]], dtype=torch.float64, device=device)
    lp = cnf.log_prob(point, torch.ones_like(point))
    diagonal = point.new_tensor([0.25, -0.4])
    expected_z = point * torch.exp(-diagonal)
    expected = (-0.5 * (expected_z.square() + LOG2PI)).sum(1) - diagonal.sum()
    assert torch.allclose(lp, expected, rtol=2e-6, atol=2e-6)
    print('Pruebas: MADE e inversa, jacobiano MAF, spline y colas, signo FFJORD en campo lineal: correctos.', flush=True)
    del maf, spl, cnf, x, z, jac, point, lp
    if device.type == 'cuda':
        torch.cuda.empty_cache()


def synchronize(device):
    if device.type == 'cuda':
        torch.cuda.synchronize(device)


def compare(dataset_name, arrays, device, quick, output, model_filter=None):
    train, val, test = (torch.from_numpy(x).to(device) for x in arrays)
    dimension = train.shape[1]
    width, layers, updates, batch = (12, 2, 3, 16) if quick else (32, 3, 1000, 64)
    constructors = {'MAF propio': lambda: MAF(dimension, width, layers),
                    'Spline nflows': lambda: spline_flow(dimension, width, layers),
                    'FFJORD': lambda: FFJORD(dimension, width)}
    if model_filter:
        chosen = {'maf': 'MAF propio', 'spline': 'Spline nflows', 'ffjord': 'FFJORD'}[model_filter]
        constructors = {chosen: constructors[chosen]}
    rows = []
    for name, construct in constructors.items():
        torch.manual_seed(1320)
        model = construct().to(device)
        optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
        batch_rng = torch.Generator().manual_seed(1321)
        model.train()
        train_nfe = 0
        synchronize(device)
        start = time.perf_counter()
        for _ in range(updates):
            indices = torch.randint(len(train), (batch,), generator=batch_rng).to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = -model.log_prob(train[indices]).mean()
            if not torch.isfinite(loss):
                raise FloatingPointError('La NLL no es finita')
            if name == 'FFJORD':
                train_nfe += model.nfe
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 10.0, error_if_nonfinite=True)
            optimizer.step()
        synchronize(device)
        train_seconds = time.perf_counter() - start
        model.eval()
        # FFJORD requiere autograd para la traza incluso en evaluación.
        torch.manual_seed(1322)
        val_nll = float(-model.log_prob(val).detach().mean())
        torch.manual_seed(1323)
        test_nll = float(-model.log_prob(test).detach().mean())
        eval_nfe = model.nfe if name == 'FFJORD' else None
        torch.manual_seed(1324)
        synchronize(device)
        start = time.perf_counter()
        with torch.no_grad():
            samples = model.sample(64)
        synchronize(device)
        sample_seconds = time.perf_counter() - start
        sample_nfe = model.nfe if name == 'FFJORD' else None
        if not torch.isfinite(samples).all() or not np.isfinite([val_nll, test_nll]).all():
            raise FloatingPointError('Las muestras o métricas no son finitas')
        row = {'conjunto': dataset_name, 'modelo': name, 'dimension': dimension,
               'actualizaciones': updates, 'parametros': sum(p.numel() for p in model.parameters()),
               'nll_val': val_nll, 'nll_test': test_nll, 'entrenamiento_s': train_seconds,
               'muestreo_64_s': sample_seconds, 'nfe_train_total': train_nfe if name == 'FFJORD' else None,
               'nfe_test': eval_nfe, 'nfe_muestreo': sample_nfe}
        print(row, flush=True)
        rows.append(row)
        torch.save({'model': model.state_dict(), 'dataset': dataset_name, 'name': name,
                    'dimension': dimension, 'width': width, 'layers': layers,
                    'updates': updates, 'quick': quick}, output / f'{dataset_name}-{name.split()[0]}.pt')
        del model, optimizer, loss, samples
        if device.type == 'cuda':
            torch.cuda.empty_cache()
    return rows


def main():
    quick = os.environ.get('ORYON_QUICK') == '1'
    model_filter = os.environ.get('ORYON_QUICK_MODEL')
    dataset_filter = os.environ.get('ORYON_QUICK_DATASET')
    skip_tests = os.environ.get('ORYON_QUICK_SKIP_TESTS') == '1'
    if not quick and (model_filter or dataset_filter or skip_tests):
        raise ValueError('Los filtros y la omisión de pruebas solo se permiten con ORYON_QUICK=1')
    if model_filter not in (None, 'maf', 'spline', 'ffjord') or dataset_filter not in (None, 'tablero', 'wine'):
        raise ValueError('Filtros quick desconocidos')
    output = Path(os.environ.get('ORYON_OUTPUT_DIR', './comparacion-flujos'))
    output.mkdir(parents=True, exist_ok=True)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    if not skip_tests:
        verify_models(device)
    rows = []
    for name, arrays in datasets(quick).items():
        if dataset_filter is None or dataset_filter == name:
            rows.extend(compare(name, arrays, device, quick, output, model_filter))
    with (output / 'metricas.csv').open('w', encoding='utf-8', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print('La NLL de FFJORD es una estimación con una sonda fija por integración y tolerancias del solver.', flush=True)


if __name__ == '__main__':
    main()
