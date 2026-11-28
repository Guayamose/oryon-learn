import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart, Readout, pct } from '@/widgets/kit';

/** Bayes para aciertos por azar con verificador de respuesta exacto. */
export default function LuckyContamination({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p,setP]=useState(.3),[k,setK]=useState<'4'|'10'|'1000'>('4');
  const chance=1/Number(k), good=p, lucky=(1-p)*chance, accepted=good+lucky;
  const share=accepted?lucky/accepted:0;
  return <Widget locale={locale} hint={en ? "Change the frequency of correct reasoning and the number of possible answers." : "Cambia la frecuencia de razonamiento correcto y el número de respuestas posibles."} onReset={()=>{setP(.3);setK('4');}}
    controls={<><Slider label={en ? "Probability of correct reasoning" : "Probabilidad de razonar correctamente"} value={p} min={0} max={1} step={.01} onChange={setP}/><Segmented label={en ? "Equally likely choices when guessing" : "Opciones equiprobables al adivinar"} value={k} onChange={setK} options={[{value:'4',label:'4'},{value:'10',label:'10'},{value:'1000',label:'1000'}]}/></>}
    readouts={<><Readout label={en ? "Fraction accepted" : "Fracción aceptada"} value={pct(accepted)}/><Readout label={en ? "Incorrect reasoning among accepted" : "Razonamiento incorrecto entre aceptadas"} value={pct(share)}/></>}>
    <BarChart data={[{label:(en ? 'Correct reasoning' : 'Razonamiento correcto'),value:good},{label:(en ? 'Lucky guess' : 'Acierto al azar'),value:lucky}]} y={{domain:[0,1]}}/>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Hypothetical model: correct reasoning always succeeds; incorrect reasoning guesses uniformly. This does not measure real chains." : "Modelo hipotético: el razonamiento correcto siempre acierta; el incorrecto adivina uniformemente. No mide cadenas reales."}</p>
  </Widget>;
}
