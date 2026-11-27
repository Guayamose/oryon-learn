"""Horizontes exploratorios de m23-l27 con duraciones subjetivas, no observadas."""
import json
from collections import defaultdict
from pathlib import Path
import numpy as np
from scipy.optimize import minimize


def fit(x, successes, trials):
    x=np.asarray(x,float); successes=np.asarray(successes,float); trials=np.asarray(trials,float)
    if successes.sum() == 0 or successes.sum() == trials.sum():
        return None
    # Separación completa o cuasicompleta: el MLE no es finito, aunque
    # un optimizador pueda detenerse con gradiente pequeño y coeficientes grandes.
    positive=x[successes>0]; negative=x[successes<trials]
    if positive.max() <= negative.min() or negative.max() <= positive.min():
        return None
    def objective(z):
        linear=z[0]+z[1]*x
        return float(np.sum(trials*np.logaddexp(0,linear)-successes*linear))
    def gradient(z):
        linear=np.clip(z[0]+z[1]*x,-40,40)
        difference=trials/(1+np.exp(-linear))-successes
        return np.array([difference.sum(), np.dot(difference,x)])
    result=minimize(objective,[0.,0.],jac=gradient,method='BFGS',options={'gtol':1e-7,'maxiter':300})
    if np.linalg.norm(gradient(result.x))>1e-4 or max(abs(result.x))>25 or result.x[1]>=-1e-8:
        return None
    return tuple(result.x)


def analyze(rows, variant, seed=28, draws=1000):
    grouped=defaultdict(list); kinds={}
    for row in rows:
        if row['variant']==variant:
            if type(row['success']) is not bool:
                raise ValueError('unclassified run')
            grouped[row['task']].append(int(row['success']))
            kinds[row['task']]=row['kind']
    if len(grouped)!=40 or any(len(v)!=5 for v in grouped.values()):
        raise ValueError('expected 40 tasks and five attempts each')
    # Juicio del autor: resolver un archivo 4, modificar SQLite 2,
    # reparar una función 8 minutos. No son mediciones de personas.
    estimated={'file':4., 'db':2., 'fix':8.}
    keys=sorted(grouped)
    xs=np.array([np.log2(estimated[kinds[k]]) for k in keys])
    data=[np.array(grouped[k],int) for k in keys]
    original=fit(xs,[a.sum() for a in data],[len(a) for a in data])
    rng=np.random.default_rng(seed); log_horizons=[]
    for _ in range(draws):
        indices=rng.integers(0,len(keys),size=len(keys))
        x=xs[indices]
        success=[int(rng.choice(data[i],size=len(data[i]),replace=True).sum()) for i in indices]
        coefficients=fit(x,success,[len(data[i]) for i in indices])
        if coefficients is not None:
            log_horizons.append(-coefficients[0]/coefficients[1])
    interval=np.percentile(log_horizons,[2.5,97.5]).tolist() if len(log_horizons)>=20 else None
    return {'variant':variant,'task_count':len(keys),'attempts_per_task':5,
            'duration_estimates_minutes':estimated,'duration_source':'subjective assistant estimates, not human observations',
            'coefficients':original,'log2_horizon':None if original is None else -original[0]/original[1],
            'bootstrap_log2_interval_conditional':interval,'bootstrap_retained':len(log_horizons),'bootstrap_draws':draws,
            'caveat':'Repeated templates and extrapolation beyond observed durations limit interpretation.'}


if __name__ == '__main__':
    local=Path(__file__).with_name('agent-runs.json')
    path=local if local.exists() else next((p/'public/data/m23/l27/agent-runs.json' for p in Path(__file__).resolve().parents if (p/'public/data/m23/l27/agent-runs.json').exists()), None)
    if path is None: raise FileNotFoundError('download agent-runs.json alongside this script')
    rows=json.loads(path.read_text(encoding='utf-8'))
    for variant in ('react','una_llamada'):
        print(json.dumps(analyze(rows,variant),ensure_ascii=False))
