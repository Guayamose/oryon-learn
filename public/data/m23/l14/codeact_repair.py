"""Agente CodeAct para tareas sintéticas: acciones replay dentro del sandbox."""
import json
import re

def extract_action(text):
    match=re.search(r'```(?:python)?\s*\n(.*?)```',text,re.S|re.I)
    action=(match.group(1) if match else text).strip()
    if not action or len(action)>8000:raise ValueError('invalid action')
    return action

def codeact(task,source,generate,sandbox_actions,visible_check,max_calls=4):
    """sandbox_actions(actions) ejecuta toda la secuencia en un proceso aislado nuevo.

    Se reejecutan acciones previas porque el protocolo del sandbox es por lote;
    ese detalle y sus efectos sobre no determinismo deben registrarse.
    """
    if max_calls<1 or max_calls>6:raise ValueError('invalid call count')
    actions=['source='+repr(source)+'\ncandidate=source']
    prompt=('Fix the function described below. Reply only with Python code that sets the variable '
            '`candidate` to the complete corrected source string. You can inspect `source` and print observations.\n'+task)
    messages=[{'role':'system','content':'Execute Python actions in a restricted local sandbox.'},
              {'role':'user','content':prompt}]
    records=[];chosen=None
    for step in range(max_calls):
        raw,usage=generate(messages,step)
        try:action=extract_action(raw)
        except ValueError as exc:
            records.append({'raw':raw,'usage':usage,'error':str(exc)});break
        proposed=actions+[action,"import json\nprint('CANDIDATE_JSON:'+json.dumps(candidate))"]
        result=sandbox_actions(proposed)
        record={'raw':raw,'usage':usage,'sandbox':result,'step':step};records.append(record)
        if result.get('status')!='ok':raise RuntimeError('sandbox inconclusive: '+str(result.get('status')))
        try: per_action=result['result']['actions']
        except (KeyError,TypeError) as exc: raise RuntimeError('sandbox protocol invalid') from exc
        if len(per_action)!=len(proposed) or any(a.get('status') not in ('ok','error') for a in per_action):
            raise RuntimeError('sandbox action results invalid')
        if per_action[-2]['status']!='ok' or per_action[-1]['status']!='ok':
            observation=per_action[-2]['output'][-1000:]
        else:
            marker=next((line[len('CANDIDATE_JSON:'):] for line in per_action[-1]['output'].splitlines()
                         if line.startswith('CANDIDATE_JSON:')),None)
            try:chosen=json.loads(marker) if marker is not None else None
            except ValueError:chosen=None
            if not isinstance(chosen,str):chosen=None
            if chosen is not None and visible_check(chosen):record['visible_pass']=True;break
            observation='Candidate did not pass the visible tests.'
        actions.append(action)
        messages.extend([{'role':'assistant','content':raw},{'role':'user','content':'Sandbox observation: '+observation}])
    return {'candidate':chosen,'visible_pass':bool(records and records[-1].get('visible_pass')),
            'events':records,'calls':len(records),'sandbox_mode':'replay prior actions in a new isolated process'}


def codeact_session(task,source,generate,session,visible_check,max_calls=4):
    """Cada acción se ejecuta una vez en el mismo intérprete aislado de la tarea."""
    if not 1<=max_calls<=6:raise ValueError('invalid call count')
    init=session.execute('source='+repr(source)+'\ncandidate=source')
    if init.get('status')!='ok':raise RuntimeError('sandbox initialization failed')
    prompt=('Fix the function described below. Reply only with Python code that sets the variable '
            '`candidate` to the complete corrected source string. You can inspect `source` and print observations.\n'+task)
    messages=[{'role':'system','content':'Execute Python actions in a restricted local sandbox.'},
              {'role':'user','content':prompt}]
    records=[];chosen=None
    for step in range(max_calls):
        raw,usage=generate(messages,step)
        try:action=extract_action(raw)
        except ValueError as exc:
            records.append({'raw':raw,'usage':usage,'error':str(exc)});break
        result=session.execute(action)
        record={'raw':raw,'usage':usage,'sandbox':result,'step':step};records.append(record)
        if result.get('status')=='ok':
            snapshot=session.execute("import json\nprint('CANDIDATE_JSON:'+json.dumps(candidate))")
            record['candidate_snapshot']=snapshot
            if snapshot.get('status')!='ok':raise RuntimeError('candidate snapshot failed')
            marker=next((line[len('CANDIDATE_JSON:'):] for line in snapshot['output'].splitlines()
                         if line.startswith('CANDIDATE_JSON:')),None)
            try:chosen=json.loads(marker) if marker is not None else None
            except ValueError:chosen=None
            if not isinstance(chosen,str):chosen=None
            if chosen is not None and visible_check(chosen):record['visible_pass']=True;break
            observation=result['output'][-1000:]+'\nCandidate did not pass the visible tests.'
        else:
            observation=result['output'][-1000:]
        messages.extend([{'role':'assistant','content':raw},{'role':'user','content':'Sandbox observation: '+observation}])
    return {'candidate':chosen,'visible_pass':bool(records and records[-1].get('visible_pass')),
            'events':records,'calls':len(records),'sandbox_mode':'one persistent isolated process per task'}
