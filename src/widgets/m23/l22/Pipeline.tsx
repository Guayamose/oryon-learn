import {useState} from 'react';
import {Widget,Select,Segmented,Readout,num} from '@/widgets/kit';
import {pipelineData as d} from './pipelineData';

/** Una traza ejecutada; al quitar reranking no se inventa una respuesta alternativa. */
export default function Pipeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [stage,setStage]=useState('lex'),[rerank,setRerank]=useState('si'),[source,setSource]=useState(1);
  const c=d.case;
  const stageKey=stage==='reranked'&&rerank==='no'?'fused':stage;
  const lists:{[key:string]:{ids:number[],scores:number[],label:string}}={
    lex:{ids:c.lex,scores:c.bm25scores,label:'BM25'},
    dense:{ids:c.dense,scores:c.denseScores,label:(en ? 'HNSW cosine' : 'Coseno HNSW')},
    fused:{ids:c.fused,scores:c.fusedScores,label:'RRF'},
    reranked:{ids:c.reranked,scores:c.crossScores,label:'Logit cross-encoder'},
  };
  const list=lists[stageKey],selected=list?.ids.slice(0,5)??[];
  const actual=rerank==='si';
  const prompt='Answer the question using only the numbered sources. Give a short answer followed by a source citation [n]; if the answer is not in the sources, say UNKNOWN.\nQuestion: '+c.question.question+'\nSources:\n'+d.generation.texts.map((text,i)=>`[${i+1}] ${text}`).join('\n');
  return <Widget locale={locale} layout="bottom" hint={en ? "Inspect a stage of the real trace. Without reranking the fusion is shown, but no alternative answer was generated." : "Consulta una etapa de la traza real. Sin reranking se muestra la fusión, pero no se ha generado otra respuesta."} onReset={()=>{setStage('lex');setRerank('si');setSource(1);}}
    controls={<><Select label={en ? "Stage" : "Etapa"} value={stage} onChange={setStage} options={[{value:'rewrite',label:(en ? 'Query and rewrite' : 'Consulta y reescritura')},{value:'lex',label:'BM25'},{value:'dense',label:'E5 y HNSW'},{value:'fused',label:(en ? 'RRF fusion' : 'Fusión RRF')},{value:'reranked',label:'Cross-encoder'},{value:'prompt',label:'Prompt'},{value:'answer',label:(en ? 'Answer and citations' : 'Respuesta y citas')}]}/><Segmented label="Cross-encoder" value={rerank} onChange={setRerank} options={[{value:'si',label:(en ? 'Enabled' : 'Activo')},{value:'no',label:(en ? 'Omitted' : 'Omitido')}]}/></>}
    readouts={list?<Readout label={en ? "SQuAD source in top 5" : "Fuente de SQuAD en top 5"} value={selected.includes(c.question.context)?(en ? 'yes' : 'sí'):'no'}/>:undefined}>
    <p style={{padding:'0 1rem',color:'var(--ink)'}}><strong>{en ? "Question:" : "Pregunta:"}</strong> {c.question.question}</p>
    {stage==='rewrite'&&<div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "Ablation rewrite" : "Reescritura de la ablación"}: {d.rewrite||(en ? "not yet recorded" : "aún no registrada")}.</p><p>{en ? "This figure’s candidate trace uses the original query." : "La traza de candidatos de esta figura usa la consulta original."}</p></div>}
    {list&&<div style={{padding:'1rem',color:'var(--ink)'}}><p>{list.label}; {en ? "first five of the measured list" : "cinco primeros de la lista medida"}{stage==='reranked'&&rerank==='no'?(en ? ' without reranking' : ' sin reranking'):''}.</p><ol>{selected.map((id,i)=>{const doc=d.docs.find(x=>x.id===id);return <li key={id}><strong>{doc?.title ?? (en ? 'Passage' : 'Pasaje')} · ID {id}</strong> · {num(list.scores[i],3)}<br/>{doc?.text.slice(0,200)}…</li>})}</ol></div>}
    {(stage==='prompt'||stage==='answer')&&(!actual?<p style={{padding:'1rem',color:'var(--ink-2)'}}>{en ? "Generation was not run with the reranker omitted." : "No se ha ejecutado generación con el reranker omitido."}</p>:<div style={{padding:'1rem',color:'var(--ink)'}}>
      <p>{en ? "Actual prompt: instructions to answer only from sources, question, and five numbered passages. Input:" : "Prompt real: instrucciones de responder solo con fuentes, pregunta y cinco pasajes numerados. Entrada:"} {d.generation.usage.prompt_tokens} tokens; {en ? "model limit" : "límite del modelo"}: 4096.</p>
      <details><summary>{en ? "Show prompt text" : "Ver texto del prompt"}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{prompt}</pre></details>
      {stage==='answer'&&<p>{en ? "Answer" : "Respuesta"}: <strong>{d.generation.answer.split(/(\[\d+\])/g).map((part,i)=>{const match=part.match(/^\[(\d+)\]$/);return match?<a key={i} href="#m23-l22-fuente" onClick={()=>setSource(Number(match[1]))}>{part}</a>:part})}</strong></p>}
      <p>{en ? "Select a source to inspect the text received by the model:" : "Selecciona una fuente para inspeccionar el texto que recibió el modelo:"}</p>
      <Segmented label={en ? "Source" : "Fuente"} value={String(source)} onChange={v=>setSource(Number(v))} options={d.generation.texts.map((_,i)=>({value:String(i+1),label:`[${i+1}]`}))}/>
      <p id="m23-l22-fuente"><strong>{en ? "Source" : "Fuente"} [{source}]:</strong> {d.generation.texts[source-1]??(en ? 'identifier out of range' : 'identificador fuera de rango')}</p>
      {stage==='answer'&&<p>{en ? "Valid identifiers" : "Identificadores válidos"}: {d.generation.valid?(en ? 'yes' : 'sí'):'no'}; {en ? "reference answer present in a cited source" : "respuesta de referencia presente en una fuente citada"}: {d.generation.answer_in_cited_source?(en ? 'yes' : 'sí'):'no'}. {en ? "That match does not prove entailment." : "Esa coincidencia no prueba implicación."}</p>}
      {stage==='answer'&&<p>{en ? "For the first citation, the NLI verifier predicted" : "Para la primera cita, el verificador NLI predijo"} {d.nli[0].label} {en ? "with score" : "con puntuación"} {num(d.nli[0].probabilities.entailment,3)} {en ? "on a claim constructed for this question. This is a fallible signal, not proof." : "sobre una afirmación construida para esta pregunta. Es una señal falible, no una prueba."}</p>}
    </div>)}
  </Widget>;
}
