import {useEffect,useMemo,useState} from 'react';
import {Widget,num,pct,useNarrow} from '@/widgets/kit';

const STAY=[.75,.80,.70], ADVANCE=[.20,.15,.10], REWARDS=[[.15,.50],[.35,.80],[.25,.40]];
type Flow={states:number[];stay:number[];forward:number[];reward:number;residual:number};
function solve3(matrix:number[][],rhs:number[]){
 const a=matrix.map((row,i)=>[...row,rhs[i]]);
 for(let k=0;k<3;k++){
  let pivot=k;for(let i=k+1;i<3;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
  if(Math.abs(a[pivot][k])<1e-12)throw new Error('Sistema singular');
  [a[k],a[pivot]]=[a[pivot],a[k]];
  const d=a[k][k];for(let j=k;j<4;j++)a[k][j]/=d;
  for(let i=0;i<3;i++)if(i!==k){const f=a[i][k];for(let j=k;j<4;j++)a[i][j]-=f*a[k][j];}
 }
 return a.map(row=>row[3]);
}
function calculate(probabilities:number[],gamma:number):Flow{
 const p=probabilities.map((q,i)=>(1-q)*STAY[i]+q*ADVANCE[i]);
 const P=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>j===i?p[i]:j===(i+1)%3?1-p[i]:0));
 const A=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>(i===j?1:0)-gamma*P[j][i]));
 const states=solve3(A,[1-gamma,0,0]),stay=states.map((x,i)=>x*p[i]),forward=states.map((x,i)=>x*(1-p[i]));
 const reward=states.reduce((sum,x,i)=>sum+x*((1-probabilities[i])*REWARDS[i][0]+probabilities[i]*REWARDS[i][1]),0);
 const residual=Math.max(...states.map((v,i)=>Math.abs(v-(i===0?1-gamma:0)-gamma*(stay[i]+forward[(i+2)%3]))));
 return {states,stay,forward,reward,residual};
}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [prob,setProb]=useState([.5,.5,.5]),[gamma,setGamma]=useState(.8),narrow=useNarrow();
 const result=useMemo(()=>calculate(prob,gamma),[prob,gamma]);
 const stroke=(value:number)=>1+14*value;
 const paths=['M 157 75 L 363 75','M 375 98 L 277 228','M 242 228 L 145 98'];
 const loops=['M 110 56 C 75 1, 165 1, 150 52','M 370 53 C 355 1, 445 1, 410 56','M 240 270 C 180 326, 340 326, 280 270'];
 const nodes=[[130,75],[390,75],[260,250]],labelPositions=[[260,59],[350,175],[170,175]],loopLabels=[[60,30],[460,30],[260,336]];
 const reset=()=>{setProb([.5,.5,.5]);setGamma(.8);};
 return <Widget layout="bottom" hint={en ? "Change policy and discount to follow discounted probability flow." : "Cambia la política y el descuento para seguir el flujo descontado de probabilidad."} onReset={reset} readouts={<><div>{en?"Normalized mass":"Masa normalizada"}<br/><strong>{num(result.states.reduce((a,b)=>a+b,0),4)}</strong></div><div>{en?"Discounted return":"Retorno descontado"}<br/><strong>{num(result.reward/(1-gamma),4)}</strong></div><div>{en?"Flow residual":"Residuo de flujo"}<br/><strong>{result.residual.toExponential(1)}</strong></div></>}>
  {prob.map((q,i)=><div key={i}><label htmlFor={`flow-p-${i}`}>{en?'State':'Estado'} {i}: {en?'probability of advance action':'probabilidad de acción avanzar'} {pct(q,0)}</label><input id={`flow-p-${i}`} type="range" min="0" max="1" step="0.05" value={q} onChange={e=>setProb(old=>old.map((v,j)=>j===i?Number(e.target.value):v))} style={{width:'100%'}}/></div>)}
  <label htmlFor="flow-gamma">{en?'Discount γ':'Descuento γ'}: {num(gamma,2)}</label><input id="flow-gamma" type="range" min="0" max="0.98" step="0.02" value={gamma} onChange={e=>setGamma(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 520 340" role="img" aria-label={en ? "Flow between three states with normalized discounted occupancy" : "Flujo entre los tres estados, con ocupación descontada normalizada"} style={{display:'block',width:'100%',height:'auto'}}>
   <defs><marker id="occupancy-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-2)"/></marker></defs>
   {paths.map((d,i)=><g key={i}><path d={d} fill="none" stroke="var(--ink-2)" strokeWidth={stroke(result.forward[i])} markerEnd="url(#occupancy-arrow)"/><path d={loops[i]} fill="none" stroke="var(--ink-2)" strokeWidth={stroke(result.stay[i])} markerEnd="url(#occupancy-arrow)"/><text x={labelPositions[i][0]} y={labelPositions[i][1]} textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:13}>{num(result.forward[i],3)}</text><text x={loopLabels[i][0]} y={loopLabels[i][1]} textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:13}>{num(result.stay[i],3)}</text></g>)}
   {nodes.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="27" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="3"/><text x={x} y={y-2} textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:14}>{`s${i}`}</text><text x={x} y={y+16} textAnchor="middle" fill="var(--ink)" fontSize={narrow?18:12}>{num(result.states[i],2)}</text></g>)}
  </svg>
  <div style={{overflowX:'auto'}}><table><thead><tr><th>{en?"State":"Estado"}</th><th>{en?"Occupancy ρ(s)":"Ocupación ρ(s)"}</th><th>{en?"ρ(s, stay)":"ρ(s, quedarse)"}</th><th>{en?"ρ(s, advance)":"ρ(s, avanzar)"}</th></tr></thead><tbody>{result.states.map((v,i)=><tr key={i}><th>{i}</th><td>{num(v,4)}</td><td>{num(v*(1-prob[i]),4)}</td><td>{num(v*prob[i],4)}</td></tr>)}</tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Arrow thickness and numbers show ρ(s)P<sub>π</sub>(s′|s), not only state occupancy. Initial inflow is concentrated at state 0. Each state stays or advances to the next cyclically; the action changes those probabilities.</> : <>El grosor y los números de las flechas muestran ρ(s)P<sub>π</sub>(s′|s), no solo la ocupación del estado. La entrada inicial se concentra en el estado 0. Cada estado permanece o avanza al siguiente en ciclo; la acción modifica esas probabilidades.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Explicit model: with stay, probabilities of remaining in states 0, 1 and 2 are 0.75, 0.80 and 0.70. With advance they are 0.20, 0.15 and 0.10. Rewards (stay, advance) are (0.15, 0.50), (0.35, 0.80) and (0.25, 0.40). ρ=(1−γ)ΣγᵗPr(Sₜ=s,Aₜ=a) has mass one; unnormalized return is Σρr/(1−γ). Balance includes initial inflow and γ times incoming flow.':"Modelo explícito: con la acción quedarse, las probabilidades de permanecer en los estados 0, 1 y 2 son 0,75; 0,80 y 0,70. Con avanzar son 0,20; 0,15 y 0,10. Las recompensas (quedarse, avanzar) son (0,15; 0,50), (0,35; 0,80) y (0,25; 0,40). ρ=(1−γ)ΣγᵗPr(Sₜ=s,Aₜ=a) tiene masa uno; el retorno sin normalizar es Σρr/(1−γ). El balance incluye la entrada inicial y γ veces el flujo entrante."}</p>
 </Widget>;
}
export default function OccupancyFlow({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing occupancy flow.':'Preparando el flujo de ocupación.'}</p>;}
