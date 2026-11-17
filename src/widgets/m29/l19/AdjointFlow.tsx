import {Widget,Readout,Player,useStepper,LineChart} from '@/widgets/kit';
const T=1000,a=.99, observed=new Set([250,500,750,1000]);
const forcing=Array.from({length:T},(_,j)=>.01*Math.sin(2*Math.PI*j/200));
const truth=Array.from({length:T},(_,j)=>.012*Math.sin(2*Math.PI*j/200)+.002);
function solve(m:number[]){const x=[0];for(let j=0;j<T;j++)x.push(a*x[j]+m[j]);return x;}
const x=solve(forcing),d=solve(truth),lambda=Array(T+1).fill(0);
for(let t=T;t>=0;t--)lambda[t]=(observed.has(t)?x[t]-d[t]:0)+(t<T?a*lambda[t+1]:0);
/** Un adjunto discreto de un sistema con mil parámetros de forzamiento. */
export default function AdjointFlow(){
 const stepper=useStepper(41,{interval:200,startAtEnd:true}),step=stepper.step;
 const forward=step<=20,t=forward?step*50:(40-step)*50;
 const direct=Array.from({length:101},(_,i)=>i*10).filter(i=>!forward||i<=t).map(i=>[i,x[i]] as [number,number]);
 const adj=forward?[]:Array.from({length:101},(_,i)=>i*10).filter(i=>i>=t).map(i=>[i,lambda[i]] as [number,number]);
 const accumulated=forward?0:Math.sqrt(lambda.slice(t+1).reduce((s,v)=>s+v*v,0));
 return <Widget layout="bottom" hint="Reproduce la trayectoria directa y después la adjunta. Los saltos del adjunto ocurren al retroceder por una medición." onReset={stepper.reset} controls={<Player stepper={stepper} label={()=>forward?'Directo: t = '+t:'Adjunto: t = '+t}/>} readouts={<><Readout label="Fase" value={forward?'directa':'adjunta'}/><Readout label="Norma del gradiente ya acumulado" value={accumulated.toFixed(3)}/><Readout label="Coste de diferencias finitas" value="1001 recorridos directos"/><Readout label="Coste adjunto" value="1 directo + 1 inverso"/></>}>
 <LineChart height={260} x={{label:'paso temporal',domain:[0,T]}} y={{label:'valor'}} series={[{name:'Estado directo',points:direct.length?direct:[[0,0]],color:'var(--viz-1)'},{name:'Adjunto',points:adj.length?adj:[[T,0]],color:'var(--viz-5)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Modelo discreto xₜ₊₁=0.99xₜ+mₜ, x₀=0; cuatro observaciones sintéticas en t=250, 500, 750 y 1000. Los 1000 parámetros son los forzamientos mₜ. El contador de costes es un recuento de recorridos, no un tiempo medido.</p>
 </Widget>;
}
