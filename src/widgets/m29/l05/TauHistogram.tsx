import {useMemo,useState} from 'react';
import {Widget,Plot,Slider,Toggle,Readout,Legend,num} from '@/widgets/kit';
import {usePlot} from '@/widgets/kit/Plot';
import {random,poisson} from './random';
function compute(tau:number,adaptive:boolean){
 const r1=random(1234),r2=random(8675),exact:number[]=[],approx:number[]=[];let rejected=0;
 for(let i=0;i<1000;i++){
  let n=0;for(let j=0;j<8;j++)if(r1()<Math.exp(-1))n++;exact.push(n);
  let x=8,t=0;
  while(t<1-1e-12){
   let dt=Math.min(tau,1-t);if(adaptive&&x>0)dt=Math.min(dt,.2*Math.max(x,1)/x);
   let next=x-poisson(Math.max(x,0)*dt,r2);
   if(adaptive){while(next<0){rejected++;dt/=2;next=x-poisson(Math.max(x,0)*dt,r2);}}
   x=next;t+=dt;
  }approx.push(x);
 }
 const bins=Array.from({length:17},(_,i)=>i-8),hist=(values:number[])=>bins.map(b=>values.filter(x=>Math.max(-8,x)===b).length/values.length);
 return {bins,exact:hist(exact),approx:hist(approx),negative:approx.filter(x=>x<0).length/1000,mean:approx.reduce((a,b)=>a+b,0)/1000,rejected};
}
function Bars({data}:{data:ReturnType<typeof compute>}){
 const {sx,sy}=usePlot();return <g>{data.bins.flatMap((x,i)=>[data.exact[i],data.approx[i]].map((y,j)=><rect key={`${i}-${j}`} x={sx(x-.38+j*.38)} y={sy(y)} width={Math.max(1,sx(x)-sx(x-.34))} height={Math.max(0,sy(0)-sy(y))} fill={j?'var(--viz-2)':'var(--viz-1)'} opacity={.8}/>))}</g>;
}
export default function TauHistogram({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [tau,setTau]=useState(.8),[adaptive,setAdaptive]=useState(false),data=useMemo(()=>compute(tau,adaptive),[tau,adaptive]);
 const ymax=Math.max(.1,...data.exact,...data.approx)*1.15;
 return <Widget layout="bottom" hint={en?'The adaptive step is limited by species and rejects negative leaps: it avoids invalid counts, but remains approximate.':'El paso adaptativo se limita por especie y rechaza saltos negativos: evita conteos inválidos, pero sigue siendo aproximado.'} onReset={()=>{setTau(.8);setAdaptive(false)}} controls={<><Slider label={en?'Maximum step τ':'Paso máximo τ'} value={tau} min={.1} max={1} step={.1} onChange={setTau}/><Toggle label={en?'Adaptive step with rejection':'Paso adaptativo con rechazo'} checked={adaptive} onChange={setAdaptive}/></>} readouts={<><Readout label={en?'Negative tau fraction':'Fracción negativa tau'} value={num(data.negative,3)}/><Readout label={en?'Tau mean':'Media tau'} value={num(data.mean,3)}/><Readout label={en?'Exact mean':'Media exacta'} value={num(8*Math.exp(-1),3)}/><Readout label={en?'Rejected leaps':'Saltos rechazados'} value={String(data.rejected)}/></>}>
 <Legend items={[{label:en?'Exact death':'Muerte exacta',color:'var(--viz-1)',kind:'area'},{label:'Tau-leaping',color:'var(--viz-2)',kind:'area'}]}/>
 <Plot x={[-8.6,8.6]} y={[0,ymax]} equal={false} height={280} margin={{left:40,right:16,bottom:30,top:12}} xLabel={en?'final population':'población final'} yLabel={en?'frequency':'frecuencia'} ariaLabel={en?'Final population distributions':'Distribuciones de la población final'}><Bars data={data}/></Plot>
 <p>{en?'Process X→∅, rate X, X(0)=8 and horizon 1. These are 1000 replicates with fixed seeds; the exact reference uses independent survival of each individual. Endpoint −8 groups smaller values. Rejection changes the approximate law.':'Proceso X→∅, tasa X, X(0)=8 y horizonte 1. Son 1000 réplicas con semillas fijas; la referencia exacta usa la supervivencia independiente de cada individuo. El extremo −8 agrupa los valores menores. El rechazo cambia la ley aproximada.'}</p>
 </Widget>;
}
