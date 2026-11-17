import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import data from './copy-results.json';
export default function Copy() {
 const [model,setModel]=useState('selective'),[step,setStep]=useState(23);
 const run=model==='selective'?data.selective:data.fixed;
 const marks=data.sample.marks,values=data.sample.values;
 const target=values.slice(0,step+1).filter((_,i)=>marks[i]).at(-1) ?? 0;
 return <Widget hint="Valores y parámetros obtenidos del entrenamiento NumPy de esta lección. La segunda capa también filtra: la salida se aproxima al último valor marcado. Es una tarea escalar, no copia de una cadena completa." onReset={()=>{setModel('selective');setStep(23);}}
 controls={<><Segmented label="Modelo" value={model} options={[{value:'selective',label:'Selectivo'},{value:'fixed',label:'Invariante'}]} onChange={setModel}/><Slider label="Paso" min={0} max={23} step={1} value={step} onChange={setStep}/></>}
 readouts={<><Readout label="Entrada actual" value={num(values[step],3)}/><Readout label="¿Marcada?" value={marks[step]?'sí':'no'}/><Readout label="Δ de la primera capa" value={num(run.delta[step],4)} emphasis/><Readout label="Último valor marcado" value={num(target,3)}/><Readout label="Salida en este paso" value={num(run.output[step],3)}/><Readout label="MSE validación final" value={num(run.mse,6)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:4,padding:12}} aria-label="Secuencia de entradas y marcas">{values.map((v,i)=><div key={i} style={{border:`1px solid ${i===step?'var(--viz-1)':'var(--border)'}`,borderRadius:5,padding:'5px 1px',textAlign:'center',background:marks[i]?'var(--surface-2)':'transparent',fontSize:11,opacity:i>step?.45:1}}><div>{i+1}{marks[i]?' ★':''}</div><strong>{num(v,1)}</strong></div>)}</div>
 </Widget>;
}
