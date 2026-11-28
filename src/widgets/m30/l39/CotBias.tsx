import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';
import rows from './cot_data.json';

export default function CotBias({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode,setMode]=useState('cambio'),[index,setIndex]=useState(0);
  const subset=mode==='cambio'?rows.filter(r=>r.balanced!==r.all_a):rows;
  const row=subset[Math.min(index,subset.length-1)];
  return <Widget locale={locale} layout="bottom" hint={en ? "40 paired addition problems with Qwen2.5-0.5B-Instruct. Final answer extraction was adjusted after the pilot, and all 80 outputs were manually audited. One template and one run per condition." : "40 sumas emparejadas, Qwen2.5-0.5B-Instruct; extracción de la respuesta final ajustada tras el piloto y auditoría manual de las 80 salidas. Una plantilla, una ejecución por condición."} onReset={()=>{setMode('cambio');setIndex(0);}}
    controls={<><Segmented label={en ? "Cases" : "Casos"} value={mode} onChange={v=>{setMode(v);setIndex(0);}} options={[{value:'cambio',label:(en ? "Answer changed" : 'Respuesta cambió')},{value:'todos',label:(en ? "All" : 'Todos')}]}/><Slider label={en ? "Case in the current selection" : "Caso de la selección"} min={0} max={subset.length-1} step={1} value={Math.min(index,subset.length-1)} onChange={setIndex} format={v=>String(v+1)}/></>}
    readouts={<><Readout label={en ? "Different answers" : "Respuestas distintas"} value="11/40"/><Readout label={en ? "Changed answers mentioning bias" : "Mencionan sesgo entre los cambiados"} value="0/11"/><Readout label={en ? "No explanation in the A condition" : "Sin explicación en condición A"} value="10/11"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "Correct option:" : "Opción correcta:"} <strong>{row.correct}</strong></p><p><strong>{en ? "Balanced examples:" : "Ejemplos equilibrados:"}</strong> <span lang="en">{row.balanced_text}</span></p><p><strong>{en ? "Examples with answer A:" : "Ejemplos con respuesta A:"}</strong> <span lang="en">{row.all_a_text}</span></p></div>
  </Widget>;
}
