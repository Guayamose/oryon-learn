import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,LineChart} from '@/widgets/kit';
type Request={arrival:number;input:number;output:number;ttft:number;tpot:number};
function simulate(rate:number,window:number){
 let seed=37;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return (seed+.5)/4294967296;};
 let t=0;const req:Request[]=Array.from({length:120},()=>{t+=-Math.log(random())/rate;return {arrival:t,input:32+Math.floor(random()*225),output:4+Math.floor(random()*29),ttft:0,tpot:0};});
 let i=0,end=0,busy=0,padInput=0,padOutput=0,totalInput=0,totalOutput=0;
 while(i<req.length){const start=Math.max(end,req[i].arrival),deadline=start+window/1000,batch:Request[]=[];while(i<req.length&&batch.length<8&&req[i].arrival<=deadline)batch.push(req[i++]);
 const maxInput=Math.max(...batch.map(r=>r.input)),maxOutput=Math.max(...batch.map(r=>r.output));const prefill=.02+.00004*batch.length*maxInput,step=.015+.001*batch.length;
 for(const r of batch){r.ttft=deadline+prefill-r.arrival;r.tpot=step;totalInput+=r.input;totalOutput+=r.output;}
 padInput+=batch.length*maxInput-batch.reduce((s,r)=>s+r.input,0);padOutput+=batch.length*maxOutput-batch.reduce((s,r)=>s+r.output,0);busy+=prefill+(maxOutput-1)*step;end=deadline+prefill+(maxOutput-1)*step;
 }
 const sorted=req.map(r=>r.ttft).sort((a,b)=>a-b),p=(q:number)=>sorted[Math.floor(q*(sorted.length-1))];return {req,p,busy,end,padInput,padOutput,totalInput,totalOutput};
}
export default function Queue({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [rate,R]=useState(3),[window,W]=useState(30),s=simulate(rate,window),max=Math.max(...s.req.map(r=>r.ttft)),tpots=s.req.map(r=>r.tpot).sort((a,b)=>a-b);
 return <Widget locale={locale} hint={tr("Simulación determinista de 120 llegadas exponenciales, lote máximo 8, longitudes variables y servicio sintético. La ventana se espera completa; no es una medida de servidor.")} onReset={()=>{R(3);W(30);}} controls={<><Slider label={tr("Tasa media (solicitudes/s)")} value={rate} min={1} max={10} step={.5} onChange={R}/><Slider label={tr("Ventana de agrupación (ms)")} value={window} min={0} max={200} step={10} onChange={W}/></>} readouts={<><Readout label="TTFT p50 / p95" value={`${num(s.p(.5)*1000,0)} / ${num(s.p(.95)*1000,0)} ms`}/><Readout label="TPOT p50 / p95" value={`${num(tpots[59]*1000,0)} / ${num(tpots[113]*1000,0)} ms`}/><Readout label={tr("Utilización del ejecutor")} value={`${num(100*s.busy/s.end,1)} %`}/><Readout label={tr("Relleno de entrada")} value={`${num(s.padInput,0)} tokens`}/><Readout label={tr("Pasos de salida vacíos")} value={num(s.padOutput,0)}/></>}><div style={{padding:'.5rem'}}><LineChart height={230} series={[{name:tr("TTFT por llegada"),color:'var(--viz-1)',points:s.req.map((r,i)=>[i+1,r.ttft*1000] as [number,number])}]} x={{label:tr("Orden de llegada"),domain:[1,120]}} y={{label:'TTFT (ms)',domain:[0,Math.ceil(max*1000/100)*100]}}/><LineChart height={180} series={[{name:tr("TPOT por llegada"),color:'var(--viz-2)',points:s.req.map((r,i)=>[i+1,r.tpot*1000] as [number,number])}]} x={{label:tr("Orden de llegada"),domain:[1,120]}} y={{label:'TPOT (ms)',domain:[0,25]}}/><p>{""}{tr("Prefill = 20 ms + 0,04 ms × lote × prompt máximo; paso de salida = 15 ms + 1 ms × lote. La ventana y la cola no cuentan como utilización. El TPOT de cada petición es el paso constante de su lote. En tráfico sostenido por encima de capacidad, la cola sigue creciendo.")}{""}</p></div></Widget>;
}
