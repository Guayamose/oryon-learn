import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num,rng,useNarrow} from '@/widgets/kit';

const S=3,A=2,LIMIT=1000,LOG_FLOOR=1e-12;
const show=(value:number)=>value===0?'0':value<.001?value.toExponential(2):num(value,4);
type Mdp={p:number[][][];r:number[][]};
type Point={v:number[];residual:number;error:number;loss:number;bound:number;policy:number[]};
function makeMdp(seed:number):Mdp{
 const random=rng(seed),p:number[][][]=[],r:number[][]=[];
 for(let s=0;s<S;s++){
  p[s]=[];r[s]=[];
  for(let a=0;a<A;a++){
   const weights=Array.from({length:S},()=>.1+random.uniform()),sum=weights.reduce((x,y)=>x+y,0);
   p[s][a]=weights.map(w=>w/sum);r[s][a]=2*random.uniform()-.5;
  }
 }
 return {p,r};
}
function backup(mdp:Mdp,v:number[],gamma:number):{value:number[];policy:number[]}{
 const value:number[]=[],policy:number[]=[];
 for(let s=0;s<S;s++){
  const q=mdp.r[s].map((reward,a)=>reward+gamma*mdp.p[s][a].reduce((sum,p,j)=>sum+p*v[j],0));
  const chosen=q[0]>=q[1]?0:1;policy.push(chosen);value.push(q[chosen]);
 }
 return {value,policy};
}
function evaluate(mdp:Mdp,policy:number[],gamma:number):number[]{
 const m=Array.from({length:S},(_,s)=>[...Array.from({length:S},(_,j)=>(s===j?1:0)-gamma*mdp.p[s][policy[s]][j]),mdp.r[s][policy[s]]]);
 for(let j=0;j<S;j++){
  let pivot=j;for(let i=j+1;i<S;i++)if(Math.abs(m[i][j])>Math.abs(m[pivot][j]))pivot=i;
  if(pivot!==j)[m[j],m[pivot]]=[m[pivot],m[j]];
  const d=m[j][j];if(Math.abs(d)<1e-14)throw new Error('Sistema numéricamente singular');
  for(let k=j;k<=S;k++)m[j][k]/=d;
  for(let i=0;i<S;i++)if(i!==j){const scale=m[i][j];for(let k=j;k<=S;k++)m[i][k]-=scale*m[j][k];}
 }
 return m.map(row=>row[S]);
}
function optimal(mdp:Mdp,gamma:number):number[]{
 const all=Array.from({length:2**S},(_,bits)=>evaluate(mdp,Array.from({length:S},(_,s)=>(bits>>s)&1),gamma));
 return Array.from({length:S},(_,s)=>Math.max(...all.map(v=>v[s])));
}
function trajectory(mdp:Mdp,gamma:number,epsilon:number):{points:Point[];reached:boolean}{
 const optimum=optimal(mdp,gamma),points:Point[]=[];let v=Array(S).fill(0) as number[];
 for(let step=0;step<=LIMIT;step++){
  const next=backup(mdp,v,gamma),residual=Math.max(...v.map((x,s)=>Math.abs(x-next.value[s])));
  const piValue=evaluate(mdp,next.policy,gamma);
  const error=Math.max(...v.map((x,s)=>Math.abs(x-optimum[s])));
  const loss=Math.max(0,...piValue.map((x,s)=>optimum[s]-x));
  const bound=gamma===0?0:2*gamma*residual/(1-gamma)**2;
  points.push({v:[...v],residual,error,loss,bound,policy:next.policy});
  if(bound<=epsilon)return {points,reached:true};
  v=next.value;
 }
 return {points,reached:false};
}

function Ready(){
 const [gamma,setGamma]=useState(.9),[precision,setPrecision]=useState(2),[seed,setSeed]=useState(22701),[iteration,setIteration]=useState(0);
 const mdp=useMemo(()=>makeMdp(seed),[seed]),epsilon=10**(-precision);
 const result=useMemo(()=>trajectory(mdp,gamma,epsilon),[mdp,gamma,epsilon]);const last=result.points.length-1,n=Math.min(iteration,last),p=result.points[n],narrow=useNarrow();
 const lines=[{name:'Error de valor',color:'var(--viz-1)',dash:undefined,field:'error' as const},{name:'Pérdida de política',color:'var(--viz-2)',dash:'8 4',field:'loss' as const},{name:'Cota por residuo',color:'var(--viz-3)',dash:'2 3',field:'bound' as const}];
 const upper=Math.max(0,...result.points.flatMap(point=>lines.map(line=>Math.log10(Math.max(LOG_FLOOR,point[line.field])))));
 const lower=-12,top=Math.max(lower+1,Math.ceil(upper)),sx=(i:number)=>58+465*i/Math.max(1,last),sy=(v:number)=>222-170*(Math.log10(Math.max(LOG_FLOOR,v))-lower)/(top-lower);
 return <Widget layout="bottom" hint="Cambia γ y el error tolerado; examina el error real y la garantía en el MDP generado." onReset={()=>{setGamma(.9);setPrecision(2);setSeed(22701);setIteration(0);}}
  controls={<><Slider label="Descuento γ" value={gamma} min={0} max={.95} step={.05} onChange={v=>{setGamma(v);setIteration(0)}} format={v=>num(v,2)}/><Slider label="Objetivo ε = 10⁻ᵐ, exponente m" value={precision} min={1} max={4} step={1} onChange={v=>{setPrecision(v);setIteration(0)}}/><button type="button" onClick={()=>{setSeed(v=>v+1);setIteration(0);}}>Nuevo MDP</button>{last>0&&<Slider label="Iteración examinada" value={n} min={0} max={last} step={1} onChange={setIteration}/>}</>}
  readouts={<><div>Iteraciones para la cota<br/><strong>{result.reached?last:`Más de ${LIMIT}`}</strong></div><div>Residual en iteración {n}<br/><strong>{show(p.residual)}</strong></div><div>Pérdida real voraz<br/><strong>{show(p.loss)}</strong></div><div>Cota de pérdida<br/><strong>{show(p.bound)}</strong></div></>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Error, pérdida y cota, escala logarítmica vertical</div>
  <svg viewBox="0 0 555 265" role="img" aria-label="Error de valor, pérdida de la política y cota por residual durante las iteraciones" style={{display:'block',width:'100%',height:'auto'}}>
   {[lower,Math.round((lower+top)/2),top].map((e,i)=><g key={i}><line x1="58" x2="523" y1={sy(10**e)} y2={sy(10**e)} stroke="var(--viz-grid)"/><text x="50" y={sy(10**e)+4} textAnchor="end" fontSize={narrow?18:12} fill="var(--ink-2)">1e{e}</text></g>)}
   {lines.map(line=><polyline key={line.name} points={result.points.map((v,i)=>`${sx(i)},${sy(v[line.field])}`).join(' ')} fill="none" stroke={line.color} strokeWidth="3" strokeDasharray={line.dash}/>)}
   <line x1={sx(n)} x2={sx(n)} y1="52" y2="222" stroke="var(--ink-2)" strokeDasharray="4 4"/>
   <text x="58" y="250" fontSize={narrow?20:12} fill="var(--ink-2)">0</text><text x="523" y="250" textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{last} iteraciones</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{lines.map(line=><span key={line.name}><svg width="22" height="8" aria-hidden="true" style={{marginRight:6}}><line x1="0" x2="22" y1="4" y2="4" stroke={line.color} strokeWidth="3" strokeDasharray={line.dash}/></svg>{line.name}</span>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>Iteración {n}: error de valor {show(p.error)}, política voraz [{p.policy.map(a=>a+1).join(', ')}], pérdida {show(p.loss)}. La meta de pérdida es ε={epsilon}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>MDP generado con semilla {seed}: 3 estados, 2 acciones, recompensas uniformes en [−0,5; 1,5) y transiciones positivas normalizadas a partir de tres muestras uniformes desplazadas por 0,1. No hay estado terminal. Se parte de V₀=0 y cada barrido aplica el operador óptimo. V* se calcula enumerando las 8 políticas deterministas estacionarias y resolviendo sus sistemas; cada política voraz se evalúa por separado con su propio sistema. Los cálculos son en coma flotante.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Para δ=‖T*V−V‖∞ y 0≤γ&lt;1, ‖V−V*‖∞≤δ/(1−γ), y la pérdida suprema de una política voraz respecto de V es como máximo 2γδ/(1−γ)². El criterio se aplica al valor mostrado antes del siguiente barrido. En γ=0 la política voraz ya es óptima y la cota es cero, aunque V₀ pueda no ser V*. El gráfico sitúa ceros y valores menores de 10⁻¹² en ese suelo; las lecturas están redondeadas. La cota puede coincidir con la pérdida o ser holgada, según el caso.</p>
 </Widget>;
}
export default function StoppingCriterion(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando la comparación de criterios de parada.</p>}
