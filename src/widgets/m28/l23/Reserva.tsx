import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import {random} from './random';
export default function Reserva({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [gamma,setGamma]=useState(.5),[step,setStep]=useState(50);
 const draws=useMemo(()=>{const r=random(282302);return Array.from({length:100},()=>({z:r.n(),bid:r.u(),ask:r.u()}))},[]);
 const sigma=.8,k=1.5,A=30,dt=.01,Q=5;let q=0,s=100,cash=0,fills=0;
 for(let i=0;i<step;i++){
  const tau=1-i*dt, r=s-q*gamma*sigma*sigma*tau,half=gamma*sigma*sigma*tau/2+Math.log1p(gamma/k)/gamma;
  const bid=Math.min(s,r-half),ask=Math.max(s,r+half),pb=1-Math.exp(-A*Math.exp(-k*(s-bid))*dt),pa=1-Math.exp(-A*Math.exp(-k*(ask-s))*dt);
  if(q<Q&&draws[i].bid<pb){q++;cash-=bid;fills++} if(q>-Q&&draws[i].ask<pa){q--;cash+=ask;fills++} s+=sigma*Math.sqrt(dt)*draws[i].z;
 }
 const tau=1-step*dt,r=s-q*gamma*sigma*sigma*tau,half=gamma*sigma*sigma*tau/2+Math.log1p(gamma/k)/gamma,bid=Math.min(s,r-half),ask=Math.max(s,r+half),low=Math.min(bid,r,s)-.3,high=Math.max(ask,r,s)+.3,x=(v:number)=>r2(50+400*(v-low)/(high-low));
 return <Widget locale={locale} layout="bottom" hint={en ? "Advance the synthetic path and compare inventory, reservation price, and quotes. Each change to γ reuses the same random sequence." : "Avanza la trayectoria sintética y compara inventario, reserva y cotizaciones. Cada cambio de γ recalcula la misma secuencia aleatoria."} onReset={()=>{setGamma(.5);setStep(50)}} controls={<><Slider label={en ? "Risk aversion γ" : "Aversión γ"} value={gamma} min={.1} max={1.5} step={.1} onChange={setGamma} format={v=>num(v,1)}/><Slider label={en ? "Time steps" : "Eventos de tiempo"} value={step} min={0} max={100} step={1} onChange={setStep}/></>} readouts={<><Readout label={en ? "Inventory" : "Inventario"} value={String(q)}/><Readout label={en ? "Fills" : "Ejecuciones"} value={String(fills)}/><Readout label={en ? "P&L marked to midpoint" : "P&L marcado a medio"} value={num(cash+q*s,2)}/></>}>
 <p>{en ? "Brownian motion and independent fill opportunities with exponential intensity, a horizon of 1, and an inventory limit of ±5. Quotes are clipped at the midpoint, and discrete arrivals allow at most one fill per side per step." : "Proceso browniano y oportunidades de ejecución independientes con intensidad exponencial; horizonte 1, límite de inventario ±5. Las cotizaciones se recortan para no cruzar el medio y las llegadas discretas admiten como máximo una ejecución por lado y paso."}</p>
 <svg viewBox="0 0 500 120" style={{width:'100%',maxWidth:600}} role="img" aria-label={`Bid ${num(bid,2)}, ${en ? 'reservation price' : 'reserva'} ${num(r,2)}, ${en ? 'midpoint' : 'medio'} ${num(s,2)}, ask ${num(ask,2)}`}><line x1="50" x2="450" y1="60" y2="60" stroke="var(--line-strong)" strokeWidth="2"/>{[[bid,'Bid','var(--viz-1)'],[r,(en ? "Reservation price" : "Reserva"),'var(--viz-3)'],[s,(en ? "Midpoint" : "Medio"),'var(--ink)'],[ask,'Ask','var(--viz-2)']].map(([value,label,color],i)=><g key={String(label)}><line x1={x(Number(value))} x2={x(Number(value))} y1="60" y2={i%2===0?40:80} stroke={String(color)} strokeWidth="2"/><circle cx={x(Number(value))} cy={i%2===0?40:80} r="5" fill={String(color)}/></g>)}</svg>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:8}}>{[[bid,'Bid','var(--viz-1)'],[r,(en ? "Reservation price" : "Reserva"),'var(--viz-3)'],[s,(en ? "Midpoint" : "Medio"),'var(--ink)'],[ask,'Ask','var(--viz-2)']].map(([value,label,color])=><span key={String(label)}><span aria-hidden="true" style={{display:'inline-block',width:9,height:9,borderRadius:'50%',background:String(color),marginRight:6}}/>{String(label)}: {num(Number(value),2)}</span>)}</div>
 <p>{en ? `The reservation price is ${num(r,2)} and the midpoint is ${num(s,2)}. This model path uses simplified queue priority and says nothing about guaranteed profits.` : `El precio de reserva es ${num(r,2)} y el medio ${num(s,2)}. Es una trayectoria de un modelo, no una garantía de beneficio ni una reproducción completa de prioridad en cola.`}</p>
 </Widget>;
}
