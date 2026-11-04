import {useEffect,useMemo,useState} from 'react';
import {Player,Widget,num,useNarrow,useStepper} from '@/widgets/kit';
import {bernoulliTable,chooseUcb,runAgent,SEED,ucbScores} from './bandit';

const UCB_MEANS=[.05,.20,.40,.65,.90],UCB_HORIZON=600;

function Ready(){
 const [seed,setSeed]=useState(SEED);const table=useMemo(()=>bernoulliTable(UCB_MEANS,UCB_HORIZON,seed),[seed]);
 const history=useMemo(()=>runAgent(table,'ucb'),[table]);const stepper=useStepper(UCB_HORIZON+1,{interval:300});
 const narrow=useNarrow(),state=history[stepper.step],initialized=state.counts.every(n=>n>0);
 const scores=ucbScores(state),next=state.step<UCB_HORIZON?chooseUcb(state):null;
 const intervals=state.means.map((mean,i)=>{const score=scores[i];if(!initialized||score===null)return null;return {low:2*mean-score,high:score}});
 const left=Math.min(0,...intervals.flatMap(v=>v?[v.low]:[])),right=Math.max(1,...intervals.flatMap(v=>v?[v.high]:[]));
 const span=Math.max(.1,right-left),pad=span*.04,min=left-pad,max=right+pad;
 const px=(v:number)=>115+405*(v-min)/(max-min),py=(i:number)=>55+i*45;
 const reset=()=>stepper.reset();
 return <Widget layout="bottom" hint="Avanza las rondas y observa qué brazo tiene el techo mayor." onReset={reset} controls={<button type="button" onClick={()=>{setSeed(v=>v+1);reset()}}>Nueva semilla</button>} readouts={<><div>Rondas completas<br/><strong>{state.step}</strong></div><div>Próxima elección<br/><strong>{next===null?'Partida terminada':`Brazo ${next+1}`}</strong></div><div>Recompensa<br/><strong>{state.totalReward}</strong></div></>}>
  <Player stepper={stepper} label={s=>`Ronda ${s} / ${UCB_HORIZON}`}/>
  <svg viewBox="0 0 555 320" role="img" aria-label="Medias observadas, intervalos UCB y medias reales por brazo" style={{display:'block',width:'100%',height:'auto'}}>
   {UCB_MEANS.map((truth,i)=>{const interval=intervals[i];const active=next===i;return <g key={i}>
    <line x1="115" x2="520" y1={py(i)} y2={py(i)} stroke="var(--line)"/>
    <text x="106" y={py(i)+4} textAnchor="end" fill={active?'var(--viz-1)':'var(--ink)'} fontSize={narrow?18:13} fontWeight={active?700:400}>{`Brazo ${i+1}`}</text>
    {interval&&<><line x1={px(interval.low)} x2={px(interval.high)} y1={py(i)} y2={py(i)} stroke="var(--viz-1)" strokeWidth="5"/><circle cx={px(interval.high)} cy={py(i)} r="5" fill="var(--viz-1)"/></>}
    {state.counts[i]>0&&<circle cx={px(state.means[i])} cy={py(i)} r="6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2"/>}
    <rect x={px(truth)-4} y={py(i)-4} width="8" height="8" fill="var(--viz-3)" transform={`rotate(45 ${px(truth)} ${py(i)})`}/>
    <title>{`Brazo ${i+1}: ${state.counts[i]} tiradas, ${state.counts[i]?`media ${num(state.means[i],3)}`:'sin media'}${interval?`, techo ${num(interval.high,3)}`:''}, media verdadera ${num(truth,2)}`}</title>
   </g>})}
   <text x="115" y="283" fill="var(--ink-2)" fontSize={narrow?17:12}>{num(min,2)}</text><text x="520" y="283" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?17:12}>{num(max,2)}</text><text x="318" y="311" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?17:12}>Recompensa media e índice</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Círculo vacío: media observada. Barra y círculo lleno: media ± bonus y su techo. Rombo: media verdadera, visible solo para aprender y nunca usada por UCB. El nombre resaltado indica la próxima elección.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{initialized?'El techo usa media + √(2 ln t / n), con t la ronda siguiente y n el número de tiradas ya observadas.':'Primero se prueba cada brazo una vez; durante esa fase no se representa el intervalo.'} Los límites no se recortan a [0,1] y no son una garantía simultánea para todas las rondas. Un brazo que ahora tiene techo bajo puede volver a elegirse: el logaritmo crece mientras espera. Empates por índice menor. Recompensas Bernoulli; semilla {seed}.</p>
 </Widget>;
}
export default function UcbConfidenceBars(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando la trayectoria UCB1.</p>}
