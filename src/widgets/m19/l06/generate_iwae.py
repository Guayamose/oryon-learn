"""Reproduce las curvas IWAE del widget, en CPU y por bloques.

Modelo: z ~ N(0,1), x|z ~ N(z,1), x=2; propuesta q(z|x)=N(mu,1)
con mu=0. El gradiente usa la reparametrización z=mu+epsilon.
"""
from pathlib import Path
import json
import math
import numpy as np

KS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]
REPLICATES = 60000
BATCH = 500
SEED = 191906


def main():
    random = np.random.default_rng(SEED)
    out = []
    for k in KS:
        totals = np.zeros(4, dtype=np.float64)
        for start in range(0, REPLICATES, BATCH):
            size = min(BATCH, REPLICATES - start)
            z = random.normal(size=(size, k))
            # log p(x,z) - log q(z|x), q=N(0,1).
            logw = -0.5 * (math.log(2 * math.pi) + (2 - z) ** 2)
            maximum = logw.max(axis=1, keepdims=True)
            weights = np.exp(logw - maximum)
            sumw = weights.sum(axis=1)
            log_average = maximum[:, 0] + np.log(sumw / k)
            # q(mu+eps | mu) no cambia con mu: d/dmu log w = x-2z.
            grad = (weights * (2 - 2 * z)).sum(axis=1) / sumw
            totals += [log_average.sum(), (log_average ** 2).sum(), grad.sum(), (grad ** 2).sum()]
        mean, second, gmean, gsecond = totals / REPLICATES
        sd = math.sqrt(max(0, second - mean * mean))
        gsd = math.sqrt(max(0, gsecond - gmean * gmean))
        out.append({'k': k, 'mean': mean, 'sd': sd, 'gmean': gmean, 'gsd': gsd, 'snr': abs(gmean) / gsd})
    path = Path(__file__).with_name('iwae-data.json')
    path.write_text(json.dumps({'seed': SEED, 'replicates': REPLICATES, 'points': out}, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
