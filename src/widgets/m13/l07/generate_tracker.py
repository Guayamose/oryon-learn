"""Experimento sintético reproducible de clasificación lineal con pérdida rampa."""
import json
from pathlib import Path
import numpy as np

rng = np.random.default_rng(1307)
result = []
for d in (2, 10, 50):
    x = rng.normal(size=(5000, d))
    x /= np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1)
    y = np.where(x[:, 0] + rng.normal(scale=0.05, size=len(x)) >= 0, 1, -1)
    for n in (50, 100, 200, 500, 1000, 3000):
        train, test = x[:n], x[3000:]
        direction = np.mean(y[:n, None] * train, axis=0)
        direction /= np.linalg.norm(direction)
        for B in (0.25, 1, 4):
            w = B * direction
            empirical = np.clip(1-y[:n]*(train@w), 0, 1).mean()
            testerr = np.mean(y[3000:]*(test@w) <= 0)
            complexity_upper = B*np.sqrt(np.sum(train**2))/n
            bound = empirical + 2*complexity_upper + 3*np.sqrt(np.log(40)/(2*n))
            result.append(dict(d=d,n=n,B=B,loss=float(empirical),test=float(testerr),bound=float(bound),complexity_upper=float(complexity_upper)))
Path(__file__).with_name('tracker.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
