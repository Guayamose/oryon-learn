import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, LineChart, Readout, pct } from '@/widgets/kit';

type Point={step:number; accuracy:number; strict_accuracy:number; format_progress:number; strict_format_rate:number; reward_mean:number; constant_reward:boolean; distinct_responses:number;mean_tokens:number;truncated:number;sample_text:string};
type Evaluation={pass1:{mean:number};pass16:{mean:number}};
type History={step?:number;entropy?:number|string;kl?:number|string};
type Data={groups:number; responses:number; constant_reward_groups:number; points:Point[]; trainer_history:History[];heldout_evaluations:Record<string,Evaluation>; warning:string};

/** Serie de grupos reales; las medias móviles no sustituyen evaluación reservada. */
export default function GRPODynamics(){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false),[window,setWindow]=useState(20),[index,setIndex]=useState(0);
  const [view,setView]=useState<'reward'|'length'|'heldout'>('reward');
  useEffect(()=>{fetch('/data/m23/l10/grpo-dynamics.json').then(r=>{if(!r.ok)throw new Error('sin datos');return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const rows=useMemo(()=>{
    const points=data?.points ?? [];return points.map((p,i)=>{
      const slice=points.slice(Math.max(0,i-window+1),i+1),avg=(key:'accuracy'|'strict_accuracy'|'format_progress'|'strict_format_rate'|'reward_mean')=>slice.reduce((s,x)=>s+x[key],0)/slice.length;
      return {step:p.step+1,accuracy:avg('accuracy'),strict_accuracy:avg('strict_accuracy'),format_progress:avg('format_progress'),strict_format_rate:avg('strict_format_rate'),reward_mean:avg('reward_mean')};
    });
  },[data,window]);
  const last=rows.at(-1);
  const chosen=data?.points[Math.min(index,(data?.points.length ?? 1)-1)];
  const history=(data?.trainer_history ?? []).filter(x=>x.step!==undefined && x.entropy!==undefined && x.kl!==undefined);
  const heldout=Object.entries(data?.heldout_evaluations ?? {}).map(([step,value])=>({step:Number(step),...value})).sort((a,b)=>a.step-b.step);
  const heldoutMax=Math.max(1,Math.ceil(Math.max(0,...heldout.flatMap(x=>[x.pass1.mean,x.pass16.mean]))*120));
  return <Widget layout="bottom" hint="Cambia la métrica y el grupo; los datos de prueba aparecen solo en checkpoints evaluados." onReset={()=>{setWindow(20);setIndex(0);setView('reward')}}
    controls={<><Segmented label="Medición" value={view} onChange={setView} options={[{value:'reward',label:'Recompensa'},{value:'length',label:'Longitud y KL'},{value:'heldout',label:'Prueba'}]}/><Slider label="Ventana de grupos" value={window} min={1} max={100} step={1} onChange={setWindow}/><Slider label="Grupo para inspeccionar" value={index} min={0} max={Math.max(0,(data?.points.length ?? 1)-1)} step={1} onChange={setIndex}/></>}
    readouts={<><Readout label="Grupos registrados" value={data?String(data.groups):'sin datos'}/><Readout label="Grupos con recompensa constante" value={data?pct(data.constant_reward_groups/data.groups):'sin datos'}/><Readout label="Expresión correcta, última ventana" value={last?pct(last.accuracy):'sin datos'}/></>}>
    {rows.length?<>
      {view==='reward' && <LineChart series={[{name:'Expresión correcta',color:'var(--viz-1)',points:rows.map(x=>[x.step,x.accuracy])},{name:'Formato parcial',color:'var(--viz-2)',points:rows.map(x=>[x.step,x.format_progress])},{name:'Formato estricto',color:'var(--viz-3)',points:rows.map(x=>[x.step,x.strict_format_rate])},{name:'Recompensa',color:'var(--viz-4)',points:rows.map(x=>[x.step,x.reward_mean])}]} x={{label:'Paso de entrenamiento'}} y={{label:'Media móvil',domain:[0,1.1]}} height={260}/>}
      {view==='length' && <><LineChart series={[{name:'Tokens de salida',points:(data?.points ?? []).map(x=>[x.step+1,x.mean_tokens])}]} x={{label:'Paso de entrenamiento'}} y={{label:'Tokens medios'}} height={220}/>{history.length>0 && <LineChart series={[{name:'Entropía',points:history.map(x=>[x.step!,Number(x.entropy)])},{name:'KL estimada',points:history.map(x=>[x.step!,Number(x.kl)])}]} x={{label:'Paso de entrenamiento'}} y={{label:'Nats por token'}} height={220}/>}</>}
      {view==='heldout' && (heldout.length?<><LineChart series={[{name:'pass@1',points:heldout.map(x=>[x.step,100*x.pass1.mean])},{name:'pass@16',points:heldout.map(x=>[x.step,100*x.pass16.mean])}]} x={{label:'Checkpoint evaluado'}} y={{label:'Cobertura (%)',domain:[0,heldoutMax]}} height={260}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Estimación con 256 muestras por cada uno de 200 problemas; backend vLLM y verificador estricto. {heldout.map(x=>`Paso ${x.step}: pass@1 ${(100*x.pass1.mean).toFixed(4)} %, pass@16 ${(100*x.pass16.mean).toFixed(4)} %.`).join(' ')} Solo se evaluaron los puntos mostrados; las líneas no miden checkpoints intermedios.</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>No se han publicado evaluaciones reservadas para estos checkpoints.</p>)}
      {chosen && view!=='heldout' && <div style={{padding:'0 1rem'}}><p>Grupo {chosen.step+1}: {chosen.truncated}/8 respuestas truncadas, {chosen.distinct_responses} textos distintos. Una muestra:</p><div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:220,overflowY:'auto',color:'var(--ink-2)'}}>{chosen.sample_text}</div></div>}
      <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{data?.warning} En entrenamiento, la expresión correcta se verifica dentro de una única etiqueta de respuesta; no exige toda la estructura estricta. El formato parcial contribuye con peso 0.1. La KL y entropía corresponden a la estimación registrada por TRL.</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?'Aún no se ha publicado el entrenamiento completo.':'Cargando datos.'}</p>}
  </Widget>;
}
