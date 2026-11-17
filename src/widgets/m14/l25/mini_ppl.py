"""Un PPL mínimo para variables normales y manejadores componibles."""
import numpy as np

_stack=[]

class Normal:
    def __init__(self,loc,scale):
        self.loc=np.asarray(loc);self.scale=np.asarray(scale)
        if np.any(self.scale<=0):raise ValueError('scale debe ser positiva')
    def sample(self,rng):return rng.normal(self.loc,self.scale)
    def log_prob(self,value):
        z=(np.asarray(value)-self.loc)/self.scale
        return -.5*z*z-np.log(self.scale)-.5*np.log(2*np.pi)

class Handler:
    def __enter__(self):_stack.append(self);return self
    def __exit__(self,*exc):
        if _stack[-1] is not self:raise RuntimeError('orden de manejadores inválido')
        _stack.pop()
    def process(self,msg):pass
    def postprocess(self,msg):pass

class seed(Handler):
    def __init__(self,value):self.rng=np.random.default_rng(value)
    def process(self,msg):
        if msg['rng'] is None:msg['rng']=self.rng

class condition(Handler):
    def __init__(self,values):self.values=values
    def process(self,msg):
        if msg['value'] is None and msg['name'] in self.values:
            msg['value']=self.values[msg['name']];msg['observed']=True

class substitute(Handler):
    def __init__(self,values):self.values=values
    def process(self,msg):
        if msg['value'] is None and msg['name'] in self.values:msg['value']=self.values[msg['name']]

class trace(Handler):
    def __init__(self):self.sites={}
    def postprocess(self,msg):
        if msg['name'] in self.sites:raise ValueError('nombre de sitio repetido')
        self.sites[msg['name']]={'value':np.array(msg['value'],copy=True),'observed':msg['observed'],
            'log_prob':float(np.sum(msg['dist'].log_prob(msg['value'])))}
    def log_joint(self):return sum(site['log_prob'] for site in self.sites.values())

def sample(name,dist,obs=None):
    msg={'name':name,'dist':dist,'value':obs,'observed':obs is not None,'rng':None}
    for handler in reversed(_stack):handler.process(msg)
    if msg['value'] is None:
        if msg['rng'] is None:raise RuntimeError('falta seed para un sitio aleatorio')
        msg['value']=dist.sample(msg['rng'])
    for handler in _stack:handler.postprocess(msg)
    return msg['value']

def normal_model(n=3):
    mu=sample('mu',Normal(0.,1.))
    values=sample('y',Normal(np.full(n,mu),1.))
    return mu,values
