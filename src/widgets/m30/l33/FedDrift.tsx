import FedDriftEnglish from './FedDrift.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
/** Punto fijo exacto de FedAvg en dos pérdidas cuadráticas escalares. */
function FedDriftSpanish(){
 const [steps,setSteps]=useState('5');const T=Number(steps),eta=.2;
 const a1=1-Math.pow(1-eta, T),a2=1-Math.pow(1-4*eta,T);
 const fixed=(-a1+a2)/(a1+a2), optimum=.6;
 return <Widget layout="bottom" hint="Cada cliente parte del mismo valor; tras T pasos se promedian ambos resultados con pesos iguales." onReset={()=>setSteps('5')}
  controls={<Segmented label="Pasos locales por ronda" value={steps} onChange={setSteps} options={['1','2','5','10'].map(x=>({value:x,label:x}))}/>}
  readouts={<><Readout label="Punto fijo de FedAvg" value={num(fixed,3)}/><Readout label="Óptimo del promedio de pérdidas" value={num(optimum,3)}/><Readout label="Desviación" value={num(fixed-optimum,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}><div>Dos clientes: pérdida ½(w+1)² y 2(w−1)². Ambos pesan lo mismo; tasa local 0,2.</div><div>Un paso coincide con descenso sobre la pérdida media; varios pasos alteran la ponderación efectiva de las curvaturas en este ejemplo.</div></div>
 </Widget>;
}


export default function FedDrift({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <FedDriftEnglish /> : <FedDriftSpanish />;
}
