"""Ledger de presupuesto online para MBPP; generador y sandbox se inyectan.

El contador debe usar la plantilla de chat del mismo servidor. Solo candidatos
de llamadas completas se ejecutan; el primer visible que pasa se selecciona
antes de consultar los tests reservados. No es una frontera de seguridad.
"""
from mbpp_protocol import check,code_block,split_tests
from pure_python import check_pure


def run_online(row,method,generate,sandbox,count_prompt,total_budget,rounds=2,max_completion=256):
    if method not in ('resample','binary','repair','reflexion') or not 0<=rounds<=2 or total_budget<1:
        raise ValueError('configuración inválida')
    visible,hidden=split_tests(row);setup=row.get('test_setup_code','')
    base=('Write Python code for this task. Return the function only.\n'+row['text']+
          '\nVisible test:\n'+visible[0])
    calls=[];candidates=[];reflections=[];input_spent=output_spent=0;stop='completed'
    def request(prompt,maximum,attempt,kind):
        nonlocal input_spent,output_spent,stop
        expected=count_prompt(prompt)
        if type(expected) is not int or expected<0:raise ValueError('contador de entrada inválido')
        left=total_budget-input_spent-output_spent
        if left<=expected:
            stop='insufficient_input';return None
        allowed=min(maximum,left-expected)
        text,usage=generate(prompt,allowed,attempt)
        actual=usage.get('prompt_tokens');out=usage.get('completion_tokens');reason=usage.get('finish_reason')
        if type(actual) is not int or actual!=expected or type(out) is not int or not 0<=out<=allowed or reason not in ('stop','length'):
            raise RuntimeError('uso o motivo de parada no verificable')
        input_spent+=actual;output_spent+=out
        partial=allowed<maximum and reason=='length'
        calls.append({'kind':kind,'attempt':attempt,'input_tokens':actual,'output_tokens':out,
                      'max_tokens':allowed,'protocol_max_tokens':maximum,'finish_reason':reason,'partial':partial})
        if partial:
            stop='partial_'+kind;return None
        return text,usage
    for attempt in range(rounds+1):
        # Conserva también el techo de salida del protocolo original.
        remaining_output=(rounds+1)*max_completion-output_spent
        if remaining_output<=0:stop='output_limit';break
        prompt=base
        if method in ('binary','repair','reflexion') and candidates:
            previous=candidates[-1]
            feedback=('PASS' if previous['visible_pass'] else 'FAIL') if method=='binary' else previous['feedback']['output']
            prompt+='\nPrevious code:\n'+previous['code']+'\nVisible test feedback:\n'+feedback
            if method=='reflexion':
                if reflections:prompt+='\nPrior reflections:\n'+'\n'.join(f'{i+1}. {x["text"]}' for i,x in enumerate(reflections))
                calls_left=(rounds-attempt+1)*2
                maximum=min(max_completion,max(1,remaining_output//calls_left))
                result=request(prompt+'\nExplain briefly what to change; do not produce code.',maximum,100+attempt,'reflection')
                if result is None:break
                reflection,usage=result;reflections.append({'text':reflection,'usage':usage})
                remaining_output=(rounds+1)*max_completion-output_spent
                prompt+='\nReflection:\n'+reflection
                if remaining_output<=0:stop='output_limit';break
        calls_left=(rounds-attempt)*2+1 if method=='reflexion' and attempt>0 else 1
        maximum=min(max_completion,max(1,remaining_output//calls_left))
        result=request(prompt,maximum,attempt,'candidate')
        if result is None:break
        raw,usage=result
        try:
            code=code_block(raw);allowed,reason=check_pure(code)
            if allowed:passed,feedback=check(code,setup,visible,sandbox)
            else:
                passed=False;feedback={'status':'parse_error' if reason.startswith('syntax: ') else 'rejected',
                                       'output':'Código no ejecutado: '+reason}
        except ValueError as exc:code='';passed=False;feedback={'status':'parse_error','output':str(exc)}
        candidates.append({'raw':raw,'code':code,'usage':usage,'visible_pass':passed,'feedback':feedback})
    selected=next((i for i,c in enumerate(candidates) if c['visible_pass']),len(candidates)-1 if candidates else None)
    hidden_pass=False;hidden_feedback=None
    # El único candidato seleccionado se puntúa después de terminar la búsqueda.
    if selected is not None:
        chosen=candidates[selected]
        if chosen['code'] and chosen['feedback']['status'] not in ('rejected','parse_error'):
            hidden_pass,hidden_feedback=check(chosen['code'],setup,hidden,sandbox)
    return {'task_id':row['task_id'],'method':method,'budget':total_budget,'rounds':rounds,
            'calls':calls,'candidates':candidates,'reflections':reflections,'selected_index':selected,
            'abstain':selected is None,'hidden_pass':hidden_pass,'hidden_feedback':hidden_feedback,
            'success':bool(selected is not None and candidates[selected]['visible_pass'] and hidden_pass),
            'spent_input':input_spent,'spent_output':output_spent,'spent_total':input_spent+output_spent,
            'unused_budget':total_budget-input_spent-output_spent,'stop':stop}
