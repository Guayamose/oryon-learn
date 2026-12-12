import { useState } from 'react';
import { Widget, Select, Slider, Readout, num, Legend } from '@/widgets/kit';
import data from './digits-data.json';
import DigitMap from './DigitMap';

const names=['negra','blanca','difuminada','ruido','media'] as const;
type Baseline=typeof names[number];
const maxIG=Math.max(...Object.values(data.ig).flatMap(rows=>rows.flatMap(r=>r.values.map(Math.abs))));
/** IG de un MLP entrenado, para cinco bases y cinco discretizaciones reproducibles. */
export default function BaselineChoice({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const enNames:Record<Baseline,string>={negra:'black',blanca:'white',difuminada:'blurred',ruido:'noise',media:'mean'};
  const [base,setBase]=useState<Baseline>('negra'),[index,setIndex]=useState(2);
  const map=data.ig[base][index];
  return <Widget layout="bottom" hint={en?"Change the baseline and steps. Colors keep the same scale across maps; inspect sign and completeness error.":"Cambia la línea base y los pasos. El color mantiene la misma escala entre mapas; mira el signo y el error de completitud."}
    onReset={()=>{setBase('negra');setIndex(2)}} controls={<><Select label={en?"Baseline":"Línea base"} value={base} onChange={setBase} options={names.map(v=>({value:v,label:en?enNames[v]:v}))}/><Slider label={en?"Integration steps":"Pasos de integración"} value={index} min={0} max={4} step={1} onChange={setIndex} format={v=>String(data.steps[v])}/></>}
    readouts={<><Readout label={en?"Explained digit":"Dígito explicado"} value={String(data.label)}/><Readout label={en?"Completeness error":"Error de completitud"} value={num(map.error,5)}/><Readout label={en?"Maximum absolute scale":"Escala máxima absoluta"} value={num(maxIG,3)}/></>}>
    <Legend items={[{label:en?'Negative contribution':'Contribución negativa',color:'var(--div-neg)',kind:'dot'},{label:en?'Positive contribution':'Contribución positiva',color:'var(--div-pos)',kind:'dot'}]}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',gap:'1rem'}}>
      <DigitMap title={en?"Image":"Imagen"} values={data.image}/><DigitMap title={en?`Baseline ${enNames[base]}`:`Base ${base}`} values={data.baselines[base]}/><DigitMap title="Integrated Gradients" values={map.values} signed scale={maxIG} locale={locale}/>
    </div>
  </Widget>;
}
