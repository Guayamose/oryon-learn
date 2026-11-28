import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useEffect,useMemo,useState} from 'react';
import {Widget,num} from '@/widgets/kit';

type Index={source:string;revision:string;documents:number;shards:number;manifest_sha256:string;ngrams:string[]};
const indexes=import.meta.glob<Index>('./ngram-index.json',{eager:true,import:'default'});
async function hash(text:string){const bytes=new TextEncoder().encode(text);const digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');}
function Ready({data,locale='es'}:{data:Index;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [text,setText]=useState(''),[matches,setMatches]=useState<number[]>([]),[error,setError]=useState('');
 const [busy,setBusy]=useState(false);const words=useMemo(()=>Array.from(text.matchAll(/[A-Za-z0-9]+/g),m=>({word:m[0],start:m.index!,end:m.index!+m[0].length})),[text]);
 const windows=Math.max(0,words.length-12);
 useEffect(()=>{let active=true;async function scan(){setMatches([]);if(!globalThis.crypto?.subtle){setBusy(false);setError('Este navegador no ofrece SHA-256.');return}setBusy(true);setError('');try{const index=new Set(data.ngrams);const found:number[]=[];for(let i=0;i<windows;i++){const value=words.slice(i,i+13).map(w=>w.word.toLowerCase()).join(' ');if(index.has(await hash(value)))found.push(i)}if(active)setMatches(found)}catch{if(active)setError('No se pudo calcular el índice.')}finally{if(active)setBusy(false)}}scan();return()=>{active=false}},[data,words,windows]);
 const matched=new Set<number>();matches.forEach(i=>{for(let j=i;j<i+13;j++)matched.add(j)});
 let cursor=0;const highlighted=words.flatMap((w,i)=>{const fragments=[<span key={`space-${i}`}>{text.slice(cursor,w.start)}</span>,<span key={`word-${i}`} style={matched.has(i)?{background:'color-mix(in srgb, var(--viz-1) 22%, var(--surface))',color:'var(--ink)',borderRadius:3}:undefined}>{w.word}</span>];cursor=w.end;return fragments});
 return <Widget locale={locale} layout="bottom" hint={tr("Pega texto para buscar secuencias de 13 palabras en el índice de documentos de entrenamiento.")} onReset={()=>setText('')} controls={<label>{""}{tr("Texto")}{" "}<textarea value={text} maxLength={5000} onChange={e=>setText(e.target.value)} rows={4} style={{width:'100%'}}/></label>} readouts={<><div>{""}{tr("Ventanas coincidentes")}{""}<br/><strong>{error?tr("No disponible"):busy?tr("Calculando"):`${matches.length} / ${windows}`}</strong></div><div>{""}{tr("Proporción")}{""}<br/><strong>{error?tr("No disponible"):windows&&!busy?`${num(100*matches.length/windows,1)} %`:tr("No definida")}</strong></div></>}>
  <div aria-label={tr("Texto con ventanas coincidentes resaltadas")} style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',color:'var(--ink)',padding:'0.75rem',background:'var(--surface-2)',minHeight:'3rem'}}>{highlighted}{text.slice(cursor)}</div>
  {error&&<p role="alert">{tr(error)}</p>}
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Se cuentan apariciones de ventanas, no 13-gramas distintos; el resaltado une ventanas solapadas. Se usan secuencias ASCII de letras o cifras en minúscula. Con menos de 13 palabras no existe denominador. La búsqueda usa SHA-256 y la coincidencia es susceptible, en principio, a colisiones.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Índice:")}{" "}{data.documents} {" "}{tr("documentos procedentes de")}{" "}{data.shards} shards, {data.source}{""}{tr(", revisión")}{" "}{data.revision}{""}{tr("; SHA-256 del manifiesto")}{" "}{data.manifest_sha256}{""}{tr(". Es una muestra de los shards de entrenamiento de l07, no una prueba sobre todo el corpus ni sobre los datos de cualquier modelo.")}{""}</p>
 </Widget>;
}
export default function NgramOverlapScanner({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);const data=Object.values(indexes)[0];if(!mounted)return <p>{""}{tr("Preparando el índice.")}{""}</p>;return data?.ngrams?.length?<Ready locale={locale} data={data}/>:<p>{""}{tr("El escáner espera un índice real generado a partir de los shards de entrenamiento de m20-l07.")}{""}</p>}
