import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
export default function FastRates({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [alpha,setAlpha]=useState(0),a=(alpha+1)/(alpha+2);const ns=[10,30,100,300,1000,3000,10000],series=[{name:tr("referencia α elegida", "chosen α reference"),color:'var(--viz-1)',points:ns.map(n=>[Math.log10(n),-a*Math.log10(n)] as [number,number])},{name:'n⁻¹ᐟ²',color:'var(--viz-2)',dashed:true,points:ns.map(n=>[Math.log10(n),-.5*Math.log10(n)] as [number,number])},{name:'n⁻¹',color:'var(--viz-3)',dashed:true,points:ns.map(n=>[Math.log10(n),-Math.log10(n)] as [number,number])}];
 return <Widget locale={locale} onReset={()=>setAlpha(0)} hint={tr("Curvas de referencia normalizadas, no resultados simulados. La tasa requiere hipótesis de margen, complejidad y aprendizaje; se omiten constantes y logaritmos.", "Normalized reference curves, not simulated results. The rate requires margin, complexity and learning assumptions; constants and logarithms are omitted.")}
 controls={<Slider label={tr("Exponente de ruido α", "Noise exponent α")} value={alpha} min={0} max={10} step={1} onChange={setAlpha}/>}
 readouts={<><Readout label={tr("Exponente (α+1)/(α+2)", "Exponent (α+1)/(α+2)")} value={num(a,3)} emphasis/><Readout label={tr("Pendiente en log-log", "Log-log slope")} value={`−${num(a,3)}`}/></>}>
 <LineChart height={260} series={series} x={{label:'log₁₀ n',domain:[1,4]}} y={{label:tr("log₁₀ referencia normalizada", "log₁₀ normalized reference"),domain:[-4,0]}}/>
 </Widget>;
}
