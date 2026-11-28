import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {Widget,num,useNarrow} from '@/widgets/kit';

type Point={step:number; accuracy:number; mean_length:number; entropy:number; kl_k3:number; zero_variance_fraction:number; generated_tokens:number};
type Run={method:string;seed:number;history:Point[]};
type Report={model:string;revision:string;quick:boolean;group_size:number;max_new_tokens:number;runs:Run[]};
type Metric='accuracy'|'mean_length'|'entropy'|'kl_k3'|'zero_variance_fraction';
const reports=import.meta.glob<Report>('./compare-report.json',{eager:true,import:'default'});
const labels:Record<Metric,string>={accuracy:'Exactitud en muestras',mean_length:'Longitud media (tokens)',entropy:'Entropía media (nats)',kl_k3:'Media del término k3',zero_variance_fraction:'Grupos sin variación'};
const colors:Record<string,string>={rloo:'var(--viz-1)',grpo:'var(--viz-2)',dr_grpo:'var(--viz-3)'};
function Ready({data,locale='es'}:{data:Report;locale?:Locale}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const narrow=useNarrow(), fontSize=narrow?22:13;
 const [metric,setMetric]=useState<Metric>('accuracy'),[seed,setSeed]=useState(data.runs[0].seed);
 const seeds=Array.from(new Set(data.runs.map(r=>r.seed)));
 const runs=useMemo(()=>data.runs.filter(r=>r.seed===seed),[data,seed]);
 const points=runs.flatMap(r=>r.history.map(p=>p[metric])).filter(Number.isFinite);
 const maxX=Math.max(1,...runs.flatMap(r=>r.history.map(p=>p.step)));
 const minY=(metric==='accuracy'||metric==='zero_variance_fraction')?0:Math.min(0,...points);
 const maxY=(metric==='accuracy'||metric==='zero_variance_fraction')?1:Math.max(1e-9,...points)*1.1;
 const magnitude=Math.max(Math.abs(minY),Math.abs(maxY));
 const unit=magnitude>0&&magnitude<.1?10**Math.floor(Math.log10(magnitude)):1;
 const x=(v:number)=>60+480*v/maxX, y=(v:number)=>225-175*(v-minY)/(maxY-minY);
 return <Widget locale={locale} layout="bottom" hint={tr("Compara mediciones de la misma semilla y consulta una magnitud cada vez.")} onReset={()=>{setMetric('accuracy');setSeed(seeds[0])}} controls={<>
  <label>{""}{tr("Métrica")}{" "}<select value={metric} onChange={e=>setMetric(e.target.value as Metric)}>{Object.entries(labels).map(([key,label])=><option value={key} key={key}>{tr(label)}</option>)}</select></label>
  <label>{""}{tr("Semilla")}{" "}<select value={seed} onChange={e=>setSeed(Number(e.target.value))}>{seeds.map(s=><option value={s} key={s}>{s}</option>)}</select></label>
 </>}>
  <p>{tr(labels[metric])}{unit===1?'':` (×${unit.toExponential(0)})`}.</p>
  <svg viewBox="0 0 570 270" role="img" aria-label={`${tr(labels[metric])}${en ? " per update" : " por actualización"}`} style={{width:'100%',display:'block',maxWidth:650,margin:'auto'}}>
   {[0,.5,1].map(f=>{const v=minY+f*(maxY-minY);return <g key={f}><line x1="60" x2="540" y1={y(v)} y2={y(v)} stroke="var(--line)"/><text x="52" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize={fontSize}>{num(v/unit,2)}</text></g>})}
   {runs.map(run=><g key={run.method}><polyline points={run.history.map(p=>`${x(p.step)},${y(p[metric])}`).join(' ')} fill="none" stroke={colors[run.method]} strokeWidth="2"/>{run.history.map(p=><circle key={p.step} cx={x(p.step)} cy={y(p[metric])} r="4" fill={colors[run.method]} stroke="var(--ink)" strokeWidth="0.8"/>)}</g>)}
   <text x="60" y="249" fill="var(--ink-2)" fontSize={fontSize}>0</text><text x="540" y="249" textAnchor="end" fill="var(--ink-2)" fontSize={fontSize}>{maxX}</text><text x="300" y="267" textAnchor="middle" fill="var(--ink)" fontSize={fontSize}>{""}{tr("Actualizaciones")}{""}</text>
  </svg>
  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap'}}>{runs.map(r=><span key={r.method} style={{color:'var(--ink)'}}><span aria-hidden="true" style={{color:colors[r.method]}}>● </span>{r.method==='dr_grpo'?'Dr. GRPO':r.method.toUpperCase()}</span>)}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Las métricas proceden de grupos realmente generados durante el entrenamiento; no son exactitud de test. La fracción sin variación es acumulada hasta cada paso y cuenta los grupos con todas las recompensas iguales; las demás métricas corresponden al grupo de esa actualización. Las curvas coincidentes se superponen. k3 se calcula sobre tokens muestreados de la política anterior, por lo que durante una actualización es un sustituto y no una KL exacta de la política actual.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo")}{" "}{data.model}{""}{tr(", revisión")}{" "}{data.revision}; {data.quick?tr("prueba reducida"):tr("ejecución completa")}{""}{tr(", grupo de")}{" "}{data.group_size} {" "}{tr("y máximo")}{" "}{data.max_new_tokens} {" "}{tr("tokens por respuesta. Se comparten semillas y número de respuestas, pero los tokens generados y el coste pueden variar. La tarea y el verificador son artificiales; las curvas no demuestran que una variante sea superior ni que la entropía siempre disminuya.")}{""}</p>
 </Widget>;
}
export default function RLVRTrainingDashboard({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando el informe de entrenamiento.")}{""}</p>;return report?.runs?.length?<Ready locale={locale} data={report}/>:<p>{""}{tr("Las curvas de RLOO, GRPO y Dr. GRPO esperan una ejecución real del laboratorio comparativo.")}{""}</p>}
