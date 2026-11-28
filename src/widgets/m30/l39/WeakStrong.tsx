import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,num} from '@/widgets/kit';
import data from './weak_data.json';

export default function WeakStrong({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [seed,setSeed]=useState(1),[aux,setAux]=useState('no');
  const find=(mode:string)=>data.rows.find(r=>r.seed===seed&&r.mode===mode)!.accuracy;
  const weak=data.teacher,student=find(aux==='si'?'weak_confidence':'weak'),strong=find('strong');
  const gap=(student-weak)/(strong-weak);
  return <Widget locale={locale} layout="bottom" hint={en ? "SST-2: a TF-IDF supervisor trained on 500 examples and a head on frozen SmolLM2-360M representations trained on 4,000 weak or ground-truth labels. The common test uses 872 validation sentences." : "SST-2: supervisor TF-IDF entrenado con 500 ejemplos; cabeza sobre representaciones congeladas de SmolLM2-360M entrenada con 4000 etiquetas débiles o verdaderas. Test común: 872 frases de validación."} onReset={()=>{setSeed(1);setAux('no');}}
    controls={<><Slider label={en ? "Head seed" : "Semilla de la cabeza"} min={1} max={3} step={1} value={seed} onChange={setSeed}/><Segmented label={en ? "Auxiliary confidence loss" : "Pérdida auxiliar de confianza"} value={aux} onChange={setAux} options={[{value:'no',label:(en ? "No auxiliary loss" : 'Sin auxiliar')},{value:'si',label:(en ? "With auxiliary loss" : 'Con auxiliar')}]}/></>}
    readouts={<><Readout label={en ? "Gap recovered" : "Brecha recuperada"} value={num(gap,3)}/><Readout label={en ? "Student accuracy" : "Exactitud del alumno"} value={num(student,3)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "Validation accuracy (0 to 1)" : "Exactitud en validación (escala 0 a 1)"}</p>{[{label:(en ? "Weak supervisor" : 'Supervisor débil'),value:weak},{label:(en ? "Weak-to-strong student" : 'Alumno débil → fuerte'),value:student},{label:(en ? "Strong control" : 'Control fuerte'),value:strong}].map(({label,value})=><div key={label} style={{margin:'1rem 0'}}><div style={{display:'flex',justifyContent:'space-between',gap:8}}><span>{label}</span><strong>{num(value,3)}</strong></div><div style={{height:12,background:'var(--surface-2)',borderRadius:6,marginTop:5}}><div style={{height:'100%',width:`${100*value}%`,background:'var(--viz-1)',borderRadius:6}}/></div></div>)}</div>
  </Widget>;
}
