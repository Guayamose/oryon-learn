import { useState } from 'react';
import { Widget, Select, Slider, Readout, LineChart, pct, useNarrow } from '@/widgets/kit';

export type ScalingRow = { policy: string; condition: string; n: number; mean: number; bootstrap95: number[]; per_seed: number[]; per_seed_wilson95: number[][]; training_seeds: number[] };
const labels: Record<string,string> = {id:'En distribución',position:'Posición',light:'Iluminación',object:'Objeto',push:'Impulso'};
const colors: Record<string,string> = {bc:'var(--viz-1)',act:'var(--viz-2)',diffusion:'var(--viz-3)'};
const names: Record<string,string> = {bc:'BC',act:'ACT',diffusion:'Difusión'};

/** Curvas alimentadas únicamente por el agregador de despliegues reales. */
export default function ScalingCurves({ rows }: { rows: ScalingRow[] }) {
  const narrow = useNarrow();
  const conditions = Array.from(new Set(rows.map(r => r.condition)));
  const sizes = Array.from(new Set(rows.map(r => r.n))).sort((a,b) => a-b);
  const [condition,setCondition] = useState(conditions[0]);
  const [index,setIndex] = useState(0);
  const [zoom,setZoom] = useState('full');
  const policies = ['bc','act','diffusion'].filter(p => rows.some(r => r.policy===p));
  const selected = rows.filter(r => r.condition===condition && r.n===sizes[index]);
  const series = policies.map(p => {
    const data = rows.filter(r => r.policy===p && r.condition===condition).sort((a,b)=>a.n-b.n);
    return {name:names[p],color:colors[p],points:data.map(r => [r.n,r.mean] as [number,number]),
            band:data.map(r => [r.n,r.bootstrap95[0],r.bootstrap95[1]] as [number,number,number])};
  }).filter(s => s.points.length);
  return <Widget layout="bottom" hint={zoom==='detail' ? 'Detalle hasta 10 %: los valores mayores quedan fuera de la escala. Los intervalos por modelo son Wilson al 95 %.' : 'Las bandas son bootstrap de semillas y escenas. Si todos fallan, el bootstrap puede colapsar a cero: consulta los intervalos Wilson al 95 % por modelo.'} onReset={() => {setCondition(conditions[0]);setIndex(0);setZoom('full');}}
    controls={<><Select label="Condición de evaluación" value={condition} onChange={setCondition} options={conditions.map(v=>({value:v,label:labels[v] ?? v}))} />
      <Slider label="Tamaño de entrenamiento" value={index} min={0} max={Math.max(1,sizes.length-1)} step={1} onChange={setIndex} format={v=>String(sizes[v] ?? sizes[0])} />
      <Select label="Escala vertical" value={zoom} onChange={setZoom} options={[{value:'full',label:'0 a 100 %'},{value:'detail',label:'Detalle: 0 a 10 %'}]} /></>}
    readouts={<>{selected.map(r=><Readout key={r.policy} label={names[r.policy]} value={`${pct(r.mean)} [${pct(r.bootstrap95[0])}, ${pct(r.bootstrap95[1])}]`} />)}
      {selected.flatMap(r=>r.per_seed.map((p,i)=><Readout key={`${r.policy}-${r.training_seeds[i]}`} label={narrow ? `${names[r.policy]} s${r.training_seeds[i]}` : `${names[r.policy]} semilla ${r.training_seeds[i]} (Wilson 95 %)`} value={`${pct(p)} [${pct(r.per_seed_wilson95[i][0])}, ${pct(r.per_seed_wilson95[i][1])}]`} />))}</>}>
    <LineChart series={series} x={{label:'Demostraciones',domain:[0,Math.max(...sizes)*1.05]}} y={{label:'Éxito',domain:[0,zoom==='detail' ? .1 : 1],format:v=>pct(v)}} height={280} marker={sizes[index]} />
  </Widget>;
}
