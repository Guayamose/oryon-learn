import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, FunctionGraph, Region, InfiniteLine, Slider, Segmented, Readout, Legend, num } from '@/widgets/kit';

type Modelo = 'normal' | 't3' | 't5' | 'mezcla';
const phi = (x: number) => Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
// Aproximación de la CDF normal; error absoluto menor que 8e-8.
function cdfNormal(x: number) {
  const a=Math.abs(x), t=1/(1+0.2316419*a);
  const cola=phi(a)*t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0 ? 1-cola : cola;
}
function densidad(x: number, m: Modelo) {
  if(m==='t3') return 2/(Math.PI*(1+x*x)**2);
  if(m==='t5') return 8/(3*Math.PI*Math.sqrt(3)*(1+x*x/3)**3);
  if(m==='mezcla') return .9*phi(x)+.1*phi(x/3)/3;
  return phi(x);
}
function cdf(x: number, m: Modelo) {
  if(m==='t3') return .5+(Math.atan(x)+x/(1+x*x))/Math.PI;
  if(m==='t5') { const y=x/Math.sqrt(3); return .5+(Math.atan(y)+4*y/(3*(1+y*y))+y*(1-y*y)/(3*(1+y*y)**2))/Math.PI; }
  if(m==='mezcla') return .9*cdfNormal(x)+.1*cdfNormal(x/3);
  return cdfNormal(x);
}
function cuantiles(alpha: number,m: Modelo) {
  let lo=-100, hi=100;
  for(let i=0;i<60;i++) { const mid=(lo+hi)/2; if(cdf(mid,m)<alpha) lo=mid; else hi=mid; }
  const q=(lo+hi)/2;
  const tail=m==='t3' ? 1/(Math.PI*(1+q*q)) : m==='t5' ? 2/(Math.PI*Math.sqrt(3)*(1+q*q/3)**2) : m==='mezcla' ? .9*phi(q)+.3*phi(q/3) : phi(q);
  return {q,es:tail/(1-alpha)};
}

/** Compara un cuantil de pérdida con la media de su cola bajo modelos explícitos. */
export default function Colas({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [alpha,setAlpha]=useState(.95);
  const [modelo,setModelo]=useState<Modelo>('normal');
  const {q,es}=cuantiles(alpha,modelo);
  return <Widget locale={locale} hint={en ? "Change the confidence level and distribution. Expected shortfall summarizes the losses across the tail beyond the threshold." : "Cambia el nivel y el modelo. El ES resume el área de cola, no solo su umbral."} onReset={()=>{setAlpha(.95);setModelo('normal');}}
    controls={<><Slider label={en ? "Confidence" : "Confianza"} value={alpha} min={.90} max={.99} step={.01} onChange={setAlpha} format={v=>`${Math.round(v*100)} %`} />
      <Segmented label={en ? "Distribution" : "Distribución"} value={modelo} onChange={setModelo} options={[{value:'normal',label:'Normal'},{value:'t3',label:(en ? "t with 3 degrees of freedom" : "t con 3 grados")},{value:'t5',label:(en ? "t with 5 degrees of freedom" : "t con 5 grados")},{value:'mezcla',label:(en ? "Mixture" : "Mezcla")}]} /></>}
    readouts={<><Readout label="VaR" value={num(q,3)} /><Readout label="ES" value={num(es,3)} /></>}>
    <Legend items={[{label:(en ? "Density" : "Densidad"),color:'var(--viz-1)',kind:'line'},{label:'VaR',color:'var(--viz-2)',kind:'line'},{label:'ES',color:'var(--viz-3)',kind:'line'}]} />
    <Plot x={[-5,8]} y={[0,.7]} equal={false} height={240} xLabel={en ? "Loss" : "Pérdida"} ariaLabel={en ? "Loss density and tail" : "Densidad y cola de pérdidas"}>
      <Region f={x=>densidad(x,modelo)} a={q} b={8} color="var(--viz-1)" opacity={.15} />
      <FunctionGraph f={x=>densidad(x,modelo)} color="var(--viz-1)" width={2} />
      <InfiniteLine point={[q,0]} direction={[0,1]} color="var(--viz-2)" dashed />
      <InfiniteLine point={[es,0]} direction={[0,1]} color="var(--viz-3)" dashed />
    </Plot>
  </Widget>;
}
