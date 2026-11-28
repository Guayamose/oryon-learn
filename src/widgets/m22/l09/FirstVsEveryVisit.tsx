import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useEffect,useMemo,useState} from 'react';
import {Widget,num,rng,useNarrow} from '@/widgets/kit';

const REPS=400,SEED=220901,VALUE=2;
type Stats={firstMean:number;everyMean:number;firstMse:number;everyMse:number};
function simulate(episodes:number):Stats{
 const random=rng(SEED);let firstSum=0,everySum=0,firstSquare=0,everySquare=0;
 for(let rep=0;rep<REPS;rep++){
  let sumLengths=0,sumReturns=0;
  for(let ep=0;ep<episodes;ep++){
   let length=1;while(random.uniform()<.5)length++;
   sumLengths+=length;sumReturns+=length*(length+1)/2;
  }
  const first=sumLengths/episodes,every=sumReturns/sumLengths;
  firstSum+=first;everySum+=every;firstSquare+=(first-VALUE)**2;everySquare+=(every-VALUE)**2;
 }
 return {firstMean:firstSum/REPS,everyMean:everySum/REPS,firstMse:firstSquare/REPS,everyMse:everySquare/REPS};
}
function Ready(){
 const en = useWidgetLocale() === 'en';
 const [length,setLength]=useState(4),[episodes,setEpisodes]=useState(5),narrow=useNarrow();
 const stats=useMemo(()=>simulate(episodes),[episodes]);
 const exampleEvery=(length+1)/2,expectedEvery=2-1/(episodes+1);
 const x=(i:number)=>100+360*i/Math.max(1,length),ends=Array.from({length},(_,i)=>i);
 return <Widget layout="bottom" hint={en ? "Review the returns used by each estimator and change the number of episodes." : "Revisa qué retornos usa cada estimador y cambia el número de episodios."} onReset={()=>{setLength(4);setEpisodes(5);}} readouts={<><div>{en ? "True value V(A)" : "Valor verdadero V(A)"}<br/><strong>{num(VALUE,2)}</strong></div><div>{en ? "First visit, illustrated episode" : "Primera visita, episodio ilustrado"}<br/><strong>{num(length,2)}</strong></div><div>{en ? "Every visit, illustrated episode" : "Todas las visitas, episodio ilustrado"}<br/><strong>{num(exampleEvery,2)}</strong></div></>}>
  <label htmlFor="visit-length">{en ? `Illustrated episode length: ${length} steps` : `Longitud del episodio ilustrado: ${length} pasos`}</label><input id="visit-length" type="range" min="1" max="8" value={length} onChange={e=>setLength(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="visit-n">{en ? `Episodes per replicate: ${episodes}` : `Episodios por réplica: ${episodes}`}</label><input id="visit-n" type="range" min="1" max="100" value={episodes} onChange={e=>setEpisodes(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 520 220" role="img" aria-label={en ? "Repeated visits to state A and returns used by the two estimators" : "Visitas repetidas al estado A y retornos usados por los dos estimadores"} style={{display:'block',width:'100%',height:'auto'}}>
   <line x1={x(0)} x2={x(length)} y1="55" y2="55" stroke="var(--ink-2)" strokeWidth="2"/>
   {ends.map(i=><g key={i}><circle cx={x(i)} cy="55" r="16" fill="var(--surface)" stroke="var(--ink-2)" strokeWidth="2"/><text x={x(i)} y="60" textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:14}>A</text><circle cx={x(i)} cy="118" r="6" fill={i===0?'var(--viz-1)':'var(--surface)'} stroke="var(--viz-1)" strokeWidth="2"/><circle cx={x(i)} cy="171" r="6" fill="var(--viz-3)"/><text x={x(i)} y="88" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{length-i}</text></g>)}
   <rect x={x(length)-20} y="40" width="40" height="30" rx="4" fill="var(--surface)" stroke="var(--ink-2)"/><text x={x(length)} y="60" textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:12}>{en ? "end" : "fin"}</text>
   <text x="10" y="123" fill="var(--ink-2)" fontSize={narrow?20:12}>{en ? "first" : "1.ª"}</text><text x="10" y="176" fill="var(--ink-2)" fontSize={narrow?20:12}>{en ? "every" : "todas"}</text><text x="260" y="208" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:12}>{en ? "The number above each visit is its return" : "El número sobre cada visita es su retorno"}</text>
  </svg>
  <div style={{overflowX:'auto'}}><table><thead><tr><th>{en ? "Estimator" : "Estimador"}</th><th>{en ? "Exact expectation" : "Esperanza exacta"}</th><th>{en ? "Simulated mean" : "Media simulada"}</th><th>{en ? "Simulated MSE" : "ECM simulado"}</th></tr></thead><tbody><tr><th>{en ? "First visit" : "Primera visita"}</th><td>{num(VALUE,4)}</td><td>{num(stats.firstMean,4)}</td><td>{num(stats.firstMse,4)}</td></tr><tr><th>{en ? "Every visit" : "Toda visita"}</th><td>{num(expectedEvery,4)}</td><td>{num(stats.everyMean,4)}</td><td>{num(stats.everyMse,4)}</td></tr></tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? `The episode above is one possible trajectory chosen to illustrate visits; the ${REPS} replicates in the table are independent simulations with seed ${SEED}. Each replicate pools all visits from its ${episodes} episodes before dividing.` : `El episodio de arriba es una trayectoria posible elegida para ilustrar las visitas; las ${REPS} réplicas de la tabla son simulaciones independientes con semilla ${SEED}. Cada réplica agrupa todas las visitas de sus ${episodes} episodios antes de dividir.`}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Explicit process: each episode starts in A, each step yields reward 1 and returns to A with probability 1/2 or ends with probability 1/2; γ=1 and duration is almost surely finite. Duration L has mean 2. First visit uses L; every visit in an episode uses (L+1)/2. With n episodes, the expected pooled every-visit mean is 2−1/(n+1), converging to 2. The bias and MSE shown are specific to this process, not a universal rule for all tasks. Source: " : "Proceso explícito: cada episodio empieza en A, cada paso da recompensa 1 y vuelve a A con probabilidad 1/2 o termina con probabilidad 1/2; γ=1 y la duración es finita casi seguramente. Su duración L tiene media 2. Primera visita usa L; toda visita en un episodio usa (L+1)/2. Con n episodios, la esperanza de la media agrupada de todas las visitas es 2−1/(n+1), y converge a 2. El sesgo y el ECM mostrados son propios de este proceso, no una regla universal para todas las tareas. Fuente: "} <a href="https://web.eecs.umich.edu/~baveja/Papers/Replace.pdf">{en ? "Singh and Sutton, 1996" : "Singh y Sutton, 1996"}</a>.</p>
 </Widget>;
}
export default function FirstVsEveryVisit({ locale: localeOverride }: { locale?: Locale } = {}){const en = useWidgetLocale(localeOverride) === 'en';const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>{en ? "Preparing visits." : "Preparando las visitas."}</p>;}
