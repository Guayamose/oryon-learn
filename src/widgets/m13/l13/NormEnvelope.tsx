import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
import {kernel,type Kernel} from './kernel';
export default function NormEnvelope(){const [kind,setKind]=useState<Kernel>('gaussian'),[ell,setEll]=useState(.5),[B,setB]=useState(1),a=.6,xs=Array.from({length:101},(_,i)=>-2+4*i/100),center=xs.map(x=>[x,a*kernel(x,0,ell,kind)] as [number,number]);
 const envelope=(x:number,sign:number)=>{const k=kernel(x,0,ell,kind);return a*k+sign*Math.sqrt(Math.max(0,(B*B-a*a)*(1-k*k)));};
 return <Widget onReset={()=>{setKind('gaussian');setEll(.5);setB(1);}} hint="Se fija f(0)=0.6 y k(0,0)=1. La envolvente exacta procede de proyectar sobre k(0,·); cada extremo en x puede requerir una función distinta."
 controls={<><Segmented label="Kernel" value={kind} onChange={setKind} options={[{value:'gaussian',label:'Gaussiano'},{value:'laplace',label:'Laplace'}]}/><Slider label="Ancho ℓ" min={.1} max={1.5} step={.1} value={ell} onChange={setEll} format={v=>num(v,1)}/><Slider label="Presupuesto B" min={.6} max={1.5} step={.1} value={B} onChange={setB} format={v=>num(v,1)}/></>}
 readouts={<><Readout label="Valor fijado f(0)" value="0.6"/><Readout label="Norma disponible ortogonal" value={num(Math.sqrt(Math.max(0,B*B-a*a)),3)} emphasis/></>}>
 <LineChart height={250} series={[{name:'envolvente superior',color:'var(--viz-1)',points:xs.map(x=>[x,envelope(x,1)] as [number,number])},{name:'envolvente inferior',color:'var(--viz-2)',points:xs.map(x=>[x,envelope(x,-1)] as [number,number])},{name:'proyección mínima',color:'var(--viz-3)',dashed:true,points:center}]} x={{label:'x',domain:[-2,2]}} y={{label:'valor posible de f(x)',domain:[-1.5,1.5]}}/>
 </Widget>;
}
