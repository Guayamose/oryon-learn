import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo,useState } from 'react';
import { Widget,Plot,PointMark,Segment,Label,LineChart,Slider,Segmented,Readout,num } from '@/widgets/kit';
const y=[28,8,-3,7,-1,1,18,12],sigma=[15,10,16,11,9,11,10,18],grid=Array.from({length:301},(_,i)=>i/10);
function at(tau:number){const precision=y.map((_,i)=>1/(sigma[i]**2+tau**2)),v=1/(1/100+precision.reduce((a,b)=>a+b,0)),mu=v*y.reduce((s,a,i)=>s+a*precision[i],0);return {mu,theta:y.map((a,i)=>(tau*tau*a+sigma[i]**2*mu)/(tau*tau+sigma[i]**2)),v};}
const weights=grid.map(t=>{const p=at(t),d=y.map((a,i)=>a*a/(sigma[i]**2+t*t)).reduce((a,b)=>a+b,0)-p.mu*p.mu/p.v;const ld=y.reduce((s,_,i)=>s+Math.log(sigma[i]**2+t*t),0)+Math.log(100/p.v);return Math.exp(-t*t/50-.5*(ld+d));});const area=(weights.reduce((a,b)=>a+b,0)-.5*(weights[0]+weights[weights.length-1]))*.1,density=weights.map(v=>v/area);
export default function EightSchools({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [tau,setTau]=useState(5),[view,setView]=useState<'finite'|'unpooled'>('finite');
 const p=useMemo(()=>at(tau),[tau]),est=view==='unpooled'?y:p.theta;
 return <Widget locale={localeOverride} layout="bottom" hint={en?'The means condition on τ and integrate μ with prior N(0,10²). The lower curve is the marginal posterior of τ with a half-normal(5) prior; the no-pooling limit is shown separately.':'Las medias condicionan en τ e integran μ con prior N(0,10²). La curva inferior es la posterior marginal de τ con prior half-normal(5); el límite sin agrupación se muestra por separado.'} onReset={()=>{setTau(5);setView('finite');}}
 controls={<><Segmented label={en?'Pooling':'Agrupación'} value={view} onChange={setView} options={[{value:'finite',label:en?'Finite τ':'τ finita'},{value:'unpooled',label:en?'No pooling':'Sin agrupación'}]}/><Slider label={en?'Between-school deviation τ':'Desviación entre colegios τ'} min={0} max={30} step={.5} value={tau} onChange={setTau}/></>} readouts={<Readout label={en?'Conditional population mean':'Media poblacional condicional'} value={view==='finite'?num(p.mu,2):(en?'No-pooling limit':'Límite sin agrupación')}/>}>
 <div style={{padding:'.3rem .6rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Horizontal axis: estimated effect. Blue point: observation; orange: conditional posterior mean. Each line joins the two values.':'Eje horizontal: efecto estimado. Punto azul: observación; naranja: media posterior condicional. Cada línea une los dos valores.'}</div>
 <Plot x={[-8,32]} y={[.5,8.5]} equal={false} height={300} yLabel={en?'School':'Colegio'} ariaLabel={en?'Eight schools shrinkage':'Contracción de los ocho colegios'}>{y.map((v,i)=><g key={i}><Segment from={[v,i+1]} to={[est[i],i+1]} color="var(--ink-2)" width={1}/><PointMark at={[v,i+1]} color="var(--viz-1)" r={4}/><PointMark at={[est[i],i+1]} color="var(--viz-2)" r={4}/><Label at={[-7,i+1]} text={String.fromCharCode(65+i)} color="var(--ink-2)" size={12}/></g>)}</Plot>
 <div style={{padding:'1rem .6rem .3rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Marginal posterior of τ, integrating μ and with a half-normal(5) prior':'Posterior marginal de τ, con μ integrada y prior half-normal(5)'}</div>
 <LineChart series={[{name:en?'p(τ | data)':'p(τ | datos)',points:grid.map((t,i)=>[t,density[i]]),color:'var(--viz-1)'}]} x={{label:'τ'}} height={160}/>
 </Widget>;
}
