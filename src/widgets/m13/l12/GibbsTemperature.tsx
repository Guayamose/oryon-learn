import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
const prior=[.4,.25,.15,.12,.08],risk=[.2,.12,.09,.1,.11],n=1000;
function value(t:number){const u=prior.map((p,i)=>p*Math.exp(-t*risk[i])),z=u.reduce((a,b)=>a+b,0),post=u.map(x=>x/z),emp=post.reduce((a,v,i)=>a+v*risk[i],0),kl=post.reduce((a,v,i)=>a+v*Math.log(v/prior[i]),0),bound=t===0?Infinity:emp+(kl+Math.log(20))/t+t/(8*n);return {post,emp,kl,bound};}
export default function GibbsTemperature({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [t,setT]=useState(20),r=value(t),candidates=Array.from({length:300},(_,i)=>i+1),best=candidates.reduce((a,b)=>value(a).bound<value(b).bound?a:b);
 return <Widget locale={locale} onReset={()=>setT(20)} hint={tr("Cinco riesgos empíricos fijos y un prior explícito. La cota de temperatura presupone λ fijado de antemano; buscar λ tras ver datos requiere una unión o prior adicional.", "Five fixed empirical risks and an explicit prior. The temperature bound assumes λ was fixed in advance; searching for λ after observing data requires a union bound or an additional prior.")}
 controls={<Slider label={tr("Temperatura inversa λ", "Inverse temperature λ")} min={0} max={300} step={1} value={t} onChange={setT}/>}
 readouts={<><Readout label={tr("Riesgo empirico del voto aleatorio", "Empirical risk of randomized vote")} value={num(r.emp,3)}/><Readout label="KL" value={num(r.kl,3)}/><Readout label={tr("Cota lineal", "Linear bound")} value={Number.isFinite(r.bound)?num(r.bound,3):tr("no definida en λ=0", "undefined at λ=0")} emphasis/><Readout label={tr("Mínimo en rejilla, sin coste de selección", "Grid minimum, excluding selection cost")} value={String(best)}/></>}>
 <LineChart height={250} series={[{name:tr("cota lineal", "linear bound"),color:'var(--viz-1)',points:candidates.map(x=>[x,Math.min(1,value(x).bound)] as [number,number])},{name:tr("riesgo empírico", "empirical risk"),color:'var(--viz-2)',points:candidates.map(x=>[x,value(x).emp] as [number,number])}]} x={{label:'λ',domain:[1,300]}} y={{label:tr("riesgo (cota recortada en 1)", "risk (bound clipped at 1)"),domain:[0,1]}}/><div style={{display:'grid',gap:5,color:'var(--ink-2)',fontSize:13}}>{r.post.map((p,i)=><div key={i} style={{display:'flex',gap:8,alignItems:'center'}}><span style={{width:36}}>h{i+1}</span><span style={{height:8,width:`${100*p}%`,background:'var(--viz-1)',minWidth:2}}/><span>{num(p,3)}</span></div>)}</div>
 </Widget>;
}
