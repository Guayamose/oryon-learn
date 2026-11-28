import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
type Kind='zero'|'hinge'|'logistic'|'exp'|'square'|'ramp'|'perceptron';
function loss(k:Kind,z:number){if(k==='zero')return z<=0?1:0;if(k==='hinge')return Math.max(0,1-z);if(k==='logistic')return Math.log1p(Math.exp(-z));if(k==='exp')return Math.exp(-z);if(k==='square')return (1-z)**2;if(k==='perceptron')return Math.max(0,-z);return Math.min(1,Math.max(0,1-z));}
export default function LossGallery({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [k,setK]=useState<Kind>('hinge'),[eta,setEta]=useState(.7);const xs=Array.from({length:121},(_,i)=>-3+i*.05),a=eta===.5?0:eta>.5?1:-1;
 const best=k==='logistic'?Math.log(eta/(1-eta)):k==='exp'?.5*Math.log(eta/(1-eta)):k==='square'?2*eta-1:k==='perceptron'?0:k==='zero'&&eta===.5?1:a;
 const left=xs.map(x=>[x,Math.min(5,loss(k,x))] as [number,number]), right=xs.map(x=>[x,Math.min(5,eta*loss(k,x)+(1-eta)*loss(k,-x))] as [number,number]);
 return <Widget locale={locale} onReset={()=>{setK('hinge');setEta(.7);}} hint={tr("El minimizador mostrado puede no ser único; en 0-1 se da un representante. La pérdida del perceptrón admite cero como mínimo para cualquier η. Las curvas se recortan a 5.", "The displayed minimizer may not be unique; for 0-1 one representative is shown. Perceptron loss has zero as a minimizer for any η. Curves are clipped at 5.")}
 controls={<><Segmented label={tr("Pérdida", "Loss")} value={k} onChange={setK} options={[{value:'zero',label:'0-1'},{value:'hinge',label:tr("Bisagra", "Hinge")},{value:'logistic',label:tr("Logística", "Logistic")},{value:'exp',label:tr("Exponencial", "Exponential")},{value:'square',label:tr("Cuadrática", "Squared")},{value:'ramp',label:tr("Rampa", "Ramp")},{value:'perceptron',label:tr("Perceptrón", "Perceptron")}]}/><Slider label="η = P(Y=1 | X)" value={eta} min={.05} max={.95} step={.05} onChange={setEta} format={x=>num(x,2)}/></>}
 readouts={<><Readout label={tr("Minimizador α*", "Minimizer α*")} value={num(best,3)} emphasis/><Readout label={tr("Signo de Bayes", "Bayes sign")} value={eta>.5?'+':eta<.5?'−':tr("empate", "tie")}/></>}>
 <LineChart height={210} series={[{name:tr("pérdida φ(margen)", "loss φ(margin)"),color:'var(--viz-1)',points:left}]} x={{label:tr("margen", "margin"),domain:[-3,3]}} y={{label:tr("pérdida", "loss"),domain:[0,5]}}/><LineChart height={210} series={[{name:tr("riesgo condicional Cη(α)", "conditional risk Cη(α)"),color:'var(--viz-2)',points:right}]} x={{label:tr("puntuación α", "score α"),domain:[-3,3]}} y={{label:tr("riesgo", "risk"),domain:[0,5]}}/>
 </Widget>;
}
