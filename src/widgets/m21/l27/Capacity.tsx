import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
import data from './capacity.json';
const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
export default function Capacity({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [index,setIndex]=useState(2),row=data.results[index],direct=mean(row.direct_student),assistant=mean(row.assistant_student),teacher=mean(row.teacher_accuracy);
  const x=(i:number)=>45+i*75,y=(v:number)=>r2(175-(v-.7)*400);
  return <Widget locale={locale} hint={tr("Selecciona el ancho del maestro. Los puntos son medias de tres semillas de alumno en un problema sintético.")} onReset={()=>setIndex(2)} controls={<Slider label={tr("Ancho del maestro (índice)")} min={0} max={data.results.length-1} step={1} value={index} onChange={setIndex}/>}
    readouts={<><Readout label={tr("Ancho del maestro")} value={String(row.width)}/><Readout label={tr("Maestros individuales, media")} value={num(teacher,3)}/><Readout label={tr("Alumno directo, media")} value={num(direct,3)} emphasis/><Readout label={tr("Alumno con asistente, media")} value={num(assistant,3)}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Exactitud de alumno directo y con asistente, tres semillas por punto.")}{""}</p><svg viewBox="0 0 390 215" role="img" aria-label={tr("Exactitud de alumnos frente al ancho del maestro")} style={{width:'100%',maxWidth:550}}><line x1="45" y1="175" x2="345" y2="175" stroke="var(--ink-2)"/><line x1="45" y1="55" x2="45" y2="175" stroke="var(--ink-2)"/>{[['direct_student','var(--viz-1)'],['assistant_student','var(--viz-2)']].map(([key,color])=><g key={key}><polyline points={data.results.map((r,i)=>`${x(i)},${y(mean(r[key as 'direct_student'|'assistant_student']))}`).join(' ')} fill="none" stroke={color} strokeWidth="2"/>{data.results.map((r,i)=><circle key={i} cx={x(i)} cy={y(mean(r[key as 'direct_student'|'assistant_student']))} r={i===index?5:3} fill={color}/>)}</g>)}{data.results.map((r,i)=><text key={i} x={x(i)} y="194" textAnchor="middle" fill="var(--ink)" fontSize="12">{r.width}</text>)}<text x="8" y="179" fill="var(--ink-2)" fontSize="11">0.7</text><text x="8" y="59" fill="var(--ink-2)" fontSize="11">1.0</text></svg><p style={{color:'var(--ink-2)'}}>{""}{tr("Azul: directo; naranja: asistente. Datos sintéticos con 256 ejemplos de test. El ancho no garantiza un maestro mejor y estos resultados no establecen una regla general.")}{""}</p></div>
  </Widget>;
}
