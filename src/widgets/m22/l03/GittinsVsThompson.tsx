import {useEffect,useMemo,useState} from 'react';
import {Slider,Widget,num,rng,useNarrow} from '@/widgets/kit';

const TRUNCATION=10, ROUNDS=24, REPS=128;
const LABELS=['Gittins truncado','Thompson','UCB1'];
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];

// Calibración por retirada. El subsidio y el brazo duran como máximo H rondas.
export function truncatedIndex(a:number,b:number,discount:number,horizon=TRUNCATION):number {
 let lo=0,hi=1;
 const annuity=Array.from({length:horizon+1},(_,h)=>discount===1?h:(1-discount**h)/(1-discount));
 for(let iteration=0;iteration<25;iteration++){
  const subsidy=(lo+hi)/2;
  let next=new Float64Array(horizon+1);
  for(let depth=horizon-1;depth>=0;depth--){
   const current=new Float64Array(depth+1), remaining=horizon-depth;
   for(let successes=0;successes<=depth;successes++){
    const p=(a+successes)/(a+b+depth);
    const playing=p+discount*(p*next[successes+1]+(1-p)*next[successes]);
    current[successes]=Math.max(subsidy*annuity[remaining],playing);
   }
   next=current;
  }
  if(next[0]>subsidy*annuity[horizon]+1e-12)lo=subsidy;else hi=subsidy;
 }
 return (lo+hi)/2;
}

function betaSample(a:number,b:number,random:ReturnType<typeof rng>):number {
 let x=0,y=0;
 for(let i=0;i<a;i++)x-=Math.log(Math.max(random.uniform(),1/4294967296));
 for(let i=0;i<b;i++)y-=Math.log(Math.max(random.uniform(),1/4294967296));
 return x/(x+y);
}
type Result={mean:number[][];se:number[];example:number[][];truth:number[];indices:number[][]};
function simulate(discount:number):Result {
 const sums=LABELS.map(()=>Array(ROUNDS).fill(0) as number[]), squares=LABELS.map(()=>0);
 const examples=LABELS.map(()=>[] as number[]),indices:number[][]=[];
 let truth:number[]=[];
 const cache=new Map<string,number>();
 const idx=(a:number,b:number)=>{const key=`${a}:${b}`;let v=cache.get(key);if(v===undefined){v=truncatedIndex(a,b,discount);cache.set(key,v);}return v;};
 for(let rep=0;rep<REPS;rep++)for(let policy=0;policy<3;policy++){
  const environment=rng(302100+rep*761), means=[environment.uniform(),environment.uniform()];
  const draws=[rng(800000+rep*509),rng(1200000+rep*509)],choice=rng(1700000+rep*509);
  const successes=[0,0], failures=[0,0];let total=0;
  if(rep===0)truth=means;
  for(let t=0;t<ROUNDS;t++){
   let arm:number;
   if(policy===0){const a=idx(1+successes[0],1+failures[0]),b=idx(1+successes[1],1+failures[1]);arm=a>=b?0:1;if(rep===0)indices.push([a,b]);}
   else if(policy===1){const a=betaSample(1+successes[0],1+failures[0],choice),b=betaSample(1+successes[1],1+failures[1],choice);arm=a>=b?0:1;}
   else if(t<2)arm=t;
   else {const score=(i:number)=>successes[i]/(successes[i]+failures[i])+Math.sqrt(2*Math.log(t+1)/(successes[i]+failures[i]));arm=score(0)>=score(1)?0:1;}
   const reward=draws[arm].uniform()<means[arm]?1:0;
   successes[arm]+=reward;failures[arm]+=1-reward;
   total+=discount**t*reward;sums[policy][t]+=total;
   if(rep===0)examples[policy].push(arm);
  }
  squares[policy]+=total*total;
 }
 const means=sums.map(row=>row.map(v=>v/REPS));
 const se=squares.map((s,i)=>Math.sqrt(Math.max(0,(s-REPS*means[i][ROUNDS-1]**2)/(REPS-1))/REPS));
 return {mean:means,se,example:examples,truth,indices};
}

function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const [discount,setDiscount]=useState(.9),[round,setRound]=useState(1);const narrow=useNarrow();
 const result=useMemo(()=>simulate(discount),[discount]);
 const ymax=Math.max(.1,...result.mean.map(row=>row[ROUNDS-1]))*1.1;
 const x=(t:number)=>58+465*(t-1)/(ROUNDS-1),y=(v:number)=>225-170*v/ymax;
 return <Widget layout="bottom" hint={en ? "Change discounting and step through one replicate: compare choices and mean discounted reward." : "Cambia el descuento y recorre una réplica: compara decisiones y recompensa descontada media."} onReset={()=>{setDiscount(.9);setRound(1)}}
  controls={<><Slider label={en ? "Discount factor γ" : "Factor de descuento γ"} value={discount} min={.5} max={.99} step={.01} onChange={setDiscount} format={v=>num(v,2)}/><Slider label={en ? "Replicate round" : "Ronda de la réplica"} value={round} min={1} max={ROUNDS} step={1} onChange={setRound}/></>}
  readouts={<>{LABELS.map((label,i)=><div key={label}>{label}<br/><strong>{num(result.mean[i][ROUNDS-1],2)} ± {num(1.96*result.se[i],2)}</strong></div>)}</>}>
  <div style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Mean cumulative discounted reward':'Recompensa descontada acumulada media'}</div>
  <svg viewBox="0 0 555 270" role="img" aria-label={en ? "Comparison of cumulative discounted reward for three policies" : "Comparación de recompensa acumulada descontada de tres políticas"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={y(v*ymax)} y2={y(v*ymax)} stroke="var(--viz-grid)"/><text x="50" y={y(v*ymax)+4} textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{num(v*ymax,1)}</text></g>)}
   {result.mean.map((row,i)=><polyline key={LABELS[i]} points={row.map((v,t)=>`${x(t+1)},${y(v)}`).join(' ')} fill="none" stroke={COLORS[i]} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/>)}
   <line x1={x(round)} x2={x(round)} y1="45" y2="225" stroke="var(--ink-2)" strokeDasharray="3 4"/><text x="58" y="251" fontSize={narrow?20:12} fill="var(--ink-2)">1</text><text x="523" y="251" textAnchor="end" fontSize={narrow?20:12} fill="var(--ink-2)">{ROUNDS} {en?'rounds':'rondas'}</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}>{LABELS.map((label,i)=><span key={label}><span aria-hidden="true" style={{display:'inline-block',width:20,marginRight:6,verticalAlign:'middle',borderTop:`3px ${i===0?'solid':i===1?'dashed':'dotted'} ${COLORS[i]}`}}/>{label}</span>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}>{en ? <>Replicate 1, round {round}: {LABELS.map((label,i)=>`${label}: arm ${result.example[i][round-1]+1}`).join(' · ')}. Truncated indices before choosing: {num(result.indices[round-1][0],3)} and {num(result.indices[round-1][1],3)}.</> : <>Réplica 1, ronda {round}: {LABELS.map((label,i)=>`${label}: brazo ${result.example[i][round-1]+1}`).join(' · ')}. Índices truncados antes de elegir: {num(result.indices[round-1][0],3)} y {num(result.indices[round-1][1],3)}.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Model: two independent Beta(1,1) probabilities drawn at the start of each replicate; independent Bernoulli rewards conditional on them. In replicate 1 they are {num(result.truth[0],3)} and {num(result.truth[1],3)}; policies cannot see them. Reward sequences are shared by arm and pull number. Readouts are means over {REPS} replicates ± 1.96 standard errors, without multiple-comparison correction.</> : <>Modelo: dos probabilidades independientes Beta(1,1), extraídas al comienzo de cada réplica; recompensas Bernoulli independientes condicionadas a ellas. En la réplica 1 son {num(result.truth[0],3)} y {num(result.truth[1],3)}; las políticas no las ven. Se comparten las secuencias de recompensas por brazo y número de tirada. Las lecturas son medias sobre {REPS} réplicas ± 1,96 errores estándar, sin corrección por comparaciones múltiples.</>}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The index is calibrated with a stopping problem truncated to {TRUNCATION} rounds, including the retirement subsidy. It approximates the infinite index and does not guarantee optimality in this finite run. It is recalculated with that horizon after every observation; an arm may be chosen again. Gittins’ theorem requires independent arms that do not evolve while idle and geometric discounting. UCB1 initializes each arm; ties favor lower indices. Source: <a href="https://doi.org/10.1111/j.2517-6161.1979.tb01068.x">Gittins (1979)</a>.</> : <>El índice se calibra con un problema de parada truncado a {TRUNCATION} rondas, también para el subsidio de retirada. Es una aproximación, no el índice infinito ni una garantía de optimalidad para esta partida finita. Se recalcula con ese horizonte tras cada observación; un brazo puede volver a elegirse. El teorema de Gittins requiere brazos independientes, sin evolución mientras descansan y descuento geométrico. UCB1 inicializa cada brazo; empates por índice menor. Fuente: <a href="https://doi.org/10.1111/j.2517-6161.1979.tb01068.x">Gittins (1979)</a>.</>}</p>
 </Widget>;
}
export default function GittinsVsThompson({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the bandit trajectories.':'Preparando las trayectorias de los bandidos.'}</p>}
