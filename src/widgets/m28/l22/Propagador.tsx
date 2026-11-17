import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,Readout,num,r2} from '@/widgets/kit';
import {random} from './random';
function signos(memory:number){const r=random(282203),out:number[]=[];while(out.length<500){const run=Math.min(500,Math.max(1,Math.floor((1-r.u())**(-1/(1+memory))))),q=r.u()<.5?-1:1;for(let i=0;i<run&&out.length<500;i++)out.push(q)}return out}
export default function Propagador(){
 const [kind,setKind]=useState<'exp'|'power'>('power'),[decay,setDecay]=useState(.4),[memory,setMemory]=useState(.4);
 const q=useMemo(()=>signos(memory),[memory]),kernel=(lag:number)=>kind==='exp'?Math.exp(-decay*lag):(1+lag)**(-decay);
 const p=q.map((_,t)=>q.slice(0,t+1).reduce((s,v,i)=>s+v*kernel(t-i),0));
 const variance=(h:number)=>{const d=p.slice(h).map((v,i)=>v-p[i]);const m=d.reduce((s,v)=>s+v,0)/d.length;return d.reduce((s,v)=>s+(v-m)**2,0)/d.length};
 const ratio=variance(1)>0?variance(50)/(50*variance(1)):0,cost=1-kernel(20),lo=Math.min(...p),hi=Math.max(...p),span=Math.max(hi-lo,.01);
 return <Widget layout="bottom" hint="Cambia núcleo, decaimiento y persistencia. El cociente de varianzas es un diagnóstico de una trayectoria finita." onReset={()=>{setKind('power');setDecay(.4);setMemory(.4)}} controls={<><Segmented label="Núcleo" value={kind} onChange={setKind} options={[{value:'power',label:'Potencia'},{value:'exp',label:'Exponencial'}]}/><Slider label="Decaimiento" value={decay} min={.1} max={1} step={.05} onChange={setDecay} format={v=>num(v,2)}/><Slider label="Exponente de persistencia" value={memory} min={.2} max={1} step={.1} onChange={setMemory} format={v=>num(v,1)}/></>} readouts={<><Readout label="Var(Δ₅₀) / 50 Var(Δ₁)" value={num(ratio,2)}/><Readout label="Coste de ciclo simple" value={num(cost,3)}/></>}>
 <p>500 signos sintéticos en bloques de duración Pareto con exponente 1 + persistencia. El precio es la suma de impactos pasados; la semilla es fija. La persistencia teórica asintótica no se puede verificar con esta muestra pequeña.</p>
 <svg viewBox="0 0 500 220" style={{width:'100%',maxWidth:600}} role="img" aria-label="Trayectoria sintética del precio del modelo propagador"><line x1="45" x2="475" y1="180" y2="180" stroke="var(--line-strong)"/><polyline points={p.map((v,i)=>`${r2(45+i*430/(p.length-1))},${r2(180-(v-lo)/span*145)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><text x="42" y="38" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(hi,1)}</text><text x="42" y="184" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(lo,1)}</text><text x="260" y="210" textAnchor="middle" fill="var(--ink-2)" fontSize="15">Eventos 1 a 500</text></svg>
 <p>El ciclo compra una unidad y vende una unidad 20 eventos después, con impacto lineal y semimpacto propio: coste G(0) − G(20). La positividad de este ciclo aislado no prueba ausencia de manipulación para toda estrategia.</p>
 </Widget>;
}
