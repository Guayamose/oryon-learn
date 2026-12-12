import {useState} from 'react';
import {Segmented,Slider,Widget,num} from '@/widgets/kit';

type TraceKind='accumulating'|'replacing';
type Frame={trace:number[];value:number[];delta:number;change:number[];state:number|null;reward:number};
const PATH=[0,1,2,1,3],NAMES=['A','B','C','D'],ALPHA=.2;
function compute(gamma:number,lambda:number,kind:TraceKind):Frame[]{
 const v=Array(4).fill(0) as number[],z=Array(4).fill(0) as number[];
 const frames:Frame[]=[{trace:[...z],value:[...v],delta:0,change:[...z],state:null,reward:0}];
 for(let t=0;t<PATH.length;t++){
  const s=PATH[t],terminal=t===PATH.length-1,reward=terminal?1:0,next=terminal?0:v[PATH[t+1]];
  const delta=reward+gamma*next-v[s];
  for(let j=0;j<4;j++)z[j]*=gamma*lambda;
  if(kind==='accumulating')z[s]++;else z[s]=1;
  const change=z.map(value=>ALPHA*delta*value);
  for(let j=0;j<4;j++)v[j]+=change[j];
  frames.push({trace:[...z],value:[...v],delta,change,state:s,reward});
 }
 return frames;
}
export default function EligibilityTraceAnimation({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [gamma,setGamma]=useState(.9),[lambda,setLambda]=useState(.8),[kind,setKind]=useState<TraceKind>('accumulating'),[step,setStep]=useState(5);
 const frames=compute(gamma,lambda,kind),f=frames[step],max=Math.max(1,...f.trace),width=(v:number)=>100*v/max;
 return <Widget locale={locale} layout="bottom" hint={en ? "Step through the episode and compare the error assigned to each state when B repeats." : "Recorre el episodio y compara qué parte del error recibe cada estado al repetirse B."} onReset={()=>{setGamma(.9);setLambda(.8);setKind('accumulating');setStep(5);}}
  controls={<><Segmented label={en ? "Trace type" : "Tipo de traza"} value={kind} onChange={v=>setKind(v as TraceKind)} options={[{value:'accumulating',label:en?'Accumulating':'Acumulativa'},{value:'replacing',label:en?'Replacing':'Reemplazo'}]}/><Slider label={en ? "Discount γ" : "Descuento γ"} value={gamma} min={0} max={1} step={.05} onChange={setGamma} format={v=>num(v,2)}/><Slider label={en ? "Parameter λ" : "Parámetro λ"} value={lambda} min={0} max={1} step={.05} onChange={setLambda} format={v=>num(v,2)}/><Slider label={en ? "Transitions processed" : "Transiciones procesadas"} value={step} min={0} max={5} step={1} onChange={setStep}/></>}
  readouts={<><div>{en?'Transition':'Transición'}<br/><strong>{step} / 5</strong></div><div>{en?'Current reward':'Recompensa actual'}<br/><strong>{num(f.reward,1)}</strong></div><div>{en?'TD error δ':'Error TD δ'}<br/><strong>{num(f.delta,3)}</strong></div></>}>
  <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center',color:'var(--ink)',fontSize:'var(--text-sm)'}}>{PATH.map((s,i)=><span key={i} style={{border:'1px solid var(--line)',borderBottom:`3px solid ${step===i+1?'var(--viz-2)':'var(--viz-grid)'}`,padding:'0.35rem 0.5rem',borderRadius:5}}>{NAMES[s]}{i<PATH.length-1?' →':''}</span>)}<span>→ terminal (+1)</span></div>
  <div style={{display:'grid',gap:10,marginTop:16}}>{NAMES.map((name,i)=><div key={name} style={{display:'grid',gridTemplateColumns:'3rem 1fr auto',gap:8,alignItems:'center',fontSize:'var(--text-sm)'}}><strong>{name}</strong><div style={{height:10,background:'var(--viz-grid)',borderRadius:4}}><div style={{height:10,width:`${width(f.trace[i])}%`,background:'var(--viz-1)',borderRadius:4}}/></div><span>{num(f.trace[i],3)}</span><span/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>ΔV = {num(f.change[i],4)}</span><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>V = {num(f.value[i],4)}</span></div>)}</div>
  <p style={{marginTop:16,fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Explicit episode A→B→C→B→D→terminal, rewards 0 except +1 at termination. Initial values and traces are 0; α=0.2. For each transition, δ=r+γV(next)−V(current), with V(terminal)=0. First multiply every trace by γλ, then add 1 to the current state or replace its trace by 1. Finally ΔV(s)=αδz(s). Bars are scaled by the largest current trace or 1." : "Episodio explícito A→B→C→B→D→terminal, recompensas 0 salvo +1 al terminar. Se empieza con V=0 y trazas 0; α=0,2. Para cada transición, δ=r+γV(siguiente)−V(actual), con V(terminal)=0. Primero se multiplica toda traza por γλ; después se suma 1 en el estado actual o se reemplaza su traza por 1. Finalmente ΔV(s)=αδz(s). Las barras se escalan respecto de la mayor traza actual o de 1."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Visits to B accumulate in one variant and replace the trace in the other. With λ=0 only the current state retains credit; with γλ=1 an accumulating trace does not decay. Errors before the end are zero here because values start at zero and the only reward is terminal. Traces reset before the episode; this online constant-step update is not claimed to be exactly equivalent to the offline λ-return." : "Las visitas a B se acumulan en una variante y se sustituyen en la otra. Con λ=0 solo conserva crédito el estado actual; con γλ=1 una traza acumulativa no decae. Aquí los errores anteriores al final son cero porque los valores empiezan en cero y solo hay recompensa terminal. Las trazas se reinician antes del episodio y no se identifica esta actualización online con una equivalencia exacta a paso constante con el λ-retorno offline."}</p>
 </Widget>;
}
