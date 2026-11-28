import {useMemo,useState} from 'react';
import {Widget,num,useNarrow} from '@/widgets/kit';
import {ACTIONS,evaluate,SIZE,STATES,type Kind,type PolicyMode} from './gridworld-model';

const ARROWS=['↑','→','↓','←'],NAMES=['arriba','derecha','abajo','izquierda'];
type Tool='select'|'normal'|'wall'|'trap'|'goal'|'up'|'right'|'down'|'left';
const INITIAL:Kind[]=Array.from({length:STATES},(_,i)=>i===5||i===9?'wall':i===7?'trap':i===15?'goal':'normal');
const DEFAULT_POLICY=Array.from({length:STATES},(_,i)=>i%SIZE<SIZE-1?1:2);

export default function GridworldEditor({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en', names=en?['up','right','down','left']:NAMES;
 const [kinds,setKinds]=useState<Kind[]>([...INITIAL]),[policy,setPolicy]=useState<number[]>([...DEFAULT_POLICY]);
 const [mode,setMode]=useState<PolicyMode>('drawn'),[tool,setTool]=useState<Tool>('select'),[selected,setSelected]=useState(0),[slip,setSlip]=useState(.1),[gamma,setGamma]=useState(.9);
 const result=useMemo(()=>evaluate(kinds,policy,mode,slip,gamma),[kinds,policy,mode,slip,gamma]);
 const max=Math.max(.1,...result.values.map(Math.abs)),narrow=useNarrow();
 const onCell=(s:number)=>{
  setSelected(s);
  const types:Tool[]=['normal','wall','trap','goal'];
  if(types.includes(tool)){setKinds(old=>old.map((v,i)=>i===s?tool as Kind:v));return;}
  const direction=['up','right','down','left'].indexOf(tool);
  if(direction>=0&&kinds[s]==='normal'){setPolicy(old=>old.map((a,i)=>i===s?direction:a));setMode('drawn');}
 };
 const reset=()=>{setKinds([...INITIAL]);setPolicy([...DEFAULT_POLICY]);setMode('drawn');setTool('select');setSelected(0);setSlip(.1);setGamma(.9);};
 return <Widget layout="bottom" hint={en ? "Select a tool and click cells to edit the map and policy." : "Selecciona una herramienta y pulsa celdas para editar el mapa y la política."} onReset={reset} readouts={<><div>{en?"Selected state":"Estado elegido"}<br/><strong>{en?'Row':'Fila'} {Math.floor(selected/SIZE)+1}, {en?'column':'columna'} {selected%SIZE+1}</strong></div><div>{en?"V of that state":"V de ese estado"}<br/><strong>{kinds[selected]==='wall'?(en?'Not a state':'No es estado'):num(result.values[selected],3)}</strong></div><div>{en?"Bellman error":"Error de Bellman"}<br/><strong>{result.residual.toExponential(1)}</strong></div></>}>
  <label htmlFor="grid-tool">{en?"Editing tool":"Herramienta de edición"}</label><select id="grid-tool" value={tool} onChange={e=>setTool(e.target.value as Tool)} style={{display:'block',width:'100%',maxWidth:'28rem'}}><option value="select">{en?"Select and inspect":"Seleccionar y consultar"}</option><option value="normal">{en?"Floor":"Suelo"}</option><option value="wall">{en?"Wall":"Muro"}</option><option value="trap">{en?"Terminal trap":"Trampa terminal"}</option><option value="goal">{en?"Terminal goal":"Meta terminal"}</option><option value="up">{en?"Policy: up ↑":"Política: arriba ↑"}</option><option value="right">{en?"Policy: right →":"Política: derecha →"}</option><option value="down">{en?"Policy: down ↓":"Política: abajo ↓"}</option><option value="left">{en?"Policy: left ←":"Política: izquierda ←"}</option></select>
  <label htmlFor="grid-policy">{en?"Policy evaluated":"Política evaluada"}</label><select id="grid-policy" value={mode} onChange={e=>setMode(e.target.value as PolicyMode)} style={{display:'block',width:'100%',maxWidth:'28rem'}}><option value="drawn">{en?"Drawn arrows":"Flechas dibujadas"}</option><option value="uniform">{en?"Uniform random":"Aleatoria uniforme"}</option></select>
  <label htmlFor="grid-slip">{en?'Perpendicular slip':'Resbalamiento perpendicular'}: {num(slip,2)}</label><input id="grid-slip" type="range" min="0" max="1" step="0.05" value={slip} onChange={e=>setSlip(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="grid-gamma">{en?'Discount γ':'Descuento γ'}: {num(gamma,2)}</label><input id="grid-gamma" type="range" min="0" max="0.99" step="0.01" value={gamma} onChange={e=>setGamma(Number(e.target.value))} style={{width:'100%'}}/>
  <div role="group" aria-label={en ? "Gridworld value map" : "Mapa de valores del gridworld"} style={{display:'grid',gridTemplateColumns:`repeat(${SIZE},minmax(0,1fr))`,gap:'.3rem',maxWidth:480,margin:'1rem auto'}}>
   {kinds.map((kind,s)=>{const value=result.values[s],strength=Math.round(12+35*Math.abs(value)/max),background=kind==='wall'?'var(--ink-2)':kind==='goal'?'color-mix(in srgb, var(--viz-3) 25%, var(--surface))':kind==='trap'?'color-mix(in srgb, var(--viz-2) 25%, var(--surface))':`color-mix(in srgb, ${value>=0?'var(--viz-3)':'var(--viz-2)'} ${strength}%, var(--surface))`;
    const name=kind==='wall'?(en?'wall':'muro'):kind==='goal'?(en?'terminal goal':'meta terminal'):kind==='trap'?(en?'terminal trap':'trampa terminal'):(en?'floor':'suelo');
    return <button key={s} type="button" onClick={()=>onCell(s)} aria-pressed={s===selected} aria-label={`${en?'Row':'Fila'} ${Math.floor(s/SIZE)+1}, ${en?'column':'columna'} ${s%SIZE+1}: ${name}${kind==='normal'?`, ${en?'value':'valor'} ${num(value,2)}, ${mode==='uniform'?(en?'uniform actions':'acciones uniformes'):`${en?'policy':'política'} ${names[policy[s]]}`}`:''}`} style={{minWidth:0,minHeight:66,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:'.15rem',background,color:kind==='wall'?'var(--surface)':'var(--ink)',border:s===selected?'3px solid var(--viz-1)':'1px solid var(--line)',borderRadius:'var(--r-sm)'}}>
     <strong style={{fontSize:'var(--text-lg)'}}>{kind==='wall'?'■':kind==='goal'?(en?'Goal':'Meta'):kind==='trap'?(en?'Trap':'Trampa'):mode==='uniform'?'↕↔':ARROWS[policy[s]]}</strong>{kind==='normal'&&<span>{num(value,2)}</span>}
    </button>;
   })}
  </div>
  {kinds[selected]==='wall'?<p>{en?'A wall is not a traversable state. Select a floor cell to see its action values.':'Un muro no forma parte de los estados transitables. Elige una celda de suelo para ver sus valores de acción.'}</p>:narrow?<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{result.q[selected].map((q,a)=><div key={a} style={{border:'1px solid var(--line)',borderRadius:8,padding:'0.5rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><strong>{ARROWS[a]} {names[a]}</strong><br/>Q<sup>π</sup>: {num(q,3)}</div>)}</div>:<div style={{overflowX:'auto'}}><table><thead><tr><th>{en?'Action':'Acción'}</th>{Array.from({length:ACTIONS},(_,a)=><th key={a}>{ARROWS[a]} {names[a]}</th>)}</tr></thead><tbody><tr><th>Q<sup>π</sup></th>{result.q[selected].map((q,a)=><td key={a}>{num(q,3)}</td>)}</tr></tbody></table></div>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Floor costs −0.04 per step; entering a goal pays +1 and entering a trap −1. Goals and traps are absorbing with no later rewards. Attempting to cross a wall or edge keeps the agent in place and incurs the usual cost.':"En suelo se paga −0,04 por paso; al entrar en una meta se recibe +1 y al entrar en una trampa −1. Metas y trampas son absorbentes y no dan recompensas posteriores. Intentar cruzar un muro o el borde deja al agente en la misma celda y paga el coste normal."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The intended action executes with probability 1−ε; each perpendicular direction is taken with probability ε/2. The uniform policy chooses each action with probability 1/4. Values solve (I−γP<sub>π</sub>)V=r<sub>π</sub>, with γ&lt;1; Q uses the same dynamics then follows the selected policy. Wall cells are implemented as auxiliary absorbing positions inaccessible from floor.</> : <>La acción intentada se ejecuta con probabilidad 1−ε; con probabilidad ε/2 se toma cada dirección perpendicular. La política uniforme elige cada acción con probabilidad 1/4. Los valores se obtienen resolviendo (I−γP<sub>π</sub>)V=r<sub>π</sub>, con γ&lt;1; Q usa la misma dinámica y luego sigue la política seleccionada. Las celdas de muro se implementan como posiciones absorbentes auxiliares inaccesibles desde el suelo.</>}</p>
 </Widget>;
}
