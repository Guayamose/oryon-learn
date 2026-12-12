import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,LineChart,Slider,Readout,num,rng } from '@/widgets/kit';
import { normalCdf } from '../l17/lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
const variance=(v:number[])=>{const m=mean(v);return v.reduce((a,x)=>a+(x-m)**2,0)/(v.length-1);};
const inverseNormal=(p:number)=>{let lo=-8,hi=8;for(let i=0;i<36;i++){const m=(lo+hi)/2;if(normalCdf(m)<p)lo=m;else hi=m;}return (lo+hi)/2;};
function ranked(x:number[][]){
 const n=x[0].length,flat=x.flat().map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v),out=Array(flat.length).fill(0);
 for(let i=0;i<flat.length;){let j=i+1;while(j<flat.length&&flat[j].v===flat[i].v)j++;const rank=(i+1+j)/2,z=inverseNormal((rank-3/8)/(flat.length+1/4));for(let k=i;k<j;k++)out[flat[k].i]=z;i=j;}
 return x.map((_,i)=>out.slice(i*n,(i+1)*n));
}
const split=(x:number[][])=>x.flatMap(v=>[v.slice(0,v.length/2),v.slice(v.length/2)]);
function basicRhat(x:number[][]){const n=x[0].length,W=mean(x.map(variance)),B=n*variance(x.map(mean));return W>0?Math.sqrt(((n-1)*W/n+B/n)/W):Infinity;}
function diagnostics(chains:number[][]){
 const s=split(chains),flat=s.flat().sort((a,b)=>a-b),median=(flat[flat.length/2-1]+flat[flat.length/2])/2;
 const z=ranked(s),folded=ranked(s.map(row=>row.map(v=>Math.abs(v-median)))),rhat=Math.max(basicRhat(z),basicRhat(folded));
 const n=z[0].length,m=z.length,means=z.map(mean),W=mean(z.map(variance)),varplus=(n-1)*W/n+variance(means);
 const cov=(lag:number)=>mean(z.map((row,j)=>{let total=0;for(let i=0;i<n-lag;i++)total+=(row[i]-means[j])*(row[i+lag]-means[j]);return total/n;}));
 const rho=Array.from({length:Math.min(n,200)},(_,lag)=>lag===0?1:1-(W-cov(lag))/varplus);let sum=0,last=Infinity;
 for(let i=0;i+1<rho.length;i+=2){const pair=rho[i]+rho[i+1];if(pair<0)break;last=Math.min(last,pair);sum+=last;}
 const tau=Math.max(1/Math.log10(m*n),-1+2*sum);return {rhat,ess:m*n/tau};
}
function logp(x:number,gap:number){const a=-.5*(x-gap)**2,b=-.5*(x+gap)**2,m=Math.max(a,b);return m+Math.log(Math.exp(a-m)+Math.exp(b-m));}
export default function MultiChain({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [gap,setGap]=useState(4),[scale,setScale]=useState(1);
 const out=useMemo(()=>{
  const chains=Array.from({length:4},(_,j)=>{const rg=rng(220+j),a:number[]=[];let x=(j<2?-gap:gap),lp=logp(x,gap);for(let i=0;i<1000;i++){const proposal=x+scale*rg.normal(),next=logp(proposal,gap);if(Math.log(rg.uniform())<Math.min(0,next-lp)){x=proposal;lp=next;}a.push(x);}return a;});
  return {chains,...diagnostics(chains)};
 },[gap,scale]);
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-4)','var(--viz-5)'];
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Four chains start on both sides; ESS uses up to 200 lags per half. A small R-hat does not prove convergence.':'Cuatro cadenas parten a ambos lados; el ESS usa hasta 200 retardos por mitad. Un R-hat pequeño no demuestra convergencia.'} onReset={()=>{setGap(4);setScale(1);}}
 controls={<><Slider label={en?'Separation of each mode':'Separación de cada modo'} min={1} max={5} step={.5} value={gap} onChange={setGap}/><Slider label={en?'Proposal standard deviation':'Desviación de propuesta'} min={.3} max={3} step={.1} value={scale} onChange={setScale}/></>}
 readouts={<><Readout label={en?'Rank and folded R-hat':'R-hat de rangos y plegado'} value={num(out.rhat,3)}/><Readout label={en?'Approximate bulk ESS':'ESS bulk aproximado'} value={num(out.ess,0)}/><Readout label={en?'Chains × steps':'Cadenas × pasos'} value="4 × 1000"/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',gap:'0.75rem'}}>
 {out.chains.map((row,i)=><div key={i} style={{minWidth:0}}>
  <div style={{fontWeight:600,fontSize:'.85rem'}}>{en?`Chain ${i+1}`:`Cadena ${i+1}`}</div>
  <LineChart series={[{name:en?`Chain ${i+1}`:`Cadena ${i+1}`,color:colors[i],points:row.map((v,j)=>[j,v] as [number,number])}]} x={{label:en?'Iteration':'Iteración',domain:[0,999]}} y={{label:en?'State':'Estado',domain:[Math.min(...out.chains.flat()),Math.max(...out.chains.flat())]}} height={200}/>
 </div>)}
 </div>
 </Widget>;
}
