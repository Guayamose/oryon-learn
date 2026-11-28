import {useEffect,useMemo,useState} from 'react';
import {Player,Slider,Widget,num,pct,rng,useNarrow,useStepper} from '@/widgets/kit';

const T=300;
type Arm={i00:number;i01:number;i11:number;b0:number;b1:number;count:number};
type Frame={regret:number;clicks:number;counts:[number,number];last:number|null};
type Run={contexts:number[];probabilities:[number,number][];frames:Frame[][]};

function newArm(precision:number):Arm{return {i00:1/precision,i01:0,i11:1/precision,b0:0,b1:0,count:0};}
function prediction(arm:Arm,x:number):[number,number]{
 const z0=arm.i00+arm.i01*x,z1=arm.i01+arm.i11*x;
 return [z0*arm.b0+z1*arm.b1,Math.max(0,z0+x*z1)];
}
function update(arm:Arm,x:number,reward:number){
 const z0=arm.i00+arm.i01*x,z1=arm.i01+arm.i11*x,d=1+z0+x*z1;
 arm.i00-=z0*z0/d;arm.i01-=z0*z1/d;arm.i11-=z1*z1/d;
 arm.b0+=reward;arm.b1+=reward*x;arm.count++;
}

function run(seed:number,alpha:number,prior:number,drift:number):Run{
 const env=rng(seed),contexts:number[]=[],probabilities:[number,number][]=[],outcomes:[number,number][]=[];
 for(let t=0;t<T;t++){
  const x=env.uniform()<.5?-1:1,signal=.25*x*(1-2*drift*t/(T-1));
  const p:[number,number]=[.5+signal,.5-signal];
  contexts.push(x);probabilities.push(p);outcomes.push([env.uniform()<p[0]?1:0,env.uniform()<p[1]?1:0]);
 }
 const frames:Frame[][]=[];
 for(let policy=0;policy<2;policy++){
  const arms=[newArm(policy===0?1:1/(prior*prior)),newArm(policy===0?1:1/(prior*prior))];
  const random=rng(seed+19031);let regret=0,clicks=0;
  const steps:Frame[]=[{regret:0,clicks:0,counts:[0,0],last:null}];
  for(let t=0;t<T;t++){
   const x=contexts[t],scores=arms.map(arm=>{const [mean,variance]=prediction(arm,x);return policy===0?mean+alpha*Math.sqrt(variance):mean+Math.sqrt(variance)*random.normal();});
   const a=scores[0]>=scores[1]?0:1,reward=outcomes[t][a];
   regret+=Math.max(...probabilities[t])-probabilities[t][a];clicks+=reward;update(arms[a],x,reward);
   steps.push({regret,clicks,counts:[arms[0].count,arms[1].count],last:a});
  }
  frames.push(steps);
 }
 return {contexts,probabilities,frames};
}

function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [alpha,setAlpha]=useState(.5),[prior,setPrior]=useState(1),[drift,setDrift]=useState(.7),[seed,setSeed]=useState(22401);
 const history=useMemo(()=>run(seed,alpha,prior,drift),[seed,alpha,prior,drift]);
 const stepper=useStepper(T+1,{interval:120,startAtEnd:true});const n=stepper.step,narrow=useNarrow();
 const end=Math.max(1,...history.frames.map(frames=>frames[T].regret))*1.05;
 const sx=(t:number)=>58+465*t/T,sy=(v:number)=>228-175*v/end;
 const labels=['LinUCB',en?'Linear Thompson':'Thompson lineal'], colors=['var(--viz-1)','var(--viz-2)'];
 return <Widget layout="bottom" hint={en ? "Step through the simulation; change exploration and drift to observe its decisions." : "Recorre la simulación; modifica la exploración y la deriva para observar sus decisiones."} onReset={()=>{setAlpha(.5);setPrior(1);setDrift(.7);setSeed(22401);stepper.reset();stepper.setStep(T);}}
  controls={<><Slider label={en ? "LinUCB exploration α" : "Exploración α de LinUCB"} value={alpha} min={0} max={2} step={.05} onChange={setAlpha} format={v=>num(v,2)}/><Slider label={en ? "Thompson prior standard deviation" : "Desviación previa de Thompson"} value={prior} min={.25} max={2} step={.05} onChange={setPrior} format={v=>num(v,2)}/><Slider label={en ? "Drift intensity" : "Intensidad de deriva"} value={drift} min={0} max={1} step={.05} onChange={setDrift} format={v=>num(v,2)}/><button type="button" onClick={()=>{setSeed(v=>v+1);stepper.reset();stepper.setStep(T);}}>{en?'New seed':'Nueva semilla'}</button></>}
  readouts={<>{labels.map((name,i)=>{const f=history.frames[i][n];return <div key={name}>{name}<br/><strong>{n?pct(f.clicks/n,1):(en?'No decisions':'Sin decisiones')}</strong><br/><span>{n?en ? `${f.clicks} clicks in ${n} decisions` : `${f.clicks} clics en ${n} decisiones`:''}</span></div>;})}</>}>
  <Player stepper={stepper} label={s=>`${en?'Decisions':'Decisiones'} ${s} / ${T}`}/>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Cumulative dynamic pseudo-regret on this trajectory':'Pseudorregret dinámico acumulado en esta trayectoria'}</div>
  <svg viewBox="0 0 555 270" role="img" aria-label={en ? "Cumulative dynamic pseudo-regret of LinUCB and linear Thompson" : "Pseudorregret dinámico acumulado de LinUCB y Thompson lineal"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={sy(v*end)} y2={sy(v*end)} stroke="var(--viz-grid)"/><text x="50" y={sy(v*end)+4} textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{num(v*end,1)}</text></g>)}
   {history.frames.map((frames,i)=><polyline key={labels[i]} points={frames.slice(0,n+1).map((v,t)=>`${sx(t)},${sy(v.regret)}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="3" strokeDasharray={i===1?'8 4':undefined}/>)}
   <text x="58" y="253" fontSize={narrow?20:12} fill="var(--ink-2)">0</text><text x="523" y="253" textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{T} {en?'decisions':'decisiones'}</text>
  </svg>
  <div style={{display:'flex',gap:'0.5rem 1.5rem',flexWrap:'wrap',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{labels.map((name,i)=><span key={name}><span aria-hidden="true" style={{display:'inline-block',width:20,borderTop:`3px ${i?'dashed':'solid'} ${colors[i]}`,verticalAlign:'middle',marginRight:6}}/>{name}: {history.frames[i][n].counts[0]} {en?'of article A and':'del artículo A y'} {history.frames[i][n].counts[1]} {en?'of B':'del B'}</span>)}</div>
  {n>0&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{en ? <>Last context: {history.contexts[n-1]===1?'positive profile':'negative profile'}. True click probabilities A and B: {pct(history.probabilities[n-1][0],1)} and {pct(history.probabilities[n-1][1],1)}. Choices: LinUCB {history.frames[0][n].last===0?'A':'B'}; Thompson {history.frames[1][n].last===0?'A':'B'}.</> : <>Último contexto: {history.contexts[n-1]===1?'perfil positivo':'perfil negativo'}. Probabilidades reales de clic A y B: {pct(history.probabilities[n-1][0],1)} y {pct(history.probabilities[n-1][1],1)}. Elecciones: LinUCB {history.frames[0][n].last===0?'A':'B'}; Thompson {history.frames[1][n].last===0?'A':'B'}.</>}</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Explicit model: x is −1 or 1 with equal probability; for decision t from 0, p(A)=0.5+0.25x·(1−2·drift·t/299) and p(B)=1−p(A). Clicks are Bernoulli. Both methods receive the same context and potential rewards per round and article; seed {seed}. For each context the curve sums the gap between the best article’s probability that round and the chosen one’s. This is dynamic pseudo-regret, not a difference in realized clicks.</> : <>Modelo explícito: x vale −1 o 1 con igual probabilidad; para la decisión t desde 0, p(A)=0,5+0,25x·(1−2·deriva·t/299) y p(B)=1−p(A). Los clics son Bernoulli. Ambos métodos reciben el mismo contexto y las mismas recompensas potenciales por ronda y artículo; semilla {seed}. La curva suma, para cada contexto, la diferencia entre la probabilidad del mejor artículo en esa ronda y la del elegido. Es un pseudorregret dinámico, no una diferencia de clics realizados.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? 'Each article separately fits a linear model with features φ=[1,x]. LinUCB uses ridge with initial precision 1 and bonus α√(φᵀA⁻¹φ). Thompson uses a zero-mean Gaussian prior with variance equal to the chosen deviation squared, updating as if Gaussian noise had variance 1: this is a working posterior, not the exact posterior for Bernoulli clicks. Both accumulate all data without forgetting; with drift the stationary guarantee does not directly apply. Control changes recompute the entire trajectory.' : "Cada artículo ajusta por separado un modelo lineal de características φ=[1,x]. LinUCB usa ridge con precisión inicial 1 y bonus α√(φᵀA⁻¹φ). Thompson usa un prior gaussiano de media cero y varianza igual al cuadrado de la desviación elegida, y actualiza como si el ruido fuera gaussiano de varianza 1: es un posterior de trabajo, no el posterior exacto de clics Bernoulli. Los dos acumulan todos los datos sin olvidar; con deriva no se aplica directamente la garantía estacionaria. Los cambios del control recalculan la trayectoria completa."}</p>
 </Widget>;
}
export default function ContextualNewsReplay({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the reproducible recommender.':'Preparando el recomendador reproducible.'}</p>}
