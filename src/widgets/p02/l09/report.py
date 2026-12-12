"""Informe reproducible NSW/PSID con dos diseños y bootstrap emparejado."""
import argparse,hashlib,json,platform
from pathlib import Path
from importlib.metadata import version
import numpy as np
from threadpoolctl import threadpool_limits
from nsw_data import load_data,FILES
from estimators import att_scores,COVARIATES
from sensitivity import ols_summary

def percentile(values):
    a=np.asarray(values,float)
    if a.ndim!=1 or len(a)<2 or not np.isfinite(a).all():raise ValueError('Réplicas inválidas')
    return [float(v) for v in np.quantile(a,[.025,.975])]

def analyze(experimental,observational,repetitions=200,seed=201):
    t=experimental[experimental.treat==1].reset_index(drop=True)
    c=experimental[experimental.treat==0].reset_index(drop=True)
    p=observational[observational.treat==0].reset_index(drop=True)
    if not t.equals(observational[observational.treat==1].reset_index(drop=True)):
        raise ValueError('Los tratados deben ser las mismas filas y orden')
    experiment=float(t.re78.mean()-c.re78.mean())
    aipw,diagnostics=att_scores(observational)
    placebo=float(t.re75.mean()-c.re75.mean())
    rng=np.random.default_rng(seed);draws=[];failures=0
    for _ in range(repetitions):
        tr=t.iloc[rng.integers(len(t),size=len(t))]
        co=c.iloc[rng.integers(len(c),size=len(c))]
        ps=p.iloc[rng.integers(len(p),size=len(p))]
        try:
            import pandas as pd
            sample=pd.concat([tr,ps],ignore_index=True)
            estimate,_=att_scores(sample)
            rct=float(tr.re78.mean()-co.re78.mean())
            draws.append([rct,float(estimate['aipw']),float(tr.re75.mean()-co.re75.mean())])
        except (ValueError,np.linalg.LinAlgError):failures+=1
    if len(draws)<2:raise ValueError('Bootstrap insuficiente')
    b=np.array(draws);ols=ols_summary(observational,'re78','treat',COVARIATES,'re75')
    return {'experimental':{'estimate':experiment,'interval':percentile(b[:,0])},
            'observational':{'estimate':float(aipw['aipw']),'interval':percentile(b[:,1]),
                             'diagnostics':diagnostics},
            'difference_obs_minus_exp':{'estimate':float(aipw['aipw']-experiment),
                                        'interval':percentile(b[:,1]-b[:,0])},
            'placebo_re75':{'estimate':placebo,'interval':percentile(b[:,2])},
            'sensitivity':{'trimmed_aipw':float(aipw['aipw_trim']),'ols_auxiliary':ols},
            'bootstrap':{'requested':repetitions,'successful':len(draws),'failed':failures,'seed':seed}}

def render_report(result,plan,plan_hash):
    e=result['experimental'];o=result['observational'];d=result['difference_obs_minus_exp']
    p=result['placebo_re75'];s=result['sensitivity'];diagnostics=o['diagnostics'];rv=s['ols_auxiliary']
    def ci(x):return f"[{x[0]:.2f}, {x[1]:.2f}]"
    return f'''# Informe: asignación a NSW e ingresos de 1978

Pregunta: {plan['question']} Datos públicos históricos: 185 tratados y 260 controles experimentales RE74, más 2490 controles PSID. Ingresos en dólares de 1978; resultados para esta muestra masculina seleccionada, no una promesa para otras poblaciones.

## Plan y procedencia

Este plan es **retrospectivo e instructivo**, creado después de conocer los datos; no es un prerregistro. SHA-256 del plan: `{plan_hash}`. Desviaciones: {plan['known_deviations']} Los datos originales se descargan del sitio de Dehejia y Wahba y se comprueban con hashes. Semilla {result['bootstrap']['seed']}; {result['bootstrap']['successful']} de {result['bootstrap']['requested']} réplicas completas; fallos {result['bootstrap']['failed']}. Versiones y hashes se incluyen en results.json.

## Estimaciones e incertidumbre

| Diseño | Estimación | Intervalo percentil 95 % |
|---|---:|---:|
| Diferencia experimental | {e['estimate']:.2f} | {ci(e['interval'])} |
| AIPW ATT con PSID | {o['estimate']:.2f} | {ci(o['interval'])} |
| AIPW menos experimental | {d['estimate']:.2f} | {ci(d['interval'])} |

El bootstrap estratifica grupos y comparte en cada réplica la misma muestra de tratados entre diseños, preservando su dependencia. Reestima los modelos AIPW. Solo 200 réplicas limitan la precisión de los percentiles. La diferencia experimental apunta al efecto medio de asignación en la población elegible representada por la muestra; el ATT observacional apunta a tratados NSW bajo intercambio condicional y positividad. La comparación no convierte estos estimandos en idénticos; heterogeneidad y selección pueden separarlos.

## Diagnósticos y sensibilidad

El mínimo y máximo de la propensión estimada sin protección son {diagnostics['min_e']:.3g} y {diagnostics['max_e']:.3f}; el tamaño efectivo de controles ponderados es {diagnostics['ess_control']:.2f}. El recorte exploratorio 0,05-0,95 retiene {diagnostics['treated_retained']} tratados y {diagnostics['control_retained']} controles y produce AIPW {s['trimmed_aipw']:.2f}; cambia la población objetivo y no es una corrección garantizada.

El placebo de resultado previo (ingresos de 1975) en el experimento da {p['estimate']:.2f}, intervalo {ci(p['interval'])}. No rechazar una diferencia previa no confirma aleatorización ni ausencia de otros problemas. Un modelo OLS observacional auxiliar da {rv['beta']:.2f}, con valor de robustez al punto nulo {100*rv['rv_point_null']:.2f} % bajo errores clásicos. Ese valor describe el OLS auxiliar y **no** cuantifica la robustez del ATT AIPW ni del efecto experimental. La sensibilidad específica del ATT AIPW a confusión no medida está pendiente de calcular.

## Conclusión y límites

Ambas estimaciones puntuales son positivas en esta ejecución. Sus intervalos y el intervalo de su diferencia describen incertidumbre muestral, no prueban acuerdo causal ni ausencia de sesgo. El diseño experimental requiere asignación válida, consistencia y seguimiento comparable; el observacional añade ausencia de confusión no medida y suficiente soporte, condiciones no verificadas por el ajuste. No se puede sostener con estos datos una conclusión para todos los programas de formación o todos los trabajadores.
'''

def run(plan_path,project,outdir):
    plan_bytes=Path(plan_path).read_bytes();plan=json.loads(plan_bytes)
    expected={'question':'¿Cuál es el efecto de la asignación a NSW sobre ingresos de 1978 en la submuestra masculina RE74?',
              'designs':['Diferencia de medias experimental','ATT AIPW con controles PSID'],
              'covariates':COVARIATES,'trim':[.05,.95],'bootstrap_repetitions':200,'seed':201,
              'primary_interval':'percentil bootstrap estratificado, reestimando modelos',
              'sensitivity':'Recorte exploratorio y valor de robustez del modelo OLS auxiliar; no transferir RV a AIPW.',
              'refutation':'Diferencia experimental de ingresos anteriores al tratamiento, re75.',
              'known_deviations':'Ninguna respecto a esta especificación retrospectiva; no es un registro previo independiente.'}
    if not isinstance(plan,dict) or plan.get('preregistered') is not False or any(plan.get(k)!=v for k,v in expected.items()):
        raise ValueError('El plan no coincide con la implementación; revisa el código antes de cambiarlo')
    with threadpool_limits(limits=1):
        exp,obs=load_data(str(Path(project)/'data'))
        result=analyze(exp,obs,plan['bootstrap_repetitions'],plan['seed'])
    result['plan_sha256']=hashlib.sha256(plan_bytes).hexdigest()
    result['data_sha256']=FILES
    result['versions']={'python':platform.python_version(),'numpy':np.__version__,
                        'pandas':version('pandas'),'scikit_learn':version('scikit-learn')}
    output=Path(outdir);output.mkdir(parents=True,exist_ok=False)
    (output/'results.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
    (output/'informe.md').write_text(render_report(result,plan,result['plan_sha256']),encoding='utf8')
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--plan',default='plan.json')
    parser.add_argument('--project',default='causal_project');parser.add_argument('--out',default='informe')
    args=parser.parse_args();result=run(args.plan,args.project,args.out)
    print(json.dumps(result,ensure_ascii=False,indent=2))
