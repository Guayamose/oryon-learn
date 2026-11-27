import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num } from '@/widgets/kit';
import data from './digits-data.json';
import DigitMap from './DigitMap';

const keys=['0.0','0.1','0.3','0.6'] as const;
const counts=[1,8,32,128] as const;
const records=data.smooth as Record<string,Record<string,{maps:number[][];mean_variance:number}>>;
const scale=Math.max(...Object.values(records).flatMap(v=>Object.values(v).flatMap(row=>row.maps.flatMap(m=>m.map(Math.abs)))));
/** Compara cuatro repeticiones reales de SmoothGrad sobre el mismo MLP y dígito. */
export default function SmoothgradNoise(){
  const [sigma,setSigma]=useState(1),[n,setN]=useState(1),[seed,setSeed]=useState(0);
  const item=records[keys[sigma]][String(counts[n])];
  return <Widget layout="bottom" hint="Aumenta el número de muestras y cambia la repetición. La varianza media mide el desacuerdo entre cuatro semillas, no la fidelidad al modelo."
    onReset={()=>{setSigma(1);setN(1);setSeed(0)}} controls={<><Slider label="Desviación del ruido" value={sigma} min={0} max={3} step={1} onChange={setSigma} format={v=>keys[v]}/><Slider label="Muestras" value={n} min={0} max={3} step={1} onChange={setN} format={v=>String(counts[v])}/><Slider label="Repetición" value={seed} min={0} max={3} step={1} onChange={setSeed} format={v=>String(v+1)}/></>}
    readouts={<><Readout label="Varianza media entre cuatro semillas" value={num(item.mean_variance,6)}/><Readout label="Escala máxima absoluta" value={num(scale,3)}/></>}>
    <Legend items={[{label:'Gradiente negativo',color:'var(--div-neg)',kind:'dot'},{label:'Gradiente positivo',color:'var(--div-pos)',kind:'dot'}]}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',gap:'1rem'}}><DigitMap title="Imagen" values={data.image}/><DigitMap title="SmoothGrad" values={item.maps[seed]} signed scale={scale}/></div>
  </Widget>;
}
