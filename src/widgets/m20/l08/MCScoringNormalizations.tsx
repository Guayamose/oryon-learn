import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Segmented, Slider, Widget, num} from '@/widgets/kit';

// Modelo discreto de juguete: probabilidades explícitas, no salidas de un LLM.
const endings=[' luz',' frío',' lluvia',' nubes'];
const pc=[.4,.3,.2,.1], pu=[.05,.05,.3,.6];
const nextConditional=[.15,.8,.6,.4], nextUnconditional=.25;
const encoder=new TextEncoder();
type Choice={text:string;tokens:string[];bytes:number;conditional:number;unconditional:number};
function evaluate(option:number,extra:number,selected:number):Choice{
 const count=option===selected?extra:0;
 const tokens=[endings[option],...Array(count).fill(' hoy')];
 const conditional=Math.log(pc[option])+(count?Math.log(nextConditional[option])+(count-1)*Math.log(.6):0);
 const unconditional=Math.log(pu[option])+(count?Math.log(nextUnconditional)+(count-1)*Math.log(.5):0);
 const text=tokens.join('');
 return {text,tokens,bytes:encoder.encode(text).length,conditional,unconditional};
}
const measures=[
 {name:'Suma',formula:'log P(final | contexto)',fn:(x:Choice)=>x.conditional},
 {name:'Por token',formula:'log P(final | contexto) / tokens',fn:(x:Choice)=>x.conditional/x.tokens.length},
 {name:'Por byte',formula:'log P(final | contexto) / bytes',fn:(x:Choice)=>x.conditional/x.bytes},
 {name:'Incondicional',formula:'log P(final | contexto) − log P(final)',fn:(x:Choice)=>x.conditional-x.unconditional},
];
export default function MCScoringNormalizations({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [selected,setSelected]=useState('1'),[extra,setExtra]=useState(1);
 const choices=endings.map((_,i)=>evaluate(i,extra,Number(selected)));
 return <Widget locale={locale} layout="bottom" hint={tr("Alarga una opción del modelo explícito y compara las cuatro reglas; gana la puntuación mayor.")} onReset={()=>{setSelected('1');setExtra(1);}} controls={<>
  <Segmented label={tr("Opción que alargas")} value={selected} onChange={setSelected} options={endings.map((x,i)=>({value:String(i),label:x.trim()}))}/>
  <Slider label={tr("Repeticiones de « hoy»")} value={extra} min={0} max={4} step={1} onChange={setExtra} format={x=>String(x)}/>
 </>} readouts={<>{measures.map(m=>{const scores=choices.map(m.fn),best=Math.max(...scores),winners=choices.filter((_,i)=>Math.abs(scores[i]-best)<1e-12);return <div key={m.name}><span>{tr(m.name)}</span><br/><strong>{winners.map(x=>x.text.trim()).join(' = ')}</strong></div>})}</>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Contexto de juguete: «En la escena aparece». Los cuatro finales son prefijos de secuencias, sin puntuar un token de fin. Cada pieza mostrada es un token del modelo explícito; al añadir « hoy» se recalcula su probabilidad, no se cambia la longitud de una medición fija.")}{""}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:'.7rem'}}>{measures.map((m,k)=>{const scores=choices.map(m.fn),min=Math.min(0,...scores),max=Math.max(0,...scores),span=max-min||1,best=Math.max(...scores);return <div key={m.name} style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.65rem'}}><strong>{tr(m.name)}</strong><div style={{fontSize:'var(--text-xs)',color:'var(--ink-2)',marginBottom:'.6rem'}}>{en ? m.formula.replaceAll("final", "ending").replaceAll("contexto", "context") : m.formula}</div>{choices.map((c,i)=><div key={i} style={{marginBottom:'.5rem',fontSize:'var(--text-xs)'}}><div style={{display:'flex',justifyContent:'space-between',gap:'.4rem'}}><span>{c.text.trim()} {Math.abs(scores[i]-best)<1e-12?'★':''}</span><strong>{num(scores[i],3)}</strong></div><div style={{height:'.65rem',background:'var(--surface-2)',position:'relative',marginTop:'.15rem'}}><span style={{position:'absolute',left:`${100*(Math.min(0,scores[i])-min)/span}%`,width:`${100*Math.abs(scores[i])/span}%`,height:'100%',background:`var(--viz-${k+1})`}}/><span style={{position:'absolute',left:`${100*(0-min)/span}%`,height:'100%',borderLeft:'1px solid var(--ink-2)'}}/></div></div>)}</div>})}</div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:'.4rem',marginTop:'.7rem',fontSize:'var(--text-sm)'}}>{choices.map((c,i)=><div key={i} style={{borderBottom:'1px solid var(--line)',padding:'.3rem'}}><strong>{c.text.trim()}</strong><br/>{c.tokens.length} {c.tokens.length===1?'token':'tokens'} · {c.bytes} bytes<br/><span style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>log cond. {num(c.conditional,3)} · log incond. {num(c.unconditional,3)}</span></div>)}</div>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo comprobable: la primera pieza tiene probabilidades condicionales (0,4; 0,3; 0,2; 0,1) e incondicionales (0,05; 0,05; 0,3; 0,6). Tras cada primera pieza, la probabilidad condicional de « hoy» es respectivamente (0,15; 0,8; 0,6; 0,4) y la incondicional 0,25. Cada « hoy» posterior tiene probabilidad 0,6 y 0,5 respectivamente; el resto de masa corresponde a otras continuaciones. Los logaritmos son naturales. La división por bytes incluye el espacio inicial. Las barras de cada tarjeta tienen su propia escala; no compares su longitud entre reglas.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("La resta incondicional es una razón de probabilidades con contexto incondicional declarado, no una corrección universal. En un tokenizador real la frontera puede cambiar los tokens; hay que tokenizar contexto y continuación conjuntamente y declarar cómo se asigna la frontera. Véase")}{" "}<a href="https://arxiv.org/html/2406.08446">{""}{tr("OLMES, sección 3.3")}{""}</a>.</p>
 </Widget>;
}
