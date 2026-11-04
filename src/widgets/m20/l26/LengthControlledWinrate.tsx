import {useEffect,useState} from 'react';
import {Widget,num,useNarrow} from '@/widgets/kit';

type Point={question_id:number;length_difference:number;p_a_mean:number};
type Fit={n:number;beta0:number;beta_length_per_100_chars:number;raw_winrate:number;equal_length_winrate:number};
type Pair={model_a:string;model_b:string;items:Point[];fit:Fit|null;bootstrap:{valid:number;attempts:number;interval_95:number[]|null}|null};
type Report={quick:boolean;pairs:Pair[]};
const reports=import.meta.glob<Report>('./judge-report.json',{eager:true,import:'default'});
const sigmoid=(v:number)=>1/(1+Math.exp(-Math.max(-60,Math.min(60,v))));

function Ready({data}:{data:Report}){
 const pairs=data.pairs.filter(p=>p.items.length>0);
 const initialIndex=Math.max(0,pairs.findIndex(p=>p.fit!==null));
 const [index,setIndex]=useState(initialIndex),[controlled,setControlled]=useState(true);const narrow=useNarrow();
 const pair=pairs[index]??pairs[0];const points=pair.items.filter(p=>p.p_a_mean!==.5);
 const xs=points.map(p=>p.length_difference),min=Math.min(0,...xs),max=Math.max(0,...xs);
 const padding=Math.max(10,(max-min)*.08),left=min-padding,right=max+padding;
 const px=(x:number)=>65+455*(x-left)/(right-left),py=(v:number)=>238-180*v;
 const line=pair.fit?Array.from({length:61},(_,i)=>{const x=left+(right-left)*i/60;return `${px(x)},${py(controlled?sigmoid(pair.fit!.beta0+pair.fit!.beta_length_per_100_chars*x/100):pair.fit!.raw_winrate)}`}).join(' '):'';
 return <Widget layout="bottom" hint="Elige una pareja de modelos y compara la proporción observada con el ajuste." onReset={()=>{setIndex(initialIndex);setControlled(true)}} controls={<>
  <label>Pareja <select value={index} onChange={e=>setIndex(Number(e.target.value))}>{pairs.map((p,i)=><option key={`${p.model_a}-${p.model_b}`} value={i}>{p.model_a} / {p.model_b}</option>)}</select></label>
  <label><input type="checkbox" checked={controlled} onChange={e=>setControlled(e.target.checked)}/> Mostrar ajuste por longitud</label>
 </>}>
  {points.length>0?<svg viewBox="0 0 550 268" role="img" aria-label="Victorias del primer modelo y probabilidad ajustada frente a la diferencia de longitud" style={{display:'block',width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="65" x2="520" y1={py(v)} y2={py(v)} stroke="var(--line)"/><text x="57" y={py(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:12}>{num(v*100,0)} %</text></g>)}
   <line x1={px(0)} x2={px(0)} y1="52" y2="238" stroke="var(--ink-2)" strokeDasharray="3 4"/>
   {line&&<polyline points={line} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>}
   {points.map(p=><circle key={p.question_id} cx={px(p.length_difference)} cy={py(p.p_a_mean>.5?1:0)} r="5" fill="var(--viz-2)"><title>{`Pregunta ${p.question_id}: diferencia ${p.length_difference} caracteres, probabilidad A/B promediada ${num(p.p_a_mean,3)}`}</title></circle>)}
   <text x="65" y="260" fill="var(--ink-2)" fontSize={narrow?22:12}>{num(left,0)}</text><text x="520" y="260" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?22:12}>{num(right,0)}</text>
  </svg>:<p>Todos los veredictos medidos de esta pareja son empates.</p>}
  {points.length>0&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Eje horizontal: caracteres del primero menos caracteres del segundo.</p>}
  {pair.fit?<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Victoria observada: {num(pair.fit.raw_winrate*100,1)} %. Ajustada a igual longitud: {num(pair.fit.equal_length_winrate*100,1)} %; {pair.fit.n} preguntas sin empate. {pair.bootstrap?.interval_95?`Bootstrap por pregunta: ${num(pair.bootstrap.interval_95[0]*100,1)} % a ${num(pair.bootstrap.interval_95[1]*100,1)} % (${pair.bootstrap.valid} ajustes válidos de ${pair.bootstrap.attempts}).`:'No hay suficientes remuestras válidas para un intervalo.'}</p>:<p>No se ajusta una regresión: faltan al menos tres observaciones, variación de longitud o resultados de ambas clases.</p>}
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.quick?'Prueba corta. ':'Ejecución completa. '}Cada punto usa el veredicto del juez tras intercambiar posiciones. El ajuste logístico se hace por pareja, con penalización; no implica causalidad ni garantiza que la tasa caiga. El subconjunto defensivo contiene como máximo cinco preguntas y no representa MT-Bench completo. El bootstrap no incluye la incertidumbre de los votos humanos ni del juez.</p>
 </Widget>;
}
export default function LengthControlledWinrate(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>Preparando las mediciones del juez.</p>;return report?.pairs?.some(p=>p.items.length>0)?<Ready data={report}/>:<p>El control de longitud espera mediciones reales del laboratorio de juez.</p>}
