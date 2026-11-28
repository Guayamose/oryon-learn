import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Legend, Readout, Button, Player, useStepper, num } from '@/widgets/kit';
import { market, solve, type Matrix } from './lib';

function weights(rows:number[][],shrunk:boolean):number[]|null {
  const t=rows.length,n=rows[0].length;
  const mean=rows[0].map((_,i)=>rows.reduce((s,r)=>s+r[i],0)/t);
  const S:Matrix=mean.map((_,i)=>mean.map((_,j)=>rows.reduce((s,r)=>s+(r[i]-mean[i])*(r[j]-mean[j]),0)/t));
  let cov=S,mu=mean;
  if(shrunk){
    const avg=S.reduce((s,row,i)=>s+row[i],0)/n;
    const fro=S.reduce((s,row,i)=>s+row.reduce((v,x,j)=>v+(x-(i===j?avg:0))**2,0),0);
    const sq=S.reduce((s,row)=>s+row.reduce((v,x)=>v+x*x,0),0);
    const fourth=rows.reduce((s,row)=>s+row.reduce((v,x,i)=>v+(x-mean[i])**2,0)**2,0)/t;
    const beta=(fourth-sq)/(n*t),delta=fro/n;
    const a=delta>0?Math.max(0,Math.min(1,beta/delta)):0;
    cov=S.map((row,i)=>row.map((x,j)=>(1-a)*x+(i===j?a*avg:0)));
    const grand=mean.reduce((a,b)=>a+b,0)/n;
    mu=mean.map(x=>.5*x+.5*grand);
  }
  const x=solve(cov,mu),sum=x?.reduce((a,b)=>a+b,0) ?? 0;
  return x && sum>1e-8 ? x.map(v=>v/sum) : null;
}
const rotation=(a:number[]|null,b:number[]|null)=>a&&b ? .5*a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0) : NaN;
/** Compara pesos en ventanas móviles y una medida de cambio sin deriva de precios. */
export default function WeightsDance({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [seed,setSeed]=useState(28043),stepper=useStepper(21,{interval:700});
  const data=useMemo(()=>{
    const X=market(6,250,seed).X;
    return Array.from({length:21},(_,i)=>{const rows=X.slice(i*10,i*10+50);return {sample:weights(rows,false),shrink:weights(rows,true)};});
  },[seed]);
  const now=data[stepper.step],prev=data[Math.max(0,stepper.step-1)],equal=Array(6).fill(1/6);
  const all=[...(now.sample??[]),...(now.shrink??[]),...equal];
  const bound=Math.max(1,Math.ceil(Math.max(...all.map(Math.abs))*1.1));
  return <Widget locale={locale} layout="bottom" hint={en ? "Play through the windows and compare portfolio weights and changes. The vertical axis adapts to the displayed weights." : "Reproduce las ventanas y compara pesos y cambios de cartera. El eje vertical se adapta a los pesos visibles."} onReset={()=>{setSeed(28043);stepper.reset();}}
    controls={<><Player locale={locale} stepper={stepper} label={i=>`${en ? 'Window' : 'Ventana'} ${i+1} / 21`}/><Button onClick={()=>{setSeed(seed+1);stepper.reset();}}>{en ? "New series" : "Nueva serie"}</Button></>}
    readouts={<><Readout label={en ? "Sample change, half the sum of absolute differences" : "Cambio muestral, media suma absoluta"} value={stepper.step?(Number.isFinite(rotation(now.sample,prev.sample))?num(rotation(now.sample,prev.sample),2):(en ? "Undefined" : "No definida")):(en ? "First window" : "Primera ventana")}/><Readout label={en ? "Shrunk portfolio change" : "Cambio contraído"} value={stepper.step?(Number.isFinite(rotation(now.shrink,prev.shrink))?num(rotation(now.shrink,prev.shrink),2):(en ? "Undefined" : "No definida")):(en ? "First window" : "Primera ventana")}/><Readout label={en ? "1/N portfolio change" : "Cambio 1/N"} value="0.00"/></>}>
    <Legend items={[{label:(en ? "Sample tangency portfolio" : "Tangente muestral"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Shrunk covariance and means" : "Covarianza y medias contraídas"),color:'var(--viz-2)',kind:'line'},{label:'1/N',color:'var(--viz-5)',kind:'line'}]}/>
    <Plot x={[-.7,6.7]} y={[-bound,bound]} equal={false} height={300} xStep={1} yLabel={en ? "Weight" : "Peso"} ariaLabel={en ? "Rolling-window weights for assets 1 through 6" : "Pesos en ventanas móviles, por activo numerado del 1 al 6"}>
      {now.sample?.map((v,i)=><Segment key={`s${i}`} from={[i+1-.18,0]} to={[i+1-.18,v]} color="var(--viz-1)" width={8}/>)}
      {now.shrink?.map((v,i)=><Segment key={`r${i}`} from={[i+1,0]} to={[i+1,v]} color="var(--viz-2)" width={8}/>)}
      {equal.map((v,i)=><Segment key={`e${i}`} from={[i+1+.18,0]} to={[i+1+.18,v]} color="var(--viz-5)" width={8}/>)}
    </Plot>
  </Widget>;
}
