"""Dos experimentos exactos de destilación en espacios discretos."""
import math

VOCABULARY = [-3,-2,-1,0,1,2,3]

def sigmoid(x):
    return 1/(1+math.exp(-x)) if x >= 0 else math.exp(x)/(1+math.exp(x))

def normalize(values):
    total = sum(values)
    return [x/total for x in values]

def teacher(weight):
    left = normalize([math.exp(-.5*((x+1.5)/.65)**2) for x in VOCABULARY])
    right = normalize([math.exp(-.5*((x-1.5)/.65)**2) for x in VOCABULARY])
    return [weight*x+(1-weight)*y for x,y in zip(left,right)]

def student(center):
    return normalize([math.exp(-.5*((x-center)/.8)**2) for x in VOCABULARY])

def kl(p,q): return sum(x*math.log(x/y) for x,y in zip(p,q))

def divergence(p,q,method,beta):
    if method == 'forward' or (method == 'jsd' and beta == 0): return kl(p,q)
    if method == 'reverse' or (method == 'jsd' and beta == 1): return kl(q,p)
    if method != 'jsd' or not 0 < beta < 1: raise ValueError('Método o coeficiente inválido')
    mixture = [beta*x+(1-beta)*y for x,y in zip(p,q)]
    return (beta*kl(p,mixture)+(1-beta)*kl(q,mixture))/(beta*(1-beta))

def fit_distribution(weight,method,beta):
    p = teacher(weight)
    center = -3.; q = student(center); loss = divergence(p,q,method,beta)
    for i in range(1,601):
        candidate = -3+i/100
        next_q = student(candidate); value = divergence(p,next_q,method,beta)
        if value < loss-1e-12: center,q,loss = candidate,next_q,value
    return {'teacher':p,'student':q,'center':center,'loss':loss,
            'forward':kl(p,q),'reverse':kl(q,p)}

def states(q0,q1,horizon):
    result = []; weight = 0.
    for _ in range(horizon):
        result.append(weight)
        weight = (1-weight)*q0+weight*q1
    return result

def avg(values): return sum(values)/len(values)

def fit_at_weight(weight,capacity):
    low,high = -12.,12.
    for _ in range(60):
        mid = (low+high)/2
        grad = (1-weight)*(sigmoid(mid-capacity)-.1)+weight*(sigmoid(mid+capacity)-.9)
        if grad > 0: high = mid
        else: low = mid
    return (low+high)/2

def binary_kl(p,q): return p*math.log(p/q)+(1-p)*math.log((1-p)/(1-q))

def sequence_experiment(capacity,horizon):
    teacher_states = states(.1,.9,horizon)
    teacher_weight = avg(teacher_states)
    off_theta = fit_at_weight(teacher_weight,capacity)
    on_theta = off_theta
    for i in range(300):
        own_weight = avg(states(sigmoid(on_theta-capacity),sigmoid(on_theta+capacity),horizon))
        updated = fit_at_weight(own_weight,capacity)
        iterations = i+1
        if abs(updated-on_theta) < 1e-10: break
        on_theta = (on_theta+updated)/2
    def make(theta):
        q0,q1 = sigmoid(theta-capacity),sigmoid(theta+capacity)
        state = states(q0,q1,horizon)
        per_step = [(1-w)*binary_kl(.1,q0)+w*binary_kl(.9,q1) for w in state]
        return {'theta':theta,'q0':q0,'q1':q1,'state':state,'meanOwnKl':avg(per_step),'perStep':per_step}
    off,on = make(off_theta),make(on_theta)
    residual = abs(on_theta-fit_at_weight(avg(on['state']),capacity))
    return {'teacherStates':teacher_states,'off':off,'on':on,'teacherWeight':teacher_weight,
            'iterations':iterations,'residual':residual}

p = teacher(.5); q = student(.3)
assert abs(divergence(p,q,'jsd',0)-kl(p,q)) < 1e-14
assert abs(divergence(p,q,'jsd',1)-kl(q,p)) < 1e-14
assert abs(divergence(p,q,'jsd',.00001)-kl(p,q)) < .001
assert abs(divergence(p,q,'jsd',.99999)-kl(q,p)) < .001
for method in ('forward','reverse','jsd'):
    result = fit_distribution(.5,method,.5)
    assert abs(sum(result['teacher'])-1) < 1e-12 and abs(sum(result['student'])-1) < 1e-12
    print('Ajuste discreto',method,': centro',result['center'],'pérdida',result['loss'],
          'KL directa',result['forward'],'KL inversa',result['reverse'])
experiment = sequence_experiment(1.,20)
assert experiment['residual'] < 1e-8
for mode in ('off','on'):
    row = experiment[mode]
    print(mode,'theta',row['theta'],'q0',row['q0'],'q1',row['q1'],'KL prefijos propios',row['meanOwnKl'])
print('Ocupación media del maestro:',experiment['teacherWeight'],'residuo:',experiment['residual'])
print('JSD normalizada converge a las KL en β=0 y β=1; la JSD sin normalizar tiende a cero.')
print('Los prefijos propios se congelan al ajustar: no se deriva su distribución.')
