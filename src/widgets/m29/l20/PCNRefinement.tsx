import {useEffect,useRef,useState} from 'react';
import {Widget,Select,Button,Readout,BarChart,rng} from '@/widgets/kit';
type Stat={accept:number,acf:number|null};
const target=[.6,-.4,.3,-.2], beta=.25,burn=400,steps=2400;
const phi=(z:number[])=>target.reduce((s,y,i)=>s+(z[i]-y)**2/(2*.7**2),0);
/** Dos cadenas reales en coordenadas blanqueadas, con dimensión creciente de un prior trazable. */
export default function PCNRefinement({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [dim,setDim]=useState('64'),[running,setRunning]=useState(false),[progress,setProgress]=useState(0),[out,setOut]=useState<{rwm:Stat,pcn:Stat}|null>(null),token=useRef(0);
 useEffect(()=>()=>{token.current++;},[]);
 const run=async()=>{
  const runId=++token.current,n=Number(dim);setRunning(true);setProgress(0);setOut(null);
  const simulate=async(kind:'rwm'|'pcn',seed:number):Promise<Stat|null>=>{
   const r=rng(seed);let z=Array.from({length:n},()=>r.normal()),accepted=0,draws:number[]=[];
   for(let t=0;t<steps;t++){
    const proposal=z.map(v=>kind==='pcn'?Math.sqrt(1-beta*beta)*v+beta*r.normal():v+beta*r.normal());
    let loga=phi(z)-phi(proposal);
    if(kind==='rwm')loga+=.5*z.reduce((s,v)=>s+v*v,0)-.5*proposal.reduce((s,v)=>s+v*v,0);
    if(Math.log(Math.max(r.uniform(),1e-300))<Math.min(0,loga)){z=proposal;if(t>=burn)accepted++;}
    if(t>=burn)draws.push(z[0]);
    if(t%40===0){if(token.current!==runId)return null;setProgress((kind==='rwm'?0:50)+50*t/steps);await new Promise<void>(resolve=>setTimeout(resolve,0));}
   }
   const mean=draws.reduce((a,b)=>a+b,0)/draws.length,den=draws.reduce((a,b)=>a+(b-mean)**2,0);
   const num=draws.slice(1).reduce((a,v,i)=>a+(v-mean)*(draws[i]-mean),0);
   return {accept:accepted/(steps-burn),acf:den>1e-12?num/den:null};
  };
  const rwm=await simulate('rwm',19);if(!rwm)return;const pcn=await simulate('pcn',29);if(!pcn)return;
  if(token.current===runId){setOut({rwm,pcn});setProgress(100);setRunning(false);}
 };
 return <Widget layout="bottom" hint={en?'Run the chains and refine dimension with the same step. Autocorrelation is undefined if the sample stays constant.':'Ejecuta las cadenas y refina la dimensión con el mismo paso. La autocorrelación no se define si la muestra queda constante.'} onReset={()=>{token.current++;setRunning(false);setProgress(0);setOut(null);setDim('64');}} controls={<><Select label={en?'Dimension':'Dimensión'} value={dim} onChange={v=>{token.current++;setRunning(false);setOut(null);setDim(v);}} options={['16','64','256','1024'].map(v=>({value:v,label:v}))}/><Button onClick={run} disabled={running}>{running?(en?'Simulating':'Simulando'):(en?'Simulate chains':'Simular cadenas')}</Button></>} readouts={<><Readout label={en?'Progress':'Progreso'} value={Math.floor(progress)+' %'}/><Readout label={en?'RWM autocorrelation, lag 1':'Autocorrelación RWM, retardo 1'} value={out?.rwm.acf===null?(en?'undefined':'no definida'):out?out.rwm.acf!.toFixed(3):(en?'not simulated':'sin simular')}/><Readout label={en?'pCN autocorrelation, lag 1':'Autocorrelación pCN, retardo 1'} value={out?.pcn.acf===null?(en?'undefined':'no definida'):out?out.pcn.acf!.toFixed(3):(en?'not simulated':'sin simular')}/></>}>
 {out?<BarChart data={[{label:'RWM',value:out.rwm.accept},{label:'pCN',value:out.pcn.accept}]} y={{label:en?'acceptance':'aceptación',domain:[0,1]}}/>:<p style={{padding:'2rem',color:'var(--ink-2)'}}>{en?'Prior on coefficients with variances 1/j²; the likelihood depends only on the first four whitened coefficients. Two thousand iterations after 400 warmup steps; fixed seed.':'Prior sobre coeficientes con varianzas 1/j²; la verosimilitud depende solo de los primeros cuatro coeficientes blanqueados. Dos mil iteraciones tras 400 de calentamiento; semilla fija.'}</p>}
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Fixed step β=0.25 in whitened coordinates. Rate and autocorrelation are estimates from these chains, not guarantees for every posterior. Rescaling the RWM step can recover acceptance at the cost of smaller jumps.':'Paso fijo β=0.25 en coordenadas blanqueadas. La tasa y la autocorrelación son estimaciones de estas cadenas, no garantías para cualquier posterior. Reescalar el paso de RWM puede recuperar aceptación a costa de saltos menores.'}</p>
 </Widget>;
}
