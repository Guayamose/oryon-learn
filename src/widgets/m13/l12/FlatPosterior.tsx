import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
import {inverseKl} from './math';
const loss=(x:number)=>.35-.25*Math.exp(-((x-1)**2)/.08)-.20*Math.exp(-((x+1)**2)/.6);
function avg(mu:number,s:number){let a=0,z=0;for(let i=-40;i<=40;i++){const t=i/10,w=Math.exp(-t*t/2);a+=w*loss(mu+s*t);z+=w;}return a/z;}
export default function FlatPosterior(){const [mu,setMu]=useState(-1),[sigma,setSigma]=useState(.3),pstd=1.5,kl=Math.log(pstd/sigma)+(sigma*sigma+mu*mu)/(2*pstd*pstd)-.5,q=avg(mu,sigma),n=1000,c=(kl+Math.log(2*Math.sqrt(n)/.05))/n,bound=inverseKl(q,c);
 return <Widget onReset={()=>{setMu(-1);setSigma(.3);}} hint="Paisaje sintético acotado, prior N(0,1.5²), posterior N(μ,σ²). La esperanza se aproxima por cuadratura truncada: la cifra es ilustrativa y no una certificación."
 controls={<><Slider label="Media μ" min={-2} max={2} step={.1} value={mu} onChange={setMu} format={x=>num(x,1)}/><Slider label="Desviación σ" min={.05} max={1} step={.05} value={sigma} onChange={setSigma} format={x=>num(x,2)}/></>}
 readouts={<><Readout label="KL gaussiana" value={num(kl,3)}/><Readout label="Pérdida esperada aproximada" value={num(q,3)}/><Readout label="Cota ilustrativa" value={num(bound,3)} emphasis/></>}>
 <LineChart height={220} series={[{name:'paisaje de pérdida',color:'var(--viz-1)',points:Array.from({length:101},(_,i)=>{const x=-3+6*i/100;return [x,loss(x)] as [number,number];})},{name:'media posterior',color:'var(--viz-2)',dashed:true,points:[[mu,0],[mu,.5]]}]} x={{label:'parámetro',domain:[-3,3]}} y={{label:'pérdida',domain:[0,.5]}}/><LineChart height={200} series={[{name:'prior',color:'var(--viz-3)',dashed:true,points:Array.from({length:121},(_,i)=>{const x=-3+6*i/120;return [x,Math.exp(-x*x/(2*pstd*pstd))/(pstd*Math.sqrt(2*Math.PI))] as [number,number];})},{name:'posterior',color:'var(--viz-2)',points:Array.from({length:121},(_,i)=>{const x=-3+6*i/120;return [x,Math.exp(-((x-mu)**2)/(2*sigma*sigma))/(sigma*Math.sqrt(2*Math.PI))] as [number,number];})}]} x={{label:'parámetro',domain:[-3,3]}} y={{label:'densidad',domain:[0,Math.max(1,1.1/(sigma*Math.sqrt(2*Math.PI)))]}}/>
 </Widget>;
}
