import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Slider, Widget } from '@/widgets/kit';

type Step={chunks:number[][]; vocab:number[][]; pair:[number,number]|null; frequency:number; replaced:number; ranking:{pair:[number,number];count:number}[]};
const tokenize = (text:string) => text.match(/\s+|[\p{L}\p{Nl}\p{No}]+|\p{Nd}+|_|[^\p{L}\p{N}_\s]/gu) ?? [];
const key=(a:number,b:number)=>`${a},${b}`;
const hex=(v:number[])=>v.map(n=>n.toString(16).toUpperCase().padStart(2,'0')).join(' ');
const label=(v:number[])=>{
  try { const value=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(v)); return /[\p{C}\s]/u.test(value) ? hex(v) : `${value} · ${hex(v)}`; }
  catch { return hex(v); }
};
function makeFrames(text:string):Step[]{
  let chunks=tokenize(text).map(x=>Array.from(new TextEncoder().encode(x)));
  let vocab=Array.from({length:256},(_,i)=>[i]);
  const frames:Step[]=[];
  for(let turn=0;turn<=20;turn++){
    const counts=new Map<string,number>();
    for(const chunk of chunks)for(let i=0;i+1<chunk.length;i++){const k=key(chunk[i],chunk[i+1]);counts.set(k,(counts.get(k)??0)+1);}
    const ranking=[...counts.entries()].map(([k,count])=>({pair:k.split(',').map(Number) as [number,number],count})).sort((x,y)=>y.count-x.count||x.pair[0]-y.pair[0]||x.pair[1]-y.pair[1]);
    if(!ranking.length||turn===20){frames.push({chunks,vocab,pair:null,frequency:0,replaced:0,ranking});break;}
    const pair=ranking[0].pair,newId=vocab.length;
    let replaced=0;
    const next=chunks.map(chunk=>{const out:number[]=[];for(let i=0;i<chunk.length;i++){if(i+1<chunk.length&&chunk[i]===pair[0]&&chunk[i+1]===pair[1]){out.push(newId);i++;replaced++;}else out.push(chunk[i]);}return out;});
    frames.push({chunks,vocab,pair,frequency:ranking[0].count,replaced,ranking});
    vocab=[...vocab,[...vocab[pair[0]],...vocab[pair[1]]]];chunks=next;
  }
  return frames;
}
const INITIAL='aaa aaabdaaabac';
export default function BPEMergeStepper({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [text,setText]=useState(INITIAL),[step,setStep]=useState(0);
  const frames=useMemo(()=>makeFrames(text),[text]);
  const active=Math.min(step,frames.length-1),frame=frames[active];
  const before=frame.chunks.reduce((n,c)=>n+c.length,0);
  return <Widget locale={locale} layout="bottom" hint={tr("Escribe un corpus y avanza para observar las fusiones.")} onReset={()=>{setText(INITIAL);setStep(0);}}
    controls={<Slider label={tr("Fusiones realizadas")} min={0} max={Math.max(0,frames.length-1)} step={1} value={active} onChange={setStep}/>}
    readouts={<><div>{""}{tr("Tokens actuales")}{""}<br/><strong>{before}</strong></div><div>{""}{tr("Frecuencia del siguiente par")}{""}<br/><strong>{frame.frequency}</strong></div><div>{""}{tr("Reemplazos no solapados")}{""}<br/><strong>{frame.replaced}</strong></div></>}>
    <label htmlFor="bpe-stepper-corpus"><strong>{""}{tr("Corpus editable")}{""}</strong></label>
    <textarea id="bpe-stepper-corpus" value={text} maxLength={256} rows={2} onChange={e=>{setText(e.target.value);setStep(0);}} style={{display:'block',width:'100%',boxSizing:'border-box',padding:'.5rem',margin:'.35rem 0 .6rem',background:'var(--surface)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:6,font:'inherit'}}/>
    {Array.from(text).some(c=>{const p=c.codePointAt(0)!;return p>=0xD800&&p<=0xDFFF;})&&<p role="alert">{""}{tr("Un sustituto UTF-16 aislado se reemplaza por U+FFFD antes de obtener sus bytes.")}{""}</p>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{""}{tr("Pretokenización didáctica con expresiones regulares de JavaScript: letras, dígitos, espacios y signos quedan en fragmentos separados. No se fusiona entre fragmentos. El desempate elige la pareja de IDs menor; cada byte inicial tiene ID 0 a 255.")}{""}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:'.35rem',margin:'.7rem 0'}}>{frame.chunks.map((chunk,i)=><div key={i} style={{display:'flex',flexWrap:'wrap',gap:'.2rem',border:'1px solid var(--line)',padding:'.3rem',borderRadius:5}}>{chunk.map((id,j)=><span key={j} title={`ID ${id}: bytes ${hex(frame.vocab[id])}`} style={{background:'var(--accent-soft)',borderRadius:4,padding:'.2rem .35rem',fontFamily:'monospace',fontSize:'var(--text-xs)'}}>{label(frame.vocab[id])}</span>)}</div>)}</div>
    {frame.pair ? <p style={{fontSize:'var(--text-sm)'}}>{""}{tr("Siguiente:")}{" "}<strong>{label(frame.vocab[frame.pair[0]])} + {label(frame.vocab[frame.pair[1]])}</strong>{""}{tr(". Hay")}{" "}{frame.frequency} {frame.frequency===1?tr("posición adyacente"):tr("posiciones adyacentes")}{""}{tr(", pero se")}{" "}{frame.replaced===1?tr("aplica"):tr("aplican")} {frame.replaced} {frame.replaced===1?tr("reemplazo"):tr("reemplazos")} {" "}{tr("sin solapar.")}{""}</p> : <p style={{fontSize:'var(--text-sm)'}}>{""}{tr("No quedan fusiones disponibles o se alcanzó el límite de 20 pasos.")}{""}</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'.7rem'}}><div><strong>{""}{tr("Frecuencias actuales")}{""}</strong><ol style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',paddingLeft:'1.4rem'}}>{frame.ranking.slice(0,5).map(({pair,count})=><li key={key(...pair)}>{label(frame.vocab[pair[0]])} + {label(frame.vocab[pair[1]])}: {count}</li>)}</ol></div><div><strong>{""}{tr("Árbol de fusiones realizadas")}{""}</strong><ol style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',paddingLeft:'1.4rem'}}>{frames.slice(0,active).map((f,i)=><li key={i}>{label(f.vocab[f.pair![0]])} + {label(f.vocab[f.pair![1]])} → {label(frame.vocab[256+i])}</li>)}</ol></div></div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Los valores hexadecimales muestran bytes, incluso cuando un token contiene solo una parte de un carácter UTF-8. El texto admite hasta 256 unidades UTF-16.")}{""}</p>
  </Widget>;
}
