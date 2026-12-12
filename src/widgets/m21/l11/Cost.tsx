import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';

/** Modelo alfa-beta ilustrativo para cuatro all-reduce por capa. */
export default function Cost({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [slow,setSlow]=useState(10),[compute,setCompute]=useState(50);
  const ranks=[1,2,4,8,16];
  const comm=(t:number,bw:number)=>t===1?0:4*(2*(t-1)*0.001+2*(t-1)/t*0.1/bw*1000);
  const total=(t:number,bw:number)=>compute/t+comm(t,bw);
  const series=[{name:en ? 'Hypothetical fast link (solid)' : 'Enlace rápido hipotético (continua)',color:'var(--viz-1)',points:ranks.map(t=>[t,total(t,100)] as [number,number])},
    {name:en ? 'Link changes after 8 GPUs (dashed)' : 'Cambia de enlace tras 8 GPU (guiones)',color:'var(--viz-2)',dashed:true,points:ranks.map(t=>[t,total(t,t<=8?100:slow)] as [number,number])}];
  return <Widget locale={locale} hint={tr("Reduce el ancho de banda entre nodos y observa cuánto cuesta extender el grupo más allá de ocho GPU.")} onReset={()=>{setSlow(10);setCompute(50);}}
    controls={<><Slider label={tr("Red entre nodos (GB/s)")} value={slow} min={5} max={50} step={5} onChange={setSlow}/><Slider label={tr("Cómputo sin repartir (ms)")} value={compute} min={20} max={100} step={10} onChange={setCompute}/></>}
    readouts={<><Readout label={tr("Tiempo a 16 GPU (ms)")} value={num(total(16,slow),2)}/><Readout label={tr("Fracción de comunicación a 16")} value={num(100*comm(16,slow)/total(16,slow),1)+' %'}/></>}>
    <LineChart series={series} x={{label:tr("Grado de paralelismo"),domain:[1,16]}} y={{label:tr("Tiempo por capa (ms)"),domain:[0,180]}} height={260}/>
  </Widget>;
}
