import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
const weights=[2,1,0.5,0.15];
const examples=[[0,0],[0,1],[1,0],[1,1]];
const sigmoid=(z:number)=>1/(1+Math.exp(-z));
function predictions(keep:boolean[]){return examples.map(([a,b])=>sigmoid(-1+weights.reduce((sum,w,i)=>sum+(keep[i]?w*(i%2?b:a):0),0)));}
const full=predictions([true,true,true,true]);
function kl(p:number,q:number){return p*Math.log(p/q)+(1-p)*Math.log((1-p)/(1-q));}
function score(keep:boolean[]){const q=predictions(keep);return full.reduce((sum,p,i)=>sum+kl(p,q[i]),0)/full.length;}
function prune(tau:number){const keep=[true,true,true,true];for(let i=3;i>=0;i--){const trial=[...keep];trial[i]=false;if(score(trial)<=tau)keep[i]=false;}return keep;}
/** Poda voraz de cuatro vías escalares; no es ACDC sobre un transformer. */
export default function PruneToy({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [threshold,setThreshold]=useState('0.01');const keep=prune(Number(threshold));const q=predictions(keep);
 return <Widget layout="bottom" hint={en ? "Change the KL threshold and observe each retained path." : "Cambia el umbral de KL y observa cada vía conservada."} onReset={()=>setThreshold('0.01')}
  controls={<Segmented label={en ? "Mean KL threshold" : "Umbral KL media"} value={threshold} onChange={setThreshold} options={['0','0.001','0.01','0.1'].map(x=>({value:x,label:x}))}/>}
  readouts={<><Readout label={en ? "Retained paths" : "Vías conservadas"} value={`${keep.filter(Boolean).length} / 4`}/><Readout label={en ? "Mean KL from full model" : "KL media respecto al completo"} value={num(score(keep),4)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.8rem'}}>
   <div>{en ? "Toy logistic model with four paths: each path is considered for removal in reverse order, retaining the pruning if KL from the full model stays below the threshold." : "Modelo logístico de juguete con cuatro vías: se intenta quitar cada vía en orden inverso y se conserva la poda si la KL respecto al modelo completo no supera el umbral."}</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'0.5rem'}}>{weights.map((w,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:'4px',padding:'0.6rem'}}>{en ? 'Path' : 'Vía'} {i+1} · {en ? 'weight' : 'peso'} {w}<br/><strong>{keep[i]?(en?'retained':'conservada'):(en?'pruned':'podada')}</strong></div>)}</div>
   <div>{en ? 'Probability at (a,b)=(1,1): full' : 'Probabilidad en (a,b)=(1,1): completa'} {num(full[3],3)}; {en ? 'pruned' : 'podada'} {num(q[3],3)}.</div>
  </div>
 </Widget>;
}
