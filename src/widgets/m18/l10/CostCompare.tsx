import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, BarChart, fmtCount, fmtBytes, num } from '@/widgets/kit';

/** Costes algebraicos explícitos a presupuesto de bloques comparable, sin medir latencias. */
export default function CostCompare({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

 const [budget,setBudget]=useState(12),[enc,setEnc]=useState(6),[d,setD]=useState(768),[src,setSrc]=useState(512),[out,setOut]=useState(128);
 const e=Math.min(enc,budget-2),dec=Math.floor((budget-e)*3/4),L=budget;
 const ed=e*(24*src*d*d+4*src*src*d)+dec*(24*out*d*d+2*out*out*d+4*(src+out)*d*d+4*src*out*d);
 const only=L*(24*(src+out)*d*d+2*(src+out)**2*d);
 const cacheED=2*(2*dec*(src+out)*d+src*d),cacheOnly=2*(2*L*(src+out)*d);
 const perED=dec*(28*d*d+4*(src+out)*d),perOnly=L*(24*d*d+4*(src+out)*d);
 const throughput=1e14;
 return <Widget locale={locale} layout="bottom" hint={tr("El reparto respeta un techo aproximado de pesos de bloques; la latencia es un modelo con 100 TFLOP/s efectivos, no un cronómetro.", "The allocation respects an approximate block-weight ceiling; latency is a model with 100 effective TFLOP/s, not a stopwatch.")} onReset={()=>{setBudget(12);setEnc(6);setD(768);setSrc(512);setOut(128);}}
 controls={<><Slider label={tr("Presupuesto en bloques decoder-only", "Decoder-only block budget")} min={4} max={48} step={1} value={budget} onChange={v=>{setBudget(v);setEnc(Math.min(enc,v-2));}}/><Slider label={tr("Capas encoder", "Encoder layers")} min={1} max={budget-2} step={1} value={e} onChange={setEnc}/><Slider label={tr("Anchura d", "Width d")} min={128} max={2048} step={64} value={d} onChange={setD}/><Slider label={tr("Tokens fuente", "Source tokens")} min={64} max={2048} step={64} value={src} onChange={setSrc}/><Slider label={tr("Tokens destino", "Target tokens")} min={64} max={2048} step={64} value={out} onChange={setOut}/></>}
 readouts={<><Readout label={tr("Capas encoder + decoder", "Encoder + decoder layers")} value={`${e} + ${dec}`}/><Readout label={tr("Pesos de bloques encoder-decoder", "Encoder-decoder block weights")} value={fmtCount((12*e+16*dec)*d*d)}/><Readout label={tr("Pesos de bloques decoder-only", "Decoder-only block weights")} value={fmtCount(12*L*d*d)}/><Readout label={tr("Caché encoder-decoder / decoder-only", "Encoder-decoder / decoder-only cache")} value={`${fmtBytes(cacheED)} / ${fmtBytes(cacheOnly)}`}/><Readout label={tr("Latencia modelo por token", "Modeled latency per token")} value={`${num(perED/throughput*1000,4)} / ${num(perOnly/throughput*1000,4)} ms`}/></>}>
 <BarChart data={[{label:'Encoder-decoder',value:ed},{label:'Decoder-only',value:only}]} format={fmtCount} height={240}/>
 </Widget>;
}
