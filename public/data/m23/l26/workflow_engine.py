import asyncio,json,math,sqlite3,time,uuid
from dataclasses import dataclass,asdict
from typing import Callable,Awaitable,Any

@dataclass(frozen=True)
class StepResult:
    patch:dict
    input_tokens:int=0
    output_tokens:int=0
    cost:float=0.0

@dataclass(frozen=True)
class Node:
    name:str
    deps:tuple[str,...]
    run:Callable[[dict],Awaitable[dict|StepResult]]
    when:Callable[[dict],bool]=lambda s:True

@dataclass
class WorkflowState:
    question:str
    approved:bool=False
    lex:list[int]|None=None
    dense:list[int]|None=None
    fused:list[int]|None=None
    reviewed:bool=False
    answer:str=''
    historical_prompt_tokens:int=0
    answer_has_citation:bool=False
    diagnostic:str=''

class NeedsApproval(Exception):pass

class Store:
    def __init__(self,path):
        self.db=sqlite3.connect(path)
        self.db.execute('CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY,state TEXT NOT NULL,done TEXT NOT NULL)')
        self.db.execute('CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT,run_id TEXT,node TEXT,event TEXT,data TEXT)')
        self.db.execute('CREATE TABLE IF NOT EXISTS orders (idempotency_key TEXT PRIMARY KEY,payload TEXT NOT NULL,result TEXT NOT NULL)')
        self.db.commit()
    def initialize(self,run_id,state):
        with self.db:self.db.execute('INSERT OR IGNORE INTO runs VALUES (?,?,?)',(run_id,json.dumps(state),json.dumps([])))
    def load(self,run_id):
        row=self.db.execute('SELECT state,done FROM runs WHERE id=?',(run_id,)).fetchone()
        if row is None:raise KeyError(run_id)
        return json.loads(row[0]),set(json.loads(row[1]))
    def checkpoint(self,run_id,state,done,events):
        with self.db:
            self.db.execute('UPDATE runs SET state=?,done=? WHERE id=?',(json.dumps(state,ensure_ascii=False),json.dumps(sorted(done)),run_id))
            self.db.executemany('INSERT INTO events(run_id,node,event,data) VALUES (?,?,?,?)',[(run_id,n,e,json.dumps(d,ensure_ascii=False)) for n,e,d in events])
    def approve(self,run_id):
        state,done=self.load(run_id);state['approved']=True;self.checkpoint(run_id,state,done,[('human','approval',{})])
    def create_order(self,key,payload,fail_after_commit=False):
        # El efecto y la clave comparten una transacción SQLite.
        encoded=json.dumps(payload,sort_keys=True,ensure_ascii=False)
        with self.db:
            row=self.db.execute('SELECT payload,result FROM orders WHERE idempotency_key=?',(key,)).fetchone()
            if row:
                if row[0]!=encoded:raise ValueError('clave reutilizada con otro contenido')
                return json.loads(row[1])
            result={'order_id':key,'status':'created'}
            self.db.execute('INSERT INTO orders VALUES (?,?,?)',(key,encoded,json.dumps(result)))
        if fail_after_commit:raise TimeoutError('respuesta perdida después del commit')
        return result
    def export_jsonl(self,run_id,path):
        rows=self.db.execute('SELECT seq,node,event,data FROM events WHERE run_id=? ORDER BY seq',(run_id,)).fetchall()
        with open(path,'w',encoding='utf8') as f:
            for seq,node,event,data in rows:f.write(json.dumps({'seq':seq,'node':node,'event':event,'data':json.loads(data)},ensure_ascii=False)+'\n')

async def run_graph(nodes,run_id,store,initial,crash_after=None):
    names={n.name for n in nodes}
    if len(names)!=len(nodes) or any(set(n.deps)-names for n in nodes):raise ValueError('grafo inválido')
    store.initialize(run_id,initial);state,done=store.load(run_id)
    while done!=names:
        ready=[n for n in nodes if n.name not in done and set(n.deps)<=done]
        if not ready:raise ValueError('ciclo o dependencia imposible')
        flags={n.name:n.when(state) for n in ready}
        active=[n for n in ready if flags[n.name]];skipped=[n for n in ready if not flags[n.name]]
        snapshot=json.loads(json.dumps(state));start=time.perf_counter()
        try:outputs=await asyncio.gather(*(n.run(json.loads(json.dumps(snapshot))) for n in active))
        except NeedsApproval:
            store.checkpoint(run_id,state,done,[('approval','interrupt',{})]);return {'status':'paused','state':state}
        results=[out if isinstance(out,StepResult) else StepResult(out) for out in outputs]
        if any(not isinstance(r.patch,dict) or type(r.input_tokens) is not int or type(r.output_tokens) is not int or r.input_tokens<0 or r.output_tokens<0 or type(r.cost) not in (int,float) or not math.isfinite(r.cost) or r.cost<0 for r in results):
            raise ValueError('resultado o coste de nodo inválido')
        patches=[r.patch for r in results]
        keys=[k for patch in patches for k in patch]
        if len(set(keys))!=len(keys):raise ValueError('ramas escriben la misma clave')
        for patch in patches:state.update(patch)
        done.update(n.name for n in ready)
        elapsed=time.perf_counter()-start
        events=[(n.name,'completed',{'batch_seconds':elapsed,'patch_keys':list(r.patch),'input_tokens':r.input_tokens,'output_tokens':r.output_tokens,'cost':r.cost}) for n,r in zip(active,results)]
        events += [(n.name,'skipped',{}) for n in skipped]
        store.checkpoint(run_id,state,done,events)
        if crash_after and crash_after in done:raise RuntimeError('fallo inyectado tras checkpoint')
    return {'status':'complete','state':state}

