import {useMemo,useState} from 'react';
import {Widget,Slider,LineChart,Readout,rng,r2,num} from '@/widgets/kit';
const random=rng(29);
const base=Array.from({length:250},()=>[r2(random.normal()),r2(random.normal())] as [number,number]);
/** Mezcla gaussiana explícita: proyección principal y detección por puntuación cuadrática. */
export default function Spectral(){
 const [fraction,setFraction]=useState(.12);const [strength,setStrength]=useState(2);
 const result=useMemo(()=>{
  const n=Math.round(base.length*fraction),x=base.map(([a,b],i)=>[a+(i<n?strength:0),b] as [number,number]);
  const mx=x.reduce((s,p)=>s+p[0],0)/x.length,my=x.reduce((s,p)=>s+p[1],0)/x.length;
  let a=0,b=0,c=0;for(const [u,v] of x){a+=(u-mx)**2;b+=(u-mx)*(v-my);c+=(v-my)**2;}
  const lambda=(a+c+Math.sqrt((a-c)**2+4*b*b))/2;
  let vx=b,vy=lambda-a;if(Math.hypot(vx,vy)<1e-12){vx=1;vy=0;}const norm=Math.hypot(vx,vy);vx/=norm;vy/=norm;
  if(vx<0){vx=-vx;vy=-vy;}
  const projected=x.map(([u,v])=>r2((u-mx)*vx+(v-my)*vy));
  const order=projected.map((v,i)=>({i,score:v*v})).sort((p,q)=>q.score-p.score);const selected=order.slice(0,Math.ceil(1.5*n));
  const found=selected.filter(v=>v.i<n).length;
  const hist=(start:number,end:number)=>Array.from({length:20},(_,j)=>{const lo=-4+j*.5,hi=lo+.5;return [lo+.25,projected.slice(start,end).filter(v=>v>=lo&&v<hi).length/(end-start)] as [number,number];});
  return {n,recall:found/n,precision:found/selected.length,clean:hist(n,x.length),poison:hist(0,n)};
 },[fraction,strength]);
 return <Widget locale="en" layout="bottom" hint="Reduce the fraction or separation. The detector knows how many examples were modified to fix the budget, but not which ones." onReset={()=>{setFraction(.12);setStrength(2);}} controls={<><Slider label="Modified fraction" min={.02} max={.3} step={.02} value={fraction} onChange={setFraction}/><Slider label="Mean separation" min={0} max={4} step={.2} value={strength} onChange={setStrength}/></>} readouts={<><Readout label="Modified examples" value={String(result.n)}/><Readout label="Recall among selected points" value={num(result.recall,3)}/><Readout label="Precision" value={num(result.precision,3)}/></>}>
 <LineChart series={[{name:"Clean",points:result.clean,color:'var(--viz-1)'},{name:"Modified",points:result.poison,color:'var(--viz-8)',dashed:true}]} x={{label:"Projection onto the first singular vector",domain:[-4,6]}} y={{label:"Fraction per bin",domain:[0,.35]}} height={250}/>
 <p>Simulation of 250 bivariate normal points with fixed noise and a shifted subpopulation. Center the combined sample, compute its principal direction, and select 1.5 times the modified count by squared projection.</p>
 </Widget>;
}
