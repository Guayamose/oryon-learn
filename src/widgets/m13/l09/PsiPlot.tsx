import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
type Kind='hinge'|'logistic'|'exp';
const psi=(k:Kind,t:number)=>k==='hinge'?t:k==='exp'?1-Math.sqrt(Math.max(0,1-t*t)):(t===1?Math.log(2):.5*((1+t)*Math.log1p(t)+(1-t)*Math.log1p(-t)));
export default function PsiPlot({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [k,setK]=useState<Kind>('hinge'),[excess,setExcess]=useState(.1);let lo=0,hi=1;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(psi(k,mid)<=excess)lo=mid;else hi=mid;}
 return <Widget locale={locale} onReset={()=>{setK('hinge');setExcess(.1);}} hint={tr("La logística usa logaritmo natural. La inversión es numérica y se limita a 1, máximo exceso 0-1.", "Logistic loss uses the natural logarithm. The inverse is numerical and limited to 1, the maximum 0-1 excess.")}
 controls={<><Segmented label={tr("Pérdida", "Loss")} value={k} onChange={setK} options={[{value:'hinge',label:tr("Bisagra", "Hinge")},{value:'logistic',label:tr("Logística", "Logistic")},{value:'exp',label:tr("Exponencial", "Exponential")}]}/><Slider label={tr("Exceso de riesgo sustituto", "Surrogate excess risk")} value={excess} min={0} max={1} step={.01} onChange={setExcess} format={v=>num(v,2)}/></>}
 readouts={<><Readout label={tr("Cota de exceso 0-1", "0-1 excess bound")} value={num(lo,3)} emphasis/><Readout label="ψ(1)" value={num(psi(k,1),3)}/></>}>
 <LineChart height={260} series={[{name:'ψ(θ)',color:'var(--viz-1)',points:Array.from({length:101},(_,i)=>[i/100,psi(k,i/100)] as [number,number])},{name:tr("exceso sustituto", "surrogate excess"),color:'var(--viz-2)',dashed:true,points:[[0,excess],[1,excess]]}]} x={{label:tr("θ: exceso 0-1", "θ: 0-1 excess"),domain:[0,1]}} y={{label:'ψ(θ)',domain:[0,1]}}/>
 </Widget>;
}
