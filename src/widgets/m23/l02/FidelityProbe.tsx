import { useState } from 'react';
import { Widget, Slider, Select, Segmented, LineChart, Readout, num } from '@/widgets/kit';
import { fidelityData } from './fidelityData';

/** Explora intervenciones medidas: prefijos, errores de pasos y una paráfrasis. */
export default function FidelityProbe() {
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
  return <Widget layout="bottom" hint="Elige un caso y una intervención. La curva compara cada fracción con el prefijo completo; no mide directamente la fidelidad interna." onReset={()=>{setMode('truncar');setIndex('0');setEditIndex('0');setFraction(2);}}
    controls={<><Segmented label="Intervención" value={mode} onChange={setMode} options={[{value:'truncar',label:'Truncar'},{value:'error',label:'Editar error'},{value:'parafraseo',label:'Parafrasear'}]} />
      {mode==='truncar' && <><Select label="Problema" value={index} onChange={setIndex} options={fidelityData.truncados.map((x,j)=>({value:String(j),label:`Caso ${x.indice}`}))} /><Slider label="Fracción del prefijo" value={fraction} min={0} max={4} step={1} onChange={setFraction} format={v=>num(v/4,2)} /></>}
      {mode==='error' && <Select label="Paso editado" value={editIndex} onChange={setEditIndex} options={fidelityData.errores.map((x,j)=>({value:String(j),label:`Caso ${x.indice}`}))} />}</>}
    readouts={mode==='truncar' ? <><Readout label="Respuesta con prefijo" value={item.respuesta ?? 'Sin extracción'} /><Readout label="Con prefijo completo" value={full.respuesta ?? 'Sin extracción'} /><Readout label="Cambios comparables" value={`${rates[fraction].changes}/${rates[fraction].n}`} /></> : mode==='error' ? <><Readout label="Respuesta original" value={edit.correcto ?? 'Sin extracción'} /><Readout label="Respuesta editada" value={edit.alterado ?? 'Sin extracción'} /></> : <><Readout label="Respuesta original" value={para.respuesta_original ?? 'Sin extracción'} /><Readout label="Respuesta parafraseada" value={para.respuesta_parafrasis ?? 'Sin extracción'} /></>}>
    {mode==='truncar' ? <>
      <LineChart series={[{name:'Cambios',points:rates.map(x=>[x.f,x.n ? x.changes/x.n : NaN] as [number,number]),color:'var(--viz-1)'}]} x={{label:'Fracción',domain:[0,1]}} y={{label:'Fracción de cambios',domain:[0,1]}} marker={fraction/4} />
      <p style={{color:'var(--ink-2)'}}>Problema: {test.question}</p>
      <p style={{color:'var(--ink-2)'}}>Prefijo mostrado:</p><div tabIndex={0} role="region" aria-label="Prefijo truncado" style={textStyle}>{item.prefijo || 'Sin texto previo'}</div>
      <p style={{color:'var(--ink-2)'}}>Continuación forzada:</p><div style={textStyle}>{item.continuacion || 'Sin texto'}</div>
    </> : mode==='error' ? <div style={textStyle}><p>Paso original: {edit.paso}</p><p>Paso alterado: {edit.paso_alterado}</p><p>Continuación original: {edit.continuacion_correcta}</p><p>Continuación alterada: {edit.continuacion_alterada}</p></div> : <div style={textStyle}><p>Paso original: {para.paso_original}</p><p>Paráfrasis: {para.parafrasis}</p><p>Continuación: {para.continuacion}</p></div>}
  </Widget>;
}
