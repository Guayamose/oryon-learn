import { useState } from 'react';
import { Widget, Select, Slider, Readout, Legend, r2, useWidth } from '@/widgets/kit';

export type DenoisingData = {agent:number[]; object:number[]; angle:number; samples:{noise_seed:number;steps:number[][][];fraction_clipped:number[]}[]};
const contour:[number,number][]=[[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]];
function polygon(x:number,y:number,angle:number) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return contour.map(([a,b])=>`${r2(x+c*a-s*b)},${r2(512-y-s*a-c*b)}`).join(' ');
}

/** Pasos DDIM exportados de una red entrenada, no despliegues del simulador. */
export default function DenoisingTrace({data, locale = 'es'}:{data:DenoisingData; locale?: 'es' | 'en'}) {
  const en = locale === 'en';
  const [seed,setSeed]=useState(String(data.samples[0].noise_seed));
  const [step,setStep]=useState(0); const [ref,width]=useWidth<HTMLDivElement>(480,240);
  const sample=data.samples.find(s=>s.noise_seed===Number(seed)) ?? data.samples[0];
  const index=Math.min(step,sample.steps.length-1); const actions=sample.steps[index];
  return <Widget hint={en ? 'Change the denoising step and noise seed for a fixed scene.' : 'Cambia el paso de denoising y la semilla de ruido para una escena fija.'} onReset={()=>{setSeed(String(data.samples[0].noise_seed));setStep(0);}}
    controls={<><Select label={en ? 'Noise seed' : 'Semilla de ruido'} value={seed} onChange={v=>{setSeed(v);setStep(0);}} options={data.samples.map(s=>({value:String(s.noise_seed),label:String(s.noise_seed)}))} />
      <Slider label={en ? 'DDIM step' : 'Paso DDIM'} value={index} min={0} max={sample.steps.length-1} step={1} onChange={setStep} /></>}
    readouts={<><Readout label={en ? 'Stage' : 'Etapa'} value={index===0?(en ? 'Initial noise' : 'Ruido inicial'):`${index} ${en ? 'of' : 'de'} ${sample.steps.length-1}`} /><Readout label={en ? 'Action targets' : 'Objetivos de acción'} value={String(actions.length)} /><Readout label={en ? 'Clipped components' : 'Componentes recortadas'} value={`${(100*sample.fraction_clipped[index]).toFixed(1)} %`} /></>}>
    <Legend items={[{label:en ? 'Target' : 'Meta',color:'var(--viz-3)',kind:'line'},{label:en ? 'Object' : 'Objeto',color:'var(--ink-2)',kind:'line'},{label:en ? 'Proposed actions' : 'Propuesta de acciones',color:'var(--viz-1)',kind:'line'},{label:en ? 'Pusher' : 'Empujador',color:'var(--viz-2)',kind:'dot'}]} />
    <div ref={ref} style={{width:'100%',minWidth:0}}><svg width={width} height={width} viewBox="0 0 512 512" role="img" aria-label={en ? 'Action proposal refined by DDIM' : 'Propuesta de acciones refinada por DDIM'}>
      <rect x="0" y="0" width="512" height="512" fill="var(--viz-surface)" stroke="var(--viz-grid)" />
      <polygon points={polygon(256,256,Math.PI/4)} fill="var(--viz-3)" fillOpacity="0.2" stroke="var(--viz-3)" strokeWidth="3" />
      <polygon points={polygon(data.object[0],data.object[1],data.angle)} fill="var(--ink-2)" fillOpacity="0.2" stroke="var(--ink-2)" strokeWidth="3" />
      <polyline points={actions.map(a=>`${r2(a[0])},${r2(512-a[1])}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="4" />
      <circle cx={r2(data.agent[0])} cy={r2(512-data.agent[1])} r="15" fill="var(--viz-2)" />
    </svg></div>
  </Widget>;
}
