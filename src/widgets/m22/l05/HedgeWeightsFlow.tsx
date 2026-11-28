import {useEffect,useMemo,useState} from 'react';
import {Widget,num,pct,rng,useNarrow} from '@/widgets/kit';

const K=6,T=120,SEED=220501;
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)','var(--viz-6)'];
type Scenario='aleatorio'|'alternante'|'lider';
type Frame={prob:number[];cumulative:number[];mixed:number;observed:number;previous:number|null};
function weights(loss:number[],eta:number){const least=Math.min(...loss);const unnormalized=loss.map(v=>Math.exp(-eta*(v-least)));const total=unnormalized.reduce((a,b)=>a+b,0);return unnormalized.map(x=>x/total);}
function simulate(mode:Scenario,eta:number,seed:number){
 const random=rng(seed),actionRandom=rng(seed+71),losses=Array(K).fill(0) as number[];
 const history:Frame[]=[];let mixed=0,observed=0,previous:number|null=null;
 for(let t=0;t<=T;t++){
  const p=weights(losses,eta);history.push({prob:[...p],cumulative:[...losses],mixed,observed,previous});if(t===T)break;
  let round:number[];
  if(mode==='aleatorio'){const means=[.16,.25,.33,.41,.49,.57];round=means.map(v=>random.uniform()<v?1:0);}
  else if(mode==='alternante'){const best=Math.floor(t/15)%K;round=Array.from({length:K},(_,i)=>i===best?0:1);}
  else {const leader=p.indexOf(Math.max(...p));round=Array.from({length:K},(_,i)=>i===leader?1:0);}
  // El adversario ya ha fijado el vector completo antes de este sorteo.
  const u=actionRandom.uniform();let accumulated=0,choice=K-1;for(let i=0;i<K;i++){accumulated+=p[i];if(u<accumulated){choice=i;break;}}
  mixed+=p.reduce((sum,v,i)=>sum+v*round[i],0);observed+=round[choice];previous=choice;
  round.forEach((v,i)=>{losses[i]+=v;});
 }
 return history;
}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [scenario,setScenario]=useState<Scenario>('aleatorio'),[eta,setEta]=useState(.4),[step,setStep]=useState(30),[seed,setSeed]=useState(SEED);
 const history=useMemo(()=>simulate(scenario,eta,seed),[scenario,eta,seed]),frame=history[step],narrow=useNarrow();
 const best=Math.min(...frame.cumulative),bound=Math.log(K)/eta+eta*step/8;
 return <Widget layout="bottom" hint={en ? "Change η or the adversary and step through the weight evolution." : "Cambia η o el adversario y recorre la evolución de los pesos."} onReset={()=>{setScenario('aleatorio');setEta(.4);setStep(30);setSeed(SEED);}} controls={<button type="button" onClick={()=>setSeed(s=>s+1)}>{en?'New seed':'Nueva semilla'}</button>} readouts={<><div>{en?"Rounds":"Rondas"}<br/><strong>{step} / {T}</strong></div><div>{en?"Mixture regret":"Regret de la mezcla"}<br/><strong>{num(frame.mixed-best,2)}</strong></div><div>{en?"Hedge bound":"Cota de Hedge"}<br/><strong>{num(bound,2)}</strong></div></>}>
  <label htmlFor="hedge-scenario">{en?'Losses':'Pérdidas'}</label><select id="hedge-scenario" value={scenario} onChange={e=>setScenario(e.target.value as Scenario)} style={{display:'block',width:'100%',maxWidth:'28rem'}}><option value="aleatorio">{en?"Stationary Bernoulli":"Bernoulli estacionarias"}</option><option value="alternante">{en?"Best expert changes every 15 rounds":"Mejor experto cambia cada 15 rondas"}</option><option value="lider">{en?"Adversary chases leader":"Adversario persigue al líder"}</option></select>
  <label htmlFor="hedge-eta">{en?'Rate η':'Tasa η'}: {num(eta,2)}</label><input id="hedge-eta" type="range" min="0.05" max="2" step="0.05" value={eta} onChange={e=>setEta(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="hedge-round">{en?'Observed rounds':'Rondas observadas'}: {step}</label><input id="hedge-round" type="range" min="0" max={T} step="1" value={step} onChange={e=>setStep(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 540 330" role="img" aria-label={en ? "Probability evolution of six experts and current distribution" : "Evolución de probabilidades de seis expertos y distribución actual"} style={{display:'block',width:'100%',height:'auto'}}>
   {Array.from({length:K},(_,i)=><g key={i}><text x="92" y={34+i*31} textAnchor="end" fill="var(--ink)" fontSize={narrow?20:13}>{`${en?'Expert':'Experto'} ${i+1}`}</text>{history.map((frame,t)=><rect key={t} x={100+t*3.15} y={18+i*31} width="3.2" height="20" fill={COLORS[i]} fillOpacity={.12+.88*frame.prob[i]}/>)}<line x1="100" x2="480" y1={42+i*31} y2={42+i*31} stroke="var(--line)"/></g>)}
   <line x1={100+step*3.15} x2={100+step*3.15} y1="12" y2="199" stroke="var(--ink)" strokeWidth="2"/>
   <text x="100" y="220" fill="var(--ink-2)" fontSize={narrow?20:13}>0</text><text x="480" y="220" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{T}</text>
   {frame.prob.map((p,i)=>{const start=frame.prob.slice(0,i).reduce((a,b)=>a+b,0);return <rect key={i} x={100+380*start} y="245" width={380*p} height="25" fill={COLORS[i]}><title>{`${en?'Expert':'Experto'} ${i+1}: ${pct(p,1)}`}</title></rect>;})}
   <text x="100" y="298" fill="var(--ink-2)" fontSize={narrow?20:13}>{en?'Next-round distribution':'Distribución de la ronda siguiente'}</text>
  </svg>
  <div style={{overflowX:'auto'}}><table><thead><tr><th>{en?"Expert":"Experto"}</th><th>{en?"Current weight":"Peso actual"}</th><th>{en?"Cumulative loss":"Pérdida acumulada"}</th></tr></thead><tbody>{frame.prob.map((p,i)=><tr key={i}><th><span style={{color:COLORS[i]}}>●</span> {i+1}</th><td>{pct(p,1)}</td><td>{frame.cumulative[i]}</td></tr>)}</tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Each row’s intensity represents its weight over time. Mixture regret compares Σ pₜ · ℓₜ with the best fixed expert over observed rounds. The sampled trajectory accumulated {frame.observed} losses; {frame.previous===null?'no observed choice yet':`the last draw chose expert ${frame.previous+1}`}.</> : <>La intensidad de cada fila representa el peso a lo largo del tiempo. El regret de la mezcla compara Σ pₜ · ℓₜ con el mejor experto fijo de las rondas observadas. La trayectoria muestreada acumuló {frame.observed} pérdidas; {frame.previous===null?'aún no hay elección observada':`el último sorteo eligió al experto ${frame.previous+1}`}.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Full-information losses are in [0,1]. The pursuer penalizes the highest-weight expert, breaking ties by index, before seeing the current draw. The bound ln(6)/η + ηt/8 applies to distribution loss and does not alone guarantee each sampled trajectory. In the random case mean losses are 0.16, 0.25, 0.33, 0.41, 0.49 and 0.57. Seed {seed}. Reference: <a href="https://www.stat.berkeley.edu/~bartlett/papers/b-op-16.pdf">Bartlett, online prediction</a>.</> : <>Pérdidas completas en [0,1]. El perseguidor penaliza al experto con mayor peso, con desempates por índice, antes de conocer el sorteo actual. La cota ln(6)/η + ηt/8 corresponde a la pérdida de la distribución, no garantiza por sí sola cada trayectoria muestreada. En el caso aleatorio las pérdidas tienen medias 0,16; 0,25; 0,33; 0,41; 0,49 y 0,57. Semilla {seed}. Referencia: <a href="https://www.stat.berkeley.edu/~bartlett/papers/b-op-16.pdf">Bartlett, predicción en línea</a>.</>}</p>
 </Widget>;
}
export default function HedgeWeightsFlow({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing expert weights.':'Preparando los pesos de los expertos.'}</p>;}
