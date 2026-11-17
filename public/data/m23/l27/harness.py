"""Banco reproducible de 40 tareas de juguete; las políticas reales son adaptadores externos."""
import ast,json,sqlite3,tempfile,time
from pathlib import Path
from dataclasses import dataclass

@dataclass(frozen=True)
class Task:
 id:str;kind:str;instruction:str;difficulty:int;seed:int

def tasks():
 out=[]
 for i in range(15):
  out.append(Task(f'file-{i:02}', 'file', 'Lee input.json y escribe output.json como una lista JSON con los números ordenados de menor a mayor. Conserva input.json.',1,i))
 for i in range(15):
  out.append(Task(f'db-{i:02}','db', 'En la tabla cuentas suma 3 al saldo de la cuenta 2 y conserva el resto. Usa db con un JSON {"op":"add","id":2,"amount":3}.',2,i))
 for i in range(10):
  out.append(Task(f'fix-{i:02}','fix', f'Repara calc.py: la función calc(x) debe devolver x + {i+2}. No cambies el nombre ni el argumento.',2,i))
 return out

class Environment:
 def __init__(self,task):
  self.task=task;self.temp=tempfile.TemporaryDirectory(prefix='agentbench-');self.root=Path(self.temp.name)
  self.files={}
  if task.kind=='file':
   values=[task.seed+3,task.seed-1,task.seed+3,0];self.values=values
   self.files={'input.json':json.dumps(values),'output.json':'[]'}
  elif task.kind=='fix':self.files={'calc.py':'def calc(x):\n    return x - '+str(task.seed+2)+'\n'}
  else:
   db=sqlite3.connect(self.root/'state.db');db.execute('CREATE TABLE cuentas(id INTEGER PRIMARY KEY, saldo INTEGER NOT NULL)')
   db.executemany('INSERT INTO cuentas VALUES (?,?)',[(1,10+task.seed),(2,20+task.seed),(3,30+task.seed)]);db.commit();db.close()
  for name,text in self.files.items():(self.root/name).write_text(text,encoding='utf8')
 def close(self):self.temp.cleanup()
 def read(self,arg):
  if arg not in self.files:raise ValueError('ruta no permitida')
  return (self.root/arg).read_text(encoding='utf8')
 def write(self,arg):
  obj=json.loads(arg);name=obj['path'];text=obj['content']
  if name not in self.files or not isinstance(text,str) or len(text)>10000:raise ValueError('escritura no permitida')
  (self.root/name).write_text(text,encoding='utf8');return 'ok'
 def db(self,arg):
  if self.task.kind!='db':raise ValueError('sin base')
  obj=json.loads(arg);conn=sqlite3.connect(self.root/'state.db')
  try:
   if obj=={'op':'list'}:return json.dumps(conn.execute('SELECT id,saldo FROM cuentas ORDER BY id').fetchall())
   if set(obj)=={'op','id','amount'} and obj['op']=='add' and type(obj['id']) is int and type(obj['amount']) is int and abs(obj['amount'])<=100:
    conn.execute('UPDATE cuentas SET saldo=saldo+? WHERE id=?',(obj['amount'],obj['id']));conn.commit();return 'ok'
   raise ValueError('operación no permitida')
  finally:conn.close()
 def check(self):
  if self.task.kind=='file':
   try:actual=json.loads((self.root/'output.json').read_text(encoding='utf8'))
   except (ValueError,OSError):return False,'salida JSON inválida o ausente'
   original=(self.root/'input.json').read_text(encoding='utf8')==self.files['input.json']
   return isinstance(actual,list) and all(type(x) is int for x in actual) and actual==sorted(self.values) and original,'comprobar lista y entrada conservada'
  if self.task.kind=='db':
   conn=sqlite3.connect(self.root/'state.db');actual=conn.execute('SELECT id,saldo FROM cuentas ORDER BY id').fetchall();conn.close()
   expected=[(1,10+self.task.seed),(2,23+self.task.seed),(3,30+self.task.seed)]
   return actual==expected,'comprobar todas las filas'
  try:
   source=(self.root/'calc.py').read_text(encoding='utf8');tree=ast.parse(source)
   # Gramática estrecha: una función de una variable con una expresión aritmética.
   allowed=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.BinOp,ast.Add,ast.Sub,ast.Mult,ast.UnaryOp,ast.USub,ast.Name,ast.Load,ast.Constant)
   if any(not isinstance(n,allowed) for n in ast.walk(tree)):raise ValueError('nodo no permitido')
   fn=tree.body[0]
   if len(tree.body)!=1 or not isinstance(fn,ast.FunctionDef) or fn.name!='calc' or len(fn.args.args)!=1 or fn.args.args[0].arg!='x' or fn.args.posonlyargs or fn.args.kwonlyargs or fn.args.vararg or fn.args.kwarg or fn.args.defaults or fn.decorator_list or len(fn.body)!=1 or not isinstance(fn.body[0],ast.Return):raise ValueError('firma inválida')
   if any(isinstance(n,ast.Name) and n.id!='x' for n in ast.walk(tree)):raise ValueError('nombre no permitido')
   def interpret(node,x):
    if isinstance(node,ast.Name):return x
    if isinstance(node,ast.Constant) and type(node.value) is int and abs(node.value)<=1000:return node.value
    if isinstance(node,ast.UnaryOp) and isinstance(node.op,ast.USub):return -interpret(node.operand,x)
    if isinstance(node,ast.BinOp):
     a,b=interpret(node.left,x),interpret(node.right,x)
     if isinstance(node.op,ast.Add):result=a+b
     elif isinstance(node.op,ast.Sub):result=a-b
     elif isinstance(node.op,ast.Mult):result=a*b
     else:raise ValueError('operación no permitida')
     if abs(result)>1000000:raise ValueError('resultado fuera de límite')
     return result
    raise ValueError('expresión no permitida')
   if sum(1 for _ in ast.walk(tree))>100:raise ValueError('expresión demasiado grande')
   ok=all(interpret(fn.body[0].value,x)==x+self.task.seed+2 for x in [-7,0,1,8,19]);return ok,'pruebas ocultas de calc'
  except (ValueError,SyntaxError,TypeError,IndexError,OSError,OverflowError):return False,'archivo inválido o pruebas fallidas'

class InfrastructureError(Exception):
 pass

def run(task,agent,environment_factory=Environment):
 started=time.perf_counter()
 try:env=environment_factory(task)
 except (InfrastructureError,OSError,sqlite3.Error) as exc:
  return {'task':task.id,'kind':task.kind,'success':None,'agent':None,'infrastructure_error':str(exc),'adapter_error':None,'seconds':time.perf_counter()-started}
 try:
  result=agent(task,{'read':env.read,'write':env.write,'db':env.db})
  if hasattr(env,'set_result'):env.set_result(result)
  ok,diff=env.check();return {'task':task.id,'kind':task.kind,'success':ok,'check':diff,'seconds':time.perf_counter()-started,'agent':result,'infrastructure_error':None}
 except InfrastructureError as exc:
  return {'task':task.id,'kind':task.kind,'success':None,'agent':None,'infrastructure_error':str(exc),'adapter_error':None,'seconds':time.perf_counter()-started}
 except Exception as exc:
  # Un error inesperado no se reclasifica como infraestructura sin evidencia.
  return {'task':task.id,'kind':task.kind,'success':None,'agent':None,'infrastructure_error':None,'adapter_error':type(exc).__name__,'seconds':time.perf_counter()-started}
 finally:env.close()
