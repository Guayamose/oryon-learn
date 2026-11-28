import {useState} from 'react';
import {Widget,Slider,LineChart,Readout,num} from '@/widgets/kit';

const xs=Array.from({length:40},(_,i)=>i+1);
const logits=xs.map(j=>Math.log(Math.exp(-.5*((j-10)/3)**2)+.8*Math.exp(-.5*((j-31)/3)**2)));
const max=Math.max(...logits), exp=logits.map(x=>Math.exp(x-max)), total=exp.reduce((a,b)=>a+b,0), global=exp.map(x=>x/total);
export default function LocalWindow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [p,setP]=useState(10),[D,setD]=useState(4);
  const valid=xs.map(j=>Math.abs(j-p)<=D), peak=Math.max(...logits.filter((_,i)=>valid[i]));
  const ex=logits.map((e,i)=>valid[i]?Math.exp(e-peak):0), z=ex.reduce((a,b)=>a+b,0);
  const local=ex.map((e,i)=>e/z*Math.exp(-.5*((xs[i]-p)/(D/2))**2));
  const lost=global.reduce((a,w,i)=>a+(valid[i]?0:w),0), count=valid.filter(Boolean).length;
  return <Widget locale={locale} layout="bottom" hint={tr("Global y local usan las mismas puntuaciones explícitas; local multiplica por la gaussiana sin renormalizar.", "Global and local use the same explicit scores; local multiplies by the Gaussian without renormalizing.")}
    onReset={()=>{setP(10);setD(4)}} controls={<><Slider label={tr("Centro p", "Center p")} min={1} max={40} step={.1} value={p} onChange={setP}/><Slider label={tr("Radio D", "Radius D")} min={1} max={8} step={1} value={D} onChange={setD}/></>}
    readouts={<><Readout label={tr("Posiciones examinadas", "Positions examined")} value={`${count} / 40`}/><Readout label={tr("Masa global fuera", "Global mass outside")} value={num(lost,3)}/><Readout label={tr("Suma local", "Local sum")} value={num(local.reduce((a,b)=>a+b,0),3)}/></>}>
    <div style={{padding:'1rem',minWidth:0}}><p>{tr("La señal construida tiene dos regiones relevantes, cerca de las posiciones 10 y 31. Mueve el centro para ver cuándo queda una región fuera de la ventana.", "The constructed signal has two relevant regions near positions 10 and 31. Move the center to see when a region falls outside the window.")}</p><LineChart series={[{name:'global',color:'var(--viz-1)',points:xs.map((x,i)=>[x,global[i]] as [number,number])},{name:'local-p',color:'var(--viz-2)',points:xs.map((x,i)=>[x,local[i]] as [number,number])}]} x={{label:tr("posición", "position")}} y={{label:tr("peso", "weight")}} height={220}/><p>{tr("El ahorro indicado cuenta puntuaciones de contenido; no incluye el coste de predecir el centro ni garantiza una aceleración medida.", "The stated savings count content scores; they exclude center prediction cost and do not guarantee a measured speedup.")}</p></div>
  </Widget>;
}
