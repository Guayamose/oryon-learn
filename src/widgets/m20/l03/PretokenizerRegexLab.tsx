import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useEffect, useMemo, useState } from 'react';
import { Segmented, Widget } from '@/widgets/kit';
import { CORPUS, toyEncode, trainToy } from './toy-bpe';
import styles from './text-input.module.css';

type Mode='gpt2'|'cl100k'|'simple';
const patterns:Record<Mode,string>={
 gpt2:String.raw`'(?:[sdmt]|ll|ve|re)| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+`,
 cl100k:String.raw`'(?:[sSdDmMtT]|[lL][lL]|[vV][eE]|[rR][eE])|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s+$|\s*[\r\n]|\s+(?!\S)|\s`,
 simple:String.raw`\S+|\s+`,
};
type Piece={text:string;matched:boolean};
const visible=(s:string)=>s.replace(/ /g,'␠').replace(/\n/g,'↵\n').replace(/\r/g,'␍').replace(/\t/g,'⇥');
export default function PretokenizerRegexLab({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [mode,setMode]=useState<Mode>('cl100k'),[pattern,setPattern]=useState(patterns.cl100k),[text,setText]=useState("Hello, I'm learning: 1234567!\nprint('café')"),[pieces,setPieces]=useState<Piece[]>([]),[error,setError]=useState('');
 const merges=useMemo(()=>trainToy(),[]), count=pieces.reduce((n,p)=>n+toyEncode(p.text,merges).length,0),complete=pieces.every(p=>p.matched);
 const choose=(m:Mode)=>{setMode(m);setPattern(patterns[m]);};
 useEffect(()=>{
  setPieces([]);setError('');
  const source=`onmessage=e=>{try{let {p,t}=e.data,r=new RegExp(p,'gu'),a=[],last=0;for(const m of t.matchAll(r)){if(m.index>last)a.push({text:t.slice(last,m.index),matched:false});if(m[0].length){a.push({text:m[0],matched:true});last=m.index+m[0].length}}if(last<t.length)a.push({text:t.slice(last),matched:false});postMessage({pieces:a})}catch(e){postMessage({error:String(e)})}}`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'})),worker=new Worker(url);
  const timer=setTimeout(()=>{worker.terminate();setError(tr("El patrón excedió el tiempo de cálculo; simplifícalo."));},1000);
  worker.onmessage=e=>{clearTimeout(timer);setPieces(e.data.pieces??[]);setError(e.data.error??'');worker.terminate();};worker.postMessage({p:pattern,t:text});
  return ()=>{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);};
 },[pattern,text]);
 return <Widget locale={locale} layout="bottom" hint={tr("Edita la expresión y el texto; observa los límites antes de aplicar siempre el mismo BPE pequeño.")} onReset={()=>{choose('cl100k');setText("Hello, I'm learning: 1234567!\nprint('café')");}} controls={<Segmented label={tr("Patrón inicial")} value={mode} onChange={choose} options={[{value:'gpt2',label:tr("GPT-2 adaptado")},{value:'cl100k',label:tr("cl100k adaptado")},{value:'simple',label:tr("Espacios")}]}/>} readouts={<><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Fragmentos")}{""}</span><br/><strong>{pieces.filter(p=>p.matched).length}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Tokens del BPE didáctico")}{""}</span><br/><strong>{!error&&complete?count:tr("Sin resultado completo")}</strong></div><div><span style={{color:'var(--ink-2)'}}>{""}{tr("Fusiones aprendidas")}{""}</span><br/><strong>{merges.length}</strong></div></>}>
  <label style={{display:'block',fontWeight:600,marginBottom:'.3rem'}} htmlFor="pretoken-text">{""}{tr("Texto")}{""}</label><textarea id="pretoken-text" maxLength={500} rows={3} value={text} onChange={e=>setText(e.target.value)} className={styles.field}/>
  <label style={{display:'block',fontWeight:600,margin:'.7rem 0 .3rem'}} htmlFor="pretoken-pattern">{""}{tr("Expresión JavaScript, indicadores g y u")}{""}</label><textarea id="pretoken-pattern" maxLength={500} rows={6} value={pattern} onChange={e=>setPattern(e.target.value)} spellCheck={false} className={`${styles.field} ${styles.pattern}`}/>
  {error&&<p role="alert" style={{color:'var(--viz-3)'}}>{error}</p>}
  <div aria-label={tr("Fragmentos detectados")} style={{display:'flex',flexWrap:'wrap',gap:'.35rem',margin:'.8rem 0'}}>{pieces.map((p,i)=><span key={i} title={p.matched?tr("Coincidencia"):tr("Sin coincidencia")} style={{background:p.matched?'var(--surface-2)':'var(--surface-3)',border:`1px solid ${p.matched?'var(--viz-1)':'var(--viz-3)'}`,padding:'.3rem .4rem',borderRadius:'.35rem',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><code>{visible(p.text)}</code></span>)}</div>
  {!complete&&<p style={{color:'var(--viz-3)'}}>{""}{tr("Hay texto sin coincidencia; no se informa un número de tokens para una partición incompleta.")}{""}</p>}
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("␠ marca espacio, ↵ salto de línea y ⇥ tabulador. El recuento usa un BPE por bytes entrenado aquí sobre")}{" "}{CORPUS.length} {" "}{tr("fragmentos fijos:")}{" "}{CORPUS.map(s=>JSON.stringify(s)).join(', ')}{""}{tr(". Desempata por IDs y nunca fusiona entre fragmentos. Es un modelo didáctico, no el vocabulario de GPT-2 ni el de cl100k.")}{""}</p>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Las expresiones iniciales son adaptaciones JavaScript de los patrones publicados en")}{" "}<a href="https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py">tiktoken</a>{""}{tr(". cl100k usa grupos con mayúsculas locales y cuantificadores posesivos que esta versión sustituye; JavaScript y el motor original no coinciden necesariamente en espacios Unicode, retroceso o casos límite. La opción por espacios conserva también los separadores; los patrones editados pueden dejar partes sin cubrir.")}{""}</p>
 </Widget>;
}
