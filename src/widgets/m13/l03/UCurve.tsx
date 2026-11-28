import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
const n=30, sigma=.3;
const theta=Array.from({length:28},(_,i)=>1/(i+1));
function components(p:number){const bias=theta.slice(p).reduce((a,b)=>a+b*b,0);return {bias,variance:(sigma*sigma+bias)*p/(n-p-1)};}
export default function UCurve({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [p,setP]=useState(5), rows=Array.from({length:28},(_,i)=>({p:i,...components(i)})), cur=components(p);
  const points=(f:(v:{p:number,bias:number,variance:number})=>number)=>rows.map(r=>[r.p,f(r)] as [number,number]);
  return <Widget locale={locale} onReset={()=>setP(5)} hint={tr("Modelo gaussiano con n = 30, señal decreciente y coeficientes omitidos: p llega como máximo a 27, donde existe la esperanza usada.", "Gaussian model with n = 30, decreasing signal and omitted coefficients: p reaches at most 27, where the expectation used exists.")}
    controls={<Slider label={tr("Número de parámetros p", "Number of parameters p")} min={0} max={27} step={1} value={p} onChange={setP}/>}
    readouts={<><Readout label={tr("Sesgo² por coordenadas omitidas", "Bias² from omitted coordinates")} value={num(cur.bias,3)}/><Readout label={tr("Varianza estimada", "Estimated variance")} value={num(cur.variance,3)}/><Readout label={tr("Error en exceso", "Excess error")} value={num(cur.bias+cur.variance,3)} emphasis/></>}>
    <LineChart height={260} marker={p} series={[{name:tr("sesgo²", "bias²"),points:points(r=>r.bias),color:'var(--viz-1)'},{name:tr("varianza", "variance"),points:points(r=>r.variance),color:'var(--viz-2)'},{name:tr("suma", "sum"),points:points(r=>r.bias+r.variance),color:'var(--viz-3)'}]} x={{label:tr("p (umbral de interpolación: 30)", "p (interpolation threshold: 30)"),domain:[0,30]}} y={{label:tr("riesgo en exceso", "excess risk"),domain:[0,1.8]}}/>
  </Widget>;
}
