import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, LineChart, Readout, pct } from '@/widgets/kit';

type Estimate={mean:number;bootstrap_95:[number,number]};
type Curve={round:number;pass1:Estimate;pass8:Estimate;unique_text_fraction:Estimate;unknown:number};
type Stratum={problems:number;represented:number;selected_examples:number;primary_accepted:number;rationalizations:number};
type Bias={round:number;total_selected:number;strata_by_primary_correct_of_eight:Record<string,Stratum>};
type Data={curves:Curve[];train_selection:Bias[];problems_test:number;problems_train:number;samples_per_problem:number};
type Metric='pass1'|'pass8'|'unique_text_fraction';
const names:Record<Metric,string>={pass1:'pass@1',pass8:'pass@8',unique_text_fraction:'Textos distintos'};
const order=['0','1-2','3-5','6-8'];

export default function StarResults(){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
  const [round,setRound]=useState(0),[metric,setMetric]=useState<Metric>('pass1');
  useEffect(()=>{fetch('/data/m23/l09/star-results.json').then(r=>{if(!r.ok)throw new Error('sin datos');return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const value=data?.curves[round]?.[metric],bias=data?.train_selection[round];
  return <Widget layout="bottom" hint="Compara las rondas y examina qué problemas aportaron datos al ajuste." onReset={()=>{setRound(0);setMetric('pass1');}}
    controls={<><Segmented label="Medida" value={metric} onChange={setMetric} options={(Object.keys(names) as Metric[]).map(value=>({value,label:names[value]}))}/><Slider label="Ronda evaluada" value={round} min={0} max={3} step={1} onChange={setRound}/></>}
    readouts={<><Readout label={names[metric]} value={value?pct(value.mean):'sin datos'}/><Readout label="Intervalo bootstrap 95 %" value={value?`${pct(value.bootstrap_95[0])} – ${pct(value.bootstrap_95[1])}`:'sin datos'}/><Readout label="Sin extracción" value={data?String(data.curves[round].unknown):'sin datos'}/><Readout label="Ejemplos para el siguiente ajuste" value={bias?String(bias.total_selected):'—'}/></>}>
    {data?<><LineChart series={[{name:names[metric],points:data.curves.map(c=>[c.round,c[metric].mean] as [number,number])}]} x={{label:'Ronda: 0 es la base'}} y={{label:names[metric],domain:[0,1]}} height={260}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>La prueba usa {data.problems_test} problemas y {data.samples_per_problem} respuestas por problema. «Textos distintos» cuenta coincidencias tras normalizar espacios y mayúsculas; no mide directamente diversidad de estrategias ni corrección del razonamiento.</p>{bias?<div style={{padding:'0 1rem',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:12}}>{order.map(key=>{const x=bias.strata_by_primary_correct_of_eight[key];return <section key={key} style={{border:'1px solid var(--line)',borderRadius:8,padding:10}}><strong>{key} aciertos de 8</strong><div>{x.problems} problemas · {x.represented} representados</div><div>{x.selected_examples} ejemplos · {x.rationalizations} intentos de racionalización</div></section>;})}</div>:<p style={{padding:'0 1rem',color:'var(--ink-2)'}}>La ronda 3 es la evaluación final; no genera otro conjunto de ajuste.</p>}<p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Los grupos se forman por aciertos observados entre ocho intentos, una medida ruidosa de dificultad; una racionalización revela la respuesta al generador. Los intervalos remuestrean problemas completos.</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?'Aún no se ha publicado la campaña completa.':'Cargando datos.'}</p>}
  </Widget>;
}
