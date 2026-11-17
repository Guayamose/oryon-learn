import {useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import {pipelineData as d} from './pipelineData';

/** Una traza ejecutada; al quitar reranking no se inventa una respuesta alternativa. */
export default function Pipeline(){
  const [stage,setStage]=useState('lex'),[rerank,setRerank]=useState('si'),[source,setSource]=useState(1);
  const c=d.case;
  const stageKey=stage==='reranked'&&rerank==='no'?'fused':stage;
  const lists:{[key:string]:{ids:number[],scores:number[],label:string}}={
    lex:{ids:c.lex,scores:c.bm25scores,label:'BM25'},
    dense:{ids:c.dense,scores:c.denseScores,label:'Coseno HNSW'},
    fused:{ids:c.fused,scores:c.fusedScores,label:'RRF'},
    reranked:{ids:c.reranked,scores:c.crossScores,label:'Logit cross-encoder'},
  };
  const list=lists[stageKey],selected=list?.ids.slice(0,5)??[];
  const actual=rerank==='si';
  const prompt='Answer the question using only the numbered sources. Give a short answer followed by a source citation [n]; if the answer is not in the sources, say UNKNOWN.\nQuestion: '+c.question.question+'\nSources:\n'+d.generation.texts.map((text,i)=>`[${i+1}] ${text}`).join('\n');
  return <Widget layout="bottom" hint="Consulta una etapa de la traza real. Sin reranking se muestra la fusión, pero no se ha generado otra respuesta." onReset={()=>{setStage('lex');setRerank('si');setSource(1);}}
    controls={<><Select label="Etapa" value={stage} onChange={setStage} options={[{value:'rewrite',label:'Consulta y reescritura'},{value:'lex',label:'BM25'},{value:'dense',label:'E5 y HNSW'},{value:'fused',label:'Fusión RRF'},{value:'reranked',label:'Cross-encoder'},{value:'prompt',label:'Prompt'},{value:'answer',label:'Respuesta y citas'}]}/><Segmented label="Cross-encoder" value={rerank} onChange={setRerank} options={[{value:'si',label:'Activo'},{value:'no',label:'Omitido'}]}/></>}
    readouts={list?<Readout label="Fuente de SQuAD en top 5" value={selected.includes(c.question.context)?'sí':'no'}/>:undefined}>
    <p style={{padding:'0 1rem',color:'var(--ink)'}}><strong>Pregunta:</strong> {c.question.question}</p>
    {stage==='rewrite'&&<div style={{padding:'1rem',color:'var(--ink)'}}><p>Reescritura de la ablación: {d.rewrite||'aún no registrada'}.</p><p>La traza de candidatos de esta figura usa la consulta original.</p></div>}
    {list&&<div style={{padding:'1rem',color:'var(--ink)'}}><p>{list.label}; cinco primeros de la lista medida{stage==='reranked'&&rerank==='no'?' sin reranking':''}.</p><ol>{selected.map((id,i)=>{const doc=d.docs.find(x=>x.id===id);return <li key={id}><strong>{doc?.title ?? 'Pasaje'} · ID {id}</strong> · {num(list.scores[i],3)}<br/>{doc?.text.slice(0,200)}…</li>})}</ol></div>}
    {(stage==='prompt'||stage==='answer')&&(!actual?<p style={{padding:'1rem',color:'var(--ink-2)'}}>No se ha ejecutado generación con el reranker omitido.</p>:<div style={{padding:'1rem',color:'var(--ink)'}}>
      <p>Prompt real: instrucciones de responder solo con fuentes, pregunta y cinco pasajes numerados. Entrada: {d.generation.usage.prompt_tokens} tokens; límite del modelo: 4096.</p>
      <details><summary>Ver texto del prompt</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{prompt}</pre></details>
      {stage==='answer'&&<p>Respuesta: <strong>{d.generation.answer.split(/(\[\d+\])/g).map((part,i)=>{const match=part.match(/^\[(\d+)\]$/);return match?<a key={i} href="#m23-l22-fuente" onClick={()=>setSource(Number(match[1]))}>{part}</a>:part})}</strong></p>}
      <p>Selecciona una fuente para inspeccionar el texto que recibió el modelo:</p>
      <Segmented label="Fuente" value={String(source)} onChange={v=>setSource(Number(v))} options={d.generation.texts.map((_,i)=>({value:String(i+1),label:`[${i+1}]`}))}/>
      <p id="m23-l22-fuente"><strong>Fuente [{source}]:</strong> {d.generation.texts[source-1]??'identificador fuera de rango'}</p>
      {stage==='answer'&&<p>Identificadores válidos: {d.generation.valid?'sí':'no'}; respuesta de referencia presente en una fuente citada: {d.generation.answer_in_cited_source?'sí':'no'}. Esa coincidencia no prueba implicación.</p>}
      {stage==='answer'&&<p>Para la primera cita, el verificador NLI predijo {d.nli[0].label} con puntuación {num(d.nli[0].probabilities.entailment,3)} sobre una afirmación construida para esta pregunta. Es una señal falible, no una prueba.</p>}
    </div>)}
  </Widget>;
}
