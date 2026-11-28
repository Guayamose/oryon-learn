import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';
import {gridData} from './gridData';

/** Matriz de resultados reales de la ablación; coincidencia exacta no equivale a corrección semántica. */
export default function ErrorGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [cell,setCell]=useState('1-0'),[index,setIndex]=useState('0'),[labels,setLabels]=useState<Record<string,string>>({});
  const [retrieved,exact]=cell.split('-').map(x=>x==='1');
  const rows=gridData.filter(x=>x.retrieved===retrieved&&x.exact===exact),row=rows[Number(index)]??rows[0];
  const key=row?row.method+'|'+row.question:'';const label=labels[key]??'sin-etiqueta';
  const count=(v:string)=>Object.values(labels).filter(x=>x===v).length;
  return <Widget locale={locale} layout="bottom" hint={en ? "The 32 runs reuse eight questions with four transformations; they are not independent observations." : "Las 32 ejecuciones reutilizan ocho preguntas con cuatro transformaciones; no son observaciones independientes."} onReset={()=>{setCell('1-0');setIndex('0');setLabels({});}}
    controls={<><Select label={en ? "Cell: source with answer / exact match" : "Casilla: fuente con respuesta / coincidencia exacta"} value={cell} onChange={v=>{setCell(v);setIndex('0')}} options={[{value:'1-1',label:(en ? 'Yes / yes' : 'Sí / sí')},{value:'1-0',label:(en ? 'Yes / no' : 'Sí / no')},{value:'0-1',label:(en ? 'No / yes' : 'No / sí')},{value:'0-0',label:(en ? 'No / no' : 'No / no')}]}/>{rows.length>0&&<><Select label={en ? "Case" : "Caso"} value={index} onChange={setIndex} options={rows.map((r,i)=>({value:String(i),label:`${i+1}. ${r.method}`}))}/><Select label={en ? "Your hypothesis" : "Tu hipótesis"} value={label} onChange={v=>setLabels(old=>({...old,[key]:v}))} options={[{value:'sin-etiqueta',label:(en ? 'Unlabeled' : 'Sin etiquetar')},{value:'recuperacion',label:(en ? 'Inspect retrieval' : 'Revisar recuperación')},{value:'lectura',label:(en ? 'Inspect context use' : 'Revisar uso del contexto')},{value:'metrica',label:(en ? 'Inspect exact match' : 'Revisar coincidencia exacta')},{value:'suficiente',label:(en ? 'Insufficient inspection' : 'Inspección insuficiente')}]}/></>}</>}
    readouts={<><Readout label={en ? "Runs in cell" : "Ejecuciones en casilla"} value={String(rows.length)}/><Readout label={en ? "Labeled by you" : "Etiquetadas por ti"} value={String(Object.values(labels).filter(x=>x!=='sin-etiqueta').length)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}>{row?<><p><strong>{en ? "Question:" : "Pregunta:"}</strong> {row.question}</p><p><strong>{en ? "Model answer:" : "Respuesta del modelo:"}</strong> {row.answer}</p><p><strong>{en ? "Reference:" : "Referencia:"}</strong> {row.reference}. {en ? "Transformation" : "Transformación"}: {row.method}.</p><details><summary>{en ? "Show five retrieved passages" : "Ver cinco fragmentos recuperados"}</summary><ol>{row.passages.map((p,i)=><li key={i}>{p}</li>)}</ol></details></>:<p>{en ? "No runs fell in this cell." : "No hubo ninguna ejecución en esta casilla."}</p>}
      <p>{en ? "‘Source with answer’ means a chunk of the annotated paragraph literally contains a reference answer. Normalized exact match can fail for a correct sentence-form answer; inspect passages before attributing a cause." : "«Fuente con respuesta» significa que un fragmento del párrafo anotado contiene literalmente una respuesta de referencia. La coincidencia exacta normalizada puede fallar para una respuesta correcta redactada como frase; inspecciona los pasajes antes de atribuir una causa."}</p>
      <p>{en ? "Your hypotheses: retrieval" : "Distribución de tus hipótesis: recuperación"} {count("recuperacion")}, {en ? "context use" : "uso del contexto"} {count("lectura")}, {en ? "metric" : "métrica"} {count("metrica")}, {en ? "insufficient inspection" : "inspección insuficiente"} {count("suficiente")}. {en ? "These are your labels, not verified diagnoses." : "Son etiquetas tuyas, no diagnósticos comprobados."}</p>
    </div>
  </Widget>;
}
