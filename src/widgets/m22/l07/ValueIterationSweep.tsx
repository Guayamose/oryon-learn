import {useEffect,useMemo,useState} from 'react';
import {Widget,num,useNarrow} from '@/widgets/kit';

const SIZE=4, S=16, WALLS=[5,9], GOAL=15, STEPS=80;
const DIRS:readonly [number,number][]=[[0,-1],[1,0],[0,1],[-1,0]], ARROWS=['↑','→','↓','←'];
type Frame={v:number[];policy:number[];residual:number;changes:number};
function backup(values:number[],gamma:number,slip:number){
 const q=values.map((_,s)=>DIRS.map((__,a)=>{
  if(WALLS.includes(s)||s===GOAL)return 0;
  return [[a,1-slip],[(a+1)%4,slip/2],[(a+3)%4,slip/2]].reduce((sum,[dir,p])=>{
   const [dx,dy]=DIRS[dir],x=s%SIZE+dx,y=Math.floor(s/SIZE)+dy;
   let next=x<0||x>=SIZE||y<0||y>=SIZE?s:y*SIZE+x;if(WALLS.includes(next))next=s;
   const reward=next===GOAL?1:-.04;
   return sum+p*(reward+gamma*values[next]);
  },0);
 }));
 const v=q.map(row=>Math.max(...row)),policy=q.map((row,s)=>WALLS.includes(s)||s===GOAL?-1:row.indexOf(Math.max(...row)));
 return {v,policy};
}
function iterate(gamma:number,slip:number){
 let v=Array(S).fill(0) as number[],previous:number[]|null=null;const frames:Frame[]=[];
 for(let k=0;k<=STEPS;k++){
  const next=backup(v,gamma,slip),residual=Math.max(...v.map((x,i)=>Math.abs(x-next.v[i])));
  const changes=previous?next.policy.reduce((count,a,i)=>count+(a!==previous![i]?1:0),0):0;
  frames.push({v:[...v],policy:next.policy,residual,changes});previous=next.policy;v=next.v;
 }
 return frames;
}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [gamma,setGamma]=useState(.9),[slip,setSlip]=useState(.2),[step,setStep]=useState(6),narrow=useNarrow();
 const frames=useMemo(()=>iterate(gamma,slip),[gamma,slip]),frame=frames[step],base=frames[0].residual;
 const floor=1e-12,top=Math.max(0,Math.ceil(Math.log10(Math.max(base,floor)))),bottom=-12;
 const x=(i:number)=>70+389*i/STEPS,y=(v:number)=>195-160*(Math.max(bottom,Math.log10(Math.max(floor,v)))-bottom)/(top-bottom);
 const path=(f:(i:number)=>number)=>Array.from({length:STEPS+1},(_,i)=>`${i?'L':'M'}${x(i).toFixed(2)},${y(f(i)).toFixed(2)}`).join(' ');
 const bound=(k:number)=>k===0?base:gamma===0?0:base*gamma**k;
 const max=Math.max(.1,...frame.v.map(Math.abs));
 return <Widget layout="bottom" hint={en ? "Advance the sweeps and compare residual, greedy policy and contraction bound." : "Avanza los barridos y compara residuo, política voraz y cota de contracción."} onReset={()=>{setGamma(.9);setSlip(.2);setStep(0);}} readouts={<><div>{en?"Sweep":"Barrido"}<br/><strong>{step}</strong></div><div>{en?"Bellman residual":"Residuo de Bellman"}<br/><strong>{frame.residual.toExponential(2)}</strong></div><div>{en?"Policy changes":"Cambios de política"}<br/><strong>{step?frame.changes:(en?'No previous comparison':'Sin comparación previa')}</strong></div></>}>
  <label htmlFor="vi-gamma">{en?"Discount γ":"Descuento γ"}: {num(gamma,2)}</label><input id="vi-gamma" type="range" min="0" max="0.99" step="0.01" value={gamma} onChange={e=>setGamma(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="vi-slip">{en?"Perpendicular slip":"Resbalamiento perpendicular"}: {num(slip,2)}</label><input id="vi-slip" type="range" min="0" max="0.4" step="0.05" value={slip} onChange={e=>setSlip(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="vi-step">{en?"Sweeps completed":"Barridos completados"}: {step}</label><input id="vi-step" type="range" min="0" max={STEPS} value={step} onChange={e=>setStep(Number(e.target.value))} style={{width:'100%'}}/>
  <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap'}}><button type="button" disabled={step===0} onClick={()=>setStep(s=>s-1)}>{en?"Previous":"Anterior"}</button><button type="button" disabled={step===STEPS} onClick={()=>setStep(s=>s+1)}>{en?"Next sweep":"Siguiente barrido"}</button></div>
  <div role="group" aria-label={en ? "Board values and greedy policy" : "Valores y política voraz del tablero"} style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:'.3rem',maxWidth:430,margin:'1rem auto'}}>{frame.v.map((v,s)=>{const wall=WALLS.includes(s),goal=s===GOAL,strength=Math.round(10+35*Math.abs(v)/max);return <div key={s} aria-label={`${en?'Row':'Fila'} ${Math.floor(s/SIZE)+1}, ${en?'column':'columna'} ${s%SIZE+1}: ${wall?(en?'wall':'muro'):goal?(en?'terminal goal':'meta terminal'):`${en?'value':'valor'} ${num(v,3)}, ${en?'action':'acción'} ${ARROWS[frame.policy[s]]}`}`} style={{minHeight:60,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',color:wall?'var(--surface)':'var(--ink)',background:wall?'var(--ink-2)':goal?'color-mix(in srgb, var(--viz-3) 25%, var(--surface))':`color-mix(in srgb, ${v>=0?'var(--viz-3)':'var(--viz-2)'} ${strength}%, var(--surface))`}}><strong>{wall?'■':goal?(en?'Goal':'Meta'):ARROWS[frame.policy[s]]}</strong>{!wall&&!goal&&<span>{num(v,2)}</span>}</div>;})}</div>
  <svg viewBox="0 0 500 245" role="img" aria-label={en ? "Bellman residual on log scale and geometric bound" : "Residuo de Bellman en escala logarítmica y cota geométrica"} style={{display:'block',width:'100%',height:'auto'}}>
   {[top,Math.round((top+bottom)/2),bottom].map(exp=><g key={exp}><line x1="70" x2="459" y1={y(10**exp)} y2={y(10**exp)} stroke="var(--line)"/><text x="64" y={y(10**exp)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{`1e${exp}`}</text></g>)}
   <path d={path(i=>frames[i].residual)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={path(bound)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="6 4"/><line x1={x(step)} x2={x(step)} y1="35" y2="195" stroke="var(--ink-2)" strokeDasharray="3 3"/>
   <text x="70" y="220" fill="var(--ink-2)" fontSize={narrow?20:13}>0</text><text x="459" y="220" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{STEPS}</text><text x="264" y="240" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{en?'Sweeps':'Barridos'}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <><span style={{color:'var(--viz-1)'}}>●</span> Measured residual; <span style={{color:'var(--viz-2)'}}>●</span> initial residual times γᵏ. Values at or below 10⁻¹², including exact zeros, are drawn at the chart floor. Contraction gives an upper bound, not an exact slope.</> : <><span style={{color:'var(--viz-1)'}}>●</span> Residuo medido; <span style={{color:'var(--viz-2)'}}>●</span> cota γᵏ por el residuo inicial. Los valores de hasta 10⁻¹² se dibujan en el suelo del gráfico, incluidos ceros exactos. La contracción da una cota superior, no impone una pendiente exacta.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en?'Reward +1 on entering the goal and −0.04 otherwise; the goal absorbs with zero reward, and a wall or edge collision leaves the agent in place. Each action executes its direction with probability 1−ε and each perpendicular direction with ε/2. Sweeps are synchronous and start at V₀=0; arrows are greedy with respect to Vₖ, ties by index. A policy unchanged in one sweep is not proof it will never change.':"Recompensa +1 al entrar en la meta y −0,04 en otro caso; la meta absorbe con recompensa cero, y chocar con un muro o borde deja en el sitio. Cada acción ejecuta la dirección elegida con probabilidad 1−ε y cada perpendicular con ε/2. Los barridos son síncronos y parten de V₀=0; las flechas son voraces respecto de Vₖ, con empate por índice. Una política que no cambie en un barrido no demuestra que nunca vuelva a cambiar."}</p>
 </Widget>;
}
export default function ValueIterationSweep({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the sweeps.':'Preparando los barridos.'}</p>;}
