import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useEffect,useMemo,useState} from 'react';
import {Segmented,Select,Slider,Widget,num,rng} from '@/widgets/kit';

type Gen=ReturnType<typeof rng>;
type Samples={single:number[];double:number[]};
function samples(k:number,sigma:number):Samples{
 const random=rng(23120),single:number[]=[],double:number[]=[];
 for(let run=0;run<2000;run++){
  const a=Array.from({length:k},()=>random.normal(0,sigma)),b=Array.from({length:k},()=>random.normal(0,sigma));
  let best=0;for(let i=1;i<k;i++)if(a[i]>a[best])best=i;
  single.push(a[best]);double.push(b[best]);
 }return {single,double};
}
function stats(x:number[]):[number,number]{const m=x.reduce((a,b)=>a+b,0)/x.length;return [m,Math.sqrt(x.reduce((a,v)=>a+(v-m)**2,0)/(x.length-1)/x.length)];}
function tieMax(values:number[],random:Gen):number{
 const max=Math.max(...values),ties=values.map((v,i)=>v===max?i:-1).filter(i=>i>=0);return ties[random.int(0,ties.length-1)];
}
function choice(values:number[],eps:number,random:Gen):number{return random.uniform()<eps?random.int(0,values.length-1):tieMax(values,random);}
function mdp(k:number):number[][]{
 const EP=200,RUNS=80,curves=[Array(EP).fill(0) as number[],Array(EP).fill(0) as number[]];
 for(let kind=0;kind<2;kind++)for(let rep=0;rep<RUNS;rep++){
  const random=rng(23200+rep*1051),a=[Array(2).fill(0),Array(2).fill(0)] as number[][],b=[Array(k).fill(0),Array(k).fill(0)] as number[][];
  for(let ep=0;ep<EP;ep++){
   const av=kind===0?a[0]:a[0].map((v,i)=>v+a[1][i]),left=choice(av,.1,random)===0;
   curves[kind][ep]+=(left?1:0)/RUNS;
   const which=kind===0?0:random.int(0,1),other=1-which;
   if(!left){a[which][1]+=.1*(0-a[which][1]);continue;}
   const selected=kind===0?tieMax(b[0],random):tieMax(b[which],random);
   const target=kind===0?b[0][selected]:b[other][selected];a[which][0]+=.1*(target-a[which][0]);
   const bv=kind===0?b[0]:b[0].map((v,i)=>v+b[1][i]),action=choice(bv,.1,random),reward=random.normal(-.1,1);
   const update=kind===0?0:random.int(0,1);b[update][action]+=.1*(reward-b[update][action]);
  }
 }
 return curves;
}
function Ready({locale}:{locale?: Locale}){
 const en=useWidgetLocale(locale)==='en';
 const [mode,setMode]=useState<'iid'|'mdp'>('iid'),[k,setK]=useState(10),[sigma,setSigma]=useState(1);
 const [shown,setShown]=useState<'both'|'single'|'double'>('both');
 const iid=useMemo(()=>samples(k,sigma),[k,sigma]),curve=useMemo(()=>mdp(k),[k]);
 const [m1,se1]=stats(iid.single),[m2,se2]=stats(iid.double),all=[...iid.single,...iid.double],lo=Math.min(-.1,...all),hi=Math.max(.1,...all),bins=16;
 const hist=[iid.single,iid.double].map(row=>{const out=Array(bins).fill(0) as number[];for(const v of row)out[Math.min(bins-1,Math.floor((v-lo)/(hi-lo)*bins))]++;return out;});
 const ymax=Math.max(1,...hist.flat()),x=(i:number)=>58+465*i/bins,y=(v:number)=>220-170*v/ymax;
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare the maximum with independent evaluation, then observe a control MDP." : "Compara el máximo con la evaluación independiente y después observa un MDP de control."} onReset={()=>{setMode('iid');setK(10);setSigma(1);setShown('both');}}
  controls={<><Segmented label={en ? "Example" : "Ejemplo"} value={mode} onChange={v=>setMode(v as 'iid'|'mdp')} options={[{value:'iid',label:(en ? "IID estimators" : 'Estimadores IID')},{value:'mdp',label:'MDP A-B'}]}/><Slider label={en ? "Number of actions in B" : "Número de acciones en B"} value={k} min={1} max={20} step={1} onChange={setK}/>{mode==='iid'&&<><Slider label={en ? "Noise standard deviation" : "Desviación del ruido"} value={sigma} min={0} max={2} step={.1} onChange={setSigma} format={v=>num(v,1)}/><Select label={en ? "Histograms shown" : "Histogramas visibles"} value={shown} onChange={setShown} options={[{value:'both',label:en ? 'Both' : 'Ambos'},{value:'single',label:en ? 'Maximum' : 'Máximo'},{value:'double',label:en ? 'Double evaluation' : 'Evaluación doble'}]}/></>}</>}
  readouts={mode==='iid'?<><div>{en ? "Maximum, mean ± 1.96 SE" : "Máximo, media ± 1,96 EE"}<br/><strong>{num(m1,3)} ± {num(1.96*se1,3)}</strong></div><div>{en ? "Double, mean ± 1.96 SE" : "Doble, media ± 1,96 EE"}<br/><strong>{num(m2,3)} ± {num(1.96*se2,3)}</strong></div></>:<><div>{en ? "Q-learning: final left rate" : "Q-learning: izquierda final"}<br/><strong>{num(curve[0][199]*100,1)} %</strong></div><div>{en ? "Double Q: final left rate" : "Double Q: izquierda final"}<br/><strong>{num(curve[1][199]*100,1)} %</strong></div></>}>
  {mode==='iid'?<><div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? "Histogram of 2,000 repetitions per estimator" : "Histograma de 2.000 repeticiones por estimador"}</div><svg viewBox="0 0 555 265" role="img" aria-label={en ? "Histogram of the maximum estimate and double estimator" : "Histograma del máximo de estimaciones y estimador doble"} style={{width:'100%',height:'auto'}}>
   {[0,1].map(a=>(shown==='both'||shown===(a?'double':'single'))&&hist[a].map((v,i)=><rect key={`${a}-${i}`} x={x(i)+(a?13:0)} y={y(v)} width="12" height={220-y(v)} fill={`var(--viz-${a+1})`} fillOpacity=".7"/>))}
   <line x1="58" x2="523" y1="220" y2="220" stroke="var(--viz-axis)"/><text x="58" y="247" fill="var(--ink-2)" fontSize="14">{num(lo,2)}</text><text x="523" y="247" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(hi,2)}</text>
   {Array.from({length:bins},(_,i)=><path key={i} d={`M ${x(i)} 221 v 5 h 25 v -5`} fill="none" stroke="var(--viz-axis)" strokeWidth="1"/>)}
  </svg><div style={{display:'flex',gap:16,flexWrap:'wrap',fontSize:'var(--text-sm)',color:'var(--ink)'}}>{[(en ? "Maximum (left bar)" : 'Máximo (barra izquierda)'),(en ? "Double evaluation (right bar)" : 'Evaluación doble (barra derecha)')].map((label,i)=><span key={label}><span aria-hidden="true" style={{display:'inline-block',width:12,height:12,background:`var(--viz-${i+1})`,marginRight:6}}/>{label}</span>)}</div><p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "True value 0 for all actions. Each run generates two independent Gaussian vectors with the selected standard deviation: the first selects the maximum and the second evaluates that action. The double estimate has expectation 0 in this model, which need not hold for correlated learned estimators." : "Valor verdadero 0 para todas las acciones. En cada réplica se generan dos vectores gaussianos independientes con la desviación elegida: el primero elige el máximo y el segundo evalúa esa misma acción. La media doble tiene esperanza 0 en este modelo, no necesariamente en estimadores aprendidos correlacionados."}</p></>:<><div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? "Percentage of left choices in A, averaged over 80 runs" : "Porcentaje de elecciones de izquierda en A, media de 80 réplicas"}</div><svg viewBox="0 0 555 265" role="img" aria-label={en ? "Proportion of left choices in the maximization example" : "Proporción de decisiones hacia la izquierda en el ejemplo de maximización"} style={{width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={220-170*v} y2={220-170*v} stroke="var(--viz-grid)"/><text x="50" y={224-170*v} textAnchor="end" fill="var(--ink-2)" fontSize="14">{v*100}%</text></g>)}
   {curve.map((row,i)=><polyline key={i} points={row.map((v,t)=>`${58+465*t/199},${220-170*v}`).join(' ')} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="3" strokeDasharray={i?'8 4':undefined}/>)}<text x="58" y="248" fill="var(--ink-2)" fontSize="14">1</text><text x="523" y="248" textAnchor="end" fill="var(--ink-2)" fontSize="14">{en ? "200 episodes" : "200 episodios"}</text>
  </svg><p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "At A, right terminates with 0; left reaches B with reward 0. At B, every action terminates with a normal reward of mean −0.1 and standard deviation 1. Right is optimal at A. Curves use ε-greedy behavior with ε=0.1, α=0.1 and γ=1; solid is Q-learning and dashed is Double Q. Ties are random and 80 reproducible runs are averaged. This is a finite measurement: Double Q does not remove all bias or guarantee dominance in every run." : "En A, derecha termina con 0; izquierda llega a B con recompensa 0. En B cada acción termina con recompensa normal de media −0,1 y desviación 1. La acción óptima en A es derecha. Las curvas usan comportamiento ε-voraz con ε=0,1, α=0,1 y γ=1; continua: Q-learning, discontinua: Double Q. Los empates se resuelven aleatoriamente y se promedian 80 réplicas reproducibles. Es una medición finita: Double Q no elimina todo sesgo ni garantiza dominar en cada ensayo."}</p></>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The maximum of unbiased estimates can overestimate the maximum of their means. In double control, estimators share data and policies and can be correlated; they do not inherit the independence of the first experiment. Neither method takes a maximum after a terminal transition. Source: " : "El máximo de estimaciones insesgadas puede sobreestimar el máximo de sus medias. En el control doble, los estimadores se actualizan con datos y políticas compartidos y pueden estar correlacionados: la independencia usada en el experimento superior no se les atribuye. En ambos métodos no se aplica ningún máximo después de la transición terminal. Fuente: "}<a href="https://www.andrew.cmu.edu/course/10-703/textbook/BartoSutton.pdf">{en ? 'Sutton and Barto, example 6.7' : 'Sutton y Barto, ejemplo 6.7'}</a>.</p>
 </Widget>;
}
export default function MaxBiasDemo({locale}:{locale?: Locale}={}){const en=useWidgetLocale(locale)==='en';const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{en?'Preparing the maximization experiment.':'Preparando el experimento de maximización.'}</p>}
