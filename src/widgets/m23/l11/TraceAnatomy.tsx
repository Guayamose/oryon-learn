import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Readout, pct } from '@/widgets/kit';

type Tag='plan'|'calculo'|'verificacion'|'retroceso';
type Instance={problem:number; position:number; text:string; correct:boolean|null; tags:Record<Tag,number>};
type Analysis={instances:Instance[]; abstained_traces:number};
const labels:Record<Tag,string>={plan:'plan',calculo:'cálculo',verificacion:'verificación',retroceso:'retroceso o «wait»'};

/** Marcadores léxicos aplicados a las trazas originales, no evaluación humana. */
export default function TraceAnatomy({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [data,setData]=useState<Analysis|null>(null),[error,setError]=useState(false);
  const [tag,setTag]=useState<Tag>('verificacion'),[problem,setProblem]=useState('0');
  useEffect(()=>{fetch('/data/m23/l11/behavior.json').then(r=>{if(!r.ok)throw new Error((en ? 'no data' : 'sin datos'));return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const problems=useMemo(()=>Array.from(new Set((data?.instances ?? []).map(x=>x.problem))).sort((a,b)=>a-b),[data]);
  const lines=(data?.instances ?? []).filter(x=>x.problem===Number(problem));
  const rate=(correct:boolean)=>{const group=(data?.instances ?? []).filter(x=>x.correct===correct);return group.length?group.filter(x=>x.tags[tag]).length/group.length:null;};
  const ok=rate(true),bad=rate(false);
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose a signal and a trace; highlighting only indicates a text-rule match." : "Elige una señal y una traza; el resaltado solo indica coincidencia con una regla de texto."} onReset={()=>{setTag('verificacion');setProblem('0');}}
    controls={<><Select label={en ? "Signal" : "Señal"} value={tag} onChange={v=>setTag(v as Tag)} options={Object.entries(labels).map(([value,label])=>({value,label: en ? ({plan:"plan",calculo:"calculation",verificacion:"verification",retroceso:"backtracking or ‘wait’"} as Record<string,string>)[value] : label}))}/><Select label={en ? "Problem" : "Problema"} value={problem} onChange={setProblem} options={(problems.length?problems:[0]).map(n=>({value:String(n),label:`${en ? "Problem" : "Problema"} ${n+1}`}))}/></>}
    readouts={<><Readout label={en ? "Lines with signal, correct" : "Líneas con señal, aciertos"} value={ok===null?(en ? 'no data' : 'sin datos'):pct(ok)}/><Readout label={en ? "Lines with signal, incorrect" : "Líneas con señal, errores"} value={bad===null?(en ? 'no data' : 'sin datos'):pct(bad)}/><Readout label={en ? "Traces without extracted answer" : "Trazas sin respuesta extraída"} value={data?String(data.abstained_traces):(en ? 'no data' : 'sin datos')}/></>}>
    {lines.length ? <div style={{maxHeight:380,overflowY:'auto',padding:'0 1rem'}}>{lines.map((line,i)=><p key={i} style={{padding:'.3rem .5rem',background:line.tags[tag]?'var(--surface-2)':'transparent',color:'var(--ink)',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><small style={{color:'var(--ink-2)'}}>{Math.round(100*line.position)} % </small>{line.text}</p>)}</div> : <p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?(en ? 'The traces have not yet been published.' : 'Aún no se han publicado las trazas.'):(en ? 'There are no fragments for this problem.' : 'No hay fragmentos para este problema.')}</p>}
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Rates use lines rather than traces; longer responses weigh more. A lexical match does not prove the behavior occurred." : "Las tasas usan líneas, no trazas; las respuestas largas pesan más. Una coincidencia léxica no prueba que el comportamiento haya ocurrido."}</p>
  </Widget>;
}
