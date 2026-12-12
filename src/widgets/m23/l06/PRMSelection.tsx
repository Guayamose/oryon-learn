import { useEffect, useState } from 'react';
import { Widget, Select, LineChart, Readout, pct } from '@/widgets/kit';

type Method='minimo'|'producto'|'ultimo'|'media'|'orm'|'voto';
type Metric={accuracy:number; bootstrap_95:[number,number]; missing_fraction:number|null};
type Data={summary:Record<string,Record<Method|'oraculo',Metric>>; problems:number; candidates_per_problem:number};
const labels:Record<Method,string>={minimo:'PRM: mínimo',producto:'PRM: producto',ultimo:'PRM: último',media:'PRM: media',orm:'Modelo de resultado',voto:'Voto de respuestas'};
const methods=Object.keys(labels) as Method[];
const sizes=[1,2,4,8];

export default function PRMSelection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelOf = (method: Method) => en ? ({ minimo: 'PRM: minimum', producto: 'PRM: product', ultimo: 'PRM: last', media: 'PRM: mean', orm: 'Outcome model', voto: 'Answer vote' } as Record<Method, string>)[method] : labels[method];
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
  const [method,setMethod]=useState<Method>('minimo'),[k,setK]=useState('8');
  useEffect(()=>{fetch('/data/m23/l06/prm-selection.json').then(r=>{if(!r.ok)throw new Error((en ? 'no data' : 'sin datos'));return r.json();}).then(setData).catch(()=>setError(true));},[]);
  const chosen=data?.summary[k]?.[method],oracle=data?.summary[k]?.oraculo;
  const series=data?[
    {name:labelOf(method),points:sizes.map(n=>[n,data.summary[String(n)][method].accuracy] as [number,number])},
    {name:(en ? 'Oracle coverage' : 'Cobertura oráculo'),points:sizes.map(n=>[n,data.summary[String(n)].oraculo.accuracy] as [number,number]),dashed:true},
  ]:[];
  return <Widget locale={locale} layout="bottom" hint={en ? "Compare selection among the same held-out candidates." : "Compara cómo se elige entre las mismas candidatas reservadas."} onReset={()=>{setMethod('minimo');setK('8');}}
    controls={<><Select label={en ? "Selection rule" : "Regla de selección"} value={method} onChange={v=>setMethod(v as Method)} options={methods.map(value=>({value,label:labelOf(value)}))}/><Select label={en ? "Candidates considered" : "Candidatas consideradas"} value={k} onChange={setK} options={sizes.map(n=>({value:String(n),label:String(n)}))}/></>}
    readouts={<><Readout label={en ? "Accuracy" : "Acierto"} value={chosen?pct(chosen.accuracy):(en ? 'no data' : 'sin datos')}/><Readout label={en ? "95% bootstrap interval" : "Intervalo bootstrap 95 %"} value={chosen?`${pct(chosen.bootstrap_95[0])} – ${pct(chosen.bootstrap_95[1])}`:(en ? 'no data' : 'sin datos')}/><Readout label={en ? "Not extracted" : "Sin extracción"} value={chosen?.missing_fraction==null?(en ? 'no data' : 'sin datos'):pct(chosen.missing_fraction)}/><Readout label={en ? "Oracle coverage" : "Cobertura oráculo"} value={oracle?pct(oracle.accuracy):(en ? 'no data' : 'sin datos')}/></>}>
    {data?<><LineChart series={series} x={{label:(en ? 'Candidates considered' : 'Candidatas consideradas')}} y={{label:(en ? 'Accuracy over all problems' : 'Acierto sobre todos los problemas'),domain:[0,1]}} height={260}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? <>Each point uses the first candidates from the same {data.problems} problems and a maximum of {data.candidates_per_problem} per problem. The interval resamples whole problems. The oracle knows the answer and only indicates whether any candidate is correct; it is not a realizable selector.</> : <>Cada punto usa las primeras candidatas de los mismos {data.problems} problemas y un máximo de {data.candidates_per_problem} por problema. El intervalo remuestrea problemas completos. El oráculo conoce la respuesta y solo indica si hay alguna candidata acertada; no es un selector realizable.</>}</p><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Unextracted answers are counted separately and remain in the accuracy denominator. PRM values estimate future success conditional on an extractable continuation; they do not certify step correctness." : "Sin extracción se cuenta aparte y permanece en el denominador de acierto. Los valores PRM estiman éxito futuro condicionado a que la continuación sea extraíble; no certifican la corrección de los pasos."}</p></>:<p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?(en ? 'The full evaluation has not yet been published.' : 'Aún no se ha publicado la evaluación completa.'):(en ? 'Loading data.' : 'Cargando datos.')}</p>}
  </Widget>;
}
