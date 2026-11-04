import { useMemo, useState } from 'react';
import { Slider, Widget, num } from '@/widgets/kit';
import { decision } from './decisionMath';

const box:React.CSSProperties={background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'0.75rem'};
export default function DecisionTreeRollback() {
  const [prior,setPrior]=useState(.2),[cost,setCost]=useState(50),[damage,setDamage]=useState(200);
  const [sensitivity,setSensitivity]=useState(.8),[specificity,setSpecificity]=useState(.9),[testCost,setTestCost]=useState(0),[step,setStep]=useState(3);
  const d=useMemo(()=>decision(prior,cost,damage,sensitivity,specificity,testCost),[prior,cost,damage,sensitivity,specificity,testCost]);
  const signal=(name:string,probability:number,posterior:number|null,choice:{action:string;value:number}|null)=><div style={{...box,borderLeft:'3px solid var(--viz-3)',marginTop:'.5rem'}}>
    <strong>{name}</strong> <span style={{color:'var(--ink-2)'}}> · P={num(probability,3)}</span>
    {posterior===null?<p>Rama imposible; no se calcula posterior.</p>:<><p>Posterior de explotación: {num(posterior,3)}</p>
      {step>=1&&<p>Utilidad esperada: parchear {num(-cost,2)}; esperar {num(-posterior*damage,2)}.</p>}
      {step>=2&&choice&&<p>Decisión óptima: <strong>{choice.action}</strong> ({num(choice.value,2)}).</p>}</>}
  </div>;
  return <Widget layout="bottom" hint="Recorre el árbol desde los resultados hacia la decisión inicial y cambia el coste de observar." onReset={()=>{setPrior(.2);setCost(50);setDamage(200);setSensitivity(.8);setSpecificity(.9);setTestCost(0);setStep(3);}}
    controls={<><Slider label="Probabilidad de explotación" value={prior} min={0} max={1} step={.05} onChange={setPrior}/><Slider label="Coste de parche" value={cost} min={0} max={100} step={5} onChange={setCost}/><Slider label="Daño si se explota" value={damage} min={0} max={300} step={10} onChange={setDamage}/><Slider label="Sensibilidad del test" value={sensitivity} min={0} max={1} step={.05} onChange={setSensitivity}/><Slider label="Especificidad del test" value={specificity} min={0} max={1} step={.05} onChange={setSpecificity}/><Slider label="Coste del test" value={testCost} min={0} max={50} step={5} onChange={setTestCost}/><Slider label="Fase del cálculo hacia atrás" value={step} min={0} max={3} step={1} onChange={setStep}/></>}
    readouts={<><div><span>Valor de esperar</span><br/><strong>{step>=1?num(d.waitValue,2):'pendiente'}</strong></div><div><span>Valor de parchear</span><br/><strong>{step>=1?num(d.patchValue,2):'pendiente'}</strong></div><div><span>Valor de hacer test</span><br/><strong>{step>=3?num(d.testValue,2):'pendiente'}</strong></div><div><span>Decisión inicial</span><br/><strong>{step>=3?d.best.name:'pendiente'}</strong></div></>}>
    <div style={{...box,borderLeft:'4px solid var(--viz-1)'}}><strong>Decisión inicial</strong>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 13rem),1fr))',gap:'.6rem',marginTop:'.6rem'}}>
        <div style={{...box,borderLeft:'3px solid var(--viz-2)'}}><strong>Parchear ahora</strong><p>Coste seguro: {num(cost,2)}.</p>{step>=1&&<p>Valor: {num(d.patchValue,2)}.</p>}</div>
        <div style={{...box,borderLeft:'3px solid var(--viz-2)'}}><strong>Esperar sin test</strong><p>Explotación con probabilidad {num(prior,3)} y daño {num(damage,2)}.</p>{step>=1&&<p>Valor: {num(d.waitValue,2)}.</p>}</div>
        <div style={{...box,borderLeft:'3px solid var(--viz-3)'}}><strong>Hacer test</strong><p>Coste: {num(testCost,2)}. Después se elige según el resultado.</p>
          {signal('Resultado positivo',d.plus,d.posteriorPlus,d.positive)}
          {signal('Resultado negativo',d.minus,d.posteriorMinus,d.negative)}
          {step>=3&&<p>Valor antes de observar: <strong>{num(d.testValue,2)}</strong>.</p>}
        </div>
      </div>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Fase 0: árbol y probabilidades; fase 1: valores condicionados; fase 2: mejor acción tras cada señal; fase 3: promedio de las señales y elección inicial. La utilidad es dinero con signo negativo: parchear evita el daño y esperar lo sufre solo si hay explotación. En un empate se prefiere esperar; si varias opciones iniciales empatan se conserva el orden esperar, parchear, test. La precisión del test es conocida y no cambia el estado.</p>
  </Widget>;
}
