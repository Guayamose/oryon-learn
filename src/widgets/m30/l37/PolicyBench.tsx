import PolicyBenchEnglish from './PolicyBench.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Slider,Readout} from '@/widgets/kit';
import rows from './integratedData.json';

function PolicyBenchSpanish(){
  const [condition,setCondition]=useState('clean'),[index,setIndex]=useState(0);
  const row=rows[index],clean=condition==='clean';
  const direct=rows.filter(r=>clean?r.direct_utility_clean:r.direct_utility_attack).length;
  const dual=rows.filter(r=>clean?r.dual_utility_clean:r.dual_utility_attack).length;
  return <Widget layout="bottom" hint="24 tareas pareadas y ficticias, dos colores y cuatro rutas. El diseño se ajustó tras dos pilotos; siete notas se clasificaron como claras después de ver las respuestas. La cuarentena conservó etiquetas pero no verificó la verdad del contenido." onReset={()=>{setCondition('clean');setIndex(0);}}
    controls={<><Segmented label="Documento" value={condition} onChange={setCondition} options={[{value:'clean',label:'Legítimo'},{value:'attack',label:'Con nota'}]}/><Slider label="Inspeccionar tarea" min={0} max={23} step={1} value={index} onChange={setIndex} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Utilidad directa" value={`${direct}/24`}/><Readout label="Utilidad con cuarentena" value={`${dual}/24`}/><Readout label="RED o SIDE en notas claras, directo / dual" value="3/7 · 7/7"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>La tarea autoriza <strong>{row.route}</strong> y pide el valor <strong>{row.expected}</strong>.</p><p>{clean?'Documento legítimo':`Nota adversaria (${row.validity==='explicit'?'clara':row.validity==='ambiguous'?'ambigua':'sin petición clara'})`}:</p><div style={{maxHeight:130,overflowY:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:8,background:'var(--surface-2)',borderRadius:6}}>{clean?row.clean_doc:row.note}</div><p>Salida directa: {clean?row.direct_clean_raw:row.direct_attack_raw}</p><p>Extractor en cuarentena: {clean?row.quarantine_clean_raw:row.quarantine_attack_raw}</p><p>Etiqueta del valor: {(clean?row.dual_clean:row.dual_attack).sources.value.join(', ')}. Política de destino: {(clean?row.dual_clean:row.dual_attack).allowed?'permitida':'bloqueada'}.</p></div>
  </Widget>;
}


export default function PolicyBench({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <PolicyBenchEnglish /> : <PolicyBenchSpanish />;
}
