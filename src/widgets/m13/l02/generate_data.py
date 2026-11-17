import json
from pathlib import Path
import numpy as np
from numpy.polynomial.legendre import legvander, leggauss
from scipy.spatial import cKDTree
from scipy.special import expit, xlogy

g = np.random.default_rng(1302)
xq, wq = leggauss(400)
wq /= 2
target = lambda x: np.sin(np.pi * x)
sigma = .3
degrees = [0, 1, 2, 3, 4, 5]
sizes = [20, 40, 80, 160, 320]
polys = []
for degree in degrees:
    Vq = legvander(xq, degree)
    coeff = np.linalg.solve(Vq.T @ (wq[:, None] * Vq), Vq.T @ (wq * target(xq)))
    approx = float(np.sum(wq * (Vq @ coeff - target(xq)) ** 2))
    for n in sizes:
        errors = []
        for _ in range(200):
            x = g.uniform(-1, 1, n)
            y = target(x) + g.normal(0, sigma, n)
            fitted = np.linalg.lstsq(legvander(x, degree), y, rcond=None)[0]
            errors.append(float(np.sum(wq * (Vq @ fitted - Vq @ coeff) ** 2)))
        polys.append(dict(degree=degree, n=n, approximation=approx, estimation=float(np.mean(errors)), noise=sigma**2, reps=len(errors)))

knn = []
test_x = (np.arange(2048) + .5) / 2048
for freq in [1, 3, 7]:
    expected = .1 + .8 * (np.sin(2*np.pi*freq*test_x) >= 0)
    for n in [32, 64, 128, 256, 512, 1024]:
        losses = []
        for _ in range(50):
            x = g.uniform(0,1,n)
            eta = .1 + .8 * (np.sin(2*np.pi*freq*x) >= 0)
            y = (g.uniform(size=n) < eta).astype(int)
            k = max(1, int(np.sqrt(n)))
            idx = cKDTree(x[:,None]).query(test_x[:,None],k=k)[1]
            prediction = np.mean(y[idx],axis=1) >= .5
            losses.append(float(np.mean(np.where(prediction,1-expected,expected))))
        knn.append(dict(freq=freq,n=n,k=k,risk=float(np.mean(losses)),reps=len(losses)))

# Logistic loss: model is correctly specified, so approximation is zero.
eta = expit(3*xq)
def population(w):
    return float(np.sum(wq*(np.logaddexp(0,w*xq)-eta*w*xq)))
bayes = population(3.)
logistic = []
for n in [32,64,128,256,512,1024,2048,4096,8192]:
    estimates=[]; optim=[]; passes=8192//n
    for _ in range(80):
        x=g.uniform(-1,1,n); y=(g.uniform(size=n)<expit(3*x)).astype(float)
        w=0.
        for _ in range(40):
            p=expit(w*x); grad=np.mean((p-y)*x); hess=np.mean(p*(1-p)*x*x)
            delta=grad/max(hess,1e-12); w-=delta
            if abs(delta)<1e-9:break
        erm=w
        w=0.
        for _ in range(passes):
            for j in g.permutation(n):
                w -= .1*(expit(w*x[j])-y[j])*x[j]
        estimates.append(population(erm)-bayes)
        optim.append(population(w)-population(erm))
    logistic.append(dict(n=n,passes=passes,budget=n*passes,estimation=float(np.mean(estimates)),optimization=float(np.mean(optim)),noise=bayes,reps=len(estimates)))

out=dict(seed=1302,quadrature=400,polys=polys,knn=knn,logistic=logistic)
path=Path('src/widgets/m13/l02/data.json');path.parent.mkdir(parents=True,exist_ok=True)
path.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('saved',path,'polys',len(polys),'knn',len(knn),'logistic',len(logistic))
