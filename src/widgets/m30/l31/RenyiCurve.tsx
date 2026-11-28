import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';

/** RDP exacta para órdenes enteros de la mezcla gaussiana Poisson añadir/quitar. */
function rdp(a:number,q:number,sigma:number){
 let lc=0;const terms:number[]=[];
 for(let j=0;j<=a;j++){
  if(j>0)lc+=Math.log(a-j+1)-Math.log(j);
  terms.push(lc+j*Math.log(q)+(a-j)*Math.log1p(-q)+j*(j-1)/(2*sigma*sigma));
 }
 const m=Math.max(...terms);return (m+Math.log(terms.reduce((s,x)=>s+Math.exp(x-m),0)))/(a-1);
}
export default function RenyiCurve({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [q,setQ]=useState(.05),[sigma,setS]=useState(1.3),[power,setP]=useState(5),[steps,setK]=useState(100);
 const orders=Array.from({length:23},(_,i)=>i+2);const extra=(a:number)=>power*Math.LN10/(a-1);
 const sampled=orders.map(a=>steps*rdp(a,q,sigma)+extra(a)),full=orders.map(a=>steps*a/(2*sigma*sigma)+extra(a));
 const best=sampled.indexOf(Math.min(...sampled));const ymax=Math.log10(1+Math.max(...full,...sampled));
 const coords=(arr:number[])=>arr.map((v,i)=>`${i?'L':'M'} ${r2(12+i*276/(orders.length-1))} ${r2(132-120*Math.log10(1+v)/ymax)}`).join(' ');
 return <Widget locale={locale} layout="bottom" hint={en ? "The grid uses integer orders 2 through 24 and standard conversion. Minimizing over this grid gives a bound on the unrestricted minimum." : "La rejilla usa órdenes enteros de 2 a 24 y la conversión estándar; es una cota, no el mínimo sobre todos los órdenes."} onReset={()=>{setQ(.05);setS(1.3);setP(5);setK(100);}}
  controls={<><Slider label={en ? "Poisson q" : "q Poisson"} value={q} min={.01} max={.2} step={.01} onChange={setQ}/><Slider label={en ? "σ / sensitivity" : "σ / sensibilidad"} value={sigma} min={1} max={2} step={.1} onChange={setS}/><Slider label={en ? "δ = 10^(−value)" : "δ = 10^(−valor)"} value={power} min={3} max={9} step={1} onChange={setP}/><Slider label={en ? "Steps" : "Pasos"} value={steps} min={10} max={200} step={10} onChange={setK}/></>}
  readouts={<><Readout label={en ? "Best integer order" : "Mejor orden entero"} value={String(orders[best])}/><Readout label={en ? "Subsampled ε bound" : "Cota ε submuestreada"} value={num(sampled[best],3)}/><Readout label={en ? "ε bound without sampling" : "Cota ε sin muestreo"} value={num(Math.min(...full),3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>{en ? "Compose the RDP of Gaussian mechanisms with sensitivity 1, then add ln(1/δ)/(α−1). Blue marks Poisson sampling and orange marks no sampling." : "Se componen RDP de gaussianos con sensibilidad 1 y luego se añade ln(1/δ)/(α−1). Azul: Poisson; naranja: sin muestreo."}</div>
   <svg viewBox="0 0 300 145" role="img" aria-label={en ? "Converted bounds by Rényi order" : "Cotas convertidas en función del orden de Rényi"} style={{width:'100%',maxWidth:'36rem'}}><line x1="12" y1="132" x2="288" y2="132" stroke="var(--ink-2)"/><line x1="12" y1="12" x2="12" y2="132" stroke="var(--ink-2)"/><path d={coords(sampled)} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={coords(full)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><circle cx={r2(12+best*276/(orders.length-1))} cy={r2(132-120*Math.log10(1+sampled[best])/ymax)} r="4" fill="var(--viz-1)"/></svg>
   <div>{en ? "Horizontal axis: integer α from 2 to 24. Vertical axis: log₁₀(1 + ε bound). The point marks the minimum across these orders." : "Horizontal: α entero de 2 a 24. Vertical: log₁₀(1 + cota ε). El punto marca el mínimo entre esos órdenes."}</div></div>
 </Widget>;
}
