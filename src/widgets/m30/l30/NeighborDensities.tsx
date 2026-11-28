import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num,r2} from '@/widgets/kit';
type Noise='laplace'|'gaussian';
// Aproximación de la CDF normal estándar; error absoluto del orden de 1e-7.
function normalCdf(x:number){
 const t=1/(1+0.2316419*Math.abs(x));
 const tail=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return x>=0?1-tail:tail;
}
/** Dos distribuciones de salida con desplazamiento unitario, calculadas de forma analítica. */
export default function NeighborDensities({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [epsilon,setEpsilon]=useState(1),[kind,setKind]=useState<Noise>('laplace');
 const scale=1/epsilon, xs=Array.from({length:161},(_,i)=>-5+i*11/160);
 const density=(x:number,mu:number)=>kind==='laplace'?Math.exp(-Math.abs(x-mu)/scale)/(2*scale):Math.exp(-.5*((x-mu)/scale)**2)/(Math.sqrt(2*Math.PI)*scale);
 const ratio=(x:number)=>kind==='laplace'?(Math.abs(x-1)-Math.abs(x))/scale:((x-1)**2-x*x)/(2*scale*scale);
 const peak=Math.max(...xs.flatMap(x=>[density(x,0),density(x,1)]));
 const actualMax=Math.max(...xs.map(x=>Math.abs(ratio(x)))),yMax=Math.max(epsilon,actualMax);
 const boundary=.5-epsilon*scale*scale;
 const gaussianDelta=Math.max(0,normalCdf(boundary/scale)-Math.exp(epsilon)*normalCdf((boundary-1)/scale));
 const path=(values:number[], ymin:number,ymax:number)=>values.map((y,i)=>`${i===0?'M':'L'} ${r2(10+i*280/160)} ${r2(130-(y-ymin)/(ymax-ymin)*120)}`).join(' ');
 const p0=path(xs.map(x=>density(x,0)),0,peak*1.05),p1=path(xs.map(x=>density(x,1)),0,peak*1.05),pr=path(xs.map(ratio),-yMax,yMax);
 return <Widget locale={locale} layout="bottom" hint={en ? "The Laplace log ratio is bounded by ε. The Gaussian mechanism exceeds that pure bound for some outputs." : "En Laplace el cociente está acotado por ε; el gaussiano no cumple esa cota pura en todas las salidas."} onReset={()=>{setEpsilon(1);setKind('laplace');}}
  controls={<><Slider label={en ? "Reference ε" : "ε de referencia"} value={epsilon} min={.2} max={2} step={.1} onChange={setEpsilon}/><Segmented label={en ? "Noise" : "Ruido"} value={kind} onChange={setKind} options={[{value:'laplace',label:'Laplace'},{value:'gaussian',label:(en ? "Gaussian" : 'Gaussiano')}]}/></>}
  readouts={<><Readout label={en ? "Scale b or standard deviation σ" : "Escala b o desviación σ"} value={num(scale,2)}/><Readout label={en ? "Maximum |log ratio| in the window" : "Máximo |log cociente| en la ventana"} value={num(actualMax,2)}/>{kind==='gaussian'&&<Readout label={en ? "Approximate analytical δ" : "δ analítico aproximado"} value={num(gaussianDelta,4)}/>}</>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}>
   <div>{en ? "Outputs centered at 0 and 1. The horizontal window runs from −5 to 6. Blue is D and orange is D′." : "Salidas centradas en 0 y 1; ventana horizontal de −5 a 6. Azul: D; naranja: D′."}</div>
   <svg viewBox="0 0 300 145" role="img" aria-label={en ? "Densities for two neighboring datasets" : "Densidades de dos bases vecinas"} style={{width:'100%',maxWidth:'40rem',height:'auto'}}><path d={p0} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={p1} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><line x1="10" y1="130" x2="290" y2="130" stroke="var(--ink-2)"/></svg>
   <div>{en ? `The blue curve is the log density ratio. Dashed lines mark ±ε. The vertical scale runs from −${num(yMax,2)} to ${num(yMax,2)}.` : `Logaritmo de la razón de densidades: línea azul. Las líneas discontinuas marcan ±ε; escala vertical de −${num(yMax,2)} a ${num(yMax,2)}.`}</div>
   <svg viewBox="0 0 300 145" role="img" aria-label={en ? "Log density ratio" : "Logaritmo de la razón de densidades"} style={{width:'100%',maxWidth:'40rem',height:'auto'}}><line x1="10" y1={r2(130-(-epsilon+yMax)/(2*yMax)*120)} x2="290" y2={r2(130-(-epsilon+yMax)/(2*yMax)*120)} stroke="var(--ink-2)" strokeDasharray="4 4"/><line x1="10" y1={r2(130-(epsilon+yMax)/(2*yMax)*120)} x2="290" y2={r2(130-(epsilon+yMax)/(2*yMax)*120)} stroke="var(--ink-2)" strokeDasharray="4 4"/><path d={pr} fill="none" stroke="var(--viz-1)" strokeWidth="2"/></svg>
   <div style={{color:'var(--ink-2)'}}>{en ? "The displayed maximum applies only to this window. The Gaussian log ratio grows without bound. To calculate δ, approximate the normal CDF and take a weighted difference of probabilities over the region where the ratio exceeds ε." : "El máximo mostrado es solo de esta ventana. En el gaussiano el log-cociente crece sin límite; δ se calcula como diferencia ponderada de probabilidades de la región donde supera ε, mediante una aproximación de la CDF normal."}</div>
  </div>
 </Widget>;
}
