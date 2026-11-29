import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num,pct,rng} from '@/widgets/kit';

const EPISODES=150,RUNS=8,CAP=200,NAMES=['SARSA','Expected SARSA','Q-learning'];
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
type Gen=ReturnType<typeof rng>;
type Step={state:number;reward:number;terminal:boolean;cliff:boolean};
type Route={states:number[];return:number;falls:number;terminal:boolean};
type Result={curves:number[][];routes:Route[];timeouts:number[]};
function transition(s:number,a:number):Step{
 const row=Math.floor(s/12),col=s%12,dr=[-1,0,1,0][a],dc=[0,1,0,-1][a];
 const nr=Math.min(3,Math.max(0,row+dr)),nc=Math.min(11,Math.max(0,col+dc));
 if(nr===3&&nc>=1&&nc<=10)return {state:36,reward:-100,terminal:false,cliff:true};
 return {state:nr*12+nc,reward:-1,terminal:nr===3&&nc===11,cliff:false};
}
function greedy(q:number[]):number{let a=0;for(let i=1;i<4;i++)if(q[i]>q[a])a=i;return a;}
function choose(q:number[],epsilon:number,random:Gen):number{return random.uniform()<epsilon?random.int(0,3):greedy(q);}
function greedyRoute(q:number[][]):Route{
 let s=36,total=0,falls=0;const states=[s];
 for(let t=0;t<80;t++){const next=transition(s,greedy(q[s]));total+=next.reward;if(next.cliff)falls++;s=next.state;states.push(s);if(next.terminal)return {states,return:total,falls,terminal:true};}
 return {states,return:total,falls,terminal:false};
}
function run(alpha:number,epsilon:number,seed:number):Result{
 const curves=NAMES.map(()=>Array(EPISODES).fill(0) as number[]),routes:Route[]=[],timeouts=[0,0,0];
 for(let method=0;method<3;method++)for(let rep=0;rep<RUNS;rep++){
  const random=rng(seed+rep*1031),q=Array.from({length:48},()=>Array(4).fill(0) as number[]);
  for(let episode=0;episode<EPISODES;episode++){
   let s=36,a=choose(q[s],epsilon,random),total=0,ended=false;
   for(let t=0;t<CAP;t++){
    const next=transition(s,a);total+=next.reward;
    const following=method===0&&!next.terminal?choose(q[next.state],epsilon,random):0;
    let target=next.reward;
    if(!next.terminal){
     if(method===0)target+=q[next.state][following];
     else if(method===1){const best=greedy(q[next.state]);target+=q[next.state].reduce((sum,v,i)=>sum+v*(epsilon/4+(i===best?1-epsilon:0)),0);}
     else target+=Math.max(...q[next.state]);
    }
    q[s][a]+=alpha*(target-q[s][a]);
    if(next.terminal){ended=true;break;}
    s=next.state;a=method===0?following:choose(q[s],epsilon,random);
   }
   if(!ended)timeouts[method]++;curves[method][episode]+=total/RUNS;
  }
  if(rep===0)routes[method]=greedyRoute(q);
 }
 return {curves,routes,timeouts};
}
function Ready({locale}:{locale?: Locale}){
 const en=useWidgetLocale(locale)==='en';
 const [alpha,setAlpha]=useState(.5),[epsilon,setEpsilon]=useState(.1),[seed,setSeed]=useState(23110);
 const result=useMemo(()=>run(alpha,epsilon,seed),[alpha,epsilon,seed]);
 const lowest=Math.min(-1,...result.curves.flat()),highest=Math.max(0,...result.curves.flat()),span=highest-lowest||1;
 const x=(i:number)=>58+465*i/(EPISODES-1),y=(v:number)=>225-170*(v-lowest)/span;
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare exploratory training with the final greedy path from one run." : "Compara lo que ocurre al explorar con el recorrido voraz de una réplica al terminar."} onReset={()=>{setAlpha(.5);setEpsilon(.1);setSeed(23110);}}
  controls={<><Slider label={en ? "Step size α" : "Paso α"} value={alpha} min={.1} max={1} step={.1} onChange={setAlpha} format={v=>num(v,1)}/><Slider label={en ? "Exploration ε" : "Exploración ε"} value={epsilon} min={0} max={.3} step={.05} onChange={setEpsilon} format={v=>pct(v,0)}/><button type="button" onClick={()=>setSeed(v=>v+1)}>{en ? "New seed" : "Nueva semilla"}</button></>}
  readouts={<>{NAMES.map((name,i)=><div key={name}>{name}{en ? ", greedy evaluation" : ", evaluación voraz"}<br/><strong>{num(result.routes[i].return,0)}</strong><br/><span>{result.routes[i].terminal?(en ? "reached the goal" : 'llegó a la meta'):(en ? "did not reach goal in 80 steps" : 'no llegó en 80 pasos')}</span></div>)}</>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? "Training return: mean per episode" : "Retorno durante el entrenamiento: media por episodio"}</div>
  <svg viewBox="0 0 555 265" role="img" aria-label={en ? "Training returns of SARSA, Expected SARSA and Q-learning" : "Retorno de entrenamiento de SARSA, Expected SARSA y Q-learning"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={y(lowest+v*span)} y2={y(lowest+v*span)} stroke="var(--viz-grid)"/><text x="50" y={y(lowest+v*span)+4} textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(lowest+v*span,0)}</text></g>)}
   {result.curves.map((row,i)=><polyline key={NAMES[i]} points={row.map((v,t)=>`${x(t)},${y(v)}`).join(' ')} fill="none" stroke={COLORS[i]} strokeWidth="2.5" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/>)}
   <text x="58" y="250" fill="var(--ink-2)" fontSize="14">1</text><text x="523" y="250" textAnchor="end" fill="var(--ink-2)" fontSize="14">{EPISODES}{en ? " episodes" : " episodios"}</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{NAMES.map((name,i)=><span key={name}><svg width="22" height="8" aria-hidden="true" style={{marginRight:6}}><line x1="0" x2="22" y1="4" y2="4" stroke={COLORS[i]} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/></svg>{name}</span>)}</div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 240px),1fr))',gap:12}}>{result.routes.map((route,i)=><div key={NAMES[i]} style={{border:'1px solid var(--line)',borderRadius:8,padding:8}}><strong>{NAMES[i]}</strong><svg viewBox="0 0 252 94" role="img" aria-label={en?`Greedy path of ${NAMES[i]}`:`Ruta voraz de ${NAMES[i]}`} style={{width:'100%',height:'auto'}}>
   {Array.from({length:48},(_,s)=>{const row=Math.floor(s/12),col=s%12,cliff=row===3&&col>0&&col<11;return <rect key={s} x={6+col*20} y={5+row*20} width="19" height="19" fill={cliff?'var(--viz-4)':'var(--surface)'} fillOpacity={cliff?.45:1} stroke="var(--viz-grid)"/>;})}
   <polyline points={route.states.map(s=>`${15+(s%12)*20},${14+Math.floor(s/12)*20}`).join(' ')} fill="none" stroke={COLORS[i]} strokeWidth="2.5"/><text x="9" y="88" fontSize="10" fill="var(--ink)">{en ? "Start" : "Inicio"}</text><text x="203" y="88" fontSize="10" fill="var(--ink)">{en ? "Goal" : "Meta"}</text>
  </svg><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Return " : "Retorno "}{route.return}{en ? ", falls " : ", caídas "}{route.falls}, {route.terminal?(en ? "goal reached" : 'meta alcanzada'):(en ? "external cutoff" : 'corte externo')}.</div></div>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Deterministic 4×12 grid: each step costs −1; falling into a cliff cell costs −100 and returns to the start without terminating. The goal terminates with reward −1. ε-greedy training, γ=1, " : "Cuadrícula determinista 4×12: cada paso cuesta −1; caer en una casilla del acantilado cuesta −100 y devuelve al inicio sin terminar. La meta termina con recompensa −1. Entrenamiento ε-voraz, γ=1, "}{EPISODES}{en ? " episodes per method and " : " episodios por método y "}{RUNS}{en ? " seeds; greedy ties use the lowest index. Curves show realized returns, not a safety guarantee. Each path is greedy evaluation without exploration of the first run, rather than the training average." : " semillas; empates voraces por índice menor. Las curvas usan retornos realizados, no una garantía de seguridad. Cada recorrido es una evaluación voraz sin exploración de la primera réplica, no la media del entrenamiento."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "SARSA chooses the next action before updating Q because it enters the target. Expected SARSA and Q-learning choose it after updating. The lab chooses before updating for all three methods and breaks greedy ties randomly; here ties use the lowest index. The resulting paths need not match." : "En SARSA se elige la siguiente acción antes de actualizar Q, pues interviene en el objetivo. En Expected SARSA y Q-learning se elige después de la actualización. El laboratorio elige antes para los tres métodos y sortea los empates voraces; aquí se resuelven por índice menor. Por estas diferencias los recorridos no tienen por qué coincidir."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The external limit of " : "El límite externo de "}{CAP}{en ? " steps truncates training without making the next state terminal, so bootstrapping is retained. Truncated episodes by method: " : " pasos trunca el entrenamiento y no convierte el estado siguiente en terminal: se conserva el bootstrap. Episodios cortados por método: "}{result.timeouts.join(', ')}{en ? ". Evaluation stops after 80 steps if it has not reached the goal, so those returns are partial. With fixed ε, γ=1 and finite data, neither a safe path nor convergence is guaranteed." : ". La evaluación se corta a los 80 pasos si no alcanza la meta; sus retornos son parciales en ese caso. Con ε fijo, γ=1 y datos finitos no se promete una ruta segura ni convergencia."}</p>
 </Widget>;
}
export default function CliffWalkingCompare({locale}:{locale?: Locale}={}){const en=useWidgetLocale(locale)==='en';const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{en?'Preparing the cliff-walking simulation.':'Preparando la simulación del acantilado.'}</p>}
