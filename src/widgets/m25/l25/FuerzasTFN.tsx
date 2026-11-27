import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, num } from '@/widgets/kit';
import tensorRows from './so3_results_100.json';
import baselineRows from './rmd17_baselines_100.json';

/** Comparación de ejecuciones reales; una semilla y una sola molécula. */
export default function FuerzasTFN(){
  const [level,setLevel]=useState('1'),l=Number(level),sizes=[50,200,800];
  const tfn=sizes.map(n=>tensorRows.find(r=>r.lmax===l&&r.n_train===n)!);
  const points=(model:'egnn'|'painn')=>sizes.map(n=>{
    const row=baselineRows.find(r=>r.model===model&&r.n_train===n)!;
    return [n,row.test.force_mae] as [number,number];
  });
  const series=[
    {name:`TFN L=${l}`,color:'var(--viz-1)',points:tfn.map(r=>[r.n_train,r.test.force_mae] as [number,number])},
    {name:'EGNN',color:'var(--viz-2)',points:points('egnn')},
    {name:'PaiNN',color:'var(--viz-3)',points:points('painn')},
  ];
  const largest=tfn[2],max=Math.max(...series.flatMap(s=>s.points.map(p=>p[1])));
  return <Widget layout="bottom" hint="Cambia L. Las curvas comparan una sola semilla en aspirina, no modelos igualados en parámetros." onReset={()=>setLevel('1')}
    controls={<Segmented label="Grado máximo TFN" value={level} onChange={setLevel} options={[{value:'1',label:'1'},{value:'2',label:'2'},{value:'3',label:'3'}]}/>}
    readouts={<><Readout label="TFN, parámetros" value={String(largest.parameters)}/>
      <Readout label={`TFN, 800 ejemplos: tiempo en ${largest.device_name}`} value={`${num(largest.seconds,1)} s`}/>
      <Readout label="TFN, pico CUDA asignado" value={largest.peak_allocated_bytes?`${num(largest.peak_allocated_bytes/2**20,1)} MiB`:'No medido en CPU'}/></>}>
    <LineChart series={series} x={{label:'Configuraciones de entrenamiento',domain:[0,850]}}
      y={{label:'MAE de fuerza',domain:[0,max*1.1],format:(x:number)=>num(x,1)}} height={280}/>
  </Widget>;
}
