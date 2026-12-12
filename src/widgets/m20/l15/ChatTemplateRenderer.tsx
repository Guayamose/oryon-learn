import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Select,Toggle,Widget} from '@/widgets/kit';

type Format='chatml'|'llama'|'gemma';
type Piece={text:string;kind:'control'|'texto';train:boolean;origin:string};
type Turn={role:'system'|'user'|'assistant';text:string};
const formats=[{value:'chatml',label:'Estilo ChatML'},{value:'llama',label:'Llama 3'},{value:'gemma',label:'Gemma 1 a 3'}];
const defaults='¿Cuánto es 2 + 2?';

// Este modelo didáctico tiene 256 tokens de bytes y tokens de control simbólicos.
// Se codifica cada segmento ordinario por separado; no equivale al vocabulario nativo.
export function render(format:Format,user:string,multi:boolean,prompt:boolean,trainPrompt:boolean):Piece[]{
 const pieces:Piece[]=[];
 const control=(text:string,train:boolean,origin:string)=>pieces.push({text,kind:'control',train,origin});
 const ordinary=(text:string,train:boolean,origin:string)=>{
  for(const b of new TextEncoder().encode(text)){
   const visible=b===32?'·':b===10?'↵':b>=33&&b<=126?String.fromCharCode(b):`[${b.toString(16).padStart(2,'0')}]`;
   pieces.push({text:visible,kind:'texto',train,origin:`${origin}; byte 0x${b.toString(16).padStart(2,'0')}`});
  }
 };
 const turns:Turn[]=[{role:'system',text:'Responde de forma breve.'},{role:'user',text:user},{role:'assistant',text:'Son 4.'}];
 if(multi)turns.push({role:'user',text:'¿Y 3 + 3?'},{role:'assistant',text:'Son 6.'});
 if(prompt)turns.push({role:'user',text:'¿Y 4 + 4?'});
 if(format==='llama')control('<|begin_of_text|>',false,'Inicio: no hay token anterior que lo prediga');
 if(format==='gemma')control('<bos>',false,'Inicio: no hay token anterior que lo prediga');
 const actual=format==='gemma'?[{role:'user',text:`${turns[0].text}\n\n${turns[1].text}`} as Turn,...turns.slice(2)]:turns;
 const header=(role:Turn['role'],isGeneration:boolean)=>{
  const m=trainPrompt&&!isGeneration;
  if(format==='chatml'){control('<|im_start|>',m,'Inicio de mensaje');ordinary(`${role}\n`,m,'Cabecera');}
  else if(format==='llama'){control('<|start_header_id|>',m,'Inicio de cabecera');ordinary(role,m,'Rol');control('<|end_header_id|>',m,'Fin de cabecera');ordinary('\n\n',m,'Separador');}
  else{control('<start_of_turn>',m,'Inicio de turno');ordinary(`${role==='assistant'?'model':'user'}\n`,m,'Rol');}
 };
 for(let i=0;i<actual.length;i++){
  const turn=actual[i],generationUser=prompt&&i===actual.length-1;
  header(turn.role,generationUser);
  const m=!generationUser&&(turn.role==='assistant'||trainPrompt);
  ordinary(format==='chatml'?turn.text:turn.text.trim(),m,turn.role);
  const end=format==='chatml'?'<|im_end|>':format==='llama'?'<|eot_id|>':'<end_of_turn>';
  control(end,m,`${turn.role}: fin de turno`);
  if(format!=='llama')ordinary('\n',trainPrompt&&!generationUser,'Separador de turnos');
 }
 if(prompt)header('assistant',true);
 // No se predice el primer token sin contexto anterior.
 if(pieces.length)pieces[0].train=false;
 return pieces;
}

export default function ChatTemplateRenderer({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [format,setFormat]=useState<Format>('chatml'),[user,setUser]=useState(defaults),[multi,setMulti]=useState(true),[prompt,setPrompt]=useState(false),[trainPrompt,setTrainPrompt]=useState(false);
 const pieces=render(format,user,multi,prompt,trainPrompt),supervised=pieces.filter(p=>p.train).length;
 const originLabel=(origin:string)=>en?origin.replace('Inicio: no hay token anterior que lo prediga','Start: no previous token predicts it').replace('Inicio de mensaje','Message start').replace('Inicio de cabecera','Header start').replace('Fin de cabecera','Header end').replace('Inicio de turno','Turn start').replace('Separador de turnos','Turn separator').replace('Cabecera','Header').replace('Separador','Separator').replace('Rol','Role').replace('fin de turno','end of turn'):origin;
 const reset=()=>{setFormat('chatml');setUser(defaults);setMulti(true);setPrompt(false);setTrainPrompt(false)};
 return <Widget locale={locale} layout="bottom" onReset={reset} hint={tr("Cambia la plantilla y la máscara; apunta al último token supervisado del asistente.")} controls={<>
  <Select label={tr("Plantilla")} value={format} onChange={x=>setFormat(x as Format)} options={formats.map(option => ({ ...option, label: tr(option.label) }))}/>
  <Toggle label={tr("Conversación multiturno")} checked={multi} onChange={setMulti}/>
  <Toggle label={tr("Añadir prompt de generación")} checked={prompt} onChange={setPrompt}/>
  <Toggle label={tr("Supervisar también el prompt")} checked={trainPrompt} onChange={setTrainPrompt}/>
 </>} readouts={<><div><span>{""}{tr("Tokens didácticos")}{""}</span><br/><strong>{pieces.length}</strong></div><div><span>{""}{tr("Con pérdida")}{""}</span><br/><strong>{supervised}</strong></div><div><span>{""}{tr("Sin pérdida")}{""}</span><br/><strong>{pieces.length-supervised}</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Cada casilla es un token de un modelo explícito de 256 bytes y controles simbólicos. La estructura sigue las plantillas citadas, pero los IDs y la segmentación no son los de los tokenizadores de Llama, Gemma o ChatML. El punto indica espacio, ↵ indica salto de línea y [xx] es un byte hexadecimal.")}{""}</p>
  {en && <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>The example conversation is in Spanish; its text is preserved so its byte representation stays the same.</p>}
  <label htmlFor="sft-user-message" style={{display:'block',fontWeight:600}}>{""}{tr("Texto del primer turno del usuario")}{""}</label>
  <textarea id="sft-user-message" rows={2} maxLength={100} value={user} onChange={e=>setUser(e.target.value)} style={{width:'100%',boxSizing:'border-box',font:'inherit',padding:'.5rem',color:'var(--ink)',background:'var(--surface)',border:'1px solid var(--line)',borderRadius:'.4rem'}}/>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("El texto se codifica como bytes ordinarios y los controles se insertan aparte: escribir su representación en el mensaje no crea un token de control. Esta separación limita la confusión de roles, pero no garantiza que el modelo obedezca la jerarquía de instrucciones.")}{""}</p>
  <div style={{display:'flex',gap:'.5rem',flexWrap:'wrap',margin:'.6rem 0',fontSize:'var(--text-xs)'}}><span style={{border:'2px solid var(--viz-1)',padding:'.15rem .35rem'}}>{""}{tr("Con pérdida")}{""}</span><span style={{border:'1px solid var(--line)',padding:'.15rem .35rem'}}>{""}{tr("Sin pérdida")}{""}</span><span style={{borderBottom:'2px dashed var(--viz-2)'}}>{""}{tr("Control especial")}{""}</span></div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Desplaza el recuadro para recorrer toda la secuencia; también puedes enfocarlo y usar el teclado.")}{""}</p>
  <div role="region" tabIndex={0} aria-label={tr("Secuencia desplazable de tokens y máscara")} style={{display:'flex',flexWrap:'wrap',gap:'.2rem',padding:'.6rem',background:'var(--surface-2)',borderRadius:'.5rem',maxHeight:'22rem',overflowY:'auto'}}>{pieces.map((p,i)=><code key={i} title={`${i}: ${originLabel(p.origin)}; ${p.train?tr("con pérdida"):tr("sin pérdida")}`} style={{fontSize:'var(--text-xs)',borderTop:p.train?'2px solid var(--viz-1)':'1px solid var(--line)',borderLeft:p.train?'2px solid var(--viz-1)':'1px solid var(--line)',borderRight:p.train?'2px solid var(--viz-1)':'1px solid var(--line)',borderBottom:p.kind==='control'?'2px dashed var(--viz-2)':p.train?'2px solid var(--viz-1)':'1px solid var(--line)',padding:'.1rem .22rem',borderRadius:'.2rem',overflowWrap:'anywhere'}}>{p.text}</code>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La máscara propuesta supervisa el contenido del asistente y su fin de turno, no su cabecera. El prompt de generación queda fuera de la pérdida; con Gemma 1 a 3 la instrucción de sistema se incorpora al primer turno de usuario. En Llama y Gemma se recortan los espacios en los extremos del contenido; ChatML los conserva. El primer token no tiene predicción previa.")}{" "}<a href="https://github.com/meta-llama/llama3">{""}{tr("Formato Llama 3")}{""}</a> · <a href="https://ai.google.dev/gemma/docs/core/prompt-structure">{""}{tr("Formato Gemma")}{""}</a> · <a href="https://huggingface.co/docs/trl/chat_templates">ChatML</a>.</p>
 </Widget>;
}
