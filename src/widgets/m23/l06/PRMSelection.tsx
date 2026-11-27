import { useEffect, useState } from 'react';
import { Widget, Select, LineChart, Readout, pct } from '@/widgets/kit';

type Method='minimo'|'producto'|'ultimo'|'media'|'orm'|'voto';
type Metric={accuracy:number; bootstrap_95:[number,number]; missing_fraction:number|null};
type Data={summary:Record<string,Record<Method|'oraculo',Metric>>; problems:number; candidates_per_problem:number};
const labels:Record<Method,string>={minimo:'PRM: mínimo',producto:'PRM: producto',ultimo:'PRM: último',media:'PRM: media',orm:'Modelo de resultado',voto:'Voto de respuestas'};
const methods=Object.keys(labels) as Method[];
const sizes=[1,2,4,8];

export default function PRMSelection(){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
  const [method,setMethod]=useState<Method>('minimo'),[k,setK]=useState('8');
  useEffect(()=>{fetch('/data/m23/l06/prm-selection.json').then(r=>{if(!r.ok)throw new Error('sin datos');return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const chosen=data?.summary[k]?.[method],oracle=data?.summary[k]?.oraculo;
  const series=data?[
    {name:labels[method],points:sizes.map(n=>[n,data.summary[String(n)][method].accuracy] as [number,number])},
    {name:'Cobertura oráculo',points:sizes.map(n=>[n,data.summary[String(n)].oraculo.accuracy] as [number,number])},
  ]:[];
  return <Widget layout="bottom" hint="Compara cómo se elige entre las mismas candidatas reservadas." onReset={()=>{setMethod('minimo');setK('8');}}
    controls={<><Select label="Regla de selección" value={method} onChange={v=>setMethod(v as Method)} options={methods.map(value=>({value,label:labels[value]}))}/><Select label="Candidatas consideradas" value={k} onChange={setK} options={sizes.map(n=>({value:String(n),label:String(n)}))}/></>}
    readouts={<><Readout label="Acierto" value={chosen?pct(chosen.accuracy):'sin datos'}/><Readout label="Intervalo bootstrap 95 %" value={chosen?`${pct(chosen.bootstrap_95[0])} – ${pct(chosen.bootstrap_95[1])}`:'sin datos'}/><Readout label="Sin extracción" value={chosen?.missing_fraction==null?'sin datos':pct(chosen.missing_fraction)}/><Readout label="Cobertura oráculo" value={oracle?pct(oracle.accuracy):'sin datos'}/></>}>
    {data?<><LineChart series={series} x={{label:'Candidatas consideradas'}} y={{label:'Acierto sobre todos los problemas',domain:[0,1]}} height={260}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Cada punto usa las primeras candidatas de los mismos {data.problems} problemas y un máximo de {data.candidates_per_problem} por problema. El intervalo remuestrea problemas completos. El oráculo conoce la respuesta y solo indica si hay alguna candidata acertada; no es un selector realizable.</p><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Sin extracción se cuenta aparte y permanece en el denominador de acierto. Los valores PRM estiman éxito futuro condicionado a que la continuación sea extraíble; no certifican la corrección de los pasos.</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?'Aún no se ha publicado la evaluación completa.':'Cargando datos.'}</p>}
  </Widget>;
}
