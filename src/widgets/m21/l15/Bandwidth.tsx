import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart,num} from '@/widgets/kit';
export default function Bandwidth({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [h,H]=useState(100),[step,S]=useState(.5),[bits,B]=useState('8'),[frags,F]=useState(4);
 const K=4,ring=2*(K-1)/K,lengths=[1,5,10,25,50,100],q=Number(bits);
 const value=(p:number)=>{const model=p*1e9,dp=ring*model*2/step*8/1e9,diloco=ring*model*4/(h*step)*8/1e9,stream=ring*model*(q/8)/(h*step)*8/1e9;return {dp,diloco,stream};};
 const ymin=10**Math.floor(Math.log10(Math.min(value(1).dp,value(1).diloco,value(1).stream,1,100))),ymax=10**Math.ceil(Math.log10(Math.max(value(100).dp,value(100).diloco,value(100).stream,100)));
 return <Widget locale={locale} hint={tr("Volumen por rango enviado en un all-reduce ideal en anillo, sin latencia ni sobrecarga de metadatos. Streaming reparte el envío en fragmentos: cambia el pico por evento, no los bytes totales si bits y H se mantienen.")} onReset={()=>{H(100);S(.5);B('8');F(4);}}
 controls={<><Slider label={tr("Pasos locales H")} value={h} min={10} max={500} step={10} onChange={H}/><Slider label={tr("Segundos por paso")} value={step} min={0.1} max={2} step={0.1} onChange={S}/><Segmented label={tr("Bits de streaming")} value={bits} onChange={B} options={['8','16','32'].map(x=>({value:x,label:x}))}/><Slider label={tr("Fragmentos")} value={frags} min={1} max={8} step={1} onChange={F}/></>}
 readouts={<><Readout label="DP, 10 B (Gb/s)" value={num(value(10).dp,2)}/><Readout label="DiLoCo, 10 B (Gb/s)" value={num(value(10).diloco,2)}/><Readout label="Streaming, 10 B (Gb/s)" value={num(value(10).stream,2)}/></>}>
 <div style={{padding:'0.5rem'}}><LineChart height={260} series={[{name:'DP BF16',color:'var(--viz-1)',points:lengths.map(x=>[x,value(x).dp] as [number,number])},{name:'DiLoCo FP32',color:'var(--viz-2)',points:lengths.map(x=>[x,value(x).diloco] as [number,number])},{name:tr("Streaming cuantizado"),color:'var(--viz-3)',points:lengths.map(x=>[x,value(x).stream] as [number,number])},{name:tr("Referencia hipotética 100 Gb/s"),color:'var(--viz-4)',points:[[1,100],[100,100]]},{name:tr("Referencia hipotética 1 Gb/s"),color:'var(--viz-5)',points:[[1,1],[100,1]]}]} x={{label:tr("Parámetros (miles de millones)"),domain:[1,100]}} y={{label:tr("Ancho de banda medio (Gb/s, log)"),domain:[ymin,ymax],log:true}}/><p>{""}{tr("Cuatro rangos, transmisión por rango. A 10 B, cada fragmento de streaming contiene")}{" "}{num(ring*10e9*(q/8)/frags/1e9,2)} {" "}{tr("GB enviados; hay")}{" "}{frags} {" "}{tr("eventos repartidos en H pasos. Las líneas de 1 y 100 Gb/s son referencias hipotéticas de internet y centro de datos, no garantías de enlace.")}{""}</p></div>
 </Widget>;
}
