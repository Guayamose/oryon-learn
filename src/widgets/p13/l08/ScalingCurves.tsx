import { useState } from 'react';
import { Widget, Select, Slider, Readout, LineChart, pct, useNarrow } from '@/widgets/kit';

export type ScalingRow = { policy: string; condition: string; n: number; mean: number; bootstrap95: number[]; per_seed: number[]; per_seed_wilson95: number[][]; training_seeds: number[] };
const labels: Record<string,string> = {id:'En distribución',position:'Posición',light:'Iluminación',object:'Objeto',push:'Impulso'};
const labelsEn: Record<string,string> = {id:'In distribution',position:'Position',light:'Lighting',object:'Object',push:'Impulse'};
const colors: Record<string,string> = {bc:'var(--viz-1)',act:'var(--viz-2)',diffusion:'var(--viz-3)'};
const names: Record<string,string> = {bc:'BC',act:'ACT',diffusion:'Difusión'};
const namesEn: Record<string,string> = {bc:'BC',act:'ACT',diffusion:'Diffusion'};

/** Curvas alimentadas únicamente por el agregador de despliegues reales. */
export default function ScalingCurves({ rows, locale = 'es' }: { rows: ScalingRow[]; locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const displayedLabels = en ? labelsEn : labels;
  const displayedNames = en ? namesEn : names;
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
    return {name:displayedNames[p],color:colors[p],points:data.map(r => [r.n,r.mean] as [number,number]),
            band:data.map(r => [r.n,r.bootstrap95[0],r.bootstrap95[1]] as [number,number,number])};
  }).filter(s => s.points.length);
  return <Widget layout="bottom" hint={zoom==='detail' ? (en ? 'Detail to 10%: larger values are outside the scale. Per-model intervals are 95% Wilson.' : 'Detalle hasta 10 %: los valores mayores quedan fuera de la escala. Los intervalos por modelo son Wilson al 95 %.') : (en ? 'Bands bootstrap seeds and scenes. If all fail, bootstrap can collapse to zero: consult 95% Wilson intervals per model.' : 'Las bandas son bootstrap de semillas y escenas. Si todos fallan, el bootstrap puede colapsar a cero: consulta los intervalos Wilson al 95 % por modelo.')} onReset={() => {setCondition(conditions[0]);setIndex(0);setZoom('full');}}
    controls={<><Select label={en ? 'Evaluation condition' : 'Condición de evaluación'} value={condition} onChange={setCondition} options={conditions.map(v=>({value:v,label:displayedLabels[v] ?? v}))} />
      <Slider label={en ? 'Training size' : 'Tamaño de entrenamiento'} value={index} min={0} max={Math.max(1,sizes.length-1)} step={1} onChange={setIndex} format={v=>String(sizes[v] ?? sizes[0])} />
      <Select label={en ? 'Vertical scale' : 'Escala vertical'} value={zoom} onChange={setZoom} options={[{value:'full',label:en ? '0 to 100%' : '0 a 100 %'},{value:'detail',label:en ? 'Detail: 0 to 10%' : 'Detalle: 0 a 10 %'}]} /></>}
    readouts={<>{selected.map(r=><Readout key={r.policy} label={displayedNames[r.policy]} value={`${pct(r.mean)} [${pct(r.bootstrap95[0])}, ${pct(r.bootstrap95[1])}]`} />)}
      {selected.flatMap(r=>r.per_seed.map((p,i)=><Readout key={`${r.policy}-${r.training_seeds[i]}`} label={narrow ? `${displayedNames[r.policy]} s${r.training_seeds[i]}` : `${displayedNames[r.policy]} ${en ? 'seed' : 'semilla'} ${r.training_seeds[i]} (Wilson 95 %)`} value={`${pct(p)} [${pct(r.per_seed_wilson95[i][0])}, ${pct(r.per_seed_wilson95[i][1])}]`} />))}</>}>
    <LineChart series={series} x={{label:en ? 'Demonstrations' : 'Demostraciones',domain:[0,Math.max(...sizes)*1.05]}} y={{label:en ? 'Success' : 'Éxito',domain:[0,zoom==='detail' ? .1 : 1],format:v=>pct(v)}} height={280} marker={sizes[index]} />
  </Widget>;
}
