import {useEffect,useMemo,useState} from 'react';
import {Segmented,Slider,Widget,num,rng,useNarrow} from '@/widgets/kit';

const T=600, REPS=120, STRIDE=5;
const NAMES=['UCB acumulado','UCB con ventana','UCB descontado','EXP3'];
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];
type Mode='salto'|'suave';
type Point={mean:number;se:number};
function means(t:number,mode:Mode):[number,number]{
 const d=mode==='salto'?(t<T/2?.25:-.25):.25*Math.cos(4*Math.PI*t/(T-1));
 return [.5+d,.5-d];
}

// Comparten las dos recompensas potenciales de cada ronda; EXP3 usa otro flujo.
function simulate(mode:Mode,window:number,discount:number,seed:number):Point[][]{
 const slots=T/STRIDE+1,sums=NAMES.map(()=>Array(slots).fill(0) as number[]),squares=NAMES.map(()=>Array(slots).fill(0) as number[]);
 for(let rep=0;rep<REPS;rep++){
  const env=rng(seed+rep*1031), rewards:[number,number][]=[];
  for(let t=0;t<T;t++){const p=means(t,mode);rewards.push([env.uniform()<p[0]?1:0,env.uniform()<p[1]?1:0]);}
  for(let method=0;method<4;method++){
   const count=[0,0],sum=[0,0],arms:number[]=[],observed:number[]=[],estimatedLoss=[0,0];
   const choice=rng(seed+1000000+rep*1031);let regret=0;
   for(let t=0;t<T;t++){
    if(method===1&&t>window){const old=arms[t-window-1];count[old]--;sum[old]-=observed[t-window-1];}
    if(method===2){for(let a=0;a<2;a++){count[a]*=discount;sum[a]*=discount;}}
    let action=0,prob=1;
    if(method===3){
     const minLoss=Math.min(...estimatedLoss),w0=Math.exp(-.05*(estimatedLoss[0]-minLoss)),w1=Math.exp(-.05*(estimatedLoss[1]-minLoss));
     const p0=.05/2+.95*w0/(w0+w1);action=choice.uniform()<p0?0:1;prob=action===0?p0:1-p0;
    }else if(count[0]===0)action=0;
    else if(count[1]===0)action=1;
    else {
     const scale=method===1?Math.min(t,window):method===2?count[0]+count[1]:t;
     const score=(a:number)=>sum[a]/count[a]+Math.sqrt(2*Math.log(1+scale)/count[a]);
     action=score(0)>=score(1)?0:1;
    }
    const reward=rewards[t][action], p=means(t,mode);
    regret+=Math.max(p[0],p[1])-p[action];
    if(method===3)estimatedLoss[action]+=(1-reward)/prob;
    else {count[action]++;sum[action]+=reward;arms.push(action);observed.push(reward);}
    if((t+1)%STRIDE===0){const slot=(t+1)/STRIDE;sums[method][slot]+=regret;squares[method][slot]+=regret*regret;}
   }
  }
 }
 return sums.map((row,a)=>row.map((v,i)=>({mean:v/REPS,se:Math.sqrt(Math.max(0,(squares[a][i]-v*v/REPS)/(REPS-1))/REPS)})));
}

function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const names=en?['Cumulative UCB','Windowed UCB','Discounted UCB','EXP3']:NAMES;
 const [mode,setMode]=useState<Mode>('salto'),[window,setWindow]=useState(60),[discount,setDiscount]=useState(.97),[seed,setSeed]=useState(22500);
 const data=useMemo(()=>simulate(mode,window,discount,seed),[mode,window,discount,seed]);const narrow=useNarrow();
 const ymax=Math.max(1,...data.flat().map(p=>p.mean))*1.1;
 const x=(t:number)=>58+465*t/T,yp=(p:number)=>148-110*p,yr=(v:number)=>224-175*v/ymax;
 return <Widget layout="bottom" hint={en ? "Change the pattern and memory. Compare loss against the best arm each round." : "Cambia el patrón y la memoria. Compara la pérdida frente al mejor brazo en cada ronda."} onReset={()=>{setMode('salto');setWindow(60);setDiscount(.97);setSeed(22500);}}
  controls={<><Segmented label={en ? "Evolution of means" : "Evolución de las medias"} value={mode} onChange={v=>setMode(v as Mode)} options={[{value:'salto',label:en?'abrupt':'salto'},{value:'suave',label:en?'smooth':'suave'}]}/><Slider label={en ? "Window, rounds" : "Ventana, rondas"} value={window} min={10} max={200} step={10} onChange={setWindow}/><Slider label={en ? "Discount factor" : "Factor de descuento"} value={discount} min={.9} max={1} step={.01} onChange={setDiscount} format={v=>num(v,2)}/><button type="button" onClick={()=>setSeed(v=>v+1)}>{en?'New seed':'Nueva semilla'}</button></>}
  readouts={<>{names.map((name,i)=>{const p=data[i][T/STRIDE];return <div key={name}>{name}<br/><strong>{num(p.mean,1)} ± {num(1.96*p.se,1)}</strong></div>;})}</>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Reward probability by round':'Probabilidad de recompensa por ronda'}</div>
  <svg viewBox="0 0 555 190" role="img" aria-label={en ? "True reward probabilities of both arms" : "Probabilidades reales de recompensa de los dos brazos"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={yp(v)} y2={yp(v)} stroke="var(--viz-grid)"/><text x="50" y={yp(v)+4} textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{num(v,1)}</text></g>)}
   {[0,1].map(a=><polyline key={a} points={Array.from({length:T},(_,t)=>`${x(t+1)},${yp(means(t,mode)[a])}`).join(' ')} fill="none" stroke={COLORS[a]} strokeWidth="3" strokeDasharray={a?'8 4':undefined}/>)}
   <text x="58" y="176" fill="var(--ink-2)" fontSize={narrow?20:12}>1</text><text x="523" y="176" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:12}>{T} {en?'rounds':'rondas'}</text>
  </svg>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Probabilities: solid line arm A; dashed line arm B. They are visible to study the environment, not to the policies.':"Probabilidades: línea continua brazo A; línea discontinua brazo B. Son visibles para estudiar el entorno, no para las políticas."}</p>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Mean dynamic pseudo-regret':'Pseudorregret dinámico medio'}</div>
  <svg viewBox="0 0 555 265" role="img" aria-label={en ? "Mean dynamic pseudo-regret of the four algorithms" : "Pseudorregret dinámico medio de los cuatro algoritmos"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={yr(v*ymax)} y2={yr(v*ymax)} stroke="var(--viz-grid)"/><text x="50" y={yr(v*ymax)+4} textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{num(v*ymax,0)}</text></g>)}
   {data.map((row,a)=><polyline key={NAMES[a]} points={row.map((p,i)=>`${x(i*STRIDE)},${yr(p.mean)}`).join(' ')} fill="none" stroke={COLORS[a]} strokeWidth="3" strokeDasharray={a===0?undefined:a===1?'8 4':a===2?'2 3':'9 3 2 3'}/>)}
   <text x="58" y="252" fill="var(--ink-2)" fontSize={narrow?20:12}>0</text><text x="523" y="252" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:12}>{T} {en?'rounds':'rondas'}</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{names.map((name,i)=><span key={name}><svg width="22" height="8" aria-hidden="true" style={{marginRight:6}}><line x1="0" x2="22" y1="4" y2="4" stroke={COLORS[i]} strokeWidth="3" strokeDasharray={i===0?undefined:i===1?'8 4':i===2?'2 3':'9 3 2 3'}/></svg>{name}</span>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Model: independent Bernoulli rewards conditional on means. With a jump, A goes from 0.75 to 0.25 after round 300 and B does the reverse; smoothly, p(A)=0.5+0.25 cos(4πt/599) and p(B)=1−p(A), with t starting at 0. All four methods share potential rewards by round and arm. The curve sums the difference between that round’s largest mean and chosen mean, not realized reward differences. Readouts are mean ± 1.96 standard errors over {REPS} replicates, a pointwise approximation with seed {seed}.</> : <>Modelo: recompensas Bernoulli independientes condicionadas a las medias. En el salto, A pasa de 0,75 a 0,25 tras la ronda 300 y B hace lo contrario; en modo suave, p(A)=0,5+0,25 cos(4πt/599) y p(B)=1−p(A), con t desde 0. Los cuatro métodos comparten las recompensas potenciales por ronda y brazo. La curva suma la diferencia entre la mayor media de esa ronda y la media elegida; no es la diferencia de recompensas realizadas. Las lecturas son media ± 1,96 errores estándar en {REPS} réplicas, aproximación puntual con semilla {seed}.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The three UCB rules use observed mean plus √(2 ln(1+N)/n): N is cumulative rounds, effective window size or discounted observation count, respectively. An unobserved arm is explored first, with ties favoring the lower index. Windowing removes observations older than {window} rounds; discounting multiplies previous counts and rewards by {num(discount,2)} before each decision. EXP3 uses η=0.05, uniform mixing 0.05 and losses 1−reward; it retains all history. These are explicit comparison rules, not dynamic-regret guarantees or proof that one always wins.</> : <>Las tres reglas UCB usan media observada más √(2 ln(1+N)/n): N es el número de rondas acumuladas, el tamaño efectivo de ventana o el número de observaciones descontadas, respectivamente. Si un brazo no tiene observaciones se explora primero, con desempate por índice menor. En ventana se eliminan observaciones de más de {window} rondas; en descuento los conteos y premios previos se multiplican por {num(discount,2)} antes de cada decisión. EXP3 usa η=0,05, mezcla uniforme 0,05 y pérdidas 1−recompensa; mantiene toda la historia. Son reglas explícitas de comparación, no garantías de regret dinámico ni prueba de que alguna siempre gane.</>}</p>
 </Widget>;
}
export default function NonstationaryTracking({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing nonstationary trajectories.':'Preparando las trayectorias no estacionarias.'}</p>}
