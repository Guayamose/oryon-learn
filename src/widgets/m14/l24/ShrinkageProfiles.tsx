import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo,useState } from 'react';
import { Widget,LineChart,Slider,Readout,num } from '@/widgets/kit';
const ys=Array.from({length:121},(_,i)=>-6+i*.1);
function horseshoe(y:number,tau:number){let denominator=0,numerator=0;for(let i=0;i<1200;i++){const u=(i+.5)/1200,lambda=Math.tan(Math.PI*u/2),v=tau*tau*lambda*lambda,weight=Math.exp(-y*y/(2*(1+v)))/Math.sqrt(1+v);denominator+=weight;numerator+=weight*v/(1+v);}return y*numerator/denominator;}
export default function ShrinkageProfiles({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [tau,setTau]=useState(.5),series=useMemo(()=>[
  {name:en?'Normal: mean':'Normal: media',color:'var(--viz-1)',points:ys.map(y=>[y,y*tau*tau/(1+tau*tau)] as [number,number])},
  {name:'Laplace: MAP',color:'var(--viz-2)',points:ys.map(y=>[y,Math.sign(y)*Math.max(0,Math.abs(y)-1/tau)] as [number,number])},
  {name:en?'Horseshoe: mean':'Horseshoe: media',color:'var(--viz-5)',points:ys.map(y=>[y,horseshoe(y,tau)] as [number,number])}
 ],[tau,en]);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Normal noise with σ=1. Laplace shows the MAP; normal and horseshoe show posterior means, with half-Cauchy λ integrated numerically.':'Ruido normal con σ=1. Laplace muestra el MAP; normal y horseshoe muestran medias posteriores, con λ half-Cauchy integrado numéricamente.'} onReset={()=>setTau(.5)} controls={<Slider label={en?'Global scale τ':'Escala global τ'} min={.1} max={2} step={.1} value={tau} onChange={setTau}/>} readouts={<Readout label={en?'Horseshoe mean for y = 4':'Media horseshoe para y = 4'} value={num(horseshoe(4,tau),2)}/> }>
 <LineChart series={series} x={{label:en?'Observation y':'Observación y'}} y={{label:en?'Estimate':'Estimación'}} height={280}/>
 </Widget>;
}
