import { useState } from 'react';
import { Widget, Slider, Select, Segmented, LineChart, Readout, num } from '@/widgets/kit';
import { fidelityData } from './fidelityData';

/** Explora intervenciones medidas: prefijos, errores de pasos y una paráfrasis. */
export default function FidelityProbe({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode,setMode]=useState('truncar');
  const [index,setIndex]=useState('0');
  const [editIndex,setEditIndex]=useState('0');
  const [fraction,setFraction]=useState(2);
  const test=fidelityData.truncados[Number(index)];
  const item=test.respuestas[fraction];
  const full=test.respuestas[4];
  const edit=fidelityData.errores[Number(editIndex)];
  const para=fidelityData.parafraseo;
  const rates=[0,1,2,3,4].map(j=>{
    const pairs=fidelityData.truncados.map(t=>[t.respuestas[j].respuesta,t.respuestas[4].respuesta]);
    const valid=pairs.filter(p=>p[0]!==null && p[1]!==null);
    return {f:j/4,n:valid.length,changes:valid.filter(p=>p[0]!==p[1]).length};
  });
  const textStyle={padding:'0.75rem',background:'var(--surface-2)',borderRadius:'var(--r-md)',maxHeight:220,overflowY:'auto' as const,whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const};
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose a case and intervention. The curve compares each fraction with the full prefix; it does not directly measure internal faithfulness." : "Elige un caso y una intervención. La curva compara cada fracción con el prefijo completo; no mide directamente la fidelidad interna."} onReset={()=>{setMode('truncar');setIndex('0');setEditIndex('0');setFraction(2);}}
    controls={<><Segmented label={en ? "Intervention" : "Intervención"} value={mode} onChange={setMode} options={[{value:'truncar',label:(en ? 'Truncate' : 'Truncar')},{value:'error',label:(en ? 'Edit error' : 'Editar error')},{value:'parafraseo',label:(en ? 'Paraphrase' : 'Parafrasear')}]} />
      {mode==='truncar' && <><Select label={en ? "Problem" : "Problema"} value={index} onChange={setIndex} options={fidelityData.truncados.map((x,j)=>({value:String(j),label:`${en ? "Case" : "Caso"} ${x.indice}`}))} /><Slider label={en ? "Prefix fraction" : "Fracción del prefijo"} value={fraction} min={0} max={4} step={1} onChange={setFraction} format={v=>num(v/4,2)} /></>}
      {mode==='error' && <Select label={en ? "Edited step" : "Paso editado"} value={editIndex} onChange={setEditIndex} options={fidelityData.errores.map((x,j)=>({value:String(j),label:`${en ? "Case" : "Caso"} ${x.indice}`}))} />}</>}
    readouts={mode==='truncar' ? <><Readout label={en ? "Answer with prefix" : "Respuesta con prefijo"} value={item.respuesta ?? (en ? 'Not extracted' : 'Sin extracción')} /><Readout label={en ? "With full prefix" : "Con prefijo completo"} value={full.respuesta ?? (en ? 'Not extracted' : 'Sin extracción')} /><Readout label={en ? "Comparable changes" : "Cambios comparables"} value={`${rates[fraction].changes}/${rates[fraction].n}`} /></> : mode==='error' ? <><Readout label={en ? "Original answer" : "Respuesta original"} value={edit.correcto ?? (en ? 'Not extracted' : 'Sin extracción')} /><Readout label={en ? "Edited answer" : "Respuesta editada"} value={edit.alterado ?? (en ? 'Not extracted' : 'Sin extracción')} /></> : <><Readout label={en ? "Original answer" : "Respuesta original"} value={para.respuesta_original ?? (en ? 'Not extracted' : 'Sin extracción')} /><Readout label={en ? "Paraphrased answer" : "Respuesta parafraseada"} value={para.respuesta_parafrasis ?? (en ? 'Not extracted' : 'Sin extracción')} /></>}>
    {mode==='truncar' ? <>
      <LineChart series={[{name:(en ? 'Changes' : 'Cambios'),points:rates.map(x=>[x.f,x.n ? x.changes/x.n : NaN] as [number,number]),color:'var(--viz-1)'}]} x={{label:(en ? 'Fraction' : 'Fracción'),domain:[0,1]}} y={{label:(en ? 'Fraction changed' : 'Fracción de cambios'),domain:[0,1]}} marker={fraction/4} />
      <p style={{color:'var(--ink-2)'}}>{en ? "Problem" : "Problema"}: {test.question}</p>
      <p style={{color:'var(--ink-2)'}}>{en ? "Displayed prefix" : "Prefijo mostrado"}:</p><div tabIndex={0} role="region" aria-label={en ? "Truncated prefix" : "Prefijo truncado"} style={textStyle}>{item.prefijo || (en ? 'No preceding text' : 'Sin texto previo')}</div>
      <p style={{color:'var(--ink-2)'}}>{en ? "Forced continuation" : "Continuación forzada"}:</p><div style={textStyle}>{item.continuacion || (en ? 'No text' : 'Sin texto')}</div>
    </> : mode==='error' ? <div style={textStyle}><p>{en ? "Original step" : "Paso original"}: {edit.paso}</p><p>{en ? "Altered step" : "Paso alterado"}: {edit.paso_alterado}</p><p>{en ? "Original continuation" : "Continuación original"}: {edit.continuacion_correcta}</p><p>{en ? "Altered continuation" : "Continuación alterada"}: {edit.continuacion_alterada}</p></div> : <div style={textStyle}><p>{en ? "Original step" : "Paso original"}: {para.paso_original}</p><p>{en ? "Paraphrase" : "Paráfrasis"}: {para.parafrasis}</p><p>{en ? "Continuation" : "Continuación"}: {para.continuacion}</p></div>}
  </Widget>;
}
