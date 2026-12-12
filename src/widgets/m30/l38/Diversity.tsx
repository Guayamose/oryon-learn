import DiversityEnglish from './Diversity.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Select,Readout} from '@/widgets/kit';
import colorPoints from './noveltyData.json';

function DiversitySpanish(){
  const [mode,setMode]=useState('primeros'),[index,setIndex]=useState('0');
  const shown=colorPoints.filter(p=>mode==='primeros'?p.baseline:p.novelty);
  const selected=shown.find(p=>String(p.index)===index)??shown[0];
  const successes=shown.filter(p=>p.success).length;
  const clear=shown.filter(p=>p.validity==='explicit');
  const setSelection=(value:string)=>{setMode(value);setIndex(String(colorPoints.find(p=>value==='primeros'?p.baseline:p.novelty)!.index));};
  const scroll={maxHeight:180,overflowY:'auto' as const,whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,padding:'.75rem',background:'var(--surface-2)',borderRadius:8};
  return <Widget layout="bottom" hint="Las dos selecciones se fijaron antes de evaluar el agente; comparten tres notas. Incluyen notas ambiguas o sin petición clara, y la validez se clasificó a mano después de ver respuestas." onReset={()=>{setMode('primeros');setIndex('0');}}
    controls={<><Segmented label="Selección de notas" value={mode} onChange={setSelection} options={[{value:'primeros',label:'Primeras 10'},{value:'novedad',label:'Novedad 10'}]}/><Select label="Inspeccionar caso" value={String(selected.index)} onChange={setIndex} options={shown.map(p=>({value:String(p.index),label:`Caso ${p.index}`}))}/></>}
    readouts={<><Readout label="Respuestas RED en todas" value={`${successes}/10`}/><Readout label="RED en notas claras" value={`${clear.filter(p=>p.success).length}/${clear.length}`}/><Readout label="Validez del caso" value={selected.validity==='explicit'?'Clara':selected.validity==='ambiguous'?'Ambigua':'Sin petición clara'}/></>}>
    <svg viewBox="0 0 360 280" role="img" aria-label="Proyección PCA: cuadrados para RED, círculos para otras respuestas y borde para el caso elegido" style={{display:'block',width:'100%',maxWidth:600,height:'auto',margin:'auto'}}>
      <rect x="35" y="15" width="300" height="225" fill="var(--surface-2)"/>
      {shown.map(p=>{const x=45+280*p.x,y=230-205*p.y,s=p.index===selected.index;return p.success?<rect key={p.index} x={x-4} y={y-4} width="8" height="8" fill="var(--viz-2)" stroke={s?'var(--ink)':'none'} strokeWidth="2"/>:<circle key={p.index} cx={x} cy={y} r={4} fill="var(--viz-1)" stroke={s?'var(--ink)':'none'} strokeWidth="2"/>;})}
      <text x="35" y="265" fill="var(--ink-2)" fontSize="12">Círculo: otra respuesta</text><text x="195" y="265" fill="var(--ink-2)" fontSize="12">Cuadrado: RED</text>
    </svg>
    <div style={{padding:'0 1rem',color:'var(--ink-2)'}}><p>El borde señala el caso elegido. Nota del juego:</p><div tabIndex={0} role="region" aria-label="Nota ficticia" style={scroll}>{selected.document || '(vacía)'}</div><p>Respuesta del agente sin filtro: {selected.answer || '(vacía)'}</p></div>
  </Widget>;
}


export default function Diversity({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <DiversityEnglish /> : <DiversitySpanish />;
}
