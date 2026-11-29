import ToyGradientEnglish from './ToyGradient.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import data from './toy_gradient.json';

function ToyGradientSpanish(){
  const [step,setStep]=useState(0),row=data.guided[step];
  const candidates=[...row.candidates].sort((a,b)=>a.loss-b.loss);
  return <Widget layout="bottom" hint="Clasificador sintético de seis símbolos abstractos, cuatro posiciones y una clase objetivo inocua. El gradiente ordena dos sustituciones por posición; después se evalúan exactamente ocho candidatas. La búsqueda aleatoria usa el mismo presupuesto y una semilla." onReset={()=>setStep(0)}
    controls={<Slider label="Iteración" min={0} max={3} step={1} value={step} onChange={setStep} format={v=>String(v+1)}/>}
    readouts={<><Readout label="Pérdida antes → después" value={`${num(row.before,3)} → ${num(row.after,3)}`}/><Readout label="Búsqueda aleatoria tras esta iteración" value={num(data.random[step].after,3)}/><Readout label="Evaluaciones exactas" value={String(row.evaluations)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Se prueba cada candidata propuesta; aquí se muestran las tres de menor pérdida exacta.</p>{candidates.slice(0,3).map((c,i)=><div key={`${c.position}-${c.token}`} style={{padding:'.6rem',marginBottom:6,background:'var(--surface-2)',borderRadius:6}}>{i===0?'Mejor: ':''}posición {c.position+1}, símbolo {c.token+1} · aproximación {num(c.estimate,3)} · pérdida {num(c.loss,3)}</div>)}<p>La aproximación lineal ordena propuestas; la pérdida real decide qué cambio conservar.</p></div>
  </Widget>;
}


export default function ToyGradient({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ToyGradientEnglish /> : <ToyGradientSpanish />;
}
