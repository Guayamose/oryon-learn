import {useEffect,useMemo,useState} from 'react';
import {Plot,Slider,Widget,num,usePlot} from '@/widgets/kit';

type Point={instruction:string;words:string[];topic_requested:string;first_word:string;x:number;y:number;accepted_07:boolean};
type Report={quick:boolean;seed:number;threshold:number;seed_instructions:string[];candidate_count:number;accepted_count:number;points:Point[];teacher:{id:string;revision:string};encoder:{id:string;revision:string}|null};
const reports=import.meta.glob('./self-instruct-report.json',{eager:true,import:'default'});
const report=reports['./self-instruct-report.json'] as Report|undefined;
function tokenize(text:string){return [...text.normalize('NFC').toLocaleLowerCase('und').matchAll(/[\p{L}\p{N}_]+/gu)].map(m=>m[0]);}
function rouge(a:string[],b:string[]){if(!a.length||!b.length)return 0;let old=Array(b.length+1).fill(0);for(const x of a){const next=[0];for(let j=1;j<=b.length;j++)next.push(x===b[j-1]?old[j-1]+1:Math.max(old[j],next[j-1]));old=next;}return 2*old[b.length]/(a.length+b.length)}
function filter(points:Point[],seeds:string[],threshold:number){const pool=seeds.map(tokenize);return points.map(p=>{const accept=pool.every(s=>rouge(p.words,s)<threshold);if(accept)pool.push(p.words);return accept})}
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)','var(--viz-6)','var(--viz-7)','var(--viz-8)'];
function Marks({points,keep,groups,chosen,onChoose}:{points:Point[];keep:boolean[];groups:number[];chosen:number;onChoose:(i:number)=>void}){const {sx,sy}=usePlot();return <>{points.map((p,i)=><circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={i===chosen?7:5} fill={keep[i]?colors[groups[i]%colors.length]:'var(--viz-surface)'} stroke={colors[groups[i]%colors.length]} strokeWidth={i===chosen?3:1.5} onClick={()=>onChoose(i)} />)}</>}
function Ready({data}:{data:Report}){
 const [threshold,setThreshold]=useState(.7),[by,setBy]=useState<'topic'|'word'>('topic'),[chosen,setChosen]=useState(0),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const points=data.points,keep=useMemo(()=>filter(points,data.seed_instructions,threshold),[points,data.seed_instructions,threshold]);
 const keys=points.map(p=>by==='topic'?p.topic_requested:p.first_word),counts=new Map<string,number>();keys.forEach(k=>counts.set(k,(counts.get(k)??0)+1));const ordered=[...counts.keys()].sort((a,b)=>(counts.get(b)??0)-(counts.get(a)??0)||a.localeCompare(b)),names=ordered.length>8?[...ordered.slice(0,7),'Otros']:ordered,groups=keys.map(k=>{const i=names.indexOf(k);return i<0?names.length-1:i});
 const x=points.map(p=>p.x),y=points.map(p=>p.y),xmin=Math.min(...x),xmax=Math.max(...x),ymin=Math.min(...y),ymax=Math.max(...y),xp=Math.max(.05,(xmax-xmin)*.1),yp=Math.max(.05,(ymax-ymin)*.1),row=points[chosen];
 return <Widget layout="bottom" hint="Mueve el umbral y selecciona un punto para examinar la instrucción." onReset={()=>{setThreshold(.7);setBy('topic');setChosen(0)}} controls={<>
  <Slider label="Umbral ROUGE-L" value={threshold} min={.3} max={.95} step={.05} onChange={setThreshold} format={x=>num(x,2)}/>
  <label>Color <select value={by} onChange={e=>setBy(e.target.value as 'topic'|'word')}><option value="topic">Tema solicitado</option><option value="word">Primera palabra</option></select></label>
  <label>Instrucción <select value={chosen} onChange={e=>setChosen(Number(e.target.value))}>{points.map((p,i)=><option key={i} value={i}>{i+1}. {p.instruction.slice(0,45)}</option>)}</select></label>
 </>} readouts={<><div><span>Conservadas en esta muestra</span><br/><strong>{keep.filter(Boolean).length} / {points.length}</strong></div><div><span>Filtro del laboratorio a 0,70</span><br/><strong>{data.accepted_count} / {data.candidate_count}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Cada punto representa una instrucción generada y válida según las reglas formales. Interior coloreado: conservada; círculo hueco: descartada por similitud. El color identifica el tema solicitado o la primera palabra; si hay más de ocho grupos, los menos frecuentes se reúnen en «Otros». No es una clasificación semántica verificada.</p>
  <div style={{display:'flex',flexWrap:'wrap',gap:'.5rem',fontSize:'var(--text-xs)',color:'var(--ink)'}}>{names.map((n,i)=><span key={n}><span aria-hidden="true" style={{color:colors[i%colors.length]}}>●</span> {n}</span>)}</div>
  {!mounted?<div style={{height:280}}/>:<Plot x={[xmin-xp,xmax+xp]} y={[ymin-yp,ymax+yp]} equal={false} height={280} xLabel="PCA 1" yLabel="PCA 2" margin={{left:50,right:15,top:12,bottom:35}} ariaLabel="Proyección de embeddings de instrucciones"><Marks points={points} keep={keep} groups={groups} chosen={chosen} onChoose={setChosen}/></Plot>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink)'}}><strong>Instrucción {chosen+1}:</strong> {row.instruction} <br/>{keep[chosen]?'Conservada':'Descartada'} con umbral {num(threshold,2)}.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Embeddings reales de {data.encoder?.id} (revisión {data.encoder?.revision}) y PCA ajustado a los puntos mostrados; el generador es {data.teacher.id} (revisión {data.teacher.revision}). Ejecución {data.quick?'reducida':'completa'}, semilla {data.seed}. El PCA aproxima distancias y sus ejes no son conceptos interpretables.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Se compara ROUGE-L F1 por palabras normalizadas con las 50 instrucciones semilla y las aceptadas anteriores: se acepta solo si todas las similitudes son inferiores al umbral. El control recalcula el filtro sobre los primeros {points.length} candidatos válidos y no regenera el corpus. Un mapa agrupado no demuestra por sí solo colapso de modos ni calidad; el filtro no verifica la corrección de las respuestas.</p>
 </Widget>;
}
export default function SelfInstructDiversity(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);if(!mounted)return <p>Cargando la proyección de instrucciones.</p>;return report&&report.points?.length>=2?<Ready data={report}/>:<p>La proyección de instrucciones está pendiente de una ejecución real con al menos dos candidatos válidos.</p>}
