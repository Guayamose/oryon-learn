import {useEffect,useMemo,useState} from 'react';
import {Player,Slider,Widget,num,pct,rng,useStepper} from '@/widgets/kit';

const WIND=[0,0,0,1,1,1,2,2,1,0],START=30,GOAL=37,CAP=300,EPISODES=10;
const ARROWS=['↑','→','↓','←'],LABELS=['arriba','derecha','abajo','izquierda'];
type Transition={s:number;a:number;next:number;old:number;target:number;delta:number;value:number;terminal:boolean;truncated:boolean;episode:number};
function nextState(s:number,a:number):number{
 const row=Math.floor(s/10),col=s%10,dr=[-1,0,1,0][a],dc=[0,1,0,-1][a];
 const nr=Math.max(0,Math.min(6,row+dr-WIND[col])),nc=Math.max(0,Math.min(9,col+dc));return nr*10+nc;
}
function greedy(q:number[]):number{let best=0;for(let i=1;i<4;i++)if(q[i]>q[best])best=i;return best;}
function train(alpha:number,epsilon:number,seed:number):Transition[]{
 const random=rng(seed),q=Array.from({length:70},()=>Array(4).fill(0) as number[]),steps:Transition[]=[];
 for(let episode=1;episode<=EPISODES;episode++){
  let s=START;
  for(let t=0;t<CAP;t++){
   const a=random.uniform()<epsilon?random.int(0,3):greedy(q[s]),next=nextState(s,a),terminal=next===GOAL;
   const target=-1+(terminal?0:Math.max(...q[next])),old=q[s][a],delta=target-old;
   q[s][a]+=alpha*delta;steps.push({s,a,next,old,target,delta,value:q[s][a],terminal,truncated:!terminal&&t===CAP-1,episode});
   if(terminal)break;s=next;
  }
 }
 return steps;
}
function Ready(){
 const [alpha,setAlpha]=useState(.5),[epsilon,setEpsilon]=useState(.1),[seed,setSeed]=useState(23111),[selected,setSelected]=useState(START);
 const steps=useMemo(()=>train(alpha,epsilon,seed),[alpha,epsilon,seed]),stepper=useStepper(steps.length+1,{interval:100}),step=Math.min(stepper.step,steps.length);
 const state=useMemo(()=>{const q=Array.from({length:70},()=>Array(4).fill(0) as number[]),count=Array(70).fill(0) as number[];for(let i=0;i<step;i++){const t=steps[i];q[t.s][t.a]=t.value;count[t.s]++;}return {q,count};},[steps,step]);
 const low=Math.min(-.001,...state.q.map(row=>Math.max(...row))),last=step?steps[step-1]:null,current=last?.next??START;
 return <Widget layout="bottom" hint="Avanza transición a transición y selecciona una casilla para inspeccionar sus cuatro acciones." onReset={()=>{setAlpha(.5);setEpsilon(.1);setSeed(23111);setSelected(START);stepper.reset();}}
  controls={<><Slider label="Paso α" value={alpha} min={.1} max={1} step={.1} onChange={v=>{setAlpha(v);stepper.reset();}} format={v=>num(v,1)}/><Slider label="Exploración ε" value={epsilon} min={0} max={.3} step={.05} onChange={v=>{setEpsilon(v);stepper.reset();}} format={v=>pct(v,0)}/><button type="button" onClick={()=>{setSeed(v=>v+1);stepper.reset();}}>Nueva semilla</button></>}
  readouts={<><div>Transiciones procesadas<br/><strong>{step} / {steps.length}</strong></div><div>Estado seleccionado<br/><strong>fila {Math.floor(selected/10)+1}, columna {selected%10+1}</strong></div><div>Visitas al estado<br/><strong>{state.count[selected]}</strong></div></>}>
  <Player stepper={stepper} label={s=>`Transición ${s} / ${steps.length}`}/>
  <svg viewBox="0 0 555 285" role="img" aria-label="Tabla Q y acciones voraces en el gridworld con viento" style={{display:'block',width:'100%',height:'auto'}}>
   {Array.from({length:70},(_,s)=>{const row=Math.floor(s/10),col=s%10,x=58+col*46,y=20+row*32,value=Math.max(...state.q[s]),shade=.1+.65*Math.max(0,Math.min(1,value/low));return <g key={s} role="button" tabIndex={0} aria-label={`Fila ${row+1}, columna ${col+1}, valor máximo ${num(value,2)}`} onClick={()=>setSelected(s)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(s);}}}>
    <rect x={x} y={y} width="44" height="30" fill="var(--viz-1)" fillOpacity={shade} stroke={selected===s?'var(--viz-2)':'var(--viz-grid)'} strokeWidth={selected===s?3:1}/><text x={x+22} y={y+21} textAnchor="middle" fill="var(--ink)" fontSize="16">{s===GOAL?'G':s===START?'S':ARROWS[greedy(state.q[s])]}</text>{s===current&&<circle cx={x+36} cy={y+7} r="4" fill="var(--viz-3)"/>}</g>;})}
   {WIND.map((wind,col)=><text key={col} x={80+col*46} y="265" textAnchor="middle" fill="var(--ink-2)" fontSize="13">{wind}</text>)}
   <text x="285" y="282" textAnchor="middle" fill="var(--ink-2)" fontSize="13">Viento ascendente por columna</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{LABELS.map((name,i)=><span key={name}>{ARROWS[i]} {name}: <strong>{num(state.q[selected][i],3)}</strong></span>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{last?`Episodio ${last.episode}: acción ${LABELS[last.a]}, recompensa −1, Q anterior ${num(last.old,3)}, objetivo ${num(last.target,3)}, δ=${num(last.delta,3)}, nuevo Q=${num(last.value,3)}. ${last.terminal?'Se alcanzó la meta.':last.truncated?'Límite externo: se conservó el bootstrap.':''}`:'La tabla comienza en cero; todavía no se ha procesado ninguna transición.'}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Cuadrícula 7×10, inicio S y meta G; el viento desplaza hacia arriba según la columna de salida, tras elegir una de cuatro acciones y recortar a los bordes. El punto marca el estado observado después de la última transición; tras una meta o un corte, el siguiente episodio comienza de nuevo en S. Cada paso cuesta −1; γ=1. La intensidad refleja −máxₐQ(s,a) respecto al mínimo actual, no una probabilidad. Flechas: acción voraz de la tabla, con empate por índice menor; una flecha en un estado sin visitas no es una política aprendida con evidencia.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Se entrenan {EPISODES} episodios ε-voraces con semilla {seed} y límite externo {CAP} por episodio. La meta es terminal y su objetivo es solo la recompensa; el corte externo conserva el máximo del estado siguiente. La reproducción muestra exactamente las actualizaciones de esa ejecución, sin prometer convergencia ni ruta segura.</p>
 </Widget>;
}
export default function QTableHeatmap(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando las transiciones del gridworld con viento.</p>}
