"""Motor educativo de barras: ejecución hipotética y contabilidad de coste medio."""
from dataclasses import dataclass, field
import heapq
import math

@dataclass(order=True)
class Event:
    time: int
    phase: int
    sequence: int
    kind: str = field(compare=False)
    payload: object = field(compare=False)

class Queue:
    def __init__(self): self.heap=[]; self.sequence=0
    def push(self,time,phase,kind,payload):
        event=Event(time,phase,self.sequence,kind,payload)
        self.sequence+=1; heapq.heappush(self.heap,event)
    def pop(self): return heapq.heappop(self.heap)
    def __bool__(self): return bool(self.heap)

@dataclass
class Portfolio:
    cash: float
    positions: dict = field(default_factory=dict)
    basis: dict = field(default_factory=dict)
    realized: float = 0.
    fees: float = 0.
    dividends: float = 0.

    def fill(self,symbol,quantity,price,fee=0.):
        if not all(math.isfinite(x) for x in (quantity,price,fee)) or price<=0 or fee<0:
            raise ValueError('Fill inválido')
        old=self.positions.get(symbol,0.)
        avg=self.basis.get(symbol,0.)
        new=old+quantity
        if old*quantity<0:
            closed=min(abs(old),abs(quantity))
            self.realized += closed*(price-avg)*(1 if old>0 else -1)
        if old==0 or old*quantity>0:
            basis=(abs(old)*avg+abs(quantity)*price)/abs(new) if new else 0.
        elif new==0: basis=0.
        elif old*new<0: basis=price
        else: basis=avg
        self.cash-=quantity*price+fee
        self.positions[symbol]=new; self.basis[symbol]=basis; self.fees+=fee

    def dividend(self,symbol,per_share):
        amount=self.positions.get(symbol,0.)*per_share
        self.cash+=amount; self.dividends+=amount
    def nav(self,marks):
        return self.cash+sum(q*marks[s] for s,q in self.positions.items() if q)
    def unrealized(self,marks):
        return sum(q*(marks[s]-self.basis[s]) for s,q in self.positions.items() if q)

@dataclass
class Order:
    symbol: str
    quantity: float
    kind: str = 'market'
    limit: float | None = None
    remaining: float | None = None
    status: str = 'new'
    def __post_init__(self):
        if not math.isfinite(self.quantity) or self.quantity==0: raise ValueError('Cantidad inválida')
        if self.kind not in ('market','limit','close'): raise ValueError('Tipo inválido')
        if self.kind=='limit' and (self.limit is None or not math.isfinite(self.limit) or self.limit<=0): raise ValueError('Límite inválido')
        self.remaining=self.quantity

def execute(order,bar,capacity=float('inf')):
    """Una oportunidad por barra; el toque OHLC no garantiza un fill real."""
    if order.status in ('filled','cancelled'): return None
    o,h,l,c=(bar[k] for k in ('open','high','low','close'))
    if not (0<l<=min(o,c)<=max(o,c)<=h) or capacity<0: raise ValueError('Barra/capacidad inválida')
    q=order.remaining
    if order.kind=='market': price=o
    elif order.kind=='close': price=c
    elif q>0:
        if l>order.limit: order.status='open'; return None
        price=min(o,order.limit)
    else:
        if h<order.limit: order.status='open'; return None
        price=max(o,order.limit)
    filled=math.copysign(min(abs(q),capacity),q)
    if filled==0: order.status='open'; return None
    order.remaining-=filled
    order.status='filled' if abs(order.remaining)<1e-12 else 'partial'
    return filled,price

def cancel(order):
    if order.status!='filled': order.status='cancelled'

class Engine:
    """Procesa mercado, señal, orden y barras; el orden de fases es explícito."""
    def __init__(self,portfolio):
        self.portfolio=portfolio; self.queue=Queue(); self.pending=[]; self.trace=[]; self.marks={}
    def schedule(self,time,phase,kind,payload): self.queue.push(time,phase,kind,payload)
    def run(self):
        while self.queue:
            event=self.queue.pop(); self.trace.append((event.time,event.phase,event.kind))
            if event.kind=='market':
                symbol,price=event.payload; self.marks[symbol]=price
            elif event.kind=='signal':
                # La función solo recibe marcas ya procesadas; sus órdenes pasan a la fase siguiente.
                for order in event.payload(dict(self.marks),self.portfolio):
                    self.queue.push(event.time,event.phase+1,'order',order)
            elif event.kind=='order':
                self.pending.append(event.payload)
            elif event.kind=='bar':
                symbol,bar,capacity=event.payload
                left=capacity
                for order in self.pending:
                    if order.symbol!=symbol or order.status in ('filled','cancelled'): continue
                    result=execute(order,bar,left)
                    if result:
                        qty,price=result; self.portfolio.fill(symbol,qty,price)
                        left-=abs(qty)
            elif event.kind=='dividend':
                symbol,amount=event.payload; self.portfolio.dividend(symbol,amount)
            else: raise ValueError('Evento desconocido')
        return self.portfolio

def rebalance(portfolio,targets,marks):
    """Objetivos simultáneos a precios conocidos; sin costes, fracciones admitidas."""
    equity=portfolio.nav(marks)
    for symbol,weight in targets.items():
        target=equity*weight/marks[symbol]
        portfolio.fill(symbol,target-portfolio.positions.get(symbol,0.),marks[symbol])
