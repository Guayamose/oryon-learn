import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {useState} from 'react';
import {Slider, Widget, num} from '@/widgets/kit';

type Token='A'|'B';
const sequence:Token[]=Array.from('AABBAABABBBABAABBAAABBABABBAABBA') as Token[];
type Prediction={index:number;start:number;end:number;context:Token[];probability:number;window:number};
export function predictions(tokens:Token[],length:number,stride:number):Prediction[]{
 if(length<2||stride<1||stride>length)throw Error('Ventana o stride inválidos');
 const result:Prediction[]=[];let previous=0,window=0;
 for(let start=0;start<tokens.length;start+=stride){
  const end=Math.min(tokens.length,start+length);
  for(let i=Math.max(1,start,previous);i<end;i++){
   const context=tokens.slice(Math.max(start,i-2),i);
   const pA=context.length===0?.5:context.length===1?(context[0]==='A'?.7:.3):(context[0]===context[1]?.85:.25);
   result.push({index:i,start,end,context,probability:tokens[i]==='A'?pA:1-pA,window});
  }
  previous=end;window++;if(end===tokens.length)break;
 }
 return result;
}
export default function SlidingWindowPpl({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [length,setLength]=useState(8),[stride,setStride]=useState(4),[position,setPosition]=useState(12);
 const rows=predictions(sequence,length,stride),selected=rows[position-1],mean=rows.reduce((a,x)=>a-Math.log(x.probability),0)/rows.length,ppl=Math.exp(mean);
 const reset=()=>{setLength(8);setStride(4);setPosition(12);};
 return <Widget locale={locale} layout="bottom" hint={tr("Elige ventana, stride y posición; examina exactamente qué información llega a esa predicción.")} onReset={reset} controls={<>
  <Slider label={tr("Longitud de ventana")} value={length} min={2} max={12} step={1} onChange={x=>{setLength(x);setStride(Math.min(stride,x));}} format={x=>String(x)}/>
  <Slider label="Stride" value={stride} min={1} max={length} step={1} onChange={setStride} format={x=>String(x)}/>
  <Slider label={tr("Posición a inspeccionar")} value={position} min={1} max={sequence.length-1} step={1} onChange={setPosition} format={x=>String(x)}/>
 </>} readouts={<><div><span>{""}{tr("PPL de la secuencia")}{""}</span><br/><strong>{num(ppl,3)}</strong></div><div><span>{""}{tr("Destinos puntuados")}{""}</span><br/><strong>{rows.length}</strong></div><div><span>{""}{tr("Ventana seleccionada")}{""}</span><br/><strong>{selected.window+1}</strong></div><div><span>{""}{tr("P(token observado)")}{""}</span><br/><strong>{num(selected.probability,3)}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{""}{tr("Secuencia didáctica fija sobre el alfabeto A/B. Cada destino se puntúa una vez; la primera posición queda fuera. Una ventana consecutiva reutiliza el solapamiento como contexto, sin volver a incluirlo en la pérdida.")}{""}</p>
  <div aria-label={tr("Secuencia de tokens")} style={{display:'flex',flexWrap:'wrap',gap:'.25rem'}}>{sequence.map((t,i)=>{const isTarget=i===position,isContext=i>=selected.start&&i<position&&i>=position-2,inWindow=i>=selected.start&&i<selected.end;return <span key={i} aria-label={`${en ? "Position " : "Posición "}${i}: ${t}${isTarget?tr(", destino"):isContext?tr(", contexto usado"):inWindow?tr(", en ventana"):''}`} style={{minWidth:'2rem',padding:'.3rem',border:`1px solid ${isTarget?'var(--viz-2)':isContext?'var(--viz-1)':'var(--line)'}`,background:isTarget?'color-mix(in srgb, var(--viz-2) 22%, var(--surface))':isContext?'color-mix(in srgb, var(--viz-1) 22%, var(--surface))':'var(--surface-2)',borderRadius:'.25rem',textAlign:'center'}}><small style={{display:'block',color:'var(--ink-2)'}}>{i}</small><strong>{t}</strong></span>})}</div>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{""}{tr("Destino")}{" "}<strong>{selected.index}: {sequence[selected.index]}</strong>{""}{tr("; ventana [")}{""}{selected.start}, {selected.end}{""}{tr(") y contexto usado:")}{" "}<strong>{selected.context.join(' ')||tr("vacío")}</strong>{""}{tr(". Los colores distinguen contexto usado y destino; los demás tokens de la ventana no afectan a este modelo de orden dos.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("Modelo explícito: con contexto vacío P(A)=0,5; con un token P(A)=0,7 si es A y 0,3 si es B; con dos, P(A)=0,85 si coinciden y 0,25 si difieren. P(B)=1−P(A). La PPL es exp de la media de −ln P del destino. No hay entrenamiento ni medición de un modelo real.")}{""}</p>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{""}{tr("En ventanas disjuntas el primer destino de cada ventana posterior se calcula aquí con la distribución de contexto vacío. Un modelo causal real necesita declarar BOS o excluir ese destino: las convenciones cambian el denominador. Un stride menor suele aportar más contexto en conjunto, pero no necesariamente en cada posición ni garantiza menor PPL en cada secuencia. Véase")}{" "}<a href="https://huggingface.co/docs/transformers/perplexity">{""}{tr("la documentación de perplejidad")}{""}</a>.</p>
 </Widget>;
}
