import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import curves from './mlp-curves.json';

/** Pérdidas reales de un experimento sintético reproducible con 384 pesos por modelo. */
export default function MLPComparison({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [step,setStep] = useState(160);
  const data = [curves.relu[0],curves.gelu[0],curves.swiglu[0]] as number[][];
  const labels = ['ReLU','GELU','SwiGLU'];
  return <Widget locale={locale} hint={tr("Selecciona un paso. Las curvas son de una semilla y una regresión sintética, no de un transformer entrenado.", "Select a step. The curves are from one seed and a synthetic regression, not a trained transformer.")} onReset={() => setStep(160)}
    controls={<Slider label={tr("Paso", "Step")} value={step} min={0} max={160} step={10} onChange={setStep} />}
    readouts={<>{labels.map((name,i)=><Readout key={name} label={`${name}, ${tr("pérdida", "loss")}`} value={num(data[i][step/10],4)} />)}</>}>
    <LineChart series={data.map((values,i)=>({name:labels[i],points:values.map((v,j)=>[j*10,v] as [number,number]),color:`var(--viz-${i+1})`}))} x={{label:tr("Paso", "Step")}} y={{label:tr("Error cuadrático de validación", "Validation squared error")}} height={260} />
  </Widget>;
}
