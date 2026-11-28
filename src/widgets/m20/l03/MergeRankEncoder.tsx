import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Slider, Widget } from '@/widgets/kit';
import styles from './rank.module.css';

type Merge={left:string;right:string;result:string;rank:number};
const MERGES:Merge[]=[
  {left:'b',right:'c',result:'bc',rank:0},
  {left:'a',right:'b',result:'ab',rank:1},
  {left:'ab',right:'c',result:'abc',rank:2},
];
const VOCAB=['abc','ab','bc','a','b','c'];
function bpeFrames(text:string){
  let tokens=Array.from(text);
  const result:{tokens:string[];chosen:Merge|null}[]=[];
  while(true){
    const found=MERGES.find(m=>tokens.some((t,i)=>t===m.left&&tokens[i+1]===m.right));
    result.push({tokens,chosen:found??null});
    if(!found)break;
    const next:string[]=[];
    for(let i=0;i<tokens.length;i++){
      if(tokens[i]===found.left&&tokens[i+1]===found.right){next.push(found.result);i++;}else next.push(tokens[i]);
    }
    tokens=next;
  }
  return result;
}
function longest(text:string){
  const out:string[]=[];
  for(let i=0;i<text.length;){
    const token=VOCAB.find(t=>text.startsWith(t,i))!;
    out.push(token);i+=token.length;
  }
  return out;
}
export default function MergeRankEncoder({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [word,setWord]=useState('abc'),[step,setStep]=useState(0);
  const valid=/^[abc]{0,32}$/.test(word);
  const frames=useMemo(()=>valid?bpeFrames(word):[],[word,valid]);
  const index=Math.min(step,Math.max(0,frames.length-1));
  const current=frames[index];
  const render=(tokens:string[])=><div style={{display:'flex',gap:'.3rem',flexWrap:'wrap',margin:'.5rem 0'}}>{tokens.length?tokens.map((token,i)=><span key={i} style={{fontFamily:'monospace',border:'1px solid var(--line)',background:'var(--accent-soft)',borderRadius:4,padding:'.3rem .5rem'}}>{token}</span>):<span style={{color:'var(--ink-2)'}}>{""}{tr("Cadena vacía")}{""}</span>}</div>;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la palabra y avanza por las fusiones en orden de rango.")} onReset={()=>{setWord('abc');setStep(0);}}
    controls={<Slider label={tr("Fusiones realizadas")} min={0} max={Math.max(0,frames.length-1)} step={1} value={index} onChange={setStep}/>}
    readouts={<><div>{""}{tr("Tokens BPE finales")}{""}<br/><strong>{valid?frames[frames.length-1].tokens.length:tr("No disponible")}</strong></div><div>{""}{tr("Tokens de coincidencia más larga")}{""}<br/><strong>{valid?longest(word).length:tr("No disponible")}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Un vocabulario explícito compartido muestra por qué elegir siempre el token más largo no equivale a aplicar fusiones por rango.")}{""}</p>
    <label htmlFor="rank-word"><strong>{""}{tr("Palabra con a, b y c")}{""}</strong></label>
    <input id="rank-word" value={word} maxLength={32} onChange={e=>{setWord(e.target.value);setStep(0);}} className={styles.wordInput}/>
    {!valid?<p role="alert">{""}{tr("Usa únicamente las letras a, b y c.")}{""}</p>:<>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'.7rem'}}><div style={{border:'1px solid var(--line)',borderRadius:6,padding:'.65rem'}}><strong>{""}{tr("BPE por rango")}{""}</strong>{render(current.tokens)}<div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{current.chosen?`${en ? "Next: rank " : "Siguiente: rango "}${current.chosen.rank}, ${current.chosen.left} + ${current.chosen.right} → ${current.chosen.result}`:tr("No queda ninguna fusión aplicable.")}</div></div><div style={{border:'1px solid var(--line)',borderRadius:6,padding:'.65rem'}}><strong>{""}{tr("Coincidencia más larga")}{""}</strong>{render(longest(word))}<div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En cada posición elige el token disponible más largo.")}{""}</div></div></div>
    </>}
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',margin:'.8rem 0 0'}}>{""}{tr("Fusiones fijas: rango 0, b+c→bc; rango 1, a+b→ab; rango 2, ab+c→abc. El vocabulario también incluye a, b y c. En «abc», BPE termina en [a, bc], aunque el vocabulario contiene abc; el voraz por longitud elige [abc]. El vocabulario y los rangos definen este ejemplo explícito, no proceden de un modelo publicado.")}{""}</p>
  </Widget>;
}
