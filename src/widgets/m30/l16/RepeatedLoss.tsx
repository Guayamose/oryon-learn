import { useEffect, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import type { Series } from '@/widgets/kit';
import data from './measurement.json';

/** Pérdida por posición en secuencias repetidas, con ablación de una cabeza. */
export default function RepeatedLoss({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const runs=data.records.filter(r=>r.depth===2);
  const [index,setIndex]=useState(runs.length-1),[layer,setLayer]=useState('0'),[head,setHead]=useState('0'),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const r=runs[index], l=Number(layer), h=Number(head), normal=r.loss_position, ablated=r.ablations[l][h];
  const avg=(x:number[])=>x.slice(31).reduce((a,b)=>a+b,0)/(x.length-31);
  const series:Series[]=[{name:'Original',color:'var(--viz-1)',points:normal.map((v,i)=>[i+2,v])},{name:en ? 'Head ablated' : 'Cabeza eliminada',color:'var(--viz-8)',points:ablated.map((v,i)=>[i+2,v])}];
  return <Widget layout="bottom" hint={en ? "Choose a checkpoint and head. Compare measured losses with and without that write." : "Elige checkpoint y cabeza. Compara las pérdidas medidas con y sin esa escritura."} onReset={()=>{setIndex(runs.length-1);setLayer('0');setHead('0');}}
    controls={<><Slider label="Checkpoint" value={index} min={0} max={runs.length-1} step={1} onChange={setIndex} format={v=>String(runs[v].step)}/><Segmented label={en ? "Layer" : "Capa"} value={layer} onChange={setLayer} options={[{value:'0',label:'1'},{value:'1',label:'2'}]}/><Segmented label={en ? "Head" : "Cabeza"} value={head} onChange={setHead} options={r.ablations[l].map((_,i)=>({value:String(i),label:String(i+1)}))}/></>}
    readouts={<><Readout label={en ? "Mean loss in second half, original" : "Pérdida media segunda mitad, original"} value={num(avg(normal),3)}/><Readout label={en ? "Difference after ablation" : "Diferencia tras ablación"} value={num(avg(ablated)-avg(normal),3)}/></>}>
    <div style={{padding:'0.5rem'}}><p>{en ? "Mean over eight repeated sequences of 32 distinct bytes; the vertical line marks the start of the second half." : "Promedio sobre ocho secuencias de 32 bytes distintos repetidas; la línea vertical marca el comienzo de la segunda mitad."}</p>
      {mounted?<LineChart series={series} x={{label:en ? 'target token position' : 'posición del token objetivo',domain:[2,64]}} y={{label:en ? 'loss in nats' : 'pérdida en nats'}} marker={33} height={260}/>:<div style={{height:260}}/>}
    </div>
  </Widget>;
}
