import { useEffect, useState } from 'react';
import { Widget, Segmented, ScatterPlot, BarChart, Readout, pct } from '@/widgets/kit';

type Condition={thought_tokens:number; answer_tokens:number; input_tokens:number; closing_tokens:number; correct:boolean|null; forced_close:boolean};
type Row={problem:number; level:number; conditions:Record<'256'|'512'|'1024',Condition>};

/** Cada límite corresponde a una generación real nueva, no a truncar otra respuesta. */
export default function OverthinkingCurve(){
  const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(false),[cap,setCap]=useState<'256'|'512'|'1024'>('1024');
  useEffect(()=>{fetch('/data/m23/l11/overthinking.json').then(r=>{if(!r.ok)throw new Error('sin datos');return r.json();}).then(setRows).catch(()=>setError(true));},[]);
  const selected=rows.map(r=>r.conditions[cap]), baseline=rows.map(r=>r.conditions['1024']);
  const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
  const tokens=(r:Condition)=>r.input_tokens+r.thought_tokens+r.closing_tokens+r.answer_tokens;
  const correct=selected.filter(r=>r.correct===true).length, abstentions=selected.filter(r=>r.correct===null).length;
  const difference=rows.length?(correct-baseline.filter(r=>r.correct===true).length)/rows.length:0;
  const points=rows.map(r=>({x:Number(r.level),y:r.conditions[cap].thought_tokens,group:r.conditions[cap].correct===true?0:r.conditions[cap].correct===false?1:2,label:`Problema ${r.problem+1}`}));
  const bars=[1,2,3,4,5].map(level=>{const group=rows.filter(r=>Number(r.level)===level);return {label:String(level),value:group.length?group.filter(r=>r.conditions[cap].correct===true).length/group.length:0};});
  return <Widget layout="bottom" hint="Cambia el límite de pensamiento y compara generaciones emparejadas; cada límite incluye una respuesta nueva." onReset={()=>setCap('1024')}
    controls={<Segmented label="Límite de pensamiento" value={cap} onChange={setCap} options={[{value:'256',label:'256'},{value:'512',label:'512'},{value:'1024',label:'1024'}]}/>}
    readouts={<><Readout label="Aciertos / problemas" value={rows.length?`${correct} / ${rows.length}`:'sin datos'}/><Readout label="Cambio frente a 1024" value={rows.length?pct(difference):'sin datos'}/><Readout label="Tokens distintos ahorrados" value={rows.length?(mean(baseline.map(tokens))-mean(selected.map(tokens))).toFixed(1):'sin datos'}/><Readout label="Sin respuesta extraída" value={rows.length?String(abstentions):'sin datos'}/></>}>
    {rows.length?<><ScatterPlot points={points} groups={['correcta','no coincide','sin extracción']} x={{label:'Nivel MATH-500',domain:[.5,5.5],ticks:5}} y={{label:'Tokens de pensamiento',domain:[0,1024]}} height={260} r={3}/><BarChart data={bars} y={{label:'Aciertos / todos los problemas',domain:[0,1]}}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>La tasa por nivel cuenta las abstenciones en el denominador; una respuesta truncada puede extraerse parcialmente y no coincidir. Los puntos usan el nivel publicado, no una dificultad medida para este modelo. El ahorro suma una vez la entrada, el pensamiento, el cierre y la respuesta: no cuenta el contexto procesado otra vez en la segunda llamada ni mide tiempo de cómputo.</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?'Aún no se ha publicado la campaña completa.':'Cargando datos.'}</p>}
  </Widget>;
}
