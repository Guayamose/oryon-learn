import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, rng, num, r2 } from '@/widgets/kit';

function run(alpha:number,epsilon:number,steps:number){
 const random=rng(721),q=[[0,0],[0,0]],visits=[0,0],path:number[]=[],rewards=[[4,0],[0,3]];let mis=0;
 for(let t=0;t<steps;t++){
  const choice=(i:number)=>random.uniform()<epsilon?random.int(0,1):q[i][0]===q[i][1]?random.int(0,1):Number(q[i][1]>q[i][0]);
  const a=choice(0),b=choice(1),r=rewards[a][b];visits[b]++;mis+=Number(a!==b);
  q[0][a]+=alpha*(r-q[0][a]);q[1][b]+=alpha*(r-q[1][b]);path.push(q[0][0]);
 }
 return {q,visits,mis,path};
}
export default function Nonstationarity({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const [alpha,setAlpha]=useState(.1),[epsilon,setEpsilon]=useState(.2),[steps,setSteps]=useState(300),result=useMemo(()=>run(alpha,epsilon,steps),[alpha,epsilon,steps]);
 const path=result.path.map((v,i)=>`${i?'L':'M'}${r2(30+i/Math.max(1,steps-1)*540)},${r2(220-v*45)}`).join(' ');
 return <Widget hint={en ? "Two Q tables pursue rewards in repeated coordination; the same seed is used when changing parameters." : "Dos tablas Q persiguen recompensas de una coordinación repetida; usa la misma semilla al cambiar parámetros."} onReset={()=>{setAlpha(.1);setEpsilon(.2);setSteps(300)}} controls={<><Slider label={en ? "Learning rate" : "Tasa de aprendizaje"} value={alpha} min={.01} max={.9} step={.01} onChange={setAlpha} /><Slider label={en ? "Exploration ε" : "Exploración ε"} value={epsilon} min={0} max={1} step={.05} onChange={setEpsilon} /><Slider label={en ? "Rounds" : "Rondas"} value={steps} min={10} max={1000} step={10} onChange={setSteps} /></>} readouts={<><Readout label={en ? 'Agent 1 Q' : 'Q agente 1'} value={result.q[0].map(x=>num(x,2)).join(' / ')} /><Readout label={en ? 'Agent 2 Q' : 'Q agente 2'} value={result.q[1].map(x=>num(x,2)).join(' / ')} /><Readout label={en ? "Coordination failures" : "Descoordinaciones"} value={`${result.mis} / ${steps}`} /><Readout label={en ? "Opponent actions 0 / 1" : "Acciones 0 / 1 del rival"} value={result.visits.join(' / ')} /></>}>
 <svg viewBox="0 0 600 250" role="img" aria-label={en ? "Agent 1 Q-value over time for action 0" : "Evolución de Q del agente 1 para la acción 0"} style={{width:'100%',height:'auto'}}><line x1="30" y1="220" x2="570" y2="220" stroke="var(--line)"/><line x1="30" y1="40" x2="570" y2="40" stroke="var(--line)"/><path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><text x="35" y="35" fill="var(--ink)" fontSize="14">{en ? "Q for action 0" : "Q de la acción 0"}</text><text x="34" y="240" fill="var(--ink-2)" fontSize="12">0</text><text x="550" y="240" fill="var(--ink-2)" fontSize="12">{en ? "rounds" : "rondas"}</text></svg>
 <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Joint payoff is 4 if both choose 0, 3 if both choose 1, and 0 otherwise. Each agent updates only its observed action." : "Pago conjunto 4 si ambos eligen 0, 3 si ambos eligen 1 y 0 en caso contrario. Cada agente actualiza solo su acción observada."}</p>
 </Widget>;
}
