import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Widget,num} from '@/widgets/kit';
import MeasuredPlot from './MeasuredPlot';

type RecordRow={shots:number;mode:'correct'|'random'|'inverted';order:'fixed'|'shuffled';trial:number;query:number;label:number;pred:number;calibrated_pred:number};
type Model={model_id:string;parameters:number;icl:RecordRow[]};
type Report={models:Model[];quick:boolean;seed:number};
const files=import.meta.glob('./pythia-report.json',{eager:true,import:'default'});
const report=files['./pythia-report.json'] as Report|undefined;
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)','var(--viz-6)'];
type Mode=RecordRow['mode'];type Order=RecordRow['order'];
function Results({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [mode,setMode]=useState<Mode>('correct'),[order,setOrder]=useState<Order>('fixed'),[cal,setCal]=useState(false),[target,setTarget]=useState<'original'|'context'>('original'),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 const series=data.models.map((m,i)=>{const rows=m.icl.filter(x=>x.mode===mode&&x.order===order),shots=[...new Set(rows.map(x=>x.shots))].sort((a,b)=>a-b);return {name:m.model_id.split('/').pop()??m.model_id,color:colors[i%colors.length],points:shots.map(k=>{const group=rows.filter(x=>x.shots===k),correct=group.filter(x=>{const truth=target==='context'&&mode==='inverted'&&k>0?1-x.label:x.label;return (cal?x.calibrated_pred:x.pred)===truth}).length;return [k,correct/group.length] as [number,number]}),counts:shots.map(k=>{const group=rows.filter(x=>x.shots===k),correct=group.filter(x=>{const truth=target==='context'&&mode==='inverted'&&k>0?1-x.label:x.label;return (cal?x.calibrated_pred:x.pred)===truth}).length;return {shots:k,correct,total:group.length,unique:new Set(group.map(x=>x.query)).size}})}});
 const xmax=Math.max(1,...series.flatMap(s=>s.points.map(p=>p[0])));
 const reset=()=>{setMode('correct');setOrder('fixed');setCal(false);setTarget('original')};
 return <Widget locale={locale} layout="bottom" hint={tr("Compara las mismas consultas con etiquetas y órdenes distintos.")} onReset={reset} controls={<>
  <label>{""}{tr("Etiquetas de ejemplos")}{" "}<select value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="correct">{""}{tr("Correctas")}{""}</option><option value="random">{""}{tr("Aleatorias")}{""}</option><option value="inverted">{""}{tr("Invertidas")}{""}</option></select></label>
  <label>{""}{tr("Orden")}{" "}<select value={order} onChange={e=>setOrder(e.target.value as Order)}><option value="fixed">{""}{tr("Fijo")}{""}</option><option value="shuffled">{""}{tr("Barajado")}{""}</option></select></label>
  <label><input type="checkbox" checked={cal} onChange={e=>setCal(e.target.checked)}/> {" "}{tr("Calibración contextual con N/A")}{""}</label>
  <label>{""}{tr("Respuesta de referencia")}{" "}<select value={target} onChange={e=>setTarget(e.target.value as 'original'|'context')}><option value="original">{""}{tr("Paridad original")}{""}</option><option value="context">{""}{tr("Seguir inversión si existe")}{""}</option></select></label>
 </>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Tarea didáctica de paridad: los ejemplos y las consultas son disjuntos. Para etiquetas invertidas puedes puntuar la paridad original o la etiqueta opuesta que implica el contexto; para etiquetas aleatorias no existe una inversión coherente y se mantiene la referencia original.")}{""}</p>
  {!mounted?<div style={{height:260}}/>:series.some(s=>s.points.length)?<MeasuredPlot locale={locale} series={series} x={[-.15,xmax+.15]} y={[-.05,1.05]} xLabel={tr("número de ejemplos")} yLabel={tr("exactitud")}/>:<p>{""}{tr("El informe todavía no contiene evaluaciones ICL.")}{""}</p>}
  <div style={{display:'grid',gap:'.45rem',fontSize:'var(--text-sm)'}}>{series.map(s=><div key={s.name}><strong style={{color:s.color}}>{s.name}</strong>: {s.counts.map(c=>`${c.shots}${en ? " examples " : " ejemplos "}${c.correct}/${c.total}`).join(' · ')}. {s.counts[0]?.unique??0} {" "}{tr("consultas distintas.")}{""}</div>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Cada punto agrega consultas y ensayos con selecciones de ejemplos; el orden es fijo o permutado según el control. Las repeticiones de una consulta no son observaciones independientes. Las respuestas se eligen por log-probabilidad total de « even» y « odd» bajo teacher forcing; la longitud en tokens puede introducir sesgo. En el caso aleatorio se usa la misma siembra en los modelos; en cero ejemplos los modos comparten el mismo prompt.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La calibración resta la log-probabilidad de cada candidata ante la misma demostración y la entrada sin contenido «N/A», antes de comparar. Es el caso diagonal de")}{" "}<a href="https://arxiv.org/html/2102.09690">{""}{tr("Zhao y colaboradores")}{""}</a>{""}{tr(". La ejecución")}{" "}{data.quick?tr("reducida"):tr("completa")} {" "}{tr("usa semilla")}{" "}{data.seed}{""}{tr("; sus resultados no establecen tendencias universales entre tamaños ni sustituyen las tareas de")}{" "}<a href="https://arxiv.org/html/2202.12837">{""}{tr("Min y colaboradores")}{""}</a>.</p>
 </Widget>;
}
export default function IclShotsCurve({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
return report?.models?.length?<Results locale={locale} data={report}/>:<p>{""}{tr("Resultados de aprendizaje en contexto pendientes de una ejecución real del laboratorio Pythia.")}{""}</p>}
