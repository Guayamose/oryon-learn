import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
export default function DimensionMargin({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [p,setP]=useState(100),n=1000,rho=.2, margin=2/(rho*Math.sqrt(n)),vc=2*Math.sqrt(2*Math.min((p+1)*Math.log(Math.E*n/(p+1)),n*Math.log(2))/n);return <Widget locale={locale} onReset={()=>setP(100)} hint={tr("Se fijan R=B=1 y ρ=.2; solo se comparan términos de complejidad. Si las normas crecen con la dimensión, la curva de margen deja de ser constante.", "R=B=1 and ρ=.2 are fixed; only complexity terms are compared. If norms grow with dimension, the margin curve is no longer constant.")}
 controls={<Slider label={tr("Dimensión ambiente p", "Ambient dimension p")} min={1} max={999} step={1} value={p} onChange={setP}/>}
 readouts={<><Readout label={tr("Término de margen", "Margin term")} value={num(margin,3)} emphasis/><Readout label={tr("Término VC", "VC term")} value={num(vc,3)}/></>}>
 <LineChart height={250} series={[{name:tr("margen", "margin"),color:'var(--viz-1)',points:[[1,margin],[999,margin]]},{name:'VC',color:'var(--viz-2)',points:Array.from({length:100},(_,i)=>{const d=1+10*i+1;return [d-1,2*Math.sqrt(2*Math.min(d*Math.log(Math.E*n/d),n*Math.log(2))/n)] as [number,number];})}]} x={{label:tr("dimensión p", "dimension p"),domain:[1,999]}} y={{label:tr("término de complejidad", "complexity term"),domain:[0,2.5]}}/>
 </Widget>;
}
