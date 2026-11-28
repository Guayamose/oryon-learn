import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
import {kernel,type Kernel} from './kernel';
export default function NormBuilder({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [kind,setKind]=useState<Kernel>('gaussian'),[ell,setEll]=useState(.5),[a,setA]=useState(1),[b,setB]=useState(-1),[c,setC]=useState(1),coef=[a,b,c],centers=[-1,0,1],norm2=coef.reduce((s,v,i)=>s+coef.reduce((t,w,j)=>t+v*w*kernel(centers[i],centers[j],ell,kind),0),0),xs=Array.from({length:101},(_,i)=>-2+4*i/100),points=xs.map(x=>[x,coef.reduce((s,v,i)=>s+v*kernel(x,centers[i],ell,kind),0)] as [number,number]);
 return <Widget locale={locale} onReset={()=>{setKind('gaussian');setEll(.5);setA(1);setB(-1);setC(1);}} hint={tr("Tres centros fijos y coeficientes ajustables. La norma se calcula exactamente como αᵀKα; al cambiar ℓ también cambia la función representada.", "Three fixed centers and adjustable coefficients. The norm is computed exactly as αᵀKα; changing ℓ also changes the represented function.")}
 controls={<><Segmented label="Kernel" value={kind} onChange={setKind} options={[{value:'gaussian',label:tr("Gaussiano", "Gaussian")},{value:'laplace',label:'Laplace'}]}/><Slider label={tr("Ancho ℓ", "Width ℓ")} min={.1} max={1.5} step={.1} value={ell} onChange={setEll}/><Slider label={tr("Coeficiente α₁", "Coefficient α₁")} min={-2} max={2} step={.1} value={a} onChange={setA}/><Slider label={tr("Coeficiente α₂", "Coefficient α₂")} min={-2} max={2} step={.1} value={b} onChange={setB}/><Slider label={tr("Coeficiente α₃", "Coefficient α₃")} min={-2} max={2} step={.1} value={c} onChange={setC}/></>}
 readouts={<><Readout label={tr("Norma al cuadrado", "Squared norm")} value={num(norm2,3)} emphasis/><Readout label={tr("Norma", "Norm")} value={num(Math.sqrt(Math.max(0,norm2)),3)}/></>}>
 <LineChart height={250} series={[{name:'f = Σ αᵢk(xᵢ,·)',color:'var(--viz-1)',points}]} x={{label:'x',domain:[-2,2]}} y={{label:'f(x)',domain:[-6,6]}}/>
 </Widget>;
}
