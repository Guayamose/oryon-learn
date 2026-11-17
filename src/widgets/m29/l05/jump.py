"""SSA directo y tau-leaping con rechazo de estados negativos."""
import numpy as np

def _validate(x0,stoich,t_end):
    rawx=np.asarray(x0);rawS=np.asarray(stoich)
    if not np.all(np.isfinite(rawx)) or not np.all(np.isfinite(rawS)) or np.any(rawx!=np.floor(rawx)) or np.any(rawS!=np.floor(rawS)): raise ValueError('se requieren conteos enteros')
    x=rawx.astype(int).copy();S=rawS.astype(int)
    if x.ndim!=1 or S.ndim!=2 or S.shape[1]!=len(x) or np.any(x<0) or not np.isfinite(t_end) or t_end<0: raise ValueError('dimensiones o estado inválidos')
    return x,S

def _rates(propensities,x,S):
    a=np.asarray(propensities(x),dtype=float)
    if a.shape!=(len(S),) or np.any(a<0) or not np.all(np.isfinite(a)): raise ValueError('propensiones inválidas')
    if np.any((a>0)&np.any(x+S<0,axis=1)): raise ValueError('una reacción habilitada produce población negativa')
    return a

def gillespie(x0,stoich,propensities,t_end,rng,max_events=1_000_000):
    x,S=_validate(x0,stoich,t_end);t=0.;times=[t];states=[x.copy()]
    for _ in range(max_events):
        a=_rates(propensities,x,S);a0=a.sum()
        if a0==0: break
        wait=rng.exponential(1/a0)
        if t+wait>t_end: break
        reaction=min(np.searchsorted(np.cumsum(a),rng.random()*a0,side='right'),len(a)-1)
        t+=wait;x=x+S[reaction];times.append(t);states.append(x.copy())
    else: raise RuntimeError('límite de eventos alcanzado')
    return np.asarray(times),np.asarray(states)

def sample_path(times,states,grid,t_end):
    """Estado constante a la derecha de cada evento; no interpola linealmente."""
    grid=np.asarray(grid)
    if np.any(grid>t_end): raise ValueError('tiempo posterior al horizonte simulado')
    idx=np.searchsorted(times,grid,side='right')-1
    if np.any(idx<0): raise ValueError('tiempo anterior al estado inicial')
    return states[idx]

def tau_leap(x0,stoich,propensities,t_end,rng,tau_max=.2,epsilon=.1,max_steps=1_000_000):
    """Paso limitado por deriva/varianza; rechaza y reduce saltos negativos.

    Es aproximado. Rechazar propuestas modifica la ley: positividad no equivale a exactitud.
    """
    x,S=_validate(x0,stoich,t_end);t=0.;times=[t];states=[x.copy()];rejections=0
    if tau_max<=0 or epsilon<=0: raise ValueError('parámetros inválidos')
    for _ in range(max_steps):
        if t>=t_end: break
        a=_rates(propensities,x,S)
        if a.sum()==0: break
        mu=a@S;var=a@(S*S);limit=epsilon*np.maximum(x,1)
        candidates=[tau_max,t_end-t]
        candidates.extend((limit[np.abs(mu)>0]/np.abs(mu[np.abs(mu)>0])).tolist())
        candidates.extend(((limit[var>0]**2)/var[var>0]).tolist())
        tau=min(candidates)
        for attempt in range(30):
            proposed=x+rng.poisson(a*tau)@S
            if np.all(proposed>=0): break
            tau/=2;rejections+=1
        else: raise RuntimeError('rechazos excesivos; usa SSA')
        if tau<=np.finfo(float).eps*max(1.,t): raise RuntimeError('paso demasiado pequeño; usa SSA')
        t+=tau;x=proposed;times.append(t);states.append(x.copy())
    else: raise RuntimeError('límite de pasos alcanzado')
    return np.asarray(times),np.asarray(states),rejections
