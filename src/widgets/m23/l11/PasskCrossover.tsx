import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, LineChart, Readout } from '@/widgets/kit';

type Point={k:number; base:number; trained:number; base_ci:[number,number]; trained_ci:[number,number]; difference_ci:[number,number]};
type Group={problems:number; samples_per_problem:number; crossing_interval:[number,number]|null; curve:Point[]};
type Results={all:Group; easy:Group|null; hard:Group|null; partition_rule:string};
const coverage=(value:number)=>`${(100*value).toFixed(value>0 && value<.001?4:2)} %`;

/** Curvas calculadas a partir de muestras registradas; no extrapola a k mayor que n. */
export default function PasskCrossover({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [data,setData]=useState<Results|null>(null),[error,setError]=useState(false);
  const [group,setGroup]=useState<'all'|'easy'|'hard'>('all'),[position,setPosition]=useState(0);
  useEffect(()=>{ fetch('/data/m23/l11/passk.json').then(r=>{if(!r.ok)throw new Error((en ? 'no data' : 'sin datos')); return r.json();}).then(setData).catch(()=>setError(true)); },[]);
  const selected=data?.[group] ?? null, max=selected?.samples_per_problem ?? 256;
  const k=Math.min(max,Math.max(1,Math.round(2**position)));
  const row=selected?.curve.find(x=>x.k===k);
  const yMax=Math.min(1,Math.max(.001,...(selected?.curve ?? []).flatMap(p=>[p.base,p.trained,p.base_ci[1],p.trained_ci[1]]))*1.05);
  const make=(key:'base'|'trained',color:string,name:string)=>({name,color,
    points:(selected?.curve ?? []).map(p=>[Math.log2(p.k),p[key]] as [number,number]),
    band:(selected?.curve ?? []).map(p=>[Math.log2(p.k),...p[key==='base'?'base_ci':'trained_ci']] as [number,number,number])});
  return <Widget locale={locale} layout="bottom" hint={en ? "Select a set and adjust k. The horizontal axis is log₂(k); bands resample whole problems." : "Selecciona un conjunto y mueve k. El eje horizontal es log₂(k); las bandas remuestrean problemas completos."} onReset={()=>{setGroup('all');setPosition(0);}}
    controls={<><Segmented label={en ? "Problems" : "Problemas"} value={group} onChange={v=>{setGroup(v);setPosition(0);}} options={[{value:'all',label:(en ? 'All' : 'Todos')},{value:'easy',label:(en ? 'Easy' : 'Fáciles')},{value:'hard',label:(en ? 'Hard' : 'Difíciles')}]}/><Slider label="log₂(k)" value={position} min={0} max={Math.log2(max)} step={.05} onChange={setPosition}/></>}
    readouts={<><Readout label={en ? "Attempts k" : "Intentos k"} value={String(k)}/><Readout label="Base / GRPO" value={row?`${coverage(row.base)} / ${coverage(row.trained)}`:(en ? 'no data' : 'sin datos')}/><Readout label={en ? "Problems" : "Problemas"} value={selected?String(selected.problems):(en ? 'no data' : 'sin datos')}/></>}>
    {selected ? <><LineChart series={[make('base','var(--viz-1)','Base'),make('trained','var(--viz-2)','GRPO')]} x={{label:'log₂(k)',domain:[0,Math.log2(max)]}} y={{label:'pass@k',domain:[0,yMax]}} marker={Math.log2(k)} height={270}/><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? <>Vertical scale: 0 to {coverage(yMax)}, adjusted to the visible curves and bands. Observed crossing: {selected.crossing_interval ? `between k=${selected.crossing_interval[0]} and ${selected.crossing_interval[1]}` : "none at evaluated values"}. Individual bands are not the paired-difference interval. At least 4 correct among the first 16 base samples; group curves use the remaining 240.</> : <>Escala vertical: de 0 a {coverage(yMax)}, ajustada a las curvas y bandas visibles. Cruce observado: {selected.crossing_interval?`entre k=${selected.crossing_interval[0]} y ${selected.crossing_interval[1]}`:"ninguno en los valores evaluados"}. Las bandas individuales no son el intervalo de la diferencia pareada. {data?.partition_rule}.</>}</p></> : <p style={{padding:'1rem',color:'var(--ink-2)'}}>{error?(en ? 'The full campaign has not yet been published.' : 'Aún no se ha publicado la campaña completa.'):(en ? 'There is no data for this group.' : 'No hay datos para este grupo.')}</p>}
  </Widget>;
}
