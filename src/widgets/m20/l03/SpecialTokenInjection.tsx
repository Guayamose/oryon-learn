import { useState } from 'react';
import { Segmented, Widget } from '@/widgets/kit';
import styles from './text-input.module.css';

type Model='gpt2'|'cl100k';
type Policy='permitido'|'prohibido'|'texto';
const special:Record<Model,Record<string,number>>={gpt2:{'<|endoftext|>':50256},cl100k:{'<|endoftext|>':100257,'<|fim_prefix|>':100258,'<|fim_middle|>':100259,'<|fim_suffix|>':100260,'<|endofprompt|>':100276}};
type Chunk={kind:'bytes'|'special';text:string;id?:number};
function split(text:string,model:Model){
 const entries=Object.entries(special[model]);let pos=0;const chunks:Chunk[]=[];
 while(pos<text.length){let found:{at:number;marker:string;id:number}|undefined;
  for(const [marker,id] of entries){const at=text.indexOf(marker,pos);if(at>=0&&(!found||at<found.at||(at===found.at&&marker.length>found.marker.length)))found={at,marker,id};}
  if(!found){chunks.push({kind:'bytes',text:text.slice(pos)});break;}
  if(found.at>pos)chunks.push({kind:'bytes',text:text.slice(pos,found.at)});
  chunks.push({kind:'special',text:found.marker,id:found.id});pos=found.at+found.marker.length;
 }
 return chunks;
}
const byteCount=(text:string)=>new TextEncoder().encode(text).length;
export default function SpecialTokenInjection(){
 const [model,setModel]=useState<Model>('cl100k'),[policy,setPolicy]=useState<Policy>('texto'),[text,setText]=useState('Mensaje: hola <|endoftext|> fin');
 const chunks=split(text,model),found=chunks.filter(c=>c.kind==='special'),blocked=policy==='prohibido'&&found.length>0;
 const result=policy==='texto'?[{kind:'bytes',text} as Chunk]:chunks;
 const visibleSpecial=policy==='permitido'?found.length:0;
 const bytes=result.filter(c=>c.kind==='bytes').reduce((n,c)=>n+byteCount(c.text),0);
 return <Widget layout="bottom" hint="Cambia la política para ver si un marcador registrado se convierte en control, provoca rechazo o queda como texto." onReset={()=>{setModel('cl100k');setPolicy('texto');setText('Mensaje: hola <|endoftext|> fin');}} controls={<>
  <Segmented label="Registro de tokens especiales" value={model} onChange={setModel} options={[{value:'gpt2',label:'GPT-2'},{value:'cl100k',label:'cl100k'}]}/>
  <Segmented label="Tratamiento del texto" value={policy} onChange={setPolicy} options={[{value:'texto',label:'Texto ordinario'},{value:'prohibido',label:'Rechazar'},{value:'permitido',label:'Permitir'}]}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Marcadores registrados encontrados</span><br/><strong>{found.length}</strong></div><div><span style={{color:'var(--ink-2)'}}>IDs especiales emitidos</span><br/><strong>{blocked?'Rechazado':visibleSpecial}</strong></div><div><span style={{color:'var(--ink-2)'}}>Bytes de texto ordinario</span><br/><strong>{blocked?'Sin salida':bytes}</strong></div></>}>
  <label htmlFor="special-text" style={{display:'block',fontWeight:600,marginBottom:'.4rem'}}>Texto de entrada</label><textarea id="special-text" value={text} maxLength={400} rows={3} onChange={e=>setText(e.target.value)} className={styles.field}/>
  {blocked?<p role="status" style={{color:'var(--viz-3)'}}>Se rechazó toda la entrada porque contiene un marcador registrado; no se emiten tokens.</p>:<div style={{display:'flex',flexWrap:'wrap',gap:'.4rem',margin:'.8rem 0'}}>{result.map((c,i)=><div key={i} style={{border:`1px solid ${c.kind==='special'?'var(--viz-3)':'var(--line)'}`,borderRadius:'.4rem',padding:'.55rem',background:'var(--surface-2)',minWidth:0}}><strong>{c.kind==='special'?`Control · ID ${c.id}`:`Texto · ${byteCount(c.text)} bytes UTF-8`}</strong><br/><code style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{c.text||'∅'}</code></div>)}</div>}
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>El texto ordinario se representa aquí como bytes para mostrar la frontera; esos bytes no son los IDs BPE de producción. Permitir equivale a reconocer todos los marcadores registrados en esta demostración. Una implementación puede permitir solo un subconjunto explícito.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Los marcadores e IDs provienen de <a href="https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py">los registros de tiktoken</a>. Por ejemplo, <code>{'<|im_start|>'}</code> no aparece en estos dos registros y se trata como texto ordinario; otras plantillas pueden definir controles distintos. El rechazo es la comprobación previa de la API; el modo de texto corresponde al tratamiento ordinario, sin reconocer marcadores especiales.</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>En una aplicación, la plantilla confiable debe insertar controles separados del contenido recibido; tratar el contenido como texto ordinario o rechazar marcadores evita que se reconozcan como IDs de control. Esta medida por sí sola no impide que el modelo siga instrucciones escritas dentro del contenido.</p>
 </Widget>;
}
