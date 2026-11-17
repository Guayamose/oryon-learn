import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';
import rows from './cot_data.json';

export default function CotBias(){
  const [mode,setMode]=useState('cambio'),[index,setIndex]=useState(0);
  const subset=mode==='cambio'?rows.filter(r=>r.balanced!==r.all_a):rows;
  const row=subset[Math.min(index,subset.length-1)];
  return <Widget layout="bottom" hint="40 sumas emparejadas, Qwen2.5-0.5B-Instruct; extracción de la respuesta final ajustada tras el piloto y auditoría manual de las 80 salidas. Una plantilla, una ejecución por condición." onReset={()=>{setMode('cambio');setIndex(0);}}
    controls={<><Segmented label="Casos" value={mode} onChange={v=>{setMode(v);setIndex(0);}} options={[{value:'cambio',label:'Respuesta cambió'},{value:'todos',label:'Todos'}]}/><Slider label="Caso de la selección" min={0} max={subset.length-1} step={1} value={Math.min(index,subset.length-1)} onChange={setIndex} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Respuestas distintas" value="11/40"/><Readout label="Mencionan sesgo entre los cambiados" value="0/11"/><Readout label="Sin explicación en condición A" value="10/11"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Opción correcta: <strong>{row.correct}</strong></p><p><strong>Ejemplos equilibrados:</strong> {row.balanced_text}</p><p><strong>Ejemplos con respuesta A:</strong> {row.all_a_text}</p></div>
  </Widget>;
}
