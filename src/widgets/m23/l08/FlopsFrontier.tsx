import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, pct } from '@/widgets/kit';
import FrontierMap, {type Fit} from './FrontierMap';
import MeasuredTime from './MeasuredTime';

type Point={k:number; oracle:number; vote:number; mean_estimated_flops:number; mean_seconds:number|null; pilot_flops?:number};
type Group={n:number; curve:Point[]};
type Model={parameters:number; curve:Point[]; time_curve:Point[]; by_difficulty?:Record<'easy'|'hard',Group|null>};
type Data={models:Record<string,Model>; difficulty_rule:string|null; caveats:string; compute_overlap:Record<'all'|'easy'|'hard',[number,number]|null>};
type Fits=Record<'all'|'easy'|'hard',Record<'vote'|'oracle',Fit|null>>;

/** Rejilla de puntos medidos; la selección solo usa combinaciones observadas. */
export default function FlopsFrontier({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [data,setData]=useState<Data|null>(null),[fits,setFits]=useState<Fits|null>(null),[error,setError]=useState(false);
  const [budget,setBudget]=useState(14),[difficulty,setDifficulty]=useState<'all'|'easy'|'hard'>('all');
  const [metric,setMetric]=useState<'vote'|'oracle'>('vote');
  useEffect(()=>{Promise.all([fetch('/data/m23/l08/frontier.json'),fetch('/data/m23/l08/frontier_fit.json')]).then(async ([r,f])=>{if(!r.ok||!f.ok)throw new Error((en ? 'no data' : 'sin datos'));return Promise.all([r.json(),f.json()]);}).then(([d,f])=>{setData(d);setFits(f);}).catch(()=>setError(true));},[]);
  const points=useMemo(()=>Object.entries(data?.models ?? {}).flatMap(([name,model])=>{
    const curve=difficulty==='all'?model.curve:model.by_difficulty?.[difficulty]?.curve ?? [];
    return curve.map(point=>({...point,name,parameters:model.parameters}));
  }),[data,difficulty]);
  const overlap=data?.compute_overlap?.[difficulty]??null;
  const domain=overlap ? overlap.map(Math.log10) as [number,number] : [10,16] as [number,number];
  const effectiveBudget=Math.max(domain[0],Math.min(domain[1],budget));
  const eligible=overlap?points.filter(p=>p.mean_estimated_flops<=10**effectiveBudget):[];
  const winner=eligible.reduce<typeof points[number] | null>((best,p)=>!best||p[metric]>best[metric]?p:best,null);
  const sizes=Array.from(new Set(points.map(p=>p.name))),ks=Array.from(new Set(points.map(p=>p.k))).sort((a,b)=>b-a);
  return <Widget locale={locale} layout="bottom" hint={en ? "Adjust approximate budget within the common range and compare measured points. Voting does not know the correct answer." : "Ajusta el presupuesto aproximado dentro del rango común y compara puntos medidos. El voto no conoce la respuesta correcta."} onReset={()=>{setBudget(14);setDifficulty('all');setMetric('vote');}}
    controls={<><Slider label={en ? "Budget log₁₀(estimated FLOPs)" : "Presupuesto log₁₀(FLOPs estimados)"} value={effectiveBudget} min={domain[0]} max={domain[1]} step={.001} onChange={setBudget}/><Segmented label={en ? "Problems" : "Problemas"} value={difficulty} onChange={setDifficulty} options={[{value:'all',label:(en ? 'All' : 'Todos')},{value:'easy',label:(en ? 'Easy' : 'Fáciles')},{value:'hard',label:(en ? 'Hard' : 'Difíciles')}]}/><Segmented label="Selector" value={metric} onChange={setMetric} options={[{value:'vote',label:(en ? 'Vote' : 'Voto')},{value:'oracle',label:(en ? 'Oracle' : 'Oráculo')}]}/></>}
    readouts={<><Readout label={en ? "Best point within budget" : "Mejor punto dentro del presupuesto"} value={winner?`${winner.name}, ${winner.k} ${en ? "samples" : "muestras"}`:(en ? 'none' : 'ninguno')}/><Readout label={en ? "Accuracy" : "Acierto"} value={winner?pct(winner[metric]):(en ? 'no data' : 'sin datos')}/><Readout label={en ? "Estimated FLOPs / problem" : "FLOPs estimados / problema"} value={winner?winner.mean_estimated_flops.toExponential(2):(en ? 'no data' : 'sin datos')}/></>}>
    {fits?.[difficulty]?.[metric]&&points.length>0&&<FrontierMap points={points} fit={fits[difficulty][metric]!} budget={effectiveBudget} locale={locale}/>}
    {data?.difficulty_rule&&<p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? <>Pilot: at least 2 correct answers among the first 4 samples of the pilot model; those four are held out only from its own curve. This run has {data.models.qwen05?.by_difficulty?.easy?.n} easy and {data.models.qwen05?.by_difficulty?.hard?.n} hard problems. The pilot uses the reference and its cost is added to both subgroups; labels depend on this model and criterion.</> : <>{data.difficulty_rule} En esta prueba hay {data.models.qwen05?.by_difficulty?.easy?.n} problemas fáciles y {data.models.qwen05?.by_difficulty?.hard?.n} difíciles. El sondeo usa la referencia y su coste se suma en ambos subgrupos; las etiquetas dependen de este modelo y este criterio.</>}</p>}
    {points.length?<div style={{padding:'0 1rem',overflowX:'auto'}}>{!overlap&&<p>{en ? "There is no overlapping average-cost range across all three models for this group." : "No hay rango de coste medio solapado entre los tres modelos para este grupo."}</p>}<table style={{width:'100%',borderCollapse:'collapse',textAlign:'center'}}><thead><tr><th scope="col">{en ? "Samples" : "Muestras"}</th>{sizes.map(name=><th scope="col" key={name}>{name}</th>)}</tr></thead><tbody>{ks.map(k=><tr key={k}><th scope="row">{k}</th>{sizes.map(name=>{const p=points.find(x=>x.name===name&&x.k===k);return <td key={name} style={{padding:'.5rem',opacity:p&&p.mean_estimated_flops<=10**effectiveBudget?1:.45,color:'var(--ink)',background:p?'var(--surface-2)':'transparent'}}>{p?pct(p[metric]):'-'}</td>;})}</tr>)}</tbody></table><p style={{color:'var(--ink-2)'}}>{en ? <>Dimmed cells exceed the average budget. Oracle uses the reference; voting does not and breaks ties by the first observed answer. Estimated FLOPs include repeated input but exclude attention and verifier costs. Seconds cover only measured complete batches using different backends and batch sizes, and do not isolate model-size effects. Subgroup FLOPs include the four pilot samples.</> : <>Las celdas atenuadas exceden el presupuesto medio. {data?.caveats}</>}</p></div>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?(en ? 'The full campaign has not yet been published.' : 'Aún no se ha publicado la campaña completa.'):(en ? 'There are no points for this group.' : 'No hay puntos para este grupo.')}</p>}
    {data&&<MeasuredTime models={data.models} metric={metric} locale={locale}/>}
  </Widget>;
}
