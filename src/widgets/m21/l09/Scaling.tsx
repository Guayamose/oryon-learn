import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';

/** Un modelo explícito de tiempo de paso y de trabajo para un objetivo fijo. */
export default function Scaling({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [critical, setCritical] = useState(256);
  const [bandwidth, setBandwidth] = useState(50);
  const time = (p: number) => 0.3 + (p === 1 ? 0 : 2*(p-1)*0.001 + 2*(p-1)/p*0.248/bandwidth);
  const samples = (p: number) => 1000000*(1+32*p/critical)/(1+32/critical);
  const rate = (p: number) => 32*p/time(p);
  const target = (p: number) => samples(p)/rate(p);
  const series = [{name:(en ? "Relative throughput" : "Throughput relativo"),color:'var(--viz-1)',points:[1,2,4,8,16,32].map(p=>[p,rate(p)/rate(1)] as [number,number])},
    {name:(en ? "Time-to-target speedup" : "Aceleración hasta objetivo"),color:'var(--viz-2)',dashed:true,points:[1,2,4,8,16,32].map(p=>[p,target(1)/target(p)] as [number,number])}];
  return <Widget hint={en ? "Reduce the critical batch size and compare the throughput speedup with the speedup in time to target." : "Reduce el lote crítico y compara la aceleración de ejemplos por segundo con la aceleración hasta el objetivo."} onReset={()=>{setCritical(256);setBandwidth(50);}}
    controls={<><Slider label={en ? "Critical batch size" : "Lote crítico"} value={critical} min={64} max={1024} step={64} onChange={setCritical}/><Slider label={en ? "Bandwidth (GB/s)" : "Ancho de banda (GB/s)"} value={bandwidth} min={10} max={100} step={10} onChange={setBandwidth}/></>}
    readouts={<><Readout label={en ? "Speedup on 8 GPUs: throughput" : "Aceleración a 8 GPU: throughput"} value={num(rate(8)/rate(1),2)} /><Readout label={en ? "Speedup on 8 GPUs: time to target" : "Aceleración a 8 GPU: objetivo"} value={num(target(1)/target(8),2)} /></>}>
    <LineChart series={series} x={{label:'GPU',domain:[1,32]}} y={{label:(en ? "Relative speedup" : "Aceleración relativa"),domain:[0,32]}} height={260}/>
  </Widget>;
}
