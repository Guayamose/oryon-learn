import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import data from './copy-results.json';
export default function Copy({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

 const [model,setModel]=useState('selective'),[step,setStep]=useState(23);
 const run=model==='selective'?data.selective:data.fixed;
 const marks=data.sample.marks,values=data.sample.values;
 const target=values.slice(0,step+1).filter((_,i)=>marks[i]).at(-1) ?? 0;
 return <Widget locale={locale} hint={tr("Valores y parámetros obtenidos del entrenamiento NumPy de esta lección. La segunda capa también filtra: la salida se aproxima al último valor marcado. Es una tarea escalar, no copia de una cadena completa.","Values and parameters obtained from this lesson’s NumPy training. The second layer also filters: the output approximates the last marked value. This is a scalar task, not full string copying.")} onReset={()=>{setModel('selective');setStep(23);}}
 controls={<><Segmented label={tr("Modelo","Model")} value={model} options={[{value:'selective',label:tr("Selectivo","Selective")},{value:'fixed',label:tr("Invariante","Time-invariant")}]} onChange={setModel}/><Slider label={tr("Paso","Step")} min={0} max={23} step={1} value={step} onChange={setStep}/></>}
 readouts={<><Readout label={tr("Entrada actual","Current input")} value={num(values[step],3)}/><Readout label={tr("¿Marcada?","Marked?")} value={marks[step]?tr('sí','yes'):tr('no','no')}/><Readout label={tr("Δ de la primera capa","First-layer Δ")} value={num(run.delta[step],4)} emphasis/><Readout label={tr("Último valor marcado","Last marked value")} value={num(target,3)}/><Readout label={tr("Salida en este paso","Output at this step")} value={num(run.output[step],3)}/><Readout label={tr("MSE validación final","Final validation MSE")} value={num(run.mse,6)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:4,padding:12}} aria-label={tr("Secuencia de entradas y marcas","Input and marker sequence")}>{values.map((v,i)=><div key={i} style={{border:`1px solid ${i===step?'var(--viz-1)':'var(--border)'}`,borderRadius:5,padding:'5px 1px',textAlign:'center',background:marks[i]?'var(--surface-2)':'transparent',fontSize:11,opacity:i>step?.45:1}}><div>{i+1}{marks[i]?' ★':''}</div><strong>{num(v,1)}</strong></div>)}</div>
 </Widget>;
}
