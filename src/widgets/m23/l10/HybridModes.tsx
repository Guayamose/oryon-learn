import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, Select, LineChart, Readout, pct } from '@/widgets/kit';

type Mode='sin_pensamiento'|'pensamiento_256'|'pensamiento_1024';
type Summary={accuracy_abstentions_counted_zero:number; accuracy_among_parsed:number|null; abstentions:number; bootstrap_95:[number,number]; mean_thought_tokens:number; mean_seconds:number; mean_batch_wall_seconds:number; forced_close:number; thought_limit:number; answer_limit:number};
type Sample={problem:number; level:number; thought:string; answer:string; correct:boolean|null; input_tokens:number; thought_tokens:number; answer_tokens:number; closing_tokens:number; forced_close:boolean; thought_finish_reason:'stop'|'length'|null; answer_finish_reason:'stop'|'length'; seconds:number};
type Data={summary:Record<Mode,Summary>; samples:Record<Mode,Sample[]>};
const modes:Mode[]=['sin_pensamiento','pensamiento_256','pensamiento_1024'];
const labels:Record<Mode,string>={sin_pensamiento:'Sin pensar',pensamiento_256:'Tope 256',pensamiento_1024:'Tope 1024'};

export default function HybridModes(){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
  const [mode,setMode]=useState<Mode>('sin_pensamiento'),[index,setIndex]=useState(0),[level,setLevel]=useState('all'),[cost,setCost]=useState(0);
  useEffect(()=>{fetch('/data/m23/l10/hybrid-modes.json').then(r=>{if(!r.ok)throw new Error('sin datos');return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const s=data?.summary[mode];
  const visible=data?.samples[mode].filter(x=>level==='all'||String(x.level)===level)??[];
  const row=visible[index];
  const points=data?modes.map(name=>{
    const group=data.samples[name].filter(x=>level==='all'||String(x.level)===level);
    const mean=(fn:(x:Sample)=>number)=>group.length?group.reduce((sum,x)=>sum+fn(x),0)/group.length:0;
    return {name,n:group.length,accuracy:mean(x=>Number(x.correct===true)),thought:mean(x=>x.thought_tokens),
      tokens:mean(x=>x.input_tokens+x.thought_tokens+x.closing_tokens+x.answer_tokens)};
  }).filter(x=>x.n>0):[];
  const best=points.reduce<typeof points[number] | null>((a,b)=>!a||b.accuracy-cost*b.tokens/10000>a.accuracy-cost*a.tokens/10000?b:a,null);
  return <Widget layout="bottom" hint="Compara condiciones emparejadas, filtra dificultad y ajusta el coste hipotético por token." onReset={()=>{setMode('sin_pensamiento');setIndex(0);setLevel('all');setCost(0);}}
    controls={<><Segmented label="Modo" value={mode} onChange={setMode} options={modes.map(value=>({value,label:labels[value]}))}/><Select label="Nivel MATH-500" value={level} onChange={v=>{setLevel(v);setIndex(0);}} options={[{value:'all',label:'Todos'},...[1,2,3,4,5].map(n=>({value:String(n),label:`Nivel ${n}`}))]}/><Slider label="Penalización por 10 000 tokens" value={cost} min={0} max={1} step={.01} onChange={setCost}/><Slider label="Problema dentro del nivel" value={index} min={0} max={Math.max(0,visible.length-1)} step={1} onChange={setIndex}/></>}
    readouts={<><Readout label="Acierto global" value={s?pct(s.accuracy_abstentions_counted_zero):'sin datos'}/><Readout label="Acierto global entre extraídas" value={s?.accuracy_among_parsed==null?'sin datos':pct(s.accuracy_among_parsed)}/><Readout label="Abstenciones globales" value={s?String(s.abstentions):'sin datos'}/><Readout label="Pensamiento medio global" value={s?s.mean_thought_tokens.toFixed(1):'sin datos'}/></>}>
    {data&&row?<><LineChart series={[{name:'Exactitud observada',points:points.map(p=>[p.thought,p.accuracy] as [number,number]).sort((a,b)=>a[0]-b[0])}]} x={{label:'Tokens medios de pensamiento'}} y={{label:'Acierto sobre todos',domain:[0,1]}} height={260}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{best?`En el nivel seleccionado, la mayor utilidad hipotética es ${labels[best.name]}, con ${pct(best.accuracy)} de acierto y ${best.tokens.toFixed(1)} tokens medios totales.`:'No hay problemas en el nivel seleccionado.'} La penalización combina cantidades arbitrarias y no mide dinero ni energía.</p><div style={{padding:'0 1rem',color:'var(--ink)'}}><p>Problema {row.problem+1}: {row.correct===null?'sin extracción':row.correct?'correcto':'incorrecto'} · {row.thought_tokens} tokens de pensamiento · {row.forced_close?'cierre forzado':'sin cierre forzado'} · respuesta {row.answer_finish_reason==='length'?'cortada por límite':'finalizada'}.</p>{row.thought&&<div style={{maxHeight:240,overflowY:'auto',whiteSpace:'pre-wrap',overflowWrap:'anywhere',color:'var(--ink-2)'}}>{row.thought}</div>}<p><strong>Respuesta:</strong> {row.answer||'(vacía)'}</p></div><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>En esta condición: {s?.forced_close} cierres forzados, {s?.thought_limit} pensamientos y {s?.answer_limit} respuestas alcanzaron su límite. Una abstención permanece en el denominador de la primera tasa. La duración media de los lotes que procesaron cada problema fue {s?.mean_batch_wall_seconds.toFixed(2)} s; incluye la espera de las demás solicitudes y la concurrencia, por lo que no es latencia aislada.</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?'Aún no se ha publicado la campaña completa.':data?'No hay problemas en el nivel seleccionado.':'Cargando datos.'}</p>}
  </Widget>;
}
