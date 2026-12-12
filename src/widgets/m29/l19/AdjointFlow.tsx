import {Widget,Readout,Player,useStepper,LineChart} from '@/widgets/kit';
const T=1000,a=.99, observed=new Set([250,500,750,1000]);
const forcing=Array.from({length:T},(_,j)=>.01*Math.sin(2*Math.PI*j/200));
const truth=Array.from({length:T},(_,j)=>.012*Math.sin(2*Math.PI*j/200)+.002);
function solve(m:number[]){const x=[0];for(let j=0;j<T;j++)x.push(a*x[j]+m[j]);return x;}
const x=solve(forcing),d=solve(truth),lambda=Array(T+1).fill(0);
for(let t=T;t>=0;t--)lambda[t]=(observed.has(t)?x[t]-d[t]:0)+(t<T?a*lambda[t+1]:0);
/** Un adjunto discreto de un sistema con mil parámetros de forzamiento. */
export default function AdjointFlow({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const stepper=useStepper(41,{interval:200,startAtEnd:true}),step=stepper.step;
 const forward=step<=20,t=forward?step*50:(40-step)*50;
 const direct=Array.from({length:101},(_,i)=>i*10).filter(i=>!forward||i<=t).map(i=>[i,x[i]] as [number,number]);
 const adj=forward?[]:Array.from({length:101},(_,i)=>i*10).filter(i=>i>=t).map(i=>[i,lambda[i]] as [number,number]);
 const accumulated=forward?0:Math.sqrt(lambda.slice(t+1).reduce((s,v)=>s+v*v,0));
 return <Widget layout="bottom" hint={en?'Replay the forward trajectory followed by the adjoint. Adjoint jumps occur when moving backward past a measurement.':'Reproduce la trayectoria directa y después la adjunta. Los saltos del adjunto ocurren al retroceder por una medición.'} onReset={stepper.reset} controls={<Player stepper={stepper} label={()=>forward?(en?'Forward: t = ':'Directo: t = ')+t:(en?'Adjoint: t = ':'Adjunto: t = ')+t}/>} readouts={<><Readout label={en?'Phase':'Fase'} value={forward?(en?'forward':'directa'):(en?'adjoint':'adjunta')}/><Readout label={en?'Accumulated gradient norm':'Norma del gradiente ya acumulado'} value={accumulated.toFixed(3)}/><Readout label={en?'Finite-difference cost':'Coste de diferencias finitas'} value={en?'1001 forward passes':'1001 recorridos directos'}/><Readout label={en?'Adjoint cost':'Coste adjunto'} value={en?'1 forward + 1 backward':'1 directo + 1 inverso'}/></>}>
 <LineChart height={260} x={{label:en?'time step':'paso temporal',domain:[0,T]}} y={{label:en?'value':'valor'}} series={[{name:en?'Forward state':'Estado directo',points:direct.length?direct:[[0,0]],color:'var(--viz-1)'},{name:en?'Adjoint':'Adjunto',points:adj.length?adj:[[T,0]],color:'var(--viz-5)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Discrete model xₜ₊₁=0.99xₜ+mₜ, x₀=0; four synthetic observations at t=250, 500, 750 and 1000. The 1000 parameters are the forcings mₜ. The cost counter counts passes, not measured time.':'Modelo discreto xₜ₊₁=0.99xₜ+mₜ, x₀=0; cuatro observaciones sintéticas en t=250, 500, 750 y 1000. Los 1000 parámetros son los forzamientos mₜ. El contador de costes es un recuento de recorridos, no un tiempo medido.'}</p>
 </Widget>;
}
