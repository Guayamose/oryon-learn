import { useEffect, useState } from 'react';
import { Widget, Segmented, ScatterPlot, BarChart, Readout, pct } from '@/widgets/kit';

type Condition={thought_tokens:number; answer_tokens:number; input_tokens:number; closing_tokens:number; correct:boolean|null; forced_close:boolean};
type Row={problem:number; level:number; conditions:Record<'256'|'512'|'1024',Condition>};

/** Cada límite corresponde a una generación real nueva, no a truncar otra respuesta. */
export default function OverthinkingCurve({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(false),[cap,setCap]=useState<'256'|'512'|'1024'>('1024');
  useEffect(()=>{fetch('/data/m23/l11/overthinking.json').then(r=>{if(!r.ok)throw new Error((en ? 'no data' : 'sin datos'));return r.json();}).then(setRows).catch(()=>setError(true));},[]);
  const selected=rows.map(r=>r.conditions[cap]), baseline=rows.map(r=>r.conditions['1024']);
  const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
  const tokens=(r:Condition)=>r.input_tokens+r.thought_tokens+r.closing_tokens+r.answer_tokens;
  const correct=selected.filter(r=>r.correct===true).length, abstentions=selected.filter(r=>r.correct===null).length;
  const difference=rows.length?(correct-baseline.filter(r=>r.correct===true).length)/rows.length:0;
  const points=rows.map(r=>({x:Number(r.level),y:r.conditions[cap].thought_tokens,group:r.conditions[cap].correct===true?0:r.conditions[cap].correct===false?1:2,label:`${en ? "Problem" : "Problema"} ${r.problem+1}`}));
  const bars=[1,2,3,4,5].map(level=>{const group=rows.filter(r=>Number(r.level)===level);return {label:String(level),value:group.length?group.filter(r=>r.conditions[cap].correct===true).length/group.length:0};});
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the thinking cap and compare paired generations; each cap includes a fresh response." : "Cambia el límite de pensamiento y compara generaciones emparejadas; cada límite incluye una respuesta nueva."} onReset={()=>setCap('1024')}
    controls={<Segmented label={en ? "Thinking cap" : "Límite de pensamiento"} value={cap} onChange={setCap} options={[{value:'256',label:'256'},{value:'512',label:'512'},{value:'1024',label:'1024'}]}/>}
    readouts={<><Readout label={en ? "Correct / problems" : "Aciertos / problemas"} value={rows.length?`${correct} / ${rows.length}`:(en ? 'no data' : 'sin datos')}/><Readout label={en ? "Change versus 1024" : "Cambio frente a 1024"} value={rows.length?pct(difference):(en ? 'no data' : 'sin datos')}/><Readout label={en ? "Distinct tokens saved" : "Tokens distintos ahorrados"} value={rows.length?(mean(baseline.map(tokens))-mean(selected.map(tokens))).toFixed(1):(en ? 'no data' : 'sin datos')}/><Readout label={en ? "No extracted answer" : "Sin respuesta extraída"} value={rows.length?String(abstentions):(en ? 'no data' : 'sin datos')}/></>}>
    {rows.length?<><ScatterPlot points={points} groups={en ? ['correct','does not match','not extracted'] : ['correcta','no coincide','sin extracción']} x={{label:(en ? 'MATH-500 level' : 'Nivel MATH-500'),domain:[.5,5.5],ticks:5}} y={{label:(en ? 'Thinking tokens' : 'Tokens de pensamiento'),domain:[0,1024]}} height={260} r={3}/><BarChart data={bars} y={{label:(en ? 'Correct / all problems' : 'Aciertos / todos los problemas'),domain:[0,1]}}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "The per-level rate counts abstentions in the denominator; a truncated answer can be partially extracted and not match. Points use published level, not model-specific measured difficulty. Savings count input, thought, closure, and answer once: they exclude reprocessed context in the second call and do not measure compute time." : "La tasa por nivel cuenta las abstenciones en el denominador; una respuesta truncada puede extraerse parcialmente y no coincidir. Los puntos usan el nivel publicado, no una dificultad medida para este modelo. El ahorro suma una vez la entrada, el pensamiento, el cierre y la respuesta: no cuenta el contexto procesado otra vez en la segunda llamada ni mide tiempo de cómputo."}</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?(en ? 'The full campaign has not yet been published.' : 'Aún no se ha publicado la campaña completa.'):(en ? 'Loading data.' : 'Cargando datos.')}</p>}
  </Widget>;
}
