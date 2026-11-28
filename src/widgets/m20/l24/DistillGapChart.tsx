import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useState} from 'react';
import {Widget,num} from '@/widgets/kit';

type Eval={accuracy:number;mean_length:number;count:number};
type Run={condition:string;seed:number;status?:string;history:{step:number;validation:Eval}[];test_after?:Eval};
type Report={quick:boolean;teacher_test:Eval;student_baseline_test:Eval;teacher_validation:Eval;student_baseline_validation:Eval;runs:Run[];other_report:{compatible:boolean;reason?:string}};
const reports=import.meta.glob<Report>('./distill-gap-report.json',{eager:true,import:'default'});
const names:Record<string,string>={sft:'SFT del maestro',verified_traces:'Trazas verificadas',off_forward:'Logits fuera de política, KL directa',off_reverse:'Logits fuera de política, KL inversa',on_forward:'Logits en política, KL directa',on_reverse:'Logits en política, KL inversa'};
function Ready({data,locale='es'}:{data:Report;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [metric,setMetric]=useState<'accuracy'|'mean_length'>('accuracy');
 const runs=data.runs.filter(r=>r.history.length>0);
 const steps=Array.from(new Set(runs.flatMap(r=>r.history.map(p=>p.step)))).sort((a,b)=>a-b);
 const [budget,setBudget]=useState(steps.at(-1)??0);
 const visible=runs.flatMap(r=>{const point=r.history.find(p=>p.step===budget);return point?[{run:r,point}]:[]});
 const rows=[{name:tr("Alumno inicial"),value:data.student_baseline_validation[metric]},
  {name:tr("Maestro"),value:data.teacher_validation[metric]},...visible.map(({run,point})=>({name:tr(names[run.condition]??run.condition),value:point.validation[metric]}))];
 const scale=metric==='accuracy'?1:Math.max(1,...rows.map(r=>r.value));
 const gap=data.teacher_validation.accuracy-data.student_baseline_validation.accuracy;
 return <Widget locale={locale} layout="bottom" hint={tr("Compara los checkpoints medidos en validación con el mismo número de actualizaciones.")} onReset={()=>{setMetric('accuracy');setBudget(steps.at(-1)??0)}} controls={<>
  <label>{""}{tr("Métrica")}{" "}<select value={metric} onChange={e=>setMetric(e.target.value as 'accuracy'|'mean_length')}><option value="accuracy">{""}{tr("Exactitud en validación")}{""}</option><option value="mean_length">{""}{tr("Longitud media")}{""}</option></select></label>
  {steps.length>0&&<label>{""}{tr("Actualizaciones medidas")}{" "}<select value={budget} onChange={e=>setBudget(Number(e.target.value))}>{steps.map(s=><option value={s} key={s}>{s}</option>)}</select></label>}
 </>}>
  <div role="img" aria-label={`${metric==='accuracy'?tr("Exactitud"):tr("Longitud media")}${en ? " of teacher, initial student, and variants" : " del maestro, alumno inicial y variantes"}`} style={{display:'grid',gap:'0.7rem'}}>{rows.map((r,i)=><div key={`${r.name}-${i}`}>
   <div style={{display:'flex',justifyContent:'space-between',gap:'1rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><span>{r.name}</span><strong>{metric==='accuracy'?`${num(r.value*100,1)} %`:`${num(r.value,1)} tokens`}</strong></div>
   <div aria-hidden="true" style={{height:12,background:'var(--surface-2)',borderRadius:6,overflow:'hidden'}}><div style={{width:`${100*r.value/scale}%`,height:'100%',background:i===0?'var(--viz-2)':i===1?'var(--viz-3)':'var(--viz-1)'}}/></div>
  </div>)}</div>
  {metric==='accuracy'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{Math.abs(gap)<1e-12?tr("La brecha inicial es cero: la fracción recuperada no está definida."):visible.length?visible.map(({run,point})=><span key={run.condition} style={{display:'block'}}>{tr(names[run.condition]??run.condition)}{""}{tr(": fracción de brecha")}{" "}{num((point.validation.accuracy-data.student_baseline_validation.accuracy)/gap,3)}. </span>):tr("No hay variantes medidas con este presupuesto.")}</p>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("La fracción es (alumno ajustado − alumno inicial) / (maestro − alumno inicial), sin recortar; puede ser negativa o superar 1. Se usa la misma validación y decodificación greedy; solo aparecen checkpoints medidos con ese presupuesto. La explicación de una traza puede ser errónea aunque su resultado final pase el filtro.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.quick?tr("Ejecución reducida. "):tr("Ejecución completa. ")}{""}{tr("Validación:")}{" "}{data.teacher_validation.count} {" "}{tr("problemas sintéticos; test final independiente:")}{" "}{data.teacher_test.count}{""}{tr(", disponible en el informe. Igualar actualizaciones no iguala tokens ni coste de generación.")}{" "}{data.other_report.compatible?tr("Se incorporó el informe de logits tras verificar modelos, partición y salidas iniciales."):tr("Aún no hay un informe de logits compatible; se muestran solo condiciones medidas.")} {" "}{tr("Una semilla o una muestra pequeña no prueban una tendencia general.")}{""}</p>
 </Widget>;
}
export default function DistillGapChart({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>{""}{tr("Preparando las mediciones de destilación.")}{""}</p>;return report?.teacher_validation&&report?.student_baseline_validation?<Ready locale={locale} data={report}/>:<p>{""}{tr("La brecha de destilación espera una ejecución real de los laboratorios.")}{""}</p>}
