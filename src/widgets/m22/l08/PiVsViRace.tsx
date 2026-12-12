import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num,rng,useNarrow} from '@/widgets/kit';

type Model={p:number[][][];r:number[][]};
type PlotPoint={ms:number;error:number};
type Result={name:string;points:PlotPoint[];backups:number;solves:number;residual:number;steps:number;finished:boolean};
const A=3, MAX=2500, FLOOR=1e-12;
const LABELS=['VI','PI','MPI'],COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
function makeModel(states:number,seed:number):Model{
 const random=rng(seed),p:number[][][]=[],r:number[][]=[];
 for(let s=0;s<states;s++){p[s]=[];r[s]=[];for(let a=0;a<A;a++){
  const raw=Array.from({length:states},()=>.1+random.uniform()),sum=raw.reduce((x,y)=>x+y,0);
  p[s][a]=raw.map(v=>v/sum);r[s][a]=2*random.uniform()-.5;
 }}
 return {p,r};
}
function optimalBackup(model:Model,v:number[],gamma:number):{v:number[];policy:number[]}{
 const values:number[]=[],policy:number[]=[];
 for(let s=0;s<v.length;s++){
  let best=-Infinity,action=0;
  for(let a=0;a<A;a++){
   let sum=model.r[s][a];for(let j=0;j<v.length;j++)sum+=gamma*model.p[s][a][j]*v[j];
   if(sum>best){best=sum;action=a;}
  }
  values.push(best);policy.push(action);
 }
 return {v:values,policy};
}
function policyBackup(model:Model,v:number[],policy:number[],gamma:number):number[]{
 return v.map((_,s)=>model.r[s][policy[s]]+gamma*model.p[s][policy[s]].reduce((sum,p,j)=>sum+p*v[j],0));
}
function solvePolicy(model:Model,policy:number[],gamma:number):number[]{
 const n=policy.length,m=Array.from({length:n},(_,s)=>[...Array.from({length:n},(_,j)=>(j===s?1:0)-gamma*model.p[s][policy[s]][j]),model.r[s][policy[s]]]);
 for(let k=0;k<n;k++){
  let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(m[i][k])>Math.abs(m[pivot][k]))pivot=i;
  if(pivot!==k)[m[k],m[pivot]]=[m[pivot],m[k]];
  const d=m[k][k];if(Math.abs(d)<1e-14)throw new Error('Sistema numéricamente singular');
  for(let j=k;j<=n;j++)m[k][j]/=d;
  for(let i=0;i<n;i++)if(i!==k){const factor=m[i][k];for(let j=k;j<=n;j++)m[i][j]-=factor*m[k][j];}
 }
 return m.map(row=>row[n]);
}
function difference(a:number[],b:number[]):number{return Math.max(...a.map((x,i)=>Math.abs(x-b[i])));}
function reference(model:Model,gamma:number):{v:number[];errorBound:number}{
 let v=Array(model.r.length).fill(0) as number[];
 for(let i=0;i<MAX;i++){
  const next=optimalBackup(model,v,gamma).v, bound=difference(next,v)/(1-gamma);
  if(bound<=1e-10)return {v,errorBound:bound};
  v=next;
 }
 throw new Error('No se alcanzó la precisión de referencia');
}
function run(model:Model,gamma:number,k:number,kind:number,ref:number[],tol:number):Result{
 const n=ref.length;let v=Array(n).fill(0) as number[],policy=Array(n).fill(0) as number[],ms=0,backups=0,solves=0,residual=Infinity;
 const points:PlotPoint[]=[];
 for(let step=0;step<MAX;step++){
  const start=performance.now();
  if(kind===1){v=solvePolicy(model,policy,gamma);solves++;}
  if(kind===2){for(let i=0;i<k;i++){v=policyBackup(model,v,policy,gamma);backups+=n;}}
  const out=optimalBackup(model,v,gamma);backups+=n*A;residual=difference(out.v,v);
  ms+=performance.now()-start;
  points.push({ms,error:difference(v,ref)});
  if(residual/(1-gamma)<=tol)return {name:LABELS[kind],points,backups,solves,residual,steps:step+1,finished:true};
  if(kind===0)v=out.v;else policy=out.policy;
 }
 return {name:LABELS[kind],points,backups,solves,residual,steps:MAX,finished:false};
}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [states,setStates]=useState(6),[gamma,setGamma]=useState(.9),[k,setK]=useState(3),[seed,setSeed]=useState(22801);
 const narrow=useNarrow(),model=useMemo(()=>makeModel(states,seed),[states,seed]);
 const data=useMemo(()=>{const ref=reference(model,gamma);return {ref,results:LABELS.map((_,i)=>run(model,gamma,k,i,ref.v,1e-5))};},[model,gamma,k]);
 const xmax=Math.max(.001,...data.results.flatMap(r=>r.points.map(p=>p.ms)))*1.05;
 const top=Math.max(0,...data.results.flatMap(r=>r.points.map(p=>Math.log10(Math.max(FLOOR,p.error))))),hi=Math.max(-11,Math.ceil(top));
 const sx=(t:number)=>58+465*t/xmax,sy=(error:number)=>224-170*(Math.log10(Math.max(FLOOR,error))+12)/(hi+12);
 return <Widget layout="bottom" hint={en ? "Change size, discount and partial sweeps to compare cost and error." : "Cambia el tamaño, el descuento y los barridos parciales para comparar el coste y el error."} onReset={()=>{setStates(6);setGamma(.9);setK(3);setSeed(22801);}}
  controls={<><Slider label={en ? "States" : "Estados"} value={states} min={2} max={12} step={1} onChange={setStates}/><Slider label={en ? "Discount γ" : "Descuento γ"} value={gamma} min={0} max={.95} step={.05} onChange={setGamma} format={v=>num(v,2)}/><Slider label={en ? "Evaluation sweeps per MPI improvement" : "Barridos de evaluación por mejora en MPI"} value={k} min={1} max={10} step={1} onChange={setK}/><button type="button" onClick={()=>setSeed(v=>v+1)}>{en?'New MDP':'Nuevo MDP'}</button></>}
  readouts={<>{data.results.map((r,i)=><div key={r.name}>{LABELS[i]}<br/><strong>{num(r.points[r.points.length-1].ms,3)} ms</strong><br/><span>{r.backups} {en?'backups':'respaldos'}; {r.solves} {en?'systems':'sistemas'}</span></div>)}</>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? 'Distance to the numerical reference, logarithmic vertical scale' : 'Distancia a la referencia numérica, escala vertical logarítmica'}</div>
  <svg viewBox="0 0 555 275" role="img" aria-label={en ? "Error versus measured time for value iteration, policy iteration and modified policy iteration" : "Error frente a tiempo medido de value iteration, policy iteration y modified policy iteration"} style={{display:'block',width:'100%',height:'auto'}}>
   {[-12,Math.round((-12+hi)/2),hi].map((e,i)=><g key={i}><line x1="58" x2="523" y1={sy(10**e)} y2={sy(10**e)} stroke="var(--viz-grid)"/><text x="50" y={sy(10**e)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?18:12}>1e{e}</text></g>)}
   {data.results.map((r,i)=><g key={r.name}><polyline points={r.points.map(p=>`${sx(p.ms)},${sy(p.error)}`).join(' ')} fill="none" stroke={COLORS[i]} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/><circle cx={sx(r.points[r.points.length-1].ms)} cy={sy(r.points[r.points.length-1].error)} r="4" fill={COLORS[i]}/></g>)}
   <text x="58" y="250" fontSize={narrow?20:12} fill="var(--ink-2)">0</text><text x="523" y="250" textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{num(xmax,2)} ms</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{LABELS.map((label,i)=><span key={label}><svg width="22" height="8" aria-hidden="true" style={{marginRight:6}}><line x1="0" x2="22" y1="4" y2="4" stroke={COLORS[i]} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/></svg>{label}</span>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>{data.results.map(r=>`${r.name}: ${r.steps} iterations${r.finished?'':' (limit exhausted)'}, residual ${r.residual.toExponential(2)}`).join(' · ')}.</> : <>{data.results.map(r=>`${r.name}: ${r.steps} iteraciones${r.finished?'':' (límite agotado)'}, residual ${r.residual.toExponential(2)}`).join(' · ')}.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Dense MDP with {states} states and 3 actions, seed {seed}; each transition row normalizes uniform draws shifted by 0.1 and rewards are uniform on [−0.5, 1.5). Each method starts with zero value; PI and MPI start with the first action. PI solves its policy by Gaussian elimination; MPI applies {k} evaluation sweeps before each improvement. Ties favor lower indices.</> : <>MDP denso de {states} estados y 3 acciones, semilla {seed}; cada fila de transición se obtiene normalizando muestras uniformes desplazadas por 0,1 y las recompensas son uniformes en [−0,5; 1,5). Cada método parte de valor cero; PI y MPI comienzan con la primera acción. PI resuelve su política por eliminación gaussiana; MPI aplica {k} barridos de evaluación antes de cada mejora. Empates por índice menor.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The reference uses VI with residual-based error bound {data.ref.errorBound.toExponential(2)}. Distances are relative to that numerical reference, not exact V*; values below 10⁻¹² are drawn at that floor. Each method stops when δ/(1−γ)≤10⁻⁵, where δ is the displayed table residual. One backup counts a state–action pair; solving a system is counted separately and is not equivalent to a backup. Times are measured in this browser excluding reference computation and drawing; they vary by machine and load and do not establish a universal winner.</> : <>La referencia se obtiene mediante VI con cota de error por residual {data.ref.errorBound.toExponential(2)}. Las distancias se calculan respecto de esa referencia numérica, no de V* exacto; valores inferiores a 10⁻¹² se dibujan en ese suelo. Cada método se detiene cuando δ/(1−γ)≤10⁻⁵, con δ el residual de la tabla mostrada. Un respaldo cuenta un par estado y acción; resolver un sistema se cuenta aparte y no equivale a un respaldo. Los tiempos se miden en este navegador, excluyen la referencia y el dibujo, y varían con el equipo y la carga; no demuestran un ganador universal.</>}</p>
 </Widget>;
}
export default function PiVsViRace({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the method comparison.':'Preparando la comparación de métodos.'}</p>}
