import {useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import {traceData} from './traceData';

const questions=Array.from(new Set(traceData.map(r=>r.question)));
/** Comparación real de dos preguntas, con cuatro pasajes por método. */
export default function Trace({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [question,setQuestion]=useState('0'),[stage,setStage]=useState('1');
  const q=questions[Number(question)],one=traceData.find(x=>x.question===q&&x.method==='single')!,iter=traceData.find(x=>x.question===q&&x.method==='iterative')!,agent=traceData.find(x=>x.question===q&&x.method==='react')!;
  const show=(row:typeof one,count:number)=><ol>{row.passages.slice(0,count).map((p,i)=><li key={i}><details><summary>{p.title}</summary><p>{p.text}</p></details></li>)}</ol>;
  return <Widget locale={locale} layout="bottom" hint={en ? "Only two questions; each method received four passages and shares an 8,192-token cap. Actual token use differs." : "Solo dos preguntas; cada método recibió cuatro pasajes y comparte un tope de 8192 tokens. El uso real de tokens difiere."} onReset={()=>{setQuestion('0');setStage('1');}}
    controls={<><Select label={en ? "Question" : "Pregunta"} value={question} onChange={setQuestion} options={questions.map((_,i)=>({value:String(i),label:`${en ? "Question" : "Pregunta"} ${i+1}`}))}/><Segmented label={en ? "Step" : "Paso"} value={stage} onChange={setStage} options={[{value:'1',label:(en ? 'First hop' : 'Primer salto')},{value:'2',label:(en ? 'Second hop and answer' : 'Segundo y respuesta')}]}/></>}
    readouts={<><Readout label={en ? "Recall with one search" : "Recall con una búsqueda"} value={num(one.recall,2)}/><Readout label={en ? "Iterative recall" : "Recall iterativo"} value={num(iter.recall,2)}/><Readout label={en ? "Iterative tokens" : "Tokens iterativos"} value={String(iter.tokens)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>{en ? "Question:" : "Pregunta:"}</strong> {q}</p><p><strong>{en ? "Reference:" : "Referencia:"}</strong> {iter.reference}. {en ? "Exact match does not replace semantic review." : "La coincidencia exacta no sustituye revisión semántica."}</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 280px),1fr))',gap:'1rem'}}>
        <section><h4>{en ? "One search" : "Una búsqueda"}</h4>{show(one,4)}{stage==='2'&&<p><strong>{en ? "Answer:" : "Respuesta:"}</strong> {one.answer.text}</p>}</section>
        <section><h4>{en ? "Iterative retrieval" : "Recuperación iterativa"}</h4>{show(iter,stage==='1'?2:4)}{stage==='2'&&<><p><strong>{en ? "Derived query:" : "Consulta derivada:"}</strong> {iter.steps[0]?.next_query}</p><p><strong>{en ? "Answer:" : "Respuesta:"}</strong> {iter.answer.text}</p></>}</section>
      </div>
      {stage==='2'&&<p>{en ? "A variant using search as a tool asked" : "Una variante con búsqueda como herramienta formuló"} «{agent.steps[0]?.next_query}» {en ? "and answered" : "y respondió"} «{agent.answer.text}». {en ? "This test forces a second search; it is not a full evaluation of an autonomous agent." : "En esta prueba se fuerza una segunda búsqueda; no es una evaluación completa de un agente autónomo."}</p>}
    </div>
  </Widget>;
}
