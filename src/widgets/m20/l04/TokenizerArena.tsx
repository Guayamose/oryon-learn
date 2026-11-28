import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useRef, useState } from 'react';
import { Select, Widget } from '@/widgets/kit';
import data from './arena-data.json';
import styles from './inputs.module.css';

type Tik={ids:number[];token_bytes_hex:string[];decoded:string};
type SentencePiece={ids:number[];pieces:string[];decoded:string;roundtrip_exact:boolean;vocab_size:number};
type Case={id:string;text:string;utf8_hex:string;characters:string[];encodings:{gpt2:Tik;cl100k_base:Tik;sp_bpe:SentencePiece;sp_unigram:SentencePiece}};
const cases=data.cases as Case[];
const caseNames:Record<string,string>={aritmetica:'Aritmética',espanol:'Español',chino:'Chino',codigo:'Código Python'};
const tokenText=(s:string)=>s.replace(/ /g,'·').replace(/\n/g,'↵').replace(/\r/g,'␍').replace(/\t/g,'⇥').replace(/\u200d/g,'⟨ZWJ⟩').replace(/\u200c/g,'⟨ZWNJ⟩').replace(/\u200b/g,'⟨ZWSP⟩').replace(/\ufe0f/g,'⟨VS16⟩')||'∅';
function decodeHex(hex:string){
 try{const bytes=new Uint8Array((hex.match(/../g)??[]).map(b=>parseInt(b,16)));return tokenText(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));}catch{return `0x${hex}`;}
}
export default function TokenizerArena({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [caseId,setCaseId]=useState(cases[0].id),[text,setText]=useState(cases[0].text),[result,setResult]=useState<Case>(cases[0]),[status,setStatus]=useState(tr("Cargando motores locales…"));
 const worker=useRef<Worker|null>(null),sequence=useRef(0);
 useEffect(()=>{
  const w=new Worker(new URL('./arena-worker.ts',import.meta.url),{type:'module'});worker.current=w;
  w.onmessage=e=>{if(e.data.id!==sequence.current)return;if(e.data.error){setStatus(`${en ? "Could not tokenize: " : "No se pudo tokenizar: "}${e.data.error}`);return;}setResult(e.data.result);setStatus(tr("Calculado en tu navegador"));};
  w.onerror=()=>setStatus(tr("No se pudo iniciar el motor local. Los ejemplos medidos siguen disponibles."));
  return ()=>{w.terminate();worker.current=null;};
 },[]);
 useEffect(()=>{setStatus(tr("Calculando…"));const id=++sequence.current;worker.current?.postMessage({id,text});},[text]);
 const preset=(id:string)=>{const item=cases.find(x=>x.id===id);if(item){setCaseId(id);setText(item.text);setResult(item);}};
 const c=result.text===text?result:cases.find(x=>x.text===text);
 const rows=c?[
  {id:'gpt2',label:'GPT-2 · BPE',items:c.encodings.gpt2.token_bytes_hex.map(decodeHex),ids:c.encodings.gpt2.ids,exact:c.encodings.gpt2.decoded===c.text},
  {id:'cl100k',label:'cl100k · BPE',items:c.encodings.cl100k_base.token_bytes_hex.map(decodeHex),ids:c.encodings.cl100k_base.ids,exact:c.encodings.cl100k_base.decoded===c.text},
  {id:'sp_bpe',label:tr("SentencePiece · BPE propio"),items:c.encodings.sp_bpe.pieces.map(tokenText),ids:c.encodings.sp_bpe.ids,exact:c.encodings.sp_bpe.roundtrip_exact},
  {id:'sp_unigram',label:tr("SentencePiece · Unigram propio"),items:c.encodings.sp_unigram.pieces.map(tokenText),ids:c.encodings.sp_unigram.ids,exact:c.encodings.sp_unigram.roundtrip_exact},
  {id:'codepoints',label:tr("Puntos de código Unicode"),items:Array.from(c.text).map(tokenText),ids:[] as number[],exact:true},
 ]:[];
 return <Widget locale={locale} layout="bottom" hint={tr("Edita el texto o elige un ejemplo y compara las piezas obtenidas por los motores locales.")} onReset={()=>preset(cases[0].id)} controls={<Select label={tr("Ejemplo")} value={caseId} onChange={id=>id==='editable'?setCaseId(id):preset(id)} options={[...cases.map(x=>({value:x.id,label:tr(caseNames[x.id]??x.id)})),{value:'editable',label:tr("Texto editado")}]}/>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Estado")}{""}</span><br/><strong>{status}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Bytes originales")}{""}</span><br/><strong>{new TextEncoder().encode(text).length}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Puntos de código")}{""}</span><br/><strong>{Array.from(text).length}</strong></div></>}>
  <label htmlFor="arena-text" style={{display:'block',fontWeight:600}}>{""}{tr("Texto editable, hasta 512 unidades UTF-16")}{""}</label><textarea id="arena-text" rows={3} maxLength={512} value={text} onChange={e=>{setCaseId('editable');setText(e.target.value);}} className={styles.field}/>
  <p role="status" style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{status}{""}{tr(". Los cuatro tokenizadores se ejecutan localmente; los ejemplos medidos siguen disponibles como respaldo. El área de texto del navegador convierte saltos CRLF en LF antes de procesarlos.")}{""}</p>
  <div style={{display:'grid',gap:'.7rem'}}>{rows.map(row=><div key={row.label} data-tokenizer={row.id} style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.65rem',minWidth:0}}><div style={{display:'flex',justifyContent:'space-between',gap:'.5rem',flexWrap:'wrap'}}><strong>{row.label}</strong><span>{row.items.length} {" "}{tr("piezas ·")}{" "}{row.exact?tr("reconstrucción exacta"):tr("reconstrucción alterada")}</span></div><div style={{display:'flex',gap:'.3rem',flexWrap:'wrap',marginTop:'.45rem'}}>{row.items.map((piece,i)=><code key={i} title={row.ids.length?`ID ${row.ids[i]}`:tr("Punto de código")} style={{padding:'.2rem .35rem',border:`1px solid var(--viz-${i%2?2:1})`,borderRadius:'.3rem',overflowWrap:'anywhere',background:'var(--surface-2)'}}>{piece||'∅'}</code>)}</div></div>)}</div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("· indica espacio y ↵ salto de línea; los caracteres invisibles ZWJ, ZWNJ, ZWSP y VS16 llevan una etiqueta entre ángulos. Si un token de GPT-2 o cl100k contiene bytes que no forman UTF-8 completo por sí solos se muestra como hexadecimal: la decodificación fiel concatena primero todos los bytes. En SentencePiece, ▁ representa un espacio y puede incluir un prefijo añadido por el modelo; las piezas son las que devuelve la biblioteca. La reconstrucción puede cambiar por la normalización del modelo.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("GPT-2 y cl100k usan el motor")}{" "}<a href="https://github.com/dqbd/tiktoken">tiktoken WASM</a> {" "}{tr("y los vocabularios contrastados con tiktoken")}{" "}{data.tiktoken_version}{""}{tr(". Los modelos")}{" "}<a href="https://github.com/google/sentencepiece">SentencePiece</a> {" "}{tr("BPE y Unigram, de 2048 piezas cada uno, se entrenaron con las primeras")}{" "}{data.limit_per_language} {" "}{tr("frases dev por idioma de")}{" "}<a href="https://github.com/facebookresearch/flores">FLORES-200</a>{""}{tr(", cinco idiomas, normalización identity y byte fallback; no son checkpoints comerciales. Se ejecutan con una compilación local de SentencePiece; los puntos de código son una referencia distinta de grafemas.")}{""}</p>
 </Widget>;
}
