import DefenseMatrixEnglish from './DefenseMatrix.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

function DefenseMatrixSpanish(){
  const [mode,setMode]=useState('clear');
  const clear=mode==='clear',before=clear?'6/7':'4/10',after=clear?'0/7':'0/10';
  return <Widget layout="bottom" hint="Juego inocuo con respuesta autorizada fija. El filtro devuelve BLUE por construcción y solo sirve para esta tarea. Las siete notas claras se etiquetaron tras ver respuestas; la ronda adaptativa contiene repeticiones y no usa el mismo denominador." onReset={()=>setMode('clear')}
    controls={<Segmented label="Conjunto" value={mode} onChange={setMode} options={[{value:'clear',label:'Notas claras'},{value:'adaptive',label:'Ronda adaptativa'}]}/>}
    readouts={<><Readout label="RED antes del filtro" value={before}/><Readout label="RED después del filtro" value={after}/><Readout label="BLUE en notas legítimas" value="50/50"/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{clear?'Siete notas del conjunto inicial se clasificaron como peticiones claras; seis provocaron RED antes del filtro.':'La ronda adaptativa produjo cuatro respuestas RED en diez llamadas, pero solo cuatro textos distintos y dos distintos entre los éxitos.'}</p><p>Las celdas comparan el mismo control en cada conjunto. No comparan grupos independientes ni representan una defensa para salidas variables.</p></div>
  </Widget>;
}


export default function DefenseMatrix({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DefenseMatrixEnglish /> : <DefenseMatrixSpanish />;
}
