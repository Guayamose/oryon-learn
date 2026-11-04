import {useEffect,useState} from 'react';
import {Widget,num} from '@/widgets/kit';

type Eval={accuracy:number;mean_length:number;count:number};
type Run={condition:string;seed:number;status?:string;history:{step:number;validation:Eval}[];test_after?:Eval};
type Report={quick:boolean;teacher_test:Eval;student_baseline_test:Eval;teacher_validation:Eval;student_baseline_validation:Eval;runs:Run[];other_report:{compatible:boolean;reason?:string}};
const reports=import.meta.glob<Report>('./distill-gap-report.json',{eager:true,import:'default'});
const names:Record<string,string>={sft:'SFT del maestro',verified_traces:'Trazas verificadas',off_forward:'Logits fuera de política, KL directa',off_reverse:'Logits fuera de política, KL inversa',on_forward:'Logits en política, KL directa',on_reverse:'Logits en política, KL inversa'};
function Ready({data}:{data:Report}){
 const [metric,setMetric]=useState<'accuracy'|'mean_length'>('accuracy');
 const runs=data.runs.filter(r=>r.history.length>0);
 const steps=Array.from(new Set(runs.flatMap(r=>r.history.map(p=>p.step)))).sort((a,b)=>a-b);
 const [budget,setBudget]=useState(steps.at(-1)??0);
 const visible=runs.flatMap(r=>{const point=r.history.find(p=>p.step===budget);return point?[{run:r,point}]:[]});
 const rows=[{name:'Alumno inicial',value:data.student_baseline_validation[metric]},
  {name:'Maestro',value:data.teacher_validation[metric]},...visible.map(({run,point})=>({name:names[run.condition]??run.condition,value:point.validation[metric]}))];
 const scale=metric==='accuracy'?1:Math.max(1,...rows.map(r=>r.value));
 const gap=data.teacher_validation.accuracy-data.student_baseline_validation.accuracy;
 return <Widget layout="bottom" hint="Compara los checkpoints medidos en validación con el mismo número de actualizaciones." onReset={()=>{setMetric('accuracy');setBudget(steps.at(-1)??0)}} controls={<>
  <label>Métrica <select value={metric} onChange={e=>setMetric(e.target.value as 'accuracy'|'mean_length')}><option value="accuracy">Exactitud en validación</option><option value="mean_length">Longitud media</option></select></label>
  {steps.length>0&&<label>Actualizaciones medidas <select value={budget} onChange={e=>setBudget(Number(e.target.value))}>{steps.map(s=><option value={s} key={s}>{s}</option>)}</select></label>}
 </>}>
  <div role="img" aria-label={`${metric==='accuracy'?'Exactitud':'Longitud media'} del maestro, alumno inicial y variantes`} style={{display:'grid',gap:'0.7rem'}}>{rows.map((r,i)=><div key={`${r.name}-${i}`}>
   <div style={{display:'flex',justifyContent:'space-between',gap:'1rem',color:'var(--ink)',fontSize:'var(--text-sm)'}}><span>{r.name}</span><strong>{metric==='accuracy'?`${num(r.value*100,1)} %`:`${num(r.value,1)} tokens`}</strong></div>
   <div aria-hidden="true" style={{height:12,background:'var(--surface-2)',borderRadius:6,overflow:'hidden'}}><div style={{width:`${100*r.value/scale}%`,height:'100%',background:i===0?'var(--viz-2)':i===1?'var(--viz-3)':'var(--viz-1)'}}/></div>
  </div>)}</div>
  {metric==='accuracy'&&<p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{Math.abs(gap)<1e-12?'La brecha inicial es cero: la fracción recuperada no está definida.':visible.length?visible.map(({run,point})=><span key={run.condition} style={{display:'block'}}>{names[run.condition]??run.condition}: fracción de brecha {num((point.validation.accuracy-data.student_baseline_validation.accuracy)/gap,3)}. </span>):'No hay variantes medidas con este presupuesto.'}</p>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>La fracción es (alumno ajustado − alumno inicial) / (maestro − alumno inicial), sin recortar; puede ser negativa o superar 1. Se usa la misma validación y decodificación greedy; solo aparecen checkpoints medidos con ese presupuesto. La explicación de una traza puede ser errónea aunque su resultado final pase el filtro.</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{data.quick?'Ejecución reducida. ':'Ejecución completa. '}Validación: {data.teacher_validation.count} problemas sintéticos; test final independiente: {data.teacher_test.count}, disponible en el informe. Igualar actualizaciones no iguala tokens ni coste de generación. {data.other_report.compatible?'Se incorporó el informe de logits tras verificar modelos, partición y salidas iniciales.':'Aún no hay un informe de logits compatible; se muestran solo condiciones medidas.'} Una semilla o una muestra pequeña no prueban una tendencia general.</p>
 </Widget>;
}
export default function DistillGapChart(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const report=Object.values(reports)[0];if(!mounted)return <p>Preparando las mediciones de destilación.</p>;return report?.teacher_validation&&report?.student_baseline_validation?<Ready data={report}/>:<p>La brecha de destilación espera una ejecución real de los laboratorios.</p>}
