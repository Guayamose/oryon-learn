import {useState} from 'react';
import {Widget,Segmented,Slider,Readout} from '@/widgets/kit';
type Stage='input'|'vlm'|'expert'|'execute';
const descriptions:Record<Stage,string>={input:'Cámaras, instrucción y estado se convierten en entradas con marcas de posición y máscara.',vlm:'El VLM procesa imagen y lenguaje; la caché de claves y valores puede reutilizarse según la arquitectura.',expert:'El experto integra un campo condicionado desde ruido para producir un chunk continuo.',execute:'El controlador ejecuta acciones mientras llega una nueva predicción; la edad de la observación importa.'};
export default function VlaFlow(){
 const [stage,setStage]=useState<Stage>('input');const [steps,setSteps]=useState(8);const stages:Stage[]=['input','vlm','expert','execute'];
 const durations:Record<Stage,number>={input:30,vlm:120,expert:10*steps,execute:10};const total=Object.values(durations).reduce((a,b)=>a+b,0);
 return <Widget hint="Arquitectura conceptual y tiempos hipotéticos: 30 ms de entrada, 120 ms de VLM, 10 ms por paso de flujo y 10 ms de comunicación. No son mediciones." onReset={()=>{setStage('input');setSteps(8);}}
 controls={<><Segmented label="Etapa" value={stage} onChange={setStage} options={[{value:'input',label:'Entrada'},{value:'vlm',label:'VLM'},{value:'expert',label:'Experto'},{value:'execute',label:'Ejecución'}]}/><Slider label="Pasos de integración" value={steps} min={2} max={16} step={1} onChange={setSteps}/></>} readouts={<><Readout label="Etapa seleccionada" value={String(stages.indexOf(stage)+1)+' / 4'}/><Readout label="Tiempo de etapa hipotético" value={`${durations[stage]} ms`}/><Readout label="Suma serial hipotética" value={`${total} ms`}/></>}>
 <svg viewBox="0 0 420 180" role="img" aria-label="Cámaras y texto hacia VLM, experto de acciones y controlador" style={{width:'100%',height:'auto',display:'block'}}>
 {stages.map((s,i)=><g key={s}><rect x={8+i*103} y="45" width="92" height="60" rx="8" fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={stage===s?4:1.5}/><text x={54+i*103} y={i<2?"72":"80"} textAnchor="middle" fill="var(--ink)" fontSize="13">{i<2?<><tspan x={54+i*103}>{i===0?'Imagen':'VLM'}</tspan><tspan x={54+i*103} dy="16">{i===0?'+ texto':'+ estado'}</tspan></>:i===2?'Flujo':'Acciones'}</text>{i<3&&<path d={`M ${100+i*103} 75 h 11`} stroke="var(--ink-2)" strokeWidth="2"/>}</g>)}
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)',minHeight:'3.5em'}}>{descriptions[stage]} Los tiempos de la figura son una hipótesis serial: el solapamiento de etapas puede cambiar la latencia real.</p>
 </Widget>;
}
