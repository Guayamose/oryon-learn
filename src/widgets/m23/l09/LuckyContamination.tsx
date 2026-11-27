import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart, Readout, pct } from '@/widgets/kit';

/** Bayes para aciertos por azar con verificador de respuesta exacto. */
export default function LuckyContamination(){
  const [p,setP]=useState(.3),[k,setK]=useState<'4'|'10'|'1000'>('4');
  const chance=1/Number(k), good=p, lucky=(1-p)*chance, accepted=good+lucky;
  const share=accepted?lucky/accepted:0;
  return <Widget hint="Cambia la frecuencia de razonamiento correcto y el número de respuestas posibles." onReset={()=>{setP(.3);setK('4');}}
    controls={<><Slider label="Probabilidad de razonar correctamente" value={p} min={0} max={1} step={.01} onChange={setP}/><Segmented label="Opciones equiprobables al adivinar" value={k} onChange={setK} options={[{value:'4',label:'4'},{value:'10',label:'10'},{value:'1000',label:'1000'}]}/></>}
    readouts={<><Readout label="Fracción aceptada" value={pct(accepted)}/><Readout label="Razonamiento incorrecto entre aceptadas" value={pct(share)}/></>}>
    <BarChart data={[{label:'Razonamiento correcto',value:good},{label:'Acierto al azar',value:lucky}]} y={{domain:[0,1]}}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>Modelo hipotético: el razonamiento correcto siempre acierta; el incorrecto adivina uniformemente. No mide cadenas reales.</p>
  </Widget>;
}
