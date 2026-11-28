import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,LineChart,num} from '@/widgets/kit';
function simulate(n:number,mtbf:number,tau:number,cost:number){
 let seed=74123;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+1)/4294967297;};
 const mean=mtbf/n,horizon=1000;let t=0,done=0,pending=0,writing=false,left=tau,fail=-Math.log(random())*mean,failures=0;
 const points:[number,number][]=[[0,0]];
 while(t<horizon){
  const dt=Math.min(left,fail,horizon-t);t+=dt;left-=dt;fail-=dt;if(!writing)pending+=dt;
  if(fail<1e-8){failures++;pending=0;writing=false;left=tau;fail=-Math.log(random())*mean;points.push([t,done]);}
  else if(left<1e-8){if(writing){points.push([t,done]);done+=pending;pending=0;writing=false;left=tau;points.push([t,done]);}else{writing=true;left=cost;}}
 }
 points.push([horizon,done]);return {points,done,failures,mean};
}
export default function Failures({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [n,N]=useState('64'),[mtbf,M]=useState(5000),[minutes,T]=useState(60),[cost,C]=useState(5);
 const count=Number(n),tau=minutes/60,write=cost/60,r=simulate(count,mtbf,tau,write),young=Math.sqrt(2*write*r.mean),approx=1-write/tau-tau/(2*r.mean);
 const xmax=Math.max(360,Math.ceil(young*60*1.3)), optimum=1-write/young-young/(2*r.mean);
 const curve=Array.from({length:60},(_,i)=>{const x=(i+1)*xmax/60,y=1-write/(x/60)-(x/60)/(2*r.mean);return [x,100*y] as [number,number];}).filter(([,y])=>y>=0&&y<=100);
 return <Widget locale={locale} hint={tr("Una trayectoria reproducible de Poisson con fallos independientes por GPU. Un fallo durante cómputo o guardado descarta trabajo desde el último checkpoint completo; reinicio instantáneo.")} onReset={()=>{N('64');M(5000);T(60);C(5);}}
 controls={<><Segmented label="GPU" value={n} onChange={N} options={['8','16','32','64','128','256'].map(x=>({value:x,label:x}))}/><Slider label={tr("MTBF por GPU (horas)")} value={mtbf} min={1000} max={20000} step={1000} onChange={M}/><Slider label={tr("Intervalo de trabajo (min)")} value={minutes} min={10} max={360} step={10} onChange={T}/><Slider label={tr("Guardado (min)")} value={cost} min={1} max={30} step={1} onChange={C}/></>}
 readouts={<><Readout label={tr("MTBF del clúster (h)")} value={num(r.mean,1)}/><Readout label="Young (min)" value={num(young*60,1)}/><Readout label={tr("Goodput observado")} value={num(100*r.done/1000,1)+' %'}/></>}>
 <div style={{padding:'0.5rem'}}><LineChart height={250} series={[{name:tr("Trabajo confirmado"),color:'var(--viz-1)',points:r.points},{name:tr("Ideal sin fallos"),color:'var(--viz-2)',points:[[0,0],[1000,1000]]}]} x={{label:tr("Tiempo transcurrido (h)"),domain:[0,1000]}} y={{label:tr("Trabajo confirmado (h)"),domain:[0,1000]}}/><p>{""}{tr("Horizonte 1000 h;")}{" "}{r.failures} {" "}{tr("fallos en esta trayectoria. Young sugiere")}{" "}{num(young*60,1)} {" "}{tr("min de trabajo entre guardados. Aproximación de goodput:")}{" "}{approx>0?num(100*approx,1)+' %':tr("no válida en este régimen")}{""}{tr("; la trayectoria finita puede diferir. No incluye reinicio ni fallos correlacionados.")}{""}</p><LineChart height={200} series={[{name:tr("Aproximación de primer orden"),color:'var(--viz-1)',points:curve},...(optimum>0?[{name:tr("Óptimo de Young"),color:'var(--viz-2)',points:[[young*60,optimum*100] as [number,number]]}]:[])]} x={{label:tr("Intervalo de trabajo (min)"),domain:[0,xmax]}} y={{label:tr("Goodput aproximado (%)"),domain:[0,100]}}/><p>{""}{tr("El punto naranja marca el óptimo; las regiones donde la aproximación da valores negativos se omiten.")}{""}</p></div>
 </Widget>;
}
