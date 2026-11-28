import {useEffect,useMemo,useState} from 'react';
import {Player,Widget,num,useNarrow,useStepper} from '@/widgets/kit';
import {bernoulliTable,chooseUcb,runAgent,SEED,ucbScores} from './bandit';

const UCB_MEANS=[.05,.20,.40,.65,.90],UCB_HORIZON=600;

function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [seed,setSeed]=useState(SEED);const table=useMemo(()=>bernoulliTable(UCB_MEANS,UCB_HORIZON,seed),[seed]);
 const history=useMemo(()=>runAgent(table,'ucb'),[table]);const stepper=useStepper(UCB_HORIZON+1,{interval:300});
 const narrow=useNarrow(),state=history[stepper.step],initialized=state.counts.every(n=>n>0);
 const scores=ucbScores(state),next=state.step<UCB_HORIZON?chooseUcb(state):null;
 const intervals=state.means.map((mean,i)=>{const score=scores[i];if(!initialized||score===null)return null;return {low:2*mean-score,high:score}});
 const left=Math.min(0,...intervals.flatMap(v=>v?[v.low]:[])),right=Math.max(1,...intervals.flatMap(v=>v?[v.high]:[]));
 const span=Math.max(.1,right-left),pad=span*.04,min=left-pad,max=right+pad;
 const px=(v:number)=>115+405*(v-min)/(max-min),py=(i:number)=>55+i*45;
 const reset=()=>stepper.reset();
 return <Widget layout="bottom" hint={en ? "Advance the rounds and see which arm has the largest upper bound." : "Avanza las rondas y observa qué brazo tiene el techo mayor."} onReset={reset} controls={<button type="button" onClick={()=>{setSeed(v=>v+1);reset()}}>{en?'New seed':'Nueva semilla'}</button>} readouts={<><div>{en?"Completed rounds":"Rondas completas"}<br/><strong>{state.step}</strong></div><div>{en?"Next choice":"Próxima elección"}<br/><strong>{next===null?(en?'Run complete':'Partida terminada'):`${en?'Arm':'Brazo'} ${next+1}`}</strong></div><div>{en?"Reward":"Recompensa"}<br/><strong>{state.totalReward}</strong></div></>}>
  <Player stepper={stepper} label={s=>`${en?'Round':'Ronda'} ${s} / ${UCB_HORIZON}`}/>
  <svg viewBox="0 0 555 320" role="img" aria-label={en ? "Observed means, UCB intervals and true means by arm" : "Medias observadas, intervalos UCB y medias reales por brazo"} style={{display:'block',width:'100%',height:'auto'}}>
   {UCB_MEANS.map((truth,i)=>{const interval=intervals[i];const active=next===i;return <g key={i}>
    <line x1="115" x2="520" y1={py(i)} y2={py(i)} stroke="var(--line)"/>
    <text x="106" y={py(i)+4} textAnchor="end" fill={active?'var(--viz-1)':'var(--ink)'} fontSize={narrow?18:13} fontWeight={active?700:400}>{`${en?'Arm':'Brazo'} ${i+1}`}</text>
    {interval&&<><line x1={px(interval.low)} x2={px(interval.high)} y1={py(i)} y2={py(i)} stroke="var(--viz-1)" strokeWidth="5"/><circle cx={px(interval.high)} cy={py(i)} r="5" fill="var(--viz-1)"/></>}
    {state.counts[i]>0&&<circle cx={px(state.means[i])} cy={py(i)} r="6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2"/>}
    <rect x={px(truth)-4} y={py(i)-4} width="8" height="8" fill="var(--viz-3)" transform={`rotate(45 ${px(truth)} ${py(i)})`}/>
    <title>{en ? `Arm ${i+1}: ${state.counts[i]} pulls, ${state.counts[i]?`mean ${num(state.means[i],3)}`:'no mean'}${interval?`, upper bound ${num(interval.high,3)}`:''}, true mean ${num(truth,2)}` : `Brazo ${i+1}: ${state.counts[i]} tiradas, ${state.counts[i]?`media ${num(state.means[i],3)}`:'sin media'}${interval?`, techo ${num(interval.high,3)}`:''}, media verdadera ${num(truth,2)}`}</title>
   </g>})}
   <text x="115" y="283" fill="var(--ink-2)" fontSize={narrow?17:12}>{num(min,2)}</text><text x="520" y="283" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?17:12}>{num(max,2)}</text><text x="318" y="311" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?17:12}>{en?'Mean reward and index':'Recompensa media e índice'}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? 'Hollow circle: observed mean. Bar and filled circle: mean ± bonus and upper bound. Diamond: true mean, visible only for learning and never used by UCB. Highlighted name shows the next choice.' : "Círculo vacío: media observada. Barra y círculo lleno: media ± bonus y su techo. Rombo: media verdadera, visible solo para aprender y nunca usada por UCB. El nombre resaltado indica la próxima elección."}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>{initialized?'The upper bound is mean + √(2 ln t / n), where t is the next round and n is the number of observed pulls.':'First each arm is tried once; intervals are omitted during initialization.'} Bounds are not clipped to [0,1] and are not simultaneous guarantees for all rounds. An arm with a low bound can be chosen again because the logarithm grows while it waits. Ties favor lower indices. Bernoulli rewards; seed {seed}.</> : <>{initialized?'El techo usa media + √(2 ln t / n), con t la ronda siguiente y n el número de tiradas ya observadas.':'Primero se prueba cada brazo una vez; durante esa fase no se representa el intervalo.'} Los límites no se recortan a [0,1] y no son una garantía simultánea para todas las rondas. Un brazo que ahora tiene techo bajo puede volver a elegirse: el logaritmo crece mientras espera. Empates por índice menor. Recompensas Bernoulli; semilla {seed}.</>}</p>
 </Widget>;
}
export default function UcbConfidenceBars({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the UCB1 trajectory.':'Preparando la trayectoria UCB1.'}</p>}
