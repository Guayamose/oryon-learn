import { useEffect, useState } from 'react';
import { Widget, Segmented, Slider, Readout, RichText, Tex, pct } from '@/widgets/kit';

type Mode='cap256'|'cap512'|'cap1024'|'wait1'|'wait2';
type Summary={n:number; correct:number; abstentions:number; accuracy_all:number; accuracy_parsed:number|null; bootstrap_95:[number,number]; difference_vs_cap1024:number; difference_bootstrap_95:[number,number]; mean_thought_tokens:number; forced_close:number; actual_waits:number};
type Sample={problem:number; thought:string; answer:string; correct:boolean|null; forced_close:boolean; injected_waits:number; thought_tokens:number; answer_finish_reason:string};
type Data={summary:Record<Mode,Summary>; samples:Record<Mode,Sample[]>; questions:{text:string;reference:string;level:number}[]};
const renderableMath=(text:string)=>text.replace(/\\\[([\s\S]*?)\\\]/g,(_,value:string)=>`$$${value}$$`).replace(/\\\(([\s\S]*?)\\\)/g,(_,value:string)=>`$${value}$`);
function QuestionText({text}:{text:string}){
  return <div>{text.split(/(\[asy\][\s\S]*?\[\/asy\])/g).map((part,i)=>part.startsWith('[asy]')
    ? <div key={i}><p>Código textual del diagrama · panel desplazable</p><pre tabIndex={0} aria-label="Código textual del diagrama, desplazable" style={{maxHeight:220,overflow:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:'.75rem',border:'1px solid var(--line-strong)',borderRadius:8}}>{part}</pre></div>
    : <RichText key={i} as="div" text={renderableMath(part)}/>)}</div>;
}

/** Condiciones regeneradas a partir de las mismas preguntas y semillas. */
export default function BudgetForcingDial(){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
  const [mode,setMode]=useState<Mode>('cap1024'),[index,setIndex]=useState(0);
  useEffect(()=>{fetch('/data/m23/l08/budget-forcing.json').then(r=>{if(!r.ok)throw new Error('sin datos');return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const summary=data?.summary[mode], sample=data?.samples[mode][index];
  const pp=(value:number)=>`${(value*100).toFixed(1)} pp`;
  return <Widget layout="bottom" hint="Cambia la intervención y el problema. El cierre y cada espera se ejecutaron de nuevo; no son recortes posteriores." onReset={()=>{setMode('cap1024');setIndex(0);}}
    controls={<><Segmented label="Intervención" value={mode} onChange={setMode} options={[{value:'cap256',label:'256'},{value:'cap512',label:'512'},{value:'cap1024',label:'1024'},{value:'wait1',label:'1 espera'},{value:'wait2',label:'2 esperas'}]}/><Slider label="Problema" value={index+1} min={1} max={summary?.n ?? 200} step={1} onChange={v=>setIndex(v-1)}/></>}
    readouts={<><Readout label="Acierto / todos" value={summary?pct(summary.accuracy_all):'sin datos'}/><Readout label="Acierto / extraídas" value={summary?.accuracy_parsed!=null?pct(summary.accuracy_parsed):'sin datos'}/><Readout label="Intervalo 95 %" value={summary?`${pct(summary.bootstrap_95[0])} a ${pct(summary.bootstrap_95[1])}`:'sin datos'}/><Readout label="Diferencia pareada vs. 1024" value={summary?`${pp(summary.difference_vs_cap1024)} (${pp(summary.difference_bootstrap_95[0])} a ${pp(summary.difference_bootstrap_95[1])})`:'sin datos'}/><Readout label="Tokens de pensamiento" value={summary?summary.mean_thought_tokens.toFixed(1):'sin datos'}/><Readout label="Sin extracción" value={summary?String(summary.abstentions):'sin datos'}/></>}>
    {sample ? <div style={{padding:'0 1rem',color:'var(--ink)'}}><p>Problema {sample.problem+1} · {sample.correct===null?'sin respuesta extraída':sample.correct?'extracción coincide':'extracción no coincide'}{sample.answer_finish_reason==='length'?' · respuesta truncada':''} · {sample.thought_tokens} tokens · {sample.forced_close?'cierre forzado':'cierre natural'} · {sample.injected_waits} {sample.injected_waits===1?'espera efectiva':'esperas efectivas'}.</p>{data?.questions[index]&&<details><summary>Ver enunciado y referencia</summary><div style={{overflowWrap:'anywhere'}}><QuestionText text={data.questions[index].text}/><p><strong>Referencia:</strong> <Tex>{data.questions[index].reference}</Tex> · nivel {data.questions[index].level}</p></div></details>}<p><strong>Pensamiento</strong> · panel desplazable</p><div role="region" aria-label="Traza de pensamiento, desplazable" tabIndex={0} style={{maxHeight:250,overflowY:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',color:'var(--ink-2)',padding:'.75rem',border:'1px solid var(--line-strong)',borderRadius:8,marginBottom:'1rem'}}>{sample.thought}</div><p><strong>Respuesta generada</strong></p><div style={{whiteSpace:'pre-wrap',overflowX:'auto',overflowWrap:'anywhere'}}><RichText as="div" text={renderableMath(sample.answer || '(vacía)')}/></div></div> : <p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?'Aún no se ha publicado la campaña completa.':'Cargando datos.'}</p>}
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Las abstenciones cuentan en el denominador de «Acierto / todos» y se excluyen de «Acierto / extraídas». El primer intervalo corresponde a la tasa sobre todos; el de la diferencia remuestrea preguntas emparejadas y se expresa en puntos porcentuales. Una espera solicitada solo se inserta si antes aparece un cierre natural.</p>
  </Widget>;
}
