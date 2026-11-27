import { useState } from 'react';
import { Widget, Select, Slider, Readout, num, Legend } from '@/widgets/kit';
import data from './digits-data.json';
import DigitMap from './DigitMap';

const names=['negra','blanca','difuminada','ruido','media'] as const;
type Baseline=typeof names[number];
const maxIG=Math.max(...Object.values(data.ig).flatMap(rows=>rows.flatMap(r=>r.values.map(Math.abs))));
/** IG de un MLP entrenado, para cinco bases y cinco discretizaciones reproducibles. */
export default function BaselineChoice(){
  const [base,setBase]=useState<Baseline>('negra'),[index,setIndex]=useState(2);
  const map=data.ig[base][index];
  return <Widget layout="bottom" hint="Cambia la línea base y los pasos. El color mantiene la misma escala entre mapas; mira el signo y el error de completitud."
    onReset={()=>{setBase('negra');setIndex(2)}} controls={<><Select label="Línea base" value={base} onChange={setBase} options={names.map(v=>({value:v,label:v}))}/><Slider label="Pasos de integración" value={index} min={0} max={4} step={1} onChange={setIndex} format={v=>String(data.steps[v])}/></>}
    readouts={<><Readout label="Dígito explicado" value={String(data.label)}/><Readout label="Error de completitud" value={num(map.error,5)}/><Readout label="Escala máxima absoluta" value={num(maxIG,3)}/></>}>
    <Legend items={[{label:'Contribución negativa',color:'var(--div-neg)',kind:'dot'},{label:'Contribución positiva',color:'var(--div-pos)',kind:'dot'}]}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',gap:'1rem'}}>
      <DigitMap title="Imagen" values={data.image}/><DigitMap title={`Base ${base}`} values={data.baselines[base]}/><DigitMap title="Integrated Gradients" values={map.values} signed scale={maxIG}/>
    </div>
  </Widget>;
}
