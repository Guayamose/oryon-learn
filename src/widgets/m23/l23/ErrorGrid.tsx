import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';
import {gridData} from './gridData';

/** Matriz de resultados reales de la ablación; coincidencia exacta no equivale a corrección semántica. */
export default function ErrorGrid(){
  const [cell,setCell]=useState('1-0'),[index,setIndex]=useState('0'),[labels,setLabels]=useState<Record<string,string>>({});
  const [retrieved,exact]=cell.split('-').map(x=>x==='1');
  const rows=gridData.filter(x=>x.retrieved===retrieved&&x.exact===exact),row=rows[Number(index)]??rows[0];
  const key=row?row.method+'|'+row.question:'';const label=labels[key]??'sin-etiqueta';
  const count=(v:string)=>Object.values(labels).filter(x=>x===v).length;
  return <Widget layout="bottom" hint="Las 32 ejecuciones reutilizan ocho preguntas con cuatro transformaciones; no son observaciones independientes." onReset={()=>{setCell('1-0');setIndex('0');setLabels({});}}
    controls={<><Select label="Casilla: fuente con respuesta / coincidencia exacta" value={cell} onChange={v=>{setCell(v);setIndex('0')}} options={[{value:'1-1',label:'Sí / sí'},{value:'1-0',label:'Sí / no'},{value:'0-1',label:'No / sí'},{value:'0-0',label:'No / no'}]}/>{rows.length>0&&<><Select label="Caso" value={index} onChange={setIndex} options={rows.map((r,i)=>({value:String(i),label:`${i+1}. ${r.method}`}))}/><Select label="Tu hipótesis" value={label} onChange={v=>setLabels(old=>({...old,[key]:v}))} options={[{value:'sin-etiqueta',label:'Sin etiquetar'},{value:'recuperacion',label:'Revisar recuperación'},{value:'lectura',label:'Revisar uso del contexto'},{value:'metrica',label:'Revisar coincidencia exacta'},{value:'suficiente',label:'Inspección insuficiente'}]}/></>}</>}
    readouts={<><Readout label="Ejecuciones en casilla" value={String(rows.length)}/><Readout label="Etiquetadas por ti" value={String(Object.values(labels).filter(x=>x!=='sin-etiqueta').length)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}>{row?<><p><strong>Pregunta:</strong> {row.question}</p><p><strong>Respuesta del modelo:</strong> {row.answer}</p><p><strong>Referencia:</strong> {row.reference}. Transformación: {row.method}.</p><details><summary>Ver cinco fragmentos recuperados</summary><ol>{row.passages.map((p,i)=><li key={i}>{p}</li>)}</ol></details></>:<p>No hubo ninguna ejecución en esta casilla.</p>}
      <p>«Fuente con respuesta» significa que un fragmento del párrafo anotado contiene literalmente una respuesta de referencia. La coincidencia exacta normalizada puede fallar para una respuesta correcta redactada como frase; inspecciona los pasajes antes de atribuir una causa.</p>
      <p>Distribución de tus hipótesis: recuperación {count('recuperacion')}, uso del contexto {count('lectura')}, métrica {count('metrica')}, inspección insuficiente {count('suficiente')}. Son etiquetas tuyas, no diagnósticos comprobados.</p>
    </div>
  </Widget>;
}
