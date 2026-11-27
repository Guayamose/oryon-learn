"""Lógica de reparación MBPP; generador y sandbox se inyectan para auditarla."""
import re
from pure_python import check_pure


def code_block(text):
    match=re.search(r'```(?:python)?\s*\n(.*?)```',text,re.S | re.I)
    code=(match.group(1) if match else text).strip()
    if not code or len(code)>8000: raise ValueError('código inválido')
    return code


def split_tests(row):
    # Solo el primer test se muestra al generador; los restantes y challenge
    # son datos de evaluación, públicos en MBPP pero ocultos en este protocolo.
    tests=row['test_list']
    if len(tests)<2: raise ValueError('se necesitan tests visibles y reservados')
    return tests[:1], tests[1:] + row.get('challenge_test_list',[])


def check(code, setup, tests, sandbox):
    program='\n'.join([setup,code,*tests,"print('TESTS_OK')"])
    result=sandbox(program)
    if result.get('status')!='ok':
        # A timeout can occur before or after startup; do not classify it as a model failure.
        raise RuntimeError('sandbox inconclusive: '+str(result.get('status')))
    try: action=result['result']['actions'][0]
    except (KeyError,IndexError,TypeError) as exc: raise RuntimeError('sandbox protocol invalid') from exc
    if action.get('status') not in ('ok','error') or not isinstance(action.get('output'),str):
        raise RuntimeError('sandbox action invalid')
    if action['status']=='ok' and action.get('truncated') and 'TESTS_OK' not in action['output'].splitlines():
        raise RuntimeError('sandbox inconclusive: success marker may have been truncated')
    passed=action['status']=='ok' and 'TESTS_OK' in action['output'].splitlines()
    return passed, {'status':action['status'],'output':action['output'][-1000:]}


def run_one(row, method, generate, sandbox, rounds=2, max_completion=256):
    """Un máximo común de salida; registra tokens reales, no los supone iguales."""
    if method not in ('repair','resample','binary','reflexion') or rounds<0: raise ValueError('condición inválida')
    visible, hidden=split_tests(row); setup=row.get('test_setup_code','')
    base=('Write Python code for this task. Return the function only.\n'+row['text']+
          '\nVisible test:\n'+visible[0])
    history=[]; candidates=[]; reflections=[]; budget=(rounds+1)*max_completion
    for attempt in range(rounds+1):
        spent=sum(x['usage']['completion_tokens'] for x in candidates+reflections)
        remaining=budget-spent
        if remaining<=0: break
        prompt=base
        if method in ('binary','repair','reflexion') and history:
            previous=history[-1]
            feedback=('PASS' if previous['visible_pass'] else 'FAIL') if method=='binary' else previous['feedback']['output']
            prompt += '\nPrevious code:\n'+previous['code']+'\nVisible test feedback:\n'+feedback
            if method=='reflexion':
                if reflections:
                    prompt += '\nPrior reflections:\n'+'\n'.join(
                        f'{i+1}. {item["text"]}' for i,item in enumerate(reflections))
                calls_left=(rounds-attempt+1)*2
                maximum=min(max_completion,max(1,remaining//calls_left))
                reflection,usage=generate(prompt+'\nExplain briefly what to change; do not produce code.',maximum,100+attempt)
                if type(usage.get('prompt_tokens')) is not int or usage['prompt_tokens']<0: raise ValueError('tokens de entrada de reflexión inválidos')
                tokens=usage.get('completion_tokens')
                if type(tokens) is not int or not 0<=tokens<=maximum: raise ValueError('tokens de reflexión inválidos')
                reflections.append({'text':reflection,'usage':usage})
                remaining-=tokens
                prompt += '\nReflection:\n'+reflection
                if remaining<=0: break
        # El primer intento comparte prompt, semilla y techo de salida con los
        # demás métodos. Solo las llamadas posteriores reparten el remanente.
        calls_left=(rounds-attempt)*2+1 if method=='reflexion' and attempt>0 else 1
        maximum=min(max_completion,max(1,remaining//calls_left))
        raw,usage=generate(prompt, maximum, attempt)
        if type(usage.get('prompt_tokens')) is not int or usage['prompt_tokens']<0: raise ValueError('tokens de entrada inválidos')
        tokens=usage.get('completion_tokens')
        if type(tokens) is not int or not 0<=tokens<=maximum:
            raise ValueError('el generador debe informar los tokens de salida correctamente')
        try:
            code=code_block(raw)
            allowed,reason=check_pure(code)
            if allowed:
                passed,feedback=check(code,setup,visible,sandbox)
            else:
                status='parse_error' if reason.startswith('syntax: ') else 'rejected'
                passed=False;feedback={'status':status,'output':'Código no ejecutado: '+reason}
        except ValueError as exc: code=''; passed=False; feedback={'status':'parse_error','output':str(exc)}
        item={'raw':raw,'code':code,'usage':usage,'visible_pass':passed,'feedback':feedback}
        candidates.append(item); history.append(item)
    # Primera solución que supera el test visible, si existe. La prueba oculta
    # no interviene en la selección ni en los mensajes de reparación.
    # Test reservado solo después de terminar toda la generación de la tarea.
    # Se registra por prefijo para curvas; nunca se incorpora al siguiente prompt.
    for item in candidates:
        if item['code'] and item['feedback']['status'] not in ('rejected','parse_error'):
            item['hidden_pass'],item['hidden_feedback']=check(item['code'],setup,hidden,sandbox)
        else:
            item['hidden_pass'],item['hidden_feedback']=False,None
    selected=next((x for x in candidates if x['visible_pass']), candidates[-1] if candidates else None)
    hidden_pass=selected['hidden_pass'] if selected else False
    hidden_feedback=selected['hidden_feedback'] if selected else None
    prefix_success=[];prefix_tokens=[];spent=0
    for end in range(1,len(candidates)+1):
        prefix=candidates[:end]
        chosen=next((x for x in prefix if x['visible_pass']),prefix[-1])
        prefix_success.append(bool(chosen['visible_pass'] and chosen['hidden_pass']))
        usage=candidates[end-1]['usage']
        spent+=usage.get('prompt_tokens',0)+usage.get('completion_tokens',0)
        if method=='reflexion' and end>1:
            reflection=reflections[end-2]['usage']
            spent+=reflection.get('prompt_tokens',0)+reflection.get('completion_tokens',0)
        prefix_tokens.append(spent)
    return {'task_id':row['task_id'],'method':method,'rounds':rounds,'output_budget':budget,
            'candidates':candidates,'reflections':reflections,'hidden_pass':hidden_pass,'hidden_feedback':hidden_feedback,
            'success':bool(selected and selected['visible_pass'] and hidden_pass),
            'prefix_success':prefix_success,'prefix_tokens':prefix_tokens,
            'prefix_model_calls':[(2*i-1 if method=='reflexion' else i) for i in range(1,len(candidates)+1)],
            'selected_index':candidates.index(selected) if selected else None,
            'completion_tokens':sum(x['usage'].get('completion_tokens',0) for x in candidates+reflections),
            'prompt_tokens':sum(x['usage'].get('prompt_tokens',0) for x in candidates+reflections)}
