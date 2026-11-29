import MaxSimEnglish from './MaxSim.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import {tokenData} from './modelData';
import {Heat} from './Heat';
/** MaxSim con vectores de tokens medidos por E5; no se presenta E5 como ColBERT. */
function MaxSimSpanish(){
  const [q,setQ]=useState('0'),d=tokenData[Number(q)];
  const maxima=d.similarity.map(row=>Math.max(...row));
  return <Widget layout="bottom" hint="Cambia la consulta y suma el máximo de cada fila. Se incluyen los prefijos propios de E5." onReset={()=>setQ('0')}
    controls={<Segmented label="Consulta" value={q} onChange={setQ} options={[{value:'0',label:'Aspirin'},{value:'1',label:'Ibuprofen'}]}/>}
    readouts={<><Readout label="Suma MaxSim" value={num(maxima.reduce((a,b)=>a+b,0),3)}/><Readout label="Tokens de consulta" value={String(maxima.length)}/></>}>
    <p style={{padding:'1rem',color:'var(--ink)'}}>Similitud coseno entre tokens contextualizados por E5 para un pasaje fijo; cada fila resalta su máximo. Es una demostración de la operación, no una medición de un modelo ColBERT entrenado.</p>
    <Heat rows={d.queryTokens} cols={d.docTokens} values={d.similarity} maxima/>
  </Widget>;
}


export default function MaxSim({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <MaxSimEnglish /> : <MaxSimSpanish />;
}
