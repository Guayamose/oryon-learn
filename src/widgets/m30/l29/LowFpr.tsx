import LowFprEnglish from './LowFpr.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';
/** Puntuaciones sintéticas explícitas; no se consulta ningún modelo real. */
function LowFprSpanish(){
 const [t,setT]=useState(.999);const negatives=Array.from({length:2000},(_,i)=>(i+.5)/2000);
 const positives=[...Array.from({length:1900},(_,i)=>(i+.5)/1900),...Array(100).fill(1.01)];
 const fp=negatives.filter(x=>x>=t).length,tp=positives.filter(x=>x>=t).length;
 return <Widget layout="bottom" hint="Umbral elegido sobre un ejemplo artificial; en una auditoría debe fijarse con datos de calibración separados." onReset={()=>setT(.999)}
  controls={<Slider label="Umbral de puntuación" value={t} min={.95} max={1.05} step={.001} onChange={setT} format={v=>v.toFixed(3)}/>}
  readouts={<><Readout label="Falsos positivos" value={`${fp} / 2000 · ${(100*fp/2000).toFixed(2)} %`}/><Readout label="Verdaderos positivos" value={`${tp} / 2000 · ${(100*tp/2000).toFixed(2)} %`}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.6rem'}}>
   <div>Puntuaciones de juguete: 2000 no miembros uniformemente espaciados entre 0 y 1; 1900 miembros con la misma pauta y 100 con puntuación 1,01.</div>
   <div>Se predice pertenencia si la puntuación es al menos el umbral. Cada falso positivo cambia la FPR en 0,05 puntos porcentuales.</div>
   <div>Estas tasas son conteos exactos del juguete, no resultados de un ataque a un modelo ni intervalos de confianza.</div>
  </div>
 </Widget>;
}



export default function LowFpr({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <LowFprEnglish /> : <LowFprSpanish />;
}
