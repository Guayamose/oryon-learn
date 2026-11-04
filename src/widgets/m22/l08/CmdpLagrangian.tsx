import {useEffect,useMemo,useState} from 'react';
import {Widget,num,pct,useNarrow} from '@/widgets/kit';
import {allCandidates,frontier,GAMMA,optimum,SLIP,type Candidate} from './cmdp-model';

const ARROWS=['↑','→','↓','←'];
const name=(p:Candidate)=>`(${ARROWS[p.actions[0]]}, ${ARROWS[p.actions[1]]})`;
function Ready(){
 const [budget,setBudget]=useState(.4),[lambda,setLambda]=useState(.2),narrow=useNarrow();
 const candidates=useMemo(allCandidates,[]),hull=useMemo(()=>frontier(candidates),[candidates]);
 const opt=useMemo(()=>optimum(candidates,budget),[candidates,budget]);
 const bestScore=Math.max(...candidates.map(p=>p.reward-lambda*p.cost));
 const ties=candidates.filter(p=>Math.abs(p.reward-lambda*p.cost-bestScore)<1e-8);
 const maxCost=Math.max(...candidates.map(p=>p.cost)),minX=-.2,maxX=Math.max(1.1,maxCost),minY=Math.min(-.3,...candidates.map(p=>p.reward)),maxY=Math.max(1,...candidates.map(p=>p.reward));
 const x=(v:number)=>58+400*(v-minX)/(maxX-minX),y=(v:number)=>230-180*(v-minY)/(maxY-minY);
 const maxLambda=Math.max(4,Math.ceil(lambda),Math.ceil((opt?.mix?Math.max(0,opt.lambda):0)+1));
 const fraction=(s:number,a:number)=>{if(!opt||opt.occupancy[s]<=1e-12)return null;return ((1-opt.weight)*opt.first.occupancy[s]*(opt.first.actions[s]===a?1:0)+opt.weight*opt.second.occupancy[s]*(opt.second.actions[s]===a?1:0))/opt.occupancy[s];};
 return <Widget layout="bottom" hint="Mueve el presupuesto o el multiplicador y compara la frontera con la política dual." onReset={()=>{setBudget(.4);setLambda(.2);}} readouts={<><div>Restricción<br/><strong>{opt?'Factible':'No factible'}</strong></div><div>Retorno óptimo factible<br/><strong>{opt?num(opt.reward,4):'No existe'}</strong></div><div>Coste de la solución<br/><strong>{opt?num(opt.cost,4):'No existe'}</strong></div><div>Cota dual g(λ)<br/><strong>{num(bestScore+lambda*budget,4)}</strong></div></>}>
  <label htmlFor="cmdp-budget">Límite de coste descontado: {num(budget,2)}</label><input id="cmdp-budget" type="range" min="-0.2" max={maxX} step="0.01" value={budget} onChange={e=>setBudget(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="cmdp-lambda">Multiplicador λ: {num(lambda,4)}</label><input id="cmdp-lambda" type="range" min="0" max={maxLambda} step="0.01" value={lambda} onChange={e=>setLambda(Number(e.target.value))} style={{width:'100%'}}/>
  {opt?.mix&&<button type="button" onClick={()=>setLambda(opt.lambda)}>Usar la pendiente dual de esta mezcla</button>}
  <div role="img" aria-label="Grid de dos por dos con estado inicial, zona de coste, meta segura y meta arriesgada" style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',maxWidth:320,gap:'.3rem',margin:'1rem auto',textAlign:'center'}}>
   <div style={{padding:'.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)'}}>Estado 0<br/>inicio</div><div style={{padding:'.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:'color-mix(in srgb,var(--viz-2) 20%,var(--surface))'}}>Estado 1<br/>zona de coste</div>
   <div style={{padding:'.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:'color-mix(in srgb,var(--viz-3) 20%,var(--surface))'}}>Meta segura<br/>terminal</div><div style={{padding:'.6rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:'color-mix(in srgb,var(--viz-2) 25%,var(--surface))'}}>Meta arriesgada<br/>terminal</div>
  </div>
  <svg viewBox="0 0 500 285" role="img" aria-label="Retorno frente a coste de las políticas deterministas, frontera y presupuesto" style={{display:'block',width:'100%',height:'auto'}}>
   <line x1="58" x2="458" y1="230" y2="230" stroke="var(--ink-2)"/><line x1="58" x2="58" y1="50" y2="230" stroke="var(--ink-2)"/>
   <polyline points={hull.map(p=>`${x(p.cost)},${y(p.reward)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="4"/>
   {candidates.map((p,i)=><circle key={i} cx={x(p.cost)} cy={y(p.reward)} r="4" fill="var(--ink-2)"><title>{`Política ${name(p)}: coste ${num(p.cost,4)}, retorno ${num(p.reward,4)}`}</title></circle>)}
   {ties.map((p,i)=><circle key={i} cx={x(p.cost)} cy={y(p.reward)} r="7" fill="var(--surface)" stroke="var(--viz-2)" strokeWidth="3"/>)}
   {opt&&<rect x={x(opt.cost)-6} y={y(opt.reward)-6} width="12" height="12" fill="var(--viz-3)"/>}
   <line x1={x(budget)} x2={x(budget)} y1="50" y2="230" stroke="var(--ink)" strokeDasharray="4 4"/>
   <text x="58" y="247" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(minX,1)}</text><text x="458" y="247" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(maxX,1)}</text><text x="258" y="275" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>Coste descontado</text><text x="60" y="38" fill="var(--ink-2)" fontSize={narrow?20:13}>retorno descontado</text><text x="52" y="55" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?18:12}>{num(maxY,1)}</text><text x="52" y="230" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?18:12}>{num(minY,1)}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}><span style={{color:'var(--viz-1)'}}>●</span> frontera superior factible; <span style={{color:'var(--viz-2)'}}>○</span> políticas que maximizan retorno − λ·coste; <span style={{color:'var(--viz-3)'}}>■</span> óptimo con el presupuesto; línea vertical: límite. Hay {ties.length} {ties.length===1?'política maximizadora':'políticas maximizadoras'} con este λ. La función dual g(λ)=máx<sub>π</sub>(J<sub>r</sub>−λJ<sub>c</sub>)+λ·límite es una cota superior del retorno de cualquier política factible.</p>
  {opt?<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{opt.mix?`La solución mezcla al inicio ${name(opt.first)} con probabilidad ${pct(1-opt.weight,1)} y ${name(opt.second)} con ${pct(opt.weight,1)}. Su pendiente dual es ${num(opt.lambda,4)}.`:`Basta la política determinista ${name(opt.first)} para este límite; la mezcla no es necesaria.`} {ties.length>1?'Hay un empate dual: escoger un solo extremo puede incumplir la restricción o perder retorno.':''}</p>:<p>El límite está por debajo del coste mínimo posible: no hay política factible.</p>}
  {opt&&(narrow?<div style={{display:'grid',gap:8}}>{[0,1].map(s=><div key={s} style={{border:'1px solid var(--line)',borderRadius:8,padding:'0.6rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>Estado {s}</strong><div>Ocupación d(s): {num(opt.occupancy[s],4)}</div><div>{ARROWS.map((arrow,a)=><span key={arrow} style={{display:'inline-block',marginRight:12}}>{arrow} {fraction(s,a)===null?'Sin visitas':pct(fraction(s,a)!,1)}</span>)}</div></div>)}</div>:<div style={{overflowX:'auto'}}><table><thead><tr><th>Estado</th><th>Ocupación d(s)</th>{ARROWS.map((a,i)=><th key={i}>{a}</th>)}</tr></thead><tbody>{[0,1].map(s=><tr key={s}><th>{s}</th><td>{num(opt.occupancy[s],4)}</td>{ARROWS.map((_,a)=><td key={a}>{fraction(s,a)===null?'Sin visitas':pct(fraction(s,a)!,1)}</td>)}</tr>)}</tbody></table></div>)}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Grid 2×2: arriba están los estados 0 y 1; abajo, meta segura y meta arriesgada, ambas absorbentes. Parte del estado 0. Al entrar en la meta segura se reciben 0,6; en la arriesgada, 1; los otros pasos dan −0,02. Entrar o permanecer en el estado 1 cuesta 0,2 y entrar en la meta arriesgada cuesta 1. γ={num(GAMMA,1)}; la dirección intentada tiene probabilidad 1−ε y cada perpendicular ε/2 con ε={num(SLIP,1)}. Un choque conserva la posición. Se enumeran las 16 políticas deterministas para los dos estados no terminales y se mezclan sus ocupaciones. d(s) es no normalizada: ρ=(1−γ)d; la masa restante corresponde a los terminales absorbentes. Cuando existe solución, la política mostrada es estacionaria y tiene el mismo flujo. Un presupuesto negativo muestra un problema infactible.</p>
 </Widget>;
}
export default function CmdpLagrangian(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando la frontera restringida.</p>;}
