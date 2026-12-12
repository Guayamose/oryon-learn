import {useEffect,useMemo,useState} from 'react';
import {Widget,num,rng,useNarrow} from '@/widgets/kit';

const K=3,T=320,REPS=120,SEED=220502,ETA=Math.sqrt(2*Math.log(K)/(K*T));
type Environment={losses:number[][];ucb:number[];best:number[];actions:number[]};
function adversary():Environment{
 const counts=Array(K).fill(0) as number[],rewards=Array(K).fill(0) as number[],expertLoss=Array(K).fill(0) as number[];
 const losses:number[][]=[],ucb=[0],best=[0],actions:number[]=[];
 for(let t=1;t<=T;t++){
  let action=counts.indexOf(0);
  if(action<0){const index=counts.map((n,i)=>rewards[i]/n+Math.sqrt(2*Math.log(t)/n));action=index.indexOf(Math.max(...index));}
  // Esta secuencia se fija con UCB virtual antes de lanzar ninguna réplica de EXP3.
  const loss=Array.from({length:K},(_,i)=>i===action?1:0);losses.push(loss);actions.push(action);
  counts[action]++;rewards[action]+=1-loss[action];loss.forEach((v,i)=>{expertLoss[i]+=v;});
  best.push(Math.min(...expertLoss));ucb.push(t-best[t]);
 }
 return {losses,ucb,best,actions};
}
function exp3(env:Environment,seed:number){
 const random=rng(seed),logWeight=Array(K).fill(0) as number[],regret=[0];let total=0;
 for(let t=0;t<T;t++){
  const max=Math.max(...logWeight),weight=logWeight.map(v=>Math.exp(v-max)),sum=weight.reduce((a,b)=>a+b,0),p=weight.map(v=>v/sum);
  if(p.some(v=>v===0))throw new Error('Precisión insuficiente para mantener soporte positivo');
  const u=random.uniform();let cdf=0,action=K-1;for(let i=0;i<K;i++){cdf+=p[i];if(u<cdf){action=i;break;}}
  const loss=env.losses[t][action];total+=loss;logWeight[action]-=ETA*loss/p[action];regret.push(total-env.best[t+1]);
 }
 return regret;
}
function collection(env:Environment){const runs=Array.from({length:REPS},(_,i)=>exp3(env,SEED+i));const average=Array.from({length:T+1},(_,t)=>runs.reduce((s,r)=>s+r[t],0)/REPS);return {runs,average};}
function LegendLine({color,dash}:{color:string;dash?:string}){return <svg aria-hidden="true" width="28" height="10" viewBox="0 0 28 10" style={{verticalAlign:'middle'}}><line x1="1" y1="5" x2="27" y2="5" stroke={color} strokeWidth="3" strokeDasharray={dash}/></svg>;}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [step,setStep]=useState(T),[rep,setRep]=useState(0),narrow=useNarrow();
 const env=useMemo(adversary,[]),data=useMemo(()=>collection(env),[env]);
 const sample=data.runs[rep],all=[...env.ucb,...sample,...data.average],min=Math.min(0,...all),max=Math.max(1,...all),span=max-min;
 const px=(t:number)=>62+420*t/T,py=(value:number)=>240-195*(value-min)/span;
 const path=(values:number[])=>values.map((v,i)=>`${i?'L':'M'}${px(i).toFixed(2)},${py(v).toFixed(2)}`).join(' ');
 const bound=Math.log(K)/ETA+ETA*K*T/2;
 return <Widget layout="bottom" hint={en ? "Compare one trajectory with the average and step through the same loss sequence." : "Compara una trayectoria con el promedio y recorre la misma secuencia de pérdidas."} onReset={()=>{setStep(T);setRep(0);}} readouts={<><div>{en?"UCB regret":"Regret de UCB"}<br/><strong>{num(env.ucb[step],1)}</strong></div><div>{en?"EXP3, one seed":"EXP3, una semilla"}<br/><strong>{num(sample[step],1)}</strong></div><div>{en?'EXP3, mean of':'EXP3, media de'} {REPS}<br/><strong>{num(data.average[step],1)}</strong></div></>}>
  <label htmlFor="adversary-round">{en?'Observed rounds':'Rondas observadas'}: {step}</label><input id="adversary-round" type="range" min="0" max={T} value={step} onChange={e=>setStep(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="adversary-rep">{en?'EXP3 trajectory: seed':'Trayectoria EXP3: semilla'} {SEED+rep}</label><input id="adversary-rep" type="range" min="0" max={REPS-1} value={rep} onChange={e=>setRep(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 520 295" role="img" aria-label={en ? "Regret of UCB, one EXP3 trajectory and mean EXP3 on the same sequence" : "Regret de UCB, de una trayectoria EXP3 y de la media de EXP3 sobre la misma secuencia"} style={{display:'block',width:'100%',height:'auto'}}>
   <line x1="62" x2="482" y1={py(0)} y2={py(0)} stroke="var(--line)"/>
   <path d={path(env.ucb)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={path(sample)} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 4"/><path d={path(data.average)} fill="none" stroke="var(--viz-3)" strokeWidth="3" strokeDasharray="10 3 2 3"/>
   <line x1={px(step)} x2={px(step)} y1="40" y2="240" stroke="var(--ink-2)" strokeDasharray="3 3"/>
   <text x="54" y="45" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(max,0)}</text><text x="54" y="240" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{num(min,0)}</text><text x="62" y="263" fill="var(--ink-2)" fontSize={narrow?20:13}>0</text><text x="482" y="263" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:13}>{T}</text><text x="272" y="287" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{en?'Rounds':'Rondas'}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <><LegendLine color="var(--viz-1)"/> deterministic UCB; <LegendLine color="var(--viz-2)" dash="5 4"/> one EXP3 trajectory; <LegendLine color="var(--viz-3)" dash="10 3 2 3"/> mean over {REPS} seeds. In the displayed prefix the best fixed arm accumulated {env.best[step]} losses.</> : <><LegendLine color="var(--viz-1)"/> UCB determinista; <LegendLine color="var(--viz-2)" dash="5 4"/> una trayectoria EXP3; <LegendLine color="var(--viz-3)" dash="10 3 2 3"/> media de {REPS} semillas. En el prefijo mostrado, el mejor brazo fijo acumuló {env.best[step]} pérdidas.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>First virtual UCB is simulated and each round assigns loss 1 to its predictable action and 0 to the others. All EXP3 replicates then receive that same sequence without the adversary seeing their draws. UCB incurs {step} losses and the best fixed arm at most t/3, so its regret is at least 2t/3. EXP3 regret uses the best fixed arm for each prefix and can be negative. The theoretical expected-regret bound at horizon {T}, not for one trajectory, is ln(3)/η + η·3·{T}/2 = {num(bound,2)}; η = {num(ETA,4)}. The seed average is a finite experiment, not an asymptotic proof. See <a href="https://homepages.math.uic.edu/~lreyzin/papers/auer02.pdf">Auer and colleagues</a>.</> : <>Primero se simula UCB virtual y se fija en cada ronda una pérdida 1 para su acción predecible y 0 para las demás. Después todas las réplicas de EXP3 reciben esa misma secuencia, sin que el adversario vea sus sorteos. UCB incurre en {step} pérdidas, y el mejor brazo fijo en como mucho t/3: su regret es al menos 2t/3. El regret de EXP3 se calcula frente al mejor fijo de cada prefijo y puede ser negativo. La cota teórica para su regret esperado al horizonte {T}, no para una trayectoria, es ln(3)/η + η·3·{T}/2 = {num(bound,2)}; η = {num(ETA,4)}. La media de semillas es un experimento finito, no una prueba asintótica. Véase <a href="https://homepages.math.uic.edu/~lreyzin/papers/auer02.pdf">Auer y colaboradores</a>.</>}</p>
 </Widget>;
}
export default function AdversaryVsUcb({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the precommitted sequence.':'Preparando la secuencia precomprometida.'}</p>;}
