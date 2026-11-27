import { useState } from 'react';
import { Widget, Slider, Readout, LineChart } from '@/widgets/kit';
import { gradients, training } from './measured';

/** Medidas de inicialización y entrenamiento propias, con profundidad y paso seleccionables. */
export default function NormTraining(){
  const [depth,setDepth]=useState(12);const [step,setStep]=useState(150);
  const g=gradients[String(depth)];
  const gradSeries=[{name:'Pre-norm',points:g.pre.map((y,i):[number,number]=>[i+1,y]),color:'var(--viz-1)'},{name:'Post-norm',points:g.post.map((y,i):[number,number]=>[i+1,y]),color:'var(--viz-2)'}];
  const lossSeries=training.map((r,i)=>({name:`${r.pre?'Pre':'Post'}, ${r.warm?'con':'sin'} warmup`,points:r.history,color:`var(--viz-${i+1})`,dashed:r.warm}));
  return <Widget layout="bottom" hint="Elige la profundidad de la medición inicial y un paso del entrenamiento de 12 capas. Son una semilla y una tarea." onReset={()=>{setDepth(12);setStep(150);}}
    controls={<><Slider label="Profundidad medida" min={2} max={48} step={1} value={depth} onChange={setDepth}/><Slider label="Paso de entrenamiento" min={1} max={150} step={1} value={step} onChange={setStep}/></>}
    readouts={<Readout label="Profundidad medida" value={String(depth)}/> }>
    <LineChart series={gradSeries} x={{label:'Capa'}} y={{label:'Norma gradiente QKV'}} height={240}/>
    <LineChart series={lossSeries} x={{label:'Paso'}} y={{label:'Pérdida de validación'}} marker={step} height={240}/>
  </Widget>;
}
