import {useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import {traceData} from './traceData';

const questions=Array.from(new Set(traceData.map(r=>r.question)));
/** Comparación real de dos preguntas, con cuatro pasajes por método. */
export default function Trace(){
  const [question,setQuestion]=useState('0'),[stage,setStage]=useState('1');
  const q=questions[Number(question)],one=traceData.find(x=>x.question===q&&x.method==='single')!,iter=traceData.find(x=>x.question===q&&x.method==='iterative')!,agent=traceData.find(x=>x.question===q&&x.method==='react')!;
  const show=(row:typeof one,count:number)=><ol>{row.passages.slice(0,count).map((p,i)=><li key={i}><details><summary>{p.title}</summary><p>{p.text}</p></details></li>)}</ol>;
  return <Widget layout="bottom" hint="Solo dos preguntas; cada método recibió cuatro pasajes y comparte un tope de 8192 tokens. El uso real de tokens difiere." onReset={()=>{setQuestion('0');setStage('1');}}
    controls={<><Select label="Pregunta" value={question} onChange={setQuestion} options={questions.map((_,i)=>({value:String(i),label:`Pregunta ${i+1}`}))}/><Segmented label="Paso" value={stage} onChange={setStage} options={[{value:'1',label:'Primer salto'},{value:'2',label:'Segundo y respuesta'}]}/></>}
    readouts={<><Readout label="Recall con una búsqueda" value={num(one.recall,2)}/><Readout label="Recall iterativo" value={num(iter.recall,2)}/><Readout label="Tokens iterativos" value={String(iter.tokens)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>Pregunta:</strong> {q}</p><p><strong>Referencia:</strong> {iter.reference}. La coincidencia exacta no sustituye revisión semántica.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 280px),1fr))',gap:'1rem'}}>
        <section><h4>Una búsqueda</h4>{show(one,4)}{stage==='2'&&<p><strong>Respuesta:</strong> {one.answer.text}</p>}</section>
        <section><h4>Recuperación iterativa</h4>{show(iter,stage==='1'?2:4)}{stage==='2'&&<><p><strong>Consulta derivada:</strong> {iter.steps[0]?.next_query}</p><p><strong>Respuesta:</strong> {iter.answer.text}</p></>}</section>
      </div>
      {stage==='2'&&<p>Una variante con búsqueda como herramienta formuló «{agent.steps[0]?.next_query}» y respondió «{agent.answer.text}». En esta prueba se fuerza una segunda búsqueda; no es una evaluación completa de un agente autónomo.</p>}
    </div>
  </Widget>;
}
