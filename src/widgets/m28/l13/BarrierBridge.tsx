import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segment, Slider, Readout, Legend, num, pct, type Vec2 } from '@/widgets/kit';
import { call, rng } from './math';
export default function BarrierBridge({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [H,setH]=useState(85),[step,setStep]=useState(2),[n,setN]=useState(12);const selected=Math.min(step,n-1);
 const data=useMemo(()=>{
  const dt=1/n,r=.03,sigma=.25,S0=100,K=100,gen=rng(281302),points:Vec2[]=[[0,S0]];let x=Math.log(S0);
  for(let i=0;i<n;i++){x+=(r-.5*sigma*sigma)*dt+sigma*Math.sqrt(dt)*gen.normal();points.push([(i+1)*dt,Math.exp(x)]);}
  const crosses=(a:number,b:number)=>a<=H||b<=H?1:Math.exp(-2*Math.log(a/H)*Math.log(b/H)/(sigma*sigma*dt));
  const a=points[selected][1],b=points[selected+1][1],prob=crosses(a,b),bridges:Vec2[][]=[];
  for(let j=0;j<3;j++){let current=Math.log(a);const line:Vec2[]=[[selected*dt,a]];for(let k=1;k<4;k++){const remain=5-k,mean=current+(Math.log(b)-current)/remain,sd=sigma*Math.sqrt((dt/4)*(remain-1)/remain);current=mean+sd*gen.normal();line.push([(selected+k/4)*dt,Math.exp(current)]);}line.push([(selected+1)*dt,b]);bridges.push(line);}
  const sim=rng(281303);let sumD=0,sumC=0,sqD=0,sqC=0;const paths=10000;
  for(let j=0;j<paths;j++){let s=S0,alive=1,discrete=1;for(let i=0;i<n;i++){const next=s*Math.exp((r-.5*sigma*sigma)*dt+sigma*Math.sqrt(dt)*sim.normal());if(next<=H)discrete=0;alive*=1-crosses(s,next);s=next;}const payoff=Math.exp(-r)*Math.max(s-K,0),d=payoff*discrete,c=payoff*alive;sumD+=d;sumC+=c;sqD+=d*d;sqC+=c*c;}
  const exponent=2*(r-.5*sigma*sigma)/(sigma*sigma),ref=call(S0,K,r,0,sigma,1)-Math.pow(H/S0,exponent)*call(H*H/S0,K,r,0,sigma,1);
  const all=[...points,...bridges.flat()].map(p=>p[1]);return {points,bridges,prob,disc:sumD/paths,bridge:sumC/paths,errD:Math.sqrt((sqD-sumD*sumD/paths)/(paths-1)/paths),errC:Math.sqrt((sqC-sumC*sumC/paths)/(paths-1)/paths),ref,lo:Math.min(H,...all)-8,hi:Math.max(...all)+8};
 },[H,selected,n]);
 return <Widget locale={locale} layout="bottom" hint={en ? "The plotted bridges are conditional samples and cannot establish whether a crossing occurred in the full interval. The corrected price uses the exact per-segment survival probability under GBM." : "Los puentes dibujados son muestras condicionadas y no prueban el cruce de todo el intervalo. El precio corregido usa la probabilidad exacta de supervivencia por tramo, bajo GBM."} onReset={()=>{setH(85);setStep(2);setN(12);}}
  controls={<><Slider label={en ? "Lower barrier H" : "Barrera inferior H"} value={H} min={65} max={95} step={5} onChange={setH}/><Slider label={en ? "Number of intervals" : "Número de intervalos"} value={n} min={4} max={24} step={4} onChange={setN}/><Slider label={en ? "Selected segment" : "Tramo seleccionado"} value={selected} min={0} max={n-1} step={1} onChange={setStep}/></>}
  readouts={<><Readout label={en ? "Crossing probability" : "Probabilidad de cruce"} value={pct(data.prob)}/><Readout label={en ? "Discrete price ± SE" : "Precio discreto ± EE"} value={`${num(data.disc,3)} ± ${num(data.errD,3)}`}/><Readout label={en ? "Bridge ± SE" : "Puente ± EE"} value={`${num(data.bridge,3)} ± ${num(data.errC,3)}`}/><Readout label={en ? "Analytical continuous price" : "Continua analítica"} value={num(data.ref,3)}/></>}>
  <Legend items={[{label:(en ? "Observed nodes" : "Nodos observados"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Three possible bridges" : "Tres puentes posibles"),color:'var(--viz-5)',kind:'line'},{label:(en ? "Barrier" : "Barrera"),color:'var(--viz-2)',kind:'dash'}]}/>
  <Plot x={[-.05,1.05]} y={[data.lo,data.hi]} equal={false} height={270} xLabel={en ? "Time" : "Tiempo"} yLabel={en ? "Price" : "Precio"} ariaLabel={en ? "Barrier crossing between observed nodes" : "Cruce de barrera entre nodos"}><Segment from={[0,H]} to={[1,H]} color="var(--viz-2)" dashed/><Curve points={data.points} color="var(--viz-1)" width={2}/>{data.points.map((p,i)=><PointMark key={i} at={p} color="var(--viz-1)" r={3}/>)}{data.bridges.map((p,i)=><Curve key={i} points={p} color="var(--viz-5)" opacity={.65}/>)}</Plot>
 </Widget>;
}
