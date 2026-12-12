import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart,num} from '@/widgets/kit';
export default function Compare({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [p,P]=useState(8),[kv,K]=useState('8'),[band,B]=useState(50),[lat,L]=useState(20);
 const h=32,d=128,k=Number(kv),available=p<=k&&h%p===0&&k%p===0;
 function model(t:number){
  const ring=2*(t/p)*k*d*2*(p-1),uly=(2*h+2*k)*(t/p)*d*2*(p-1)/p;
  const compute=4*h*d*(t*(t+1)/2)/p/100e12*1000;
  return {ring,uly,rt:compute+ring/(band*1e9)*1000+(p-1)*lat/1000,ut:compute+uly/(band*1e9)*1000+2*(p-1)*lat/1000};
 }
 const lengths=[16384,32768,65536,131072],value=model(131072);
 return <Widget locale={locale} hint={tr("Compara un modelo ilustrativo de forward causal sin solapamiento: ancho de banda efectivo, latencia y 100 TFLOP/s sostenidos supuestos. Las líneas no son mediciones.")} onReset={()=>{P(8);K('8');B(50);L(20);}}
 controls={<><Segmented label={tr("Rangos")} value={String(p)} onChange={x=>P(Number(x))} options={['1','2','4','8','16'].map(x=>({value:x,label:x}))}/><Segmented label={tr("Cabezas KV")} value={kv} onChange={K} options={['4','8','16','32'].map(x=>({value:x,label:x}))}/><Slider label={tr("Ancho de banda (GB/s)")} value={band} min={10} max={200} step={10} onChange={B}/><Slider label={tr("Latencia por ronda (µs)")} value={lat} min={0} max={100} step={10} onChange={L}/></>}
 readouts={<><Readout label={tr("Ring a 128 Ki tokens (MiB)")} value={num(value.ring/2**20,1)}/><Readout label={tr("Ulysses a 128 Ki tokens (MiB)")} value={available?num(value.uly/2**20,1):tr("No divisible")}/></>}>
 <div style={{padding:'0.5rem'}}><LineChart height={250} series={[{name:en?'Ring (solid)':'Ring (continua)',color:'var(--viz-1)',points:lengths.map(t=>[t/1024,model(t).rt] as [number,number])},...(available?[{name:en?'Ulysses (dashed)':'Ulysses (guiones)',color:'var(--viz-2)',dashed:true,points:lengths.map(t=>[t/1024,model(t).ut] as [number,number])}]:[])]} x={{label:tr("Longitud (Ki tokens)"),domain:[16,128]}} y={{label:tr("Tiempo estimado (ms)"),domain:[0,Math.max(...lengths.map(t=>Math.max(model(t).rt,available?model(t).ut:0)))*1.1]}}/><p>{""}{tr("BF16, 32 cabezas de consulta, dimensión 128, sin lotes adicionales. El modelo cuenta bytes enviados fuera del rango en forward, y no contempla replicación KV, congestión ni backward. Ulysses simple exige divisibilidad de ambas cabezas por el número de rangos.")}{""}</p></div>
 </Widget>;
}
