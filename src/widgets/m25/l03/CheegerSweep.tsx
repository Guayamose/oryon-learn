import { useState } from 'react';
import { Widget, Slider, Readout, num, r2 } from '@/widgets/kit';
import { base, bridges, normalized, sweep, type Edge } from './lib';

/** Barre los prefijos del autovector normalizado y compara su conductancia con las cotas. */
export default function CheegerSweep({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [weight,setWeight]=useState(1), [step,setStep]=useState(1);
  const edges:Edge[]=[...base,[bridges[0][0],bridges[0][1],weight]];
  const {lambda,f,d}=normalized(edges), {order,phis}=sweep(edges,f,d);
  const lower=lambda/2, upper=Math.sqrt(2*lambda), best=Math.min(...phis);
  const px=(i:number)=>35+i*42, py=(v:number)=>r2(180-145*v);
  return <Widget locale={locale} layout="bottom" hint={en ? 'Move the prefix and locate minimum conductance. Change the bridge weight and repeat.' : 'Mueve el prefijo y localiza la conductancia mínima. Cambia el peso del puente y repite.'} onReset={()=>{setWeight(1);setStep(1);}}
    controls={<><Slider label={en ? 'Bridge weight' : 'Peso del puente'} value={weight} min={0.1} max={2} step={0.1} onChange={setWeight}/><Slider label={en ? 'Nodes in prefix' : 'Nodos en el prefijo'} value={step} min={1} max={7} step={1} onChange={setStep}/></>}
    readouts={<><Readout label={en ? 'Prefix φ' : 'φ del prefijo'} value={num(phis[step-1],3)}/><Readout label={en ? 'Sweep minimum' : 'Mínimo del barrido'} value={num(best,3)}/><Readout label={en ? 'Lower bound' : 'Límite inferior'} value={num(lower,3)}/><Readout label={en ? 'Upper bound' : 'Límite superior'} value={num(upper,3)}/></>}>
    <div style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'Order' : 'Orden'}: {order.map((v,i)=>`${i<step?'[':''}${v+1}${i<step?']':''}`).join(' · ')}. {en ? 'Brackets mark the current set.' : 'Entre corchetes está el conjunto actual.'}</div>
    <svg viewBox="0 0 340 220" width="100%" height="220" role="img" aria-label={en ? 'Prefix conductance and Cheeger bounds' : 'Conductancia de los prefijos y cotas de Cheeger'}>
      <line x1="35" x2="315" y1="180" y2="180" stroke="var(--ink-2)"/><line x1="35" x2="35" y1="35" y2="180" stroke="var(--ink-2)"/>
      <line x1="35" x2="315" y1={py(lower)} y2={py(lower)} stroke="var(--viz-2)" strokeDasharray="4 3"/>
      {upper<=1&&<line x1="35" x2="315" y1={py(upper)} y2={py(upper)} stroke="var(--viz-5)" strokeDasharray="1 3"/>}
      <polyline points={phis.map((v,i)=>`${px(i)},${py(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      {phis.map((v,i)=><circle key={i} cx={px(i)} cy={py(v)} r={i===step-1?6:4} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth="2"/>)}
      <text x="25" y="184" textAnchor="end" fill="var(--ink)" fontSize="11">0</text><text x="25" y="39" textAnchor="end" fill="var(--ink)" fontSize="11">1</text><text x="175" y="210" textAnchor="middle" fill="var(--ink)" fontSize="11">{en ? 'prefix size, 1 to 7' : 'tamaño del prefijo, 1 a 7'}</text>
    </svg>
    <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'0.85rem',color:'var(--ink-2)'}}>{[{label:en ? 'Conductance' : 'Conductancia',color:'var(--viz-1)',dash:undefined},{label:'λ₂ / 2',color:'var(--viz-2)',dash:'4 3'},{label:'√(2λ₂)',color:'var(--viz-5)',dash:'1 3'}].map(item=><span key={item.label} style={{display:'inline-flex',alignItems:'center',gap:'.3rem'}}><svg width="30" height="8" aria-hidden="true"><line x1="0" x2="30" y1="4" y2="4" stroke={item.color} strokeWidth="2" strokeDasharray={item.dash}/></svg>{item.label}</span>)}</div>
    {upper>1&&<p style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'The upper bound exceeds 1 and lies outside the vertical axis.' : 'La cota superior supera 1 y queda fuera del eje vertical.'}</p>}
  </Widget>;
}
