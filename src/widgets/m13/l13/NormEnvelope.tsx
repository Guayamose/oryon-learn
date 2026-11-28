import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Slider, Readout, LineChart, num} from '@/widgets/kit';
import {kernel,type Kernel} from './kernel';
export default function NormEnvelope({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [kind,setKind]=useState<Kernel>('gaussian'),[ell,setEll]=useState(.5),[B,setB]=useState(1),a=.6,xs=Array.from({length:101},(_,i)=>-2+4*i/100),center=xs.map(x=>[x,a*kernel(x,0,ell,kind)] as [number,number]);
 const envelope=(x:number,sign:number)=>{const k=kernel(x,0,ell,kind);return a*k+sign*Math.sqrt(Math.max(0,(B*B-a*a)*(1-k*k)));};
 return <Widget locale={locale} onReset={()=>{setKind('gaussian');setEll(.5);setB(1);}} hint={tr("Se fija f(0)=0.6 y k(0,0)=1. La envolvente exacta procede de proyectar sobre k(0,·); cada extremo en x puede requerir una función distinta.", "Fix f(0)=0.6 and k(0,0)=1. The exact envelope comes from projecting onto k(0,·); each extremum at x may require a different function.")}
 controls={<><Segmented label="Kernel" value={kind} onChange={setKind} options={[{value:'gaussian',label:tr("Gaussiano", "Gaussian")},{value:'laplace',label:'Laplace'}]}/><Slider label={tr("Ancho ℓ", "Width ℓ")} min={.1} max={1.5} step={.1} value={ell} onChange={setEll} format={v=>num(v,1)}/><Slider label={tr("Presupuesto B", "Budget B")} min={.6} max={1.5} step={.1} value={B} onChange={setB} format={v=>num(v,1)}/></>}
 readouts={<><Readout label={tr("Valor fijado f(0)", "Fixed value f(0)")} value="0.6"/><Readout label={tr("Norma disponible ortogonal", "Available orthogonal norm")} value={num(Math.sqrt(Math.max(0,B*B-a*a)),3)} emphasis/></>}>
 <LineChart height={250} series={[{name:tr("envolvente superior", "upper envelope"),color:'var(--viz-1)',points:xs.map(x=>[x,envelope(x,1)] as [number,number])},{name:tr("envolvente inferior", "lower envelope"),color:'var(--viz-2)',points:xs.map(x=>[x,envelope(x,-1)] as [number,number])},{name:tr("proyección mínima", "minimum projection"),color:'var(--viz-3)',dashed:true,points:center}]} x={{label:'x',domain:[-2,2]}} y={{label:tr("valor posible de f(x)", "possible value of f(x)"),domain:[-1.5,1.5]}}/>
 </Widget>;
}
