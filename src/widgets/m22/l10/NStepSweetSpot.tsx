import {useEffect,useMemo,useState} from 'react';
import {Widget,num,rng,useNarrow} from '@/widgets/kit';

const NS=[1,2,4,8,16,32,64,128,256,512],ALPHAS=Array.from({length:11},(_,i)=>i/10),RUNS=30,EPISODES=10;
type Episode={states:number[];reward:number};
function data():Episode[][]{
 const all:Episode[][]=[];
 for(let rep=0;rep<RUNS;rep++){
  const random=rng(23100+rep*1031),eps:Episode[]=[];
  for(let e=0;e<EPISODES;e++){let s=10;const states:number[]=[];while(s>0&&s<20){states.push(s);s+=random.uniform()<.5?-1:1;}eps.push({states,reward:s===20?1:-1});}all.push(eps);
 }return all;
}
function updateEpisode(v:number[],episode:Episode,n:number,alpha:number){
 for(let tau=0;tau<episode.states.length;tau++){
  const s=episode.states[tau]-1,next=tau+n;
  const target=next<episode.states.length?v[episode.states[next]-1]:episode.reward;
  v[s]+=alpha*(target-v[s]);
 }
}
function sweep():number[][]{
 const samples=data();
 return NS.map(n=>ALPHAS.map(alpha=>{
  let sum=0;
  for(const runs of samples){const v=Array(19).fill(0) as number[];
   for(const episode of runs){
    updateEpisode(v,episode,n,alpha);
    sum+=Math.sqrt(v.reduce((acc,value,i)=>acc+(value-((i+1)/10-1))**2,0)/19);
   }
  }
  return sum/(RUNS*EPISODES);
 }));
}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const narrow=useNarrow();
 const [selected,setSelected]=useState(8),curves=useMemo(sweep,[]);
 const idx=NS.indexOf(selected),lines=Array.from(new Set([1,selected,512])),ymax=Math.max(.1,...curves.flat())*1.05;
 const x=(a:number)=>58+465*a,y=(e:number)=>224-170*e/ymax;
 let best={n:1,alpha:0,error:Infinity};for(let i=0;i<NS.length;i++)for(let j=0;j<ALPHAS.length;j++)if(curves[i][j]<best.error)best={n:NS[i],alpha:ALPHAS[j],error:curves[i][j]};
 return <Widget locale={locale} layout="bottom" hint={en ? "Choose n and compare its curve with one-step TD and the longest horizon." : "Elige n y compara su curva con TD de un paso y con el horizonte más largo."} onReset={()=>setSelected(8)}
  controls={<label style={{display:'grid',gap:6,color:'var(--ink)',fontSize:'var(--text-sm)'}}>{en?'Number of steps n':'Número de pasos n'}<select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{NS.map(n=><option key={n} value={n}>{n}</option>)}</select></label>}
  readouts={<><div>{en?'Best n on the grid':'Mejor n de la malla'}<br/><strong>{best.n}</strong></div><div>{en?'α at that cell':'α de esa celda'}<br/><strong>{num(best.alpha,1)}</strong></div><div>{en?'Minimum mean RMS':'RMS medio mínimo'}<br/><strong>{num(best.error,4)}</strong></div><div>{en?'Best RMS for n=':'Mejor RMS para n='}{selected}<br/><strong>{num(Math.min(...curves[idx]),4)}</strong></div></>}>
  <div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Mean RMS after each episode, averaged over 10 episodes and ':'RMS medio tras cada episodio, promediado sobre 10 episodios y '}{RUNS} {en?'replicates':'réplicas'}</div>
  <svg viewBox="0 0 555 270" role="img" aria-label={en ? "Error curves for n-step TD methods versus learning rate" : "Curvas de error para métodos TD de n pasos frente al paso de aprendizaje"} style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={y(v*ymax)} y2={y(v*ymax)} stroke="var(--viz-grid)"/><text x="50" y={y(v*ymax)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:14}>{num(v*ymax,2)}</text></g>)}
   {lines.map((n,i)=><polyline key={n} points={curves[NS.indexOf(n)].map((v,j)=>`${x(ALPHAS[j])},${y(v)}`).join(' ')} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/>)}
   <text x="58" y="250" fill="var(--ink-2)" fontSize={narrow?20:14}>α = 0</text><text x="523" y="250" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:14}>α = 1</text>
  </svg>
  <div style={{display:'flex',flexWrap:'wrap',gap:'0.5rem 1rem',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{lines.map((n,i)=><span key={n}><svg width="22" height="8" aria-hidden="true" style={{display:'inline-block',verticalAlign:'middle',marginRight:6}}><line x1="0" x2="22" y1="4" y2="4" stroke={`var(--viz-${i+1})`} strokeWidth="3" strokeDasharray={i===1?'8 4':i===2?'2 3':undefined}/></svg>n={n}</span>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? 'Symmetric 19-state walk, starting at 10, terminal rewards −1 and +1, γ=1 and initial values 0. The exact value of state s is s/10−1. The same ' : 'Paseo simétrico de 19 estados, inicio en 10, extremos terminales con recompensas −1 y +1, γ=1 y valores iniciales 0. El valor exacto del estado s es s/10−1. Se generan los mismos '}{RUNS}×{EPISODES}{en ? ' walks are generated for all methods, with seeds 23100+1031·replicate. Each target bootstraps if step n occurs before termination; otherwise it uses the terminal return. The grid has α=0.0, 0.1, …, 1.0 and n=1,2,4,…,512.' : ' recorridos para todos los métodos; semillas 23100+1031·réplica. Cada objetivo usa el bootstrap si el paso n precede al final; si el episodio termina antes, usa el retorno terminal. La malla tiene α=0,0; 0,1; …; 1,0 y n=1,2,4,…,512.'}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The best cell is a measurement on this sample and grid; it does not prove that an intermediate n always wins or that every curve is U-shaped. A replicate may contain episodes longer than 512 steps. Protocol inspired by " : "La mejor celda es una medición de esta muestra y esta malla; no demuestra que siempre gane un n intermedio ni que cada curva tenga forma de U. Una réplica puede contener episodios más largos que 512 pasos. Protocolo inspirado en "}<a href="https://www.andrew.cmu.edu/course/10-703/textbook/BartoSutton.pdf">{en?'Sutton and Barto, figure 7.2':'Sutton y Barto, figura 7.2'}</a>{en?', with fewer replicates.':', con menos réplicas.'}</p>
 </Widget>;
}
export default function NStepSweetSpot({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing the reproducible n-step sweep.':'Preparando el barrido reproducible de n pasos.'}</p>}
