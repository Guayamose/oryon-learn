"""Biblioteca de planes aritméticos con herramientas cerradas, sin ejecutar código del modelo."""
import json
import random
import re

SKILLS=(
    {'id':'add_add','description':'Primero sumar; después sumar.',
     'markers':('sumar','después sumar'),'ops':('add','add')},
    {'id':'sub_add','description':'Primero restar; después sumar.',
     'markers':('restar','después sumar'),'ops':('sub','add')},
    {'id':'add_mul','description':'Primero sumar; después multiplicar.',
     'markers':('sumar','después multiplicar'),'ops':('add','mul')},
    {'id':'mul_sub','description':'Primero multiplicar; después restar.',
     'markers':('multiplicar','después restar'),'ops':('mul','sub')},
)

def make_tasks(seed=3034,development_per_skill=4,test_per_skill=8):
    rng=random.Random(seed);used=set();development=[];test=[]
    for target,count in ((development,development_per_skill),(test,test_per_skill)):
        for _ in range(count):
            for skill in SKILLS:
                while True:
                    a,b,c=(rng.randint(-9,9) for _ in range(3))
                    key=(skill['id'],a,b,c)
                    if key not in used:used.add(key);break
                target.append({'id':f"{skill['id']}:{a}:{b}:{c}",'skill':skill['id'],
                               'a':a,'b':b,'c':c,
                               'prompt':f"{skill['description']} Usa a={a}, b={b}, c={c}: aplica la primera operación a a y b y la segunda al resultado y c."})
    return development,test

def retrieve(prompt,skills=SKILLS):
    # Similitud léxica explícita sobre descripciones, con desempate fijo.
    if not skills:return None
    words=lambda s:set(re.findall(r'[^\W\d_]+',s.casefold()))
    query=words(prompt)
    return max(skills,key=lambda s:(len(query&words(s['description']))/len(query|words(s['description'])),
                                    -skills.index(s)))

def recipe(skill,a,b,c):
    first,second=skill['ops']
    return {'steps':[{'op':first,'a':a,'b':b},{'op':second,'a':'$0','b':c}],'result':'$1'}

def execute(plan,task):
    """Valida el flujo y calcula el resultado con un catálogo finito de operaciones."""
    if not isinstance(plan,dict) or set(plan)!={'steps','result'} or plan['result']!='$1':return {'success':False,'error':'invalid envelope'}
    steps=plan['steps']
    if not isinstance(steps,list) or len(steps)!=2:return {'success':False,'error':'expected two steps'}
    for step in steps:
        if not isinstance(step,dict) or set(step)!={'op','a','b'}:return {'success':False,'error':'invalid step'}
    skill=next((s for s in SKILLS if s['id']==task['skill']),None)
    if skill is None:return {'success':False,'error':'unknown task'}
    expected=recipe(skill,task['a'],task['b'],task['c'])
    # Igualdad tipada: bool no debe confundirse con 0/1 en JSON.
    for actual,want in zip(steps,expected['steps']):
        if any(type(actual[k]) is not type(want[k]) or actual[k]!=want[k] for k in ('op','a','b')):
            return {'success':False,'error':'incorrect tool flow'}
    def operation(op,x,y):return {'add':lambda:x+y,'sub':lambda:x-y,'mul':lambda:x*y}[op]()
    intermediate=operation(steps[0]['op'],steps[0]['a'],steps[0]['b'])
    result=operation(steps[1]['op'],intermediate,steps[1]['b'])
    return {'success':True,'result':result,'intermediate':intermediate}

def parse_response(text,task):
    try:
        def unique(pairs):
            out={}
            for k,v in pairs:
                if k in out:raise ValueError('duplicate key')
                out[k]=v
            return out
        return execute(json.loads(text,object_pairs_hook=unique),task)
    except (ValueError,TypeError):return {'success':False,'error':'invalid JSON'}

def messages(task,condition,library=None):
    base=('Devuelve solamente JSON con las claves steps y result. steps contiene dos objetos '
          'con claves op, a y b; op es add, sub o mul. El segundo paso usa "$0" para el resultado '
          'del primero. result debe ser "$1". No uses Markdown ni texto adicional.\n'+task['prompt'])
    if condition=='library':
        if library is None:raise ValueError('a frozen learned library is required')
        skill=retrieve(task['prompt'],library)
        if skill is None:base+='\nNo hay habilidades verificadas disponibles.'
        else:
            # Solo se recupera el patrón de operaciones, nunca los operandos ni la respuesta.
            template={'steps':[{'op':skill['ops'][0],'a':'a','b':'b'},
                               {'op':skill['ops'][1],'a':'$0','b':'c'}],'result':'$1'}
            base+='\nHabilidad recuperada para adaptar: '+json.dumps(template,ensure_ascii=False,separators=(',',':'))
    elif condition!='retry':raise ValueError('unknown condition')
    return [{'role':'user','content':base}]
