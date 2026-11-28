import {useState} from 'react';
import {Widget,Slider,Segmented,LineChart,Readout,num} from '@/widgets/kit';
import recorded from './hmm-recorded.json';

export default function ErrorPropagation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [model,setModel]=useState('teacher'),[position,setPosition]=useState(4);
  const i=model==='teacher'?0:1, x=(a:number[])=>a.map((v,j)=>[j+1,v] as [number,number]);
  const a=recorded.curves[i][position-1], b=recorded.ordinary[i],c=recorded.real[i];
  return <Widget locale={locale} layout="bottom" hint={tr("Datos medidos en 128 trayectorias de un HMM conocido y dos GRU entrenadas 1 200 pasos; se compara cada prefijo con la condicional exacta de ese mismo prefijo.", "Data measured from 128 trajectories of a known HMM and two GRUs trained for 1,200 steps; each prefix is compared with the exact conditional for that same prefix.")} onReset={()=>{setModel('teacher');setPosition(4)}}
    controls={<><Segmented label={tr("Entrenamiento", "Training")} value={model} onChange={setModel} options={[{value:'teacher',label:'Teacher forcing'},{value:'scheduled',label:'Scheduled sampling'}]}/><Slider label={tr("Inyectar tras la posición", "Inject after position")} min={1} max={11} step={1} value={position} onChange={setPosition}/></>}
    readouts={<Readout label={tr("KL final con intervención", "Final KL with intervention")} value={num(a[a.length-1],4)}/> }>
    <div style={{padding:'1rem'}}><LineChart height={220} x={{label:tr("posición a predecir", "position to predict")}} y={{label:tr("KL en nats", "KL in nats")}} series={[{name:tr("error inyectado", "injected error"),color:'var(--viz-1)',points:x(a)},{name:tr("libre sin inyección", "free without injection"),color:'var(--viz-2)',points:x(b)},{name:tr("prefijo real", "reference prefix"),color:'var(--viz-3)',points:x(c)}]}/><p>{tr("El símbolo generado se sustituye por el siguiente del alfabeto circular; el efecto aparece desde la predicción siguiente. Las curvas usan las mismas semillas, aunque los caminos pueden divergir. Una KL pequeña indica recuperación en esta tarea, no garantiza recuperación en texto.", "The generated symbol is replaced by the next in the circular alphabet; the effect appears from the next prediction. Curves use the same seeds, though paths can diverge. Small KL indicates recovery in this task; it does not guarantee recovery in text.")}</p></div>
  </Widget>;
}
