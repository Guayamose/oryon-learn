import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Readout, Legend, Callout, num, type Vec2 } from '@/widgets/kit';
import { svi,gfun } from './math';
const truth={a:.03,b:.08,rho:-.35,m:.02,s:.25};
const observations=Array.from({length:17},(_,i)=>{const k=-.8+i*.1;return [k,svi(k,truth).w+.0015*Math.sin(i*2.17)] as Vec2;});
export default function SVIParameters({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [a,setA]=useState(.03),[b,setB]=useState(.08),[rho,setRho]=useState(-.35),[m,setM]=useState(.02),[s,setS]=useState(.25);
 const d=useMemo(()=>{const p={a,b,rho,m,s},points:Vec2[]=[],gs:number[]=[];for(let i=0;i<=160;i++){const k=-.8+i*.01,x=svi(k,p);points.push([k,x.w]);gs.push(x.w>0?gfun(k,x.w,x.wk,x.wkk):-Infinity);}const min=Math.min(...gs),loss=Math.sqrt(observations.reduce((sum,[k,y])=>sum+(svi(k,p).w-y)**2,0)/observations.length);return {points,min,loss};},[a,b,rho,m,s]);
 return <Widget locale={locale} layout="bottom" hint={en ? "Synthetic observations come from a known SVI slice with a deterministic perturbation. The test of g is limited to k ∈ [−0.8,0.8] and leaves the wings and calendar unchecked." : "Datos sintéticos: SVI conocida más perturbación determinista. La prueba de g se limita a k ∈ [−0.8,0.8]; no certifica las alas ni el calendario."} onReset={()=>{setA(.03);setB(.08);setRho(-.35);setM(.02);setS(.25);}}
  controls={<><Slider label={en ? "a level" : "a nivel"} value={a} min={0} max={.1} step={.005} onChange={setA} format={v=>v.toFixed(3)}/><Slider label={en ? "b slope" : "b pendiente"} value={b} min={.02} max={.4} step={.01} onChange={setB}/><Slider label={en ? "ρ asymmetry" : "ρ asimetría"} value={rho} min={-.9} max={.9} step={.05} onChange={setRho}/><Slider label={en ? "m shift" : "m traslación"} value={m} min={-.3} max={.3} step={.02} onChange={setM}/><Slider label={en ? "s curvature" : "s curvatura"} value={s} min={.05} max={.5} step={.05} onChange={setS}/></>}
  readouts={<><Readout label={en ? "Total variance RMSE" : "RMSE de varianza total"} value={num(d.loss,5)}/><Readout label={en ? "Minimum g on the grid" : "Mínimo g en rejilla"} value={num(d.min,3)}/>{d.min<0&&<Callout tone="warn">{en ? 'The grid contains negative density.' : 'La rejilla contiene densidad negativa.'}</Callout>}</>}>
  <Legend items={[{label:(en ? "SVI slice" : "Corte SVI"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Synthetic observations" : "Observaciones sintéticas"),color:'var(--viz-2)',kind:'dot'}]}/>
  <Plot x={[-.9,.9]} y={[-.02,Math.max(.2,...d.points.map(p=>p[1]))*1.1]} equal={false} height={260} xLabel="k = log(K/F)" yLabel={en ? "Total variance" : "Varianza total"} ariaLabel={en ? "SVI slice fit" : "Ajuste de corte SVI"}><Curve points={d.points} color="var(--viz-1)"/>{observations.map((p,i)=><PointMark key={i} at={p} color="var(--viz-2)" r={4}/>)}</Plot>
 </Widget>;
}
