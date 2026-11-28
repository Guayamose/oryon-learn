import { useMemo, useState } from 'react';
import { Slider, Widget, num } from '@/widgets/kit';
import { decision } from './decisionMath';

const box:React.CSSProperties={background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'0.75rem'};
export default function DecisionTreeRollback({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const display = (v: string) => en ? ({ esperar: 'wait', parchear: 'patch', 'hacer test': 'test' } as Record<string,string>)[v] ?? v : v;
  const [prior,setPrior]=useState(.2),[cost,setCost]=useState(50),[damage,setDamage]=useState(200);
  const [sensitivity,setSensitivity]=useState(.8),[specificity,setSpecificity]=useState(.9),[testCost,setTestCost]=useState(0),[step,setStep]=useState(3);
  const d=useMemo(()=>decision(prior,cost,damage,sensitivity,specificity,testCost),[prior,cost,damage,sensitivity,specificity,testCost]);
  const signal=(name:string,probability:number,posterior:number|null,choice:{action:string;value:number}|null)=><div style={{...box,borderLeft:'3px solid var(--viz-3)',marginTop:'.5rem'}}>
    <strong>{name}</strong> <span style={{color:'var(--ink-2)'}}> · P={num(probability,3)}</span>
    {posterior===null?<p>{en ? 'Impossible branch; no posterior is calculated.' : 'Rama imposible; no se calcula posterior.'}</p>:<><p>{en ? 'Posterior exploitation probability' : 'Posterior de explotación'}: {num(posterior,3)}</p>
      {step>=1&&<p>{en ? 'Expected utility: patch' : 'Utilidad esperada: parchear'} {num(-cost,2)}; {en ? 'wait' : 'esperar'} {num(-posterior*damage,2)}.</p>}
      {step>=2&&choice&&<p>{en ? 'Optimal decision' : 'Decisión óptima'}: <strong>{display(choice.action)}</strong> ({num(choice.value,2)}).</p>}</>}
  </div>;
  return <Widget layout="bottom" hint={en ? "Work backward from outcomes to the initial decision and change the cost of observing." : "Recorre el árbol desde los resultados hacia la decisión inicial y cambia el coste de observar."} onReset={()=>{setPrior(.2);setCost(50);setDamage(200);setSensitivity(.8);setSpecificity(.9);setTestCost(0);setStep(3);}}
    controls={<><Slider label={en ? "Probability of exploitation" : "Probabilidad de explotación"} value={prior} min={0} max={1} step={.05} onChange={setPrior}/><Slider label={en ? "Patch cost" : "Coste de parche"} value={cost} min={0} max={100} step={5} onChange={setCost}/><Slider label={en ? "Damage if exploited" : "Daño si se explota"} value={damage} min={0} max={300} step={10} onChange={setDamage}/><Slider label={en ? "Test sensitivity" : "Sensibilidad del test"} value={sensitivity} min={0} max={1} step={.05} onChange={setSensitivity}/><Slider label={en ? "Test specificity" : "Especificidad del test"} value={specificity} min={0} max={1} step={.05} onChange={setSpecificity}/><Slider label={en ? "Test cost" : "Coste del test"} value={testCost} min={0} max={50} step={5} onChange={setTestCost}/><Slider label={en ? "Backward-induction stage" : "Fase del cálculo hacia atrás"} value={step} min={0} max={3} step={1} onChange={setStep}/></>}
    readouts={<><div><span>{en ? "Value of waiting" : "Valor de esperar"}</span><br/><strong>{step>=1?num(d.waitValue,2):(en ? 'pending' : 'pendiente')}</strong></div><div><span>{en ? "Value of patching" : "Valor de parchear"}</span><br/><strong>{step>=1?num(d.patchValue,2):(en ? 'pending' : 'pendiente')}</strong></div><div><span>{en ? "Value of testing" : "Valor de hacer test"}</span><br/><strong>{step>=3?num(d.testValue,2):(en ? 'pending' : 'pendiente')}</strong></div><div><span>{en ? "Initial decision" : "Decisión inicial"}</span><br/><strong>{step>=3?display(d.best.name):(en ? 'pending' : 'pendiente')}</strong></div></>}>
    <div style={{...box,borderLeft:'4px solid var(--viz-1)'}}><strong>{en ? "Initial decision" : "Decisión inicial"}</strong>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 13rem),1fr))',gap:'.6rem',marginTop:'.6rem'}}>
        <div style={{...box,borderLeft:'3px solid var(--viz-2)'}}><strong>{en ? "Patch now" : "Parchear ahora"}</strong><p>{en ? 'Certain cost' : 'Coste seguro'}: {num(cost,2)}.</p>{step>=1&&<p>{en ? 'Value' : 'Valor'}: {num(d.patchValue,2)}.</p>}</div>
        <div style={{...box,borderLeft:'3px solid var(--viz-2)'}}><strong>{en ? "Wait without testing" : "Esperar sin test"}</strong><p>{en ? 'Exploitation with probability' : 'Explotación con probabilidad'} {num(prior,3)} {en ? 'and damage' : 'y daño'} {num(damage,2)}.</p>{step>=1&&<p>{en ? 'Value' : 'Valor'}: {num(d.waitValue,2)}.</p>}</div>
        <div style={{...box,borderLeft:'3px solid var(--viz-3)'}}><strong>{en ? "Run test" : "Hacer test"}</strong><p>{en ? 'Cost' : 'Coste'}: {num(testCost,2)}. {en ? 'Then choose according to the result.' : 'Después se elige según el resultado.'}</p>
          {signal(en ? 'Positive result' : 'Resultado positivo',d.plus,d.posteriorPlus,d.positive)}
          {signal(en ? 'Negative result' : 'Resultado negativo',d.minus,d.posteriorMinus,d.negative)}
          {step>=3&&<p>{en ? 'Value before observing' : 'Valor antes de observar'}: <strong>{num(d.testValue,2)}</strong>.</p>}
        </div>
      </div>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Stage 0: tree and probabilities; stage 1: conditional values; stage 2: best action after each signal; stage 3: average signals and choose initially. Utility is negative money: patching prevents damage while waiting incurs it only if exploitation occurs. Ties favor waiting; initial ties retain the order wait, patch, test. Test accuracy is known and the test does not change the state.' : "Fase 0: árbol y probabilidades; fase 1: valores condicionados; fase 2: mejor acción tras cada señal; fase 3: promedio de las señales y elección inicial. La utilidad es dinero con signo negativo: parchear evita el daño y esperar lo sufre solo si hay explotación. En un empate se prefiere esperar; si varias opciones iniciales empatan se conserva el orden esperar, parchear, test. La precisión del test es conocida y no cambia el estado."}</p>
  </Widget>;
}
