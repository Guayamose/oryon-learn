import {useEffect,useMemo,useState} from 'react';
import {Widget,num,useNarrow} from '@/widgets/kit';
import {bernoulliTable,HORIZON,initial,MEANS,pull,runAgent,SEED,type Snapshot} from './bandit';

function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [seed,setSeed]=useState(SEED);const table=useMemo(()=>bernoulliTable(MEANS,HORIZON,seed),[seed]);
 const [history,setHistory]=useState<Snapshot[]>(()=>[initial(MEANS.length)]);const narrow=useNarrow();
 const ucb=useMemo(()=>runAgent(table,'ucb'),[table]);const eps=useMemo(()=>runAgent(table,'epsilon',.1),[table]);
 const state=history[history.length-1],finished=state.step===HORIZON;
 const choose=(arm:number)=>setHistory(previous=>{const last=previous[previous.length-1];return last.step>=HORIZON?previous:[...previous,pull(table,last,arm)]});
 const reset=()=>setHistory([initial(MEANS.length)]);
 const changeSeed=()=>{setSeed(v=>v+1);reset()};
 const ymax=Math.max(1,...[history,ucb,eps].flatMap(h=>h.map(s=>s.pathRegret)));
 const x=(step:number)=>58+460*step/HORIZON,y=(regret:number)=>225-175*regret/ymax;
 return <Widget layout="bottom" hint={en ? "Choose an arm each round and reveal their means at the end." : "Elige un brazo en cada ronda y descubre sus medias al terminar."} onReset={reset} controls={<button type="button" onClick={changeSeed}>{en?'New seed':'Nueva semilla'}</button>} readouts={<><div>{en ? "Rounds" : "Rondas"}<br/><strong>{state.step} / {HORIZON}</strong></div><div>{en ? "Observed reward" : "Recompensa observada"}<br/><strong>{state.totalReward}</strong></div><div>{en ? "Last result" : "Último resultado"}<br/><strong>{state.lastReward===null?(en?'No pulls':'Sin tiradas'):state.lastReward===1?(en?'Success':'Éxito'):(en?'No success':'Sin éxito')}</strong></div></>}>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,130px),1fr))',gap:'.5rem'}}>{MEANS.map((_,i)=><button key={i} type="button" onClick={()=>choose(i)} disabled={finished} style={{padding:'.7rem',border:'1px solid var(--line)',borderRadius:'.5rem',background:'var(--surface-2)',color:'var(--ink)'}}>
   <strong>{en?'Arm':'Brazo'} {i+1}</strong><br/><span>{state.counts[i]} {en?'pulls':'tiradas'}</span><br/><span>{state.counts[i]?`${en?'Mean':'Media'} ${num(state.means[i],2)}`:(en?'No data':'Sin datos')}</span>
  </button>)}</div>
  {!finished?<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? 'Each outcome is 0 or 1. True means stay hidden until all 100 decisions are complete. Use Reset to repeat exactly the same sequences or New seed to change them.' : "Cada resultado es 0 o 1. Las medias verdaderas permanecen ocultas hasta completar las 100 decisiones. Usa «Restablecer» para repetir exactamente las mismas secuencias o «Nueva semilla» para cambiarlas."}</p>:<>
   <svg viewBox="0 0 550 265" role="img" aria-label={en ? "Cumulative regret of your choices, epsilon-greedy and UCB1" : "Regret acumulado de tus decisiones, epsilon-greedy y UCB1"} style={{display:'block',width:'100%',height:'auto'}}>
    {[0,.5,1].map(t=><g key={t}><line x1="58" x2="518" y1={y(t*ymax)} y2={y(t*ymax)} stroke="var(--line)"/><text x="50" y={y(t*ymax)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>{num(t*ymax,1)}</text></g>)}
    {[{h:history,c:'var(--viz-1)',dash:''},{h:eps,c:'var(--viz-2)',dash:'7 4'},{h:ucb,c:'var(--viz-3)',dash:'2 4'}].map((line,i)=><polyline key={i} points={line.h.map(s=>`${x(s.step)},${y(s.pathRegret)}`).join(' ')} fill="none" stroke={line.c} strokeDasharray={line.dash} strokeWidth="3"/>)}
    <text x="58" y="245" fill="var(--ink-2)" fontSize={narrow?16:12}>0</text><text x="518" y="245" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?16:12}>100</text><text x="288" y="263" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?16:12}>{en?'Rounds':'Rondas'}</text>
   </svg>
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Solid: you, {num(state.pathRegret,2)}. Dashed: ε-greedy with ε=0.1, {num(eps[HORIZON].pathRegret,2)}. Dotted: UCB1, {num(ucb[HORIZON].pathRegret,2)}.</> : <>Línea continua: tú, {num(state.pathRegret,2)}. Discontinua: ε-greedy con ε=0,1, {num(eps[HORIZON].pathRegret,2)}. Punteada: UCB1, {num(ucb[HORIZON].pathRegret,2)}.</>}</p>
   <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>True Bernoulli means: {table.means.map(v=>num(v,2)).join(', ')}. The best arm is {table.means.indexOf(Math.max(...table.means))+1}.</> : <>Medias Bernoulli verdaderas: {table.means.map(v=>num(v,2)).join(', ')}. El mejor brazo es el {table.means.indexOf(Math.max(...table.means))+1}.</>}</p>
  </>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Each arm uses its own pseudorandom sequence: on its nth pull, everyone receives the same sequence outcome. Algorithms do not know the means. The curve sums the difference between the best mean and each chosen arm’s mean in this run; its average across runs is expected pseudo-regret. Seed: {seed}.</> : <>Cada brazo usa una secuencia seudorrandómica propia: al hacer su tirada número n, todos reciben el mismo resultado de esa secuencia. Los algoritmos no conocen las medias. La curva suma la diferencia entre la mejor media y la media de cada brazo elegido en esta partida; su promedio sobre partidas es el pseudo-regret esperado. Semilla: {seed}.</>}</p>
 </Widget>;
}
export default function BanditCasino({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the reproducible bandit.':'Preparando el bandit reproducible.'}</p>}
