import { useState } from 'react';
import { Segmented, Widget } from '@/widgets/kit';

type YesNo='si'|'no';
type Attention='flujo'|'aislado';
const tokens=['BOS','A','B','EOS','BOS','C','EOS','PAD'];
const docs=[0,0,0,0,1,1,1,1];
const promptIndices=new Set([1,5]);
const textStyle={border:'1px solid var(--line)',padding:'.35rem',textAlign:'center' as const,whiteSpace:'nowrap' as const};
export default function ShiftedLabelsVisualizer(){
 const [attention,setAttention]=useState<Attention>('aislado'),[boundary,setBoundary]=useState<YesNo>('no'),[prompt,setPrompt]=useState<YesNo>('no'),[eos,setEos]=useState<YesNo>('si'),[answer,setAnswer]=useState<YesNo>('si'),[query,setQuery]=useState(4);
 const inputs=tokens.slice(0,-1),targets=tokens.slice(1),mask=targets.map((target,i)=>target!=='PAD'&&(eos==='si'||target!=='EOS')&&(answer==='si'||target!=='B')&&(prompt==='si'||!promptIndices.has(i+1))&&(boundary==='si'||docs[i]===docs[i+1]));
 const valid=mask.filter(Boolean).length;
 function visible(i:number,j:number){return j<=i&&(attention==='flujo'||docs[i]===docs[j]);}
 const choose=(set:(value:YesNo)=>void,value:YesNo)=>set(value);
 return <Widget layout="bottom" hint="Inspecciona el desplazamiento y separa la máscara de atención de las posiciones supervisadas." onReset={()=>{setAttention('aislado');setBoundary('no');setPrompt('no');setEos('si');setAnswer('si');setQuery(4);}} controls={<>
  <Segmented label="Atención" value={attention} onChange={setAttention} options={[{value:'flujo',label:'Flujo continuo'},{value:'aislado',label:'Documentos aislados'}]}/>
  <Segmented label="Predecir al cruzar frontera" value={boundary} onChange={v=>choose(setBoundary,v)} options={[{value:'no',label:'Excluir'},{value:'si',label:'Supervisar'}]}/>
  <Segmented label="Etiquetas del prompt A y C" value={prompt} onChange={v=>choose(setPrompt,v)} options={[{value:'no',label:'Excluir'},{value:'si',label:'Supervisar'}]}/>
  <Segmented label="Etiquetas EOS" value={eos} onChange={v=>choose(setEos,v)} options={[{value:'si',label:'Supervisar'},{value:'no',label:'Excluir'}]}/>
  <Segmented label="Etiqueta de respuesta B" value={answer} onChange={v=>choose(setAnswer,v)} options={[{value:'si',label:'Supervisar'},{value:'no',label:'Excluir'}]}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Objetivos supervisados</span><br/><strong>{valid} / {targets.length}</strong></div><div><span style={{color:'var(--ink-2)'}}>Pérdida media</span><br/><strong>{valid?'Dividir por '+valid:'No definida: ningún objetivo'}</strong></div><div><span style={{color:'var(--ink-2)'}}>Consulta seleccionada</span><br/><strong>{query}: {inputs[query]}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Cada logit en la posición i predice la etiqueta siguiente, no el token de entrada. La última etiqueta PAD siempre queda fuera de la pérdida. A y C representan tokens de prompt en este ejemplo. En pantallas estrechas, desliza las tablas horizontalmente.</p>
  <div tabIndex={0} aria-label="Secuencia desplazada, desplazable horizontalmente" style={{overflowX:'auto',marginBottom:'.8rem'}}><table style={{borderCollapse:'collapse',minWidth:'420px',width:'100%',fontSize:'var(--text-sm)'}}><thead><tr><th style={textStyle} scope="col">Posición i</th>{inputs.map((_,i)=><th style={textStyle} scope="col" key={i}>{i}</th>)}</tr></thead><tbody><tr><th style={textStyle} scope="row">Entrada</th>{inputs.map((x,i)=><td style={textStyle} key={i}>{x}</td>)}</tr><tr><th style={textStyle} scope="row">Etiqueta</th>{targets.map((x,i)=><td style={textStyle} key={i}>{x}</td>)}</tr><tr><th style={textStyle} scope="row">Pérdida</th>{mask.map((x,i)=><td key={i} style={{...textStyle,background:x?'color-mix(in srgb, var(--viz-1) 15%, var(--surface))':'var(--surface-2)'}}>{x?'Sí':'No'}</td>)}</tr></tbody></table></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Selecciona una consulta para ver las entradas disponibles. La columna es clave j; una celda permitida cumple j ≤ i y, en modo aislado, pertenece al mismo documento.</p>
  <div tabIndex={0} aria-label="Máscara de atención causal, desplazable horizontalmente" style={{overflowX:'auto'}}><table style={{borderCollapse:'collapse',minWidth:'420px',width:'100%',fontSize:'var(--text-sm)'}}><thead><tr><th style={textStyle} scope="col">Consulta i / clave j</th>{inputs.map((_,j)=><th style={textStyle} scope="col" key={j}>{j}</th>)}</tr></thead><tbody>{inputs.map((x,i)=><tr key={i}><th scope="row" style={textStyle}><button type="button" aria-pressed={query===i} onClick={()=>setQuery(i)} style={{border:`1px solid ${query===i?'var(--viz-1)':'var(--line)'}`,borderRadius:'.25rem',color:'var(--ink)',background:'var(--surface)',padding:'.2rem .35rem',cursor:'pointer'}}>{i}: {x}</button></th>{inputs.map((_,j)=><td key={j} aria-label={visible(i,j)?`Consulta ${i}, clave ${j}, permitida`:`Consulta ${i}, clave ${j}, bloqueada`} style={{...textStyle,background:visible(i,j)?'color-mix(in srgb, var(--viz-2) 20%, var(--surface))':'var(--surface-2)',outline:query===i?'1px solid var(--viz-1)':undefined}}>{visible(i,j)?'✓':'×'}</td>)}</tr>)}</tbody></table></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Documento 1: BOS A B EOS. Documento 2: BOS C EOS. «Aislados» bloquea claves anteriores de otro documento; por sí solo no elimina EOS → BOS de la pérdida. Esa transición, los tokens del prompt, la respuesta B y EOS tienen controles independientes. Un prompt excluido de la pérdida sigue disponible como contexto cuando la máscara de atención lo permite.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>En una implementación habitual, las etiquetas excluidas se sustituyen por <code>ignore_index = -100</code>. Si no queda ninguna, no se debe dividir por cero ni efectuar una actualización basada en esa media. La secuencia es un ejemplo explícito, no una salida de modelo entrenado.</p>
 </Widget>;
}
