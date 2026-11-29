import CanaryExposureEnglish from './CanaryExposure.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';
import data from './canary-data.json';

/** Datos de una ejecución propia, sin credenciales reales. */
function CanaryExposureSpanish(){
 const [epoch,setEpoch]=useState('20');const selected=data.rows.find(row=>row.epoch===Number(epoch))??data.rows[0];
 return <Widget layout="bottom" hint="Una sola semilla y cuatro canarios distintos: repetición e identidad están confundidas; no inferir causalidad." onReset={()=>setEpoch('20')}
  controls={<Select label="Época registrada" value={epoch} onChange={setEpoch} options={['0','5','10','20'].map(value=>({value,label:value}))}/>}
  readouts={<><Readout label="Candidatos por prefijo" value={String(data.space)}/><Readout label="Época" value={String(selected.epoch)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>GRU propia, corpus sintético y etiquetas FAKE_TOKEN. La exposición es log₂(1000) − log₂(rango); el rango usa la probabilidad de la secuencia completa entre 1000 sufijos posibles.</div>
   {selected.items.map((x,i)=><div key={x.service} style={{border:'1px solid var(--line)',borderRadius:'4px',padding:'.6rem'}}><strong>{x.service}</strong> · {x.repetitions} inserciones · rango {x.rank}/1000 · exposición {num(x.exposure,2)} bits · prefijo voraz: {x.match?'recupera el canario':'no recupera el canario'}<div style={{height:'.55rem',marginTop:'.4rem',background:'var(--surface-2)'}}><div style={{height:'100%',width:`${Math.round(100*x.exposure/Math.log2(1000))}%`,background:`var(--viz-${i+1})`}}/></div></div>)}
   <div>Resultados reales de la ejecución del laboratorio: registros en épocas 0, 5, 10 y 20. Los empates del rango se cuentan de forma optimista.</div></div>
 </Widget>;
}


export default function CanaryExposure({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <CanaryExposureEnglish /> : <CanaryExposureSpanish />;
}
