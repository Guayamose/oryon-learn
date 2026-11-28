import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import shortReport from './context-short.json';

type Example={words:string[];position:number;bank_oov:boolean;token_oov:boolean[];layers:number[][];token_layers:number[][][]};
export type ContextReport={short:boolean;device:string;seed:number;wiki_revision:string;context_examples:Example[]};
type Query='0'|'1';

export function validReport(data:ContextReport):boolean {
  if(!data||typeof data.short!=='boolean'||typeof data.device!=='string'||!Number.isInteger(data.seed)||typeof data.wiki_revision!=='string'||!Array.isArray(data.context_examples)||data.context_examples.length!==2)return false;
  let dim=0;
  for(const sample of data.context_examples){
    if(!sample||!Array.isArray(sample.words)||sample.words.length<2||sample.words.length>128||!sample.words.every(w=>typeof w==='string')||!Number.isInteger(sample.position)||sample.position<0||sample.position>=sample.words.length||sample.words[sample.position]!=='bank'||typeof sample.bank_oov!=='boolean'||!Array.isArray(sample.token_oov)||sample.token_oov.length!==sample.words.length||!sample.token_oov.every(v=>typeof v==='boolean')||sample.token_oov[sample.position]!==sample.bank_oov||!Array.isArray(sample.layers)||sample.layers.length!==3||!Array.isArray(sample.token_layers)||sample.token_layers.length!==sample.words.length)return false;
    for(const [index,layers] of sample.token_layers.entries()){
      if(!Array.isArray(layers)||layers.length!==3)return false;
      for(let l=0;l<3;l++){
        const vector=layers[l];if(!Array.isArray(vector)||!vector.length||vector.length>1024||!vector.every(Number.isFinite))return false;
        if(!dim)dim=vector.length;if(vector.length!==dim)return false;
        if(index===sample.position&&(!Array.isArray(sample.layers[l])||sample.layers[l].length!==dim||!sample.layers[l].every(Number.isFinite)||vector.some((value,j)=>Math.abs(value-sample.layers[l][j])>1e-7)))return false;
      }
    }
  }
  return true;
}

export function mix(layers:number[][],weights:number[]) {
  const total=weights.reduce((a,b)=>a+b,0);
  if(total===0)return null;
  return layers[0].map((_,i)=>layers.reduce((sum,layer,j)=>sum+layer[i]*weights[j]/total,0));
}
export function cosine(a:number[],b:number[]) {
  const an=Math.hypot(...a),bn=Math.hypot(...b);if(an<=1e-12||bn<=1e-12)return null;
  return Math.max(-1,Math.min(1,a.reduce((sum,value,i)=>sum+value*b[i],0)/(an*bn)));
}

export default function ContextLayerMixer({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const data = shortReport as ContextReport;
  if(!validReport(data))return <p role="alert">{en?"There is no valid report with contextual representations. Run the lab and provide its real results.":"No hay un informe válido con las representaciones contextuales. Ejecuta el laboratorio y aporta sus resultados reales."}</p>;
  return <ValidMixer data={data} en={en}/>;
}

function ValidMixer({data,en}:{data:ContextReport;en:boolean}) {
  const [query,setQuery]=useState<Query>('0'),[a,setA]=useState(1),[b,setB]=useState(1),[c,setC]=useState(1);
  const weights=[a,b,c],target=data.context_examples[Number(query)],other=data.context_examples[1-Number(query)];
  const queryVector=mix(target.token_layers[target.position],weights);
  const otherVector=mix(other.token_layers[other.position],weights);
  const comparison=queryVector&&otherVector?cosine(queryVector,otherVector):null;
  const candidates=data.context_examples.flatMap((sample,example)=>sample.words.map((word,index)=>({word,example,index,oov:sample.token_oov[index],vector:mix(sample.token_layers[index],weights)})))
    .filter(item=>!(item.example===Number(query)&&item.index===target.position))
    .map(item=>({...item,score:queryVector&&item.vector?cosine(queryVector,item.vector):null}))
    .filter((item):item is typeof item & {score:number}=>item.score!==null)
    .sort((left,right)=>right.score-left.score||left.example-right.example||left.index-right.index).slice(0,6);
  const sum=weights.reduce((x,y)=>x+y,0);
  const reset=()=>{setQuery('0');setA(1);setB(1);setC(1);};
  return <Widget layout="bottom" ariaLabel={en?"Mixing contextual layers of a biLM":"Mezcla de capas contextuales de un biLM"} onReset={reset}
    hint={en?"Choose an occurrence of bank and change the three layer weights in the lab report.":"Elige una aparición de bank y cambia los pesos de las tres capas del informe del laboratorio."}
    controls={<><Segmented<Query> label={en?"Occurrence of bank":"Aparición de bank"} value={query} onChange={setQuery} options={[{value:'0',label:(en?"Sentence 1":"Frase 1")},{value:'1',label:(en?"Sentence 2":"Frase 2")}]}/><Slider label={en?"Input weight":"Peso de entrada"} min={0} max={1} step={.05} value={a} onChange={setA}/><Slider label={en?"Layer 1 weight":"Peso de capa 1"} min={0} max={1} step={.05} value={b} onChange={setB}/><Slider label={en?"Layer 2 weight":"Peso de capa 2"} min={0} max={1} step={.05} value={c} onChange={setC}/></>}
    readouts={<><Readout label={en?"Cosine between both occurrences":"Coseno entre ambas apariciones"} value={comparison===null?(en?"Undefined":"No definido"):num(comparison,4)}/><Readout label={en?"bank out of vocabulary":"bank fuera del vocabulario"} value={target.bank_oov?(en?"Yes, uses UNK":"Sí, usa UNK"):'No'}/></>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>Real lab representations, seed {data.seed}, WikiText revision {data.wiki_revision}. {data.short ? "The short run verifies the pipeline and does not demonstrate that senses have been learned." : "The result depends on training and these two contexts."}</> : <>Representaciones reales del laboratorio, semilla {data.seed}, revisión WikiText {data.wiki_revision}. {data.short?'El ensayo corto verifica el circuito y no demuestra que se hayan aprendido sentidos.':'El resultado depende del entrenamiento y de estos dos contextos.'}</>}</p>
    <div style={{display:'grid',gap:5,fontSize:'var(--text-sm)'}}>{data.context_examples.map((sample,i)=><p key={i} style={{margin:0}}><strong>{en ? "Sentence " : "Frase "}{i+1}:</strong> {sample.words.map((word,j)=><span key={j} style={{fontWeight:j===sample.position?700:400}}>{j?' ':''}{word}{sample.token_oov[j]?'¹':''}</span>)}</p>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>¹ Out of vocabulary: the lab uses the same input UNK vector for these tokens, although recurrent layers depend on context.</> : <>¹ Fuera del vocabulario: el laboratorio usa el mismo vector UNK de entrada para esos tokens, aunque las capas recurrentes dependen del contexto.</>}</p>
    {sum===0?<p role="status">{en?"Select at least one positive weight to define the mixture.":"Selecciona al menos un peso positivo para definir la mezcla."}</p>:<>
      <p style={{fontSize:'var(--text-sm)'}}>{en ? <>Normalized weights: input {num(a/sum,3)}, layer 1 {num(b/sum,3)}, layer 2 {num(c/sum,3)}. Neighbors are calculated by cosine in the full space among tokens from these two sentences.</> : <>Pesos normalizados: entrada {num(a/sum,3)}, capa 1 {num(b/sum,3)}, capa 2 {num(c/sum,3)}. Los vecinos se calculan por coseno en el espacio completo, entre los tokens de estas dos frases.</>}</p>
      {candidates.length===0?<p>{en?"There are no defined cosines in this candidate set.":"No hay cosenos definidos en este conjunto de candidatos."}</p>:<div role="img" aria-label={en ? `${candidates.length} cosine neighbors: ${candidates.map(item=>`${item.word}, sentence ${item.example+1}, ${num(item.score,3)}`).join("; ")}` : `${candidates.length} vecinos por coseno: ${candidates.map(item=>`${item.word}, frase ${item.example+1}, ${num(item.score,3)}`).join('; ')}`} style={{display:'grid',gap:6}}>{candidates.map(item=><div key={`${item.example}-${item.index}`} style={{display:'grid',gridTemplateColumns:'minmax(100px,1fr) 2fr 54px',gap:7,alignItems:'center',fontSize:'var(--text-sm)'}}><span>{item.word}{item.oov?'¹':''} · F{item.example+1}</span><span aria-hidden="true" style={{height:12,position:'relative',background:'var(--surface-2)'}}><span style={{position:'absolute',left:'50%',width:1,height:'100%',background:'var(--ink-2)'}}/><span style={{position:'absolute',left:`${r2(item.score<0?50+50*item.score:50)}%`,width:`${r2(50*Math.abs(item.score))}%`,height:'100%',background:item.score<0?'var(--viz-2)':'var(--viz-1)'}}/></span><span>{num(item.score,3)}</span></div>)}</div>}
    </>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>The input layer shares a vector by type; recurrent layers use context. The model is small, without a character encoder, and this list is limited to two sentences: it is neither a semantic benchmark nor evidence that a layer exclusively encodes one sense. Undefined cosines are excluded. Controls normalize nonnegative weights, without probe training or additional scaling.</> : <>La capa de entrada comparte vector por tipo; las capas recurrentes usan el contexto. El modelo es pequeño, sin codificador de caracteres, y esta lista está limitada a dos frases: no es un benchmark semántico ni evidencia de que una capa codifique exclusivamente un sentido. Un coseno no definido se excluye. Los controles normalizan pesos no negativos, sin entrenamiento de una sonda ni escala adicional.</>}</p>
  </Widget>;
}
