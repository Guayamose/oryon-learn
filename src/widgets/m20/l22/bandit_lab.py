"""Comparación exacta y muestreada de estimadores de política en un bandido."""
import math

METHODS = ['none', 'independent', 'rloo', 'group', 'standardized']

def estimate(k, group, p, method, independent):
    if method in ('none', 'independent'):
        b = independent if method == 'independent' else 0.
        return (k*(1-b)*(1-p)+(group-k)*b*p)/group
    centered = k*(group-k)/(group*group)
    if method == 'group': return centered
    if method == 'rloo': return centered*group/(group-1)
    if method != 'standardized': raise ValueError('Método desconocido')
    fraction = k/group
    sd = math.sqrt(fraction*(1-fraction))
    return centered/sd if sd else 0.

def distribution(group, p, method, independent):
    rows = [(k, math.comb(group,k)*p**k*(1-p)**(group-k), estimate(k,group,p,method,independent))
            for k in range(group+1)]
    mean = sum(prob*value for _,prob,value in rows)
    variance = sum(prob*(value-mean)**2 for _,prob,value in rows)
    return {'rows':rows,'mean':mean,'variance':variance,'truth':p*(1-p)}

def mulberry32(seed):
    # Misma aritmética entera de 32 bits que rng(seed) del kit.
    mask = 0xffffffff
    a = seed & mask
    while True:
        a = (a+0x6d2b79f5) & mask
        t = ((a^(a >> 15))*(a | 1)) & mask
        t = (t ^ ((t + (((t^(t >> 7))*(t | 61)) & mask)) & mask)) & mask
        yield ((t^(t >> 14)) & mask)/4294967296

def sample(group, p, method, independent, seed, count=2000):
    generator = mulberry32(seed)
    frequencies = [0]*(group+1)
    for _ in range(count):
        k = sum(next(generator) < p for _ in range(group))
        frequencies[k] += 1
    mean = sum(f*estimate(k,group,p,method,independent) for k,f in enumerate(frequencies))/count
    var = sum(f*(estimate(k,group,p,method,independent)-mean)**2 for k,f in enumerate(frequencies))/count
    return {'frequencies':frequencies,'mean':mean,'variance':var,'count':count}

def advantages(rewards, lengths, max_length=100):
    group = len(rewards)
    if group < 2 or group != len(lengths) or any(not isinstance(n,int) or not 1 <= n <= max_length for n in lengths):
        raise ValueError('Grupo o longitudes inválidos')
    identical = all(r == rewards[0] for r in rewards)
    mean = rewards[0] if identical else sum(rewards)/group
    sd = 0. if identical else math.sqrt(sum((r-mean)**2 for r in rewards)/group)
    rows = []
    for r,length in zip(rewards,lengths):
        center = r-mean
        grpo = center/sd if sd else 0.
        rloo = center*group/(group-1)
        rows.append({'reward':r,'length':length,'grpo':grpo,'drgrpo':center,'rloo':rloo,
                     'grpoToken':grpo/(group*length),'drgrpoToken':center/(group*max_length),'rlooToken':rloo/group})
    return {'mean':mean,'sd':sd,'rows':rows}

group, p, baseline, seed = 4, .3, .3, 42
exact = {method:distribution(group,p,method,baseline) for method in METHODS}
drawn = {method:sample(group,p,method,baseline,seed) for method in METHODS}
truth = p*(1-p)
assert abs(exact['none']['mean']-truth) < 1e-12
assert abs(exact['independent']['mean']-truth) < 1e-12
assert abs(exact['rloo']['mean']-truth) < 1e-12
assert abs(exact['group']['mean']-(group-1)/group*truth) < 1e-12
assert len({tuple(value['frequencies']) for value in drawn.values()}) == 1
table = advantages([1.,0.,0.,0.], [10,25,40,60])
assert abs(table['sd']-math.sqrt(3)/4) < 1e-12
assert abs(table['rows'][0]['grpo']-math.sqrt(3)) < 1e-12
assert abs(table['rows'][1]['grpo']+1/math.sqrt(3)) < 1e-12
assert abs(table['rows'][0]['rloo']-1) < 1e-12
assert abs(table['rows'][1]['rloo']+1/3) < 1e-12
uniform = advantages([.1,.1,.1], [1,2,3])
assert uniform['sd'] == 0 and all(row['grpo'] == 0 for row in uniform['rows'])
print('Gradiente verdadero:',truth)
for method in METHODS:
    a,b = exact[method],drawn[method]
    print(method, 'esperanza exacta:',a['mean'],'varianza exacta:',a['variance'],
          'media muestral:',b['mean'],'varianza muestral:',b['variance'])
print('Frecuencias de K en 2000 grupos, semilla 42:',drawn['none']['frequencies'])
print('Tabla para recompensas [1, 0, 0, 0]:',table)
print('Comprobados RLOO, factor (G−1)/G, normalización poblacional y grupo sin variación.')
