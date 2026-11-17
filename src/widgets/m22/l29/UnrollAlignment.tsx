import {useState} from 'react';
import {Widget,Slider,Readout,Player,useStepper,num} from '@/widgets/kit';
import trace from './trace.json';
function target(t:number,n:number){let sum=0,factor=1;const steps=trace.steps;
 for(let j=t;j<Math.min(t+n,steps.length);j++){const row=steps[j];sum+=factor*row.reward;factor*=trace.gamma;if(row.terminated)return sum;if(row.truncated)return null;}
 return t+n<steps.length?sum+factor*steps[t+n].search_value:null;
}
export default function UnrollAlignment(){const [K,setK]=useState(3),[n,setN]=useState(3);const player=useStepper(5,{interval:900}),t=player.step;
 return <Widget hint="Datos reales de CartPole; objetivos de búsqueda guardados tras Reanalyse. El retorno es de n pasos y puede usar bootstrap."
 onReset={()=>{setK(3);setN(3);player.reset()}} controls={<><Slider label="Desenrollado K" value={K} min={1} max={3} step={1} onChange={setK}/><Slider label="Retorno n" value={n} min={1} max={5} step={1} onChange={setN}/><Player stepper={player} label={i=>'Paso inicial '+i}/></>}
 readouts={<><Readout label="Recompensa observada en t" value={num(trace.steps[t].reward,2)}/><Readout label="Objetivo z en t" value={target(t,n)===null?'sin bootstrap':num(target(t,n)!,3)}/></>}>
 <div style={{padding:16,fontSize:13}}>
 {Array.from({length:K+1},(_,k)=>{const i=t+k,row=trace.steps[i],z=target(i,n);return <div key={i} data-step={k} style={{padding:'9px 4px',borderBottom:'1px solid var(--line)'}}><strong>t+{k}</strong><div style={{display:'flex',flexWrap:'wrap',gap:'4px 14px',marginTop:4}}><span>Acción: {k<K?row.action:'no usada'}</span><span>Recompensa siguiente: {k<K?num(row.reward,2):'no usada'}</span><span>π: {row.pi.map(v=>num(v,2)).join(' / ')}</span><span>z: {z===null?'no disponible':num(z,3)}</span></div></div>})}
 <p style={{color:'var(--ink-2)',fontSize:13}}>La recompensa de la fila t+k supervisa g después de aplicar la acción de esa fila, no la predicción inicial h.</p></div></Widget>;
}
