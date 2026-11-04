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
 const [length,setLength]=useState(4),[episodes,setEpisodes]=useState(5),narrow=useNarrow();
 const stats=useMemo(()=>simulate(episodes),[episodes]);
 const exampleEvery=(length+1)/2,expectedEvery=2-1/(episodes+1);
 const x=(i:number)=>100+360*i/Math.max(1,length),ends=Array.from({length},(_,i)=>i);
 return <Widget layout="bottom" hint="Revisa qué retornos usa cada estimador y cambia el número de episodios." onReset={()=>{setLength(4);setEpisodes(5);}} readouts={<><div>Valor verdadero V(A)<br/><strong>{num(VALUE,2)}</strong></div><div>Primera visita, episodio ilustrado<br/><strong>{num(length,2)}</strong></div><div>Todas las visitas, episodio ilustrado<br/><strong>{num(exampleEvery,2)}</strong></div></>}>
  <label htmlFor="visit-length">Longitud del episodio ilustrado: {length} pasos</label><input id="visit-length" type="range" min="1" max="8" value={length} onChange={e=>setLength(Number(e.target.value))} style={{width:'100%'}}/>
  <label htmlFor="visit-n">Episodios por réplica: {episodes}</label><input id="visit-n" type="range" min="1" max="100" value={episodes} onChange={e=>setEpisodes(Number(e.target.value))} style={{width:'100%'}}/>
  <svg viewBox="0 0 520 220" role="img" aria-label="Visitas repetidas al estado A y retornos usados por los dos estimadores" style={{display:'block',width:'100%',height:'auto'}}>
   <line x1={x(0)} x2={x(length)} y1="55" y2="55" stroke="var(--ink-2)" strokeWidth="2"/>
   {ends.map(i=><g key={i}><circle cx={x(i)} cy="55" r="16" fill="var(--surface)" stroke="var(--ink-2)" strokeWidth="2"/><text x={x(i)} y="60" textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:14}>A</text><circle cx={x(i)} cy="118" r="6" fill={i===0?'var(--viz-1)':'var(--surface)'} stroke="var(--viz-1)" strokeWidth="2"/><circle cx={x(i)} cy="171" r="6" fill="var(--viz-3)"/><text x={x(i)} y="88" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:13}>{length-i}</text></g>)}
   <rect x={x(length)-20} y="40" width="40" height="30" rx="4" fill="var(--surface)" stroke="var(--ink-2)"/><text x={x(length)} y="60" textAnchor="middle" fill="var(--ink)" fontSize={narrow?20:12}>fin</text>
   <text x="10" y="123" fill="var(--ink-2)" fontSize={narrow?20:12}>1.ª</text><text x="10" y="176" fill="var(--ink-2)" fontSize={narrow?20:12}>todas</text><text x="260" y="208" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow?20:12}>El número sobre cada visita es su retorno</text>
  </svg>
  <div style={{overflowX:'auto'}}><table><thead><tr><th>Estimador</th><th>Esperanza exacta</th><th>Media simulada</th><th>ECM simulado</th></tr></thead><tbody><tr><th>Primera visita</th><td>{num(VALUE,4)}</td><td>{num(stats.firstMean,4)}</td><td>{num(stats.firstMse,4)}</td></tr><tr><th>Toda visita</th><td>{num(expectedEvery,4)}</td><td>{num(stats.everyMean,4)}</td><td>{num(stats.everyMse,4)}</td></tr></tbody></table></div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>El episodio de arriba es una trayectoria posible elegida para ilustrar las visitas; las {REPS} réplicas de la tabla son simulaciones independientes con semilla {SEED}. Cada réplica agrupa todas las visitas de sus {episodes} episodios antes de dividir.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Proceso explícito: cada episodio empieza en A, cada paso da recompensa 1 y vuelve a A con probabilidad 1/2 o termina con probabilidad 1/2; γ=1 y la duración es finita casi seguramente. Su duración L tiene media 2. Primera visita usa L; toda visita en un episodio usa (L+1)/2. Con n episodios, la esperanza de la media agrupada de todas las visitas es 2−1/(n+1), y converge a 2. El sesgo y el ECM mostrados son propios de este proceso, no una regla universal para todas las tareas. Fuente: <a href="https://web.eecs.umich.edu/~baveja/Papers/Replace.pdf">Singh y Sutton, 1996</a>.</p>
 </Widget>;
}
export default function FirstVsEveryVisit(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<p>Preparando las visitas.</p>;}
