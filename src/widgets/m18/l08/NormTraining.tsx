import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart } from '@/widgets/kit';
import { gradients, training } from './measured';

/** Medidas de inicialización y entrenamiento propias, con profundidad y paso seleccionables. */
export default function NormTraining({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [depth,setDepth]=useState(12);const [step,setStep]=useState(150);
  const g=gradients[String(depth)];
  const gradSeries=[{name:'Pre-norm',points:g.pre.map((y,i):[number,number]=>[i+1,y]),color:'var(--viz-1)'},{name:'Post-norm',points:g.post.map((y,i):[number,number]=>[i+1,y]),color:'var(--viz-2)'}];
  const lossSeries=training.map((r,i)=>({name:`${r.pre?'Pre':'Post'}, ${r.warm?tr("con", "with"):tr("sin", "without")} warmup`,points:r.history,color:`var(--viz-${i+1})`,dashed:r.warm}));
  return <Widget locale={locale} layout="bottom" hint={tr("Elige la profundidad de la medición inicial y un paso del entrenamiento de 12 capas. Son una semilla y una tarea.", "Choose the depth of the initial measurement and a training step for 12 layers. These are one seed and one task.")} onReset={()=>{setDepth(12);setStep(150);}}
    controls={<><Slider label={tr("Profundidad medida", "Measured depth")} min={2} max={48} step={1} value={depth} onChange={setDepth}/><Slider label={tr("Paso de entrenamiento", "Training step")} min={1} max={150} step={1} value={step} onChange={setStep}/></>}
    readouts={<Readout label={tr("Profundidad medida", "Measured depth")} value={String(depth)}/> }>
    <LineChart series={gradSeries} x={{label:tr("Capa", "Layer")}} y={{label:tr("Norma gradiente QKV", "QKV gradient norm")}} height={240}/>
    <LineChart series={lossSeries} x={{label:tr("Paso", "Step")}} y={{label:tr("Pérdida de validación", "Validation loss")}} marker={step} height={240}/>
  </Widget>;
}
