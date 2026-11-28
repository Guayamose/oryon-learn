import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Segmented,Readout,num,type Vec2} from '@/widgets/kit';
import data from './decomp.json';
export default function UncertaintyParts({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [more,setMore]=useState<'no'|'si'>('no'),r=data[more==='si'?1:0];
 const line=(f:(i:number)=>number):Vec2[]=>r.x.map((x,i)=>[x,f(i)]);
 const epi=r.epistemic.reduce((a,b,i)=>a+(i>=40&&i<=60?b:0),0)/21;
 return <Widget locale={locale} layout="bottom" hint={en ? "Bayesian linear regression with six basis functions and known heteroscedastic noise. Blue is the mean ± one aleatoric standard deviation. Orange includes both variance components. The bands are predictions under the model." : "Regresión lineal bayesiana con seis bases y ruido heterocedástico conocido. La banda azul es media ± una desviación aleatoria; la naranja incluye ambas varianzas. Son distribuciones del modelo, no garantías."} onReset={()=>setMore('no')} controls={<Segmented label={en ? "Data in the gap" : "Datos en el hueco"} value={more} onChange={setMore} options={[{value:'no',label:(en ? "No additions" : "Sin añadir")},{value:'si',label:(en ? "Add 14" : "Añadir 14")}]}/>} readouts={<><Readout label={en ? "Mean epistemic variance in the gap" : "Varianza epistémica media en el hueco"} value={num(epi,3)}/><Readout label={en ? "Observations" : "Observaciones"} value={String(r.data_x.length)}/></>}>
 <Plot x={[-3.2,3.2]} y={[-2,2]} height={270} xLabel="x" yLabel="y" equal={false} ariaLabel={en ? "Predictive uncertainty bands" : "Bandas de incertidumbre predictiva"}>
 <Curve points={line(i=>r.mean[i]+Math.sqrt(r.aleatoric[i]+r.epistemic[i]))} color="var(--viz-2)" dashed/><Curve points={line(i=>r.mean[i]-Math.sqrt(r.aleatoric[i]+r.epistemic[i]))} color="var(--viz-2)" dashed/>
 <Curve points={line(i=>r.mean[i]+Math.sqrt(r.aleatoric[i]))} color="var(--viz-1)"/><Curve points={line(i=>r.mean[i]-Math.sqrt(r.aleatoric[i]))} color="var(--viz-1)"/><Curve points={line(i=>r.mean[i])} color="var(--ink)"/>
 {r.data_x.map((x,i)=><PointMark key={i} at={[x,r.data_y[i]]} r={3} color="var(--viz-3)"/>)}
 </Plot></Widget>
}
