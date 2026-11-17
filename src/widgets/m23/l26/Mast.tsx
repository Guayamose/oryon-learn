import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';
import {failureData} from './failureData';
import {componentData} from './componentData';

const choices=[{value:'ALL',label:'Todas'},{value:'SYSTEM',label:'Diseño'},{value:'INTERACTION',label:'Coordinación'},{value:'VERIFICATION',label:'Verificación'},{value:'UNKNOWN',label:'Sin evidencia suficiente'}];
export default function Mast(){
 const [source,setSource]=useState('components'),[category,setCategory]=useState('ALL'),[id,setId]=useState<string>(componentData[0].id),[choice,setChoice]=useState('sin');
 const records=source==='components'?componentData:failureData;
 const filtered=records.filter(r=>category==='ALL'||r.assistant===category);
 const selected=filtered.find(r=>r.id===id)??filtered[0];
 return <Widget layout="bottom" hint="Los componentes pueden pertenecer a la misma pregunta; los cortes y citas incompletas no siempre implican error semántico. Etiquetas de IA, no humanas." onReset={()=>{setSource('components');setCategory('ALL');setId(componentData[0].id);setChoice('sin');}}
 controls={<><Select label="Muestra" value={source} onChange={v=>{setSource(v);setCategory('ALL');setId('')}} options={[{value:'components',label:'Eventos de componentes'},{value:'exact',label:'Discrepancias literales'}]}/><Select label="Categoría del primer pase" value={category} onChange={v=>{setCategory(v);setId('')}} options={choices}/>{selected&&<Select label="Traza" value={selected.id} onChange={setId} options={filtered.map(r=>({value:r.id,label:r.id}))}/>}<Select label="Tu hipótesis" value={choice} onChange={setChoice} options={[{value:'sin',label:'Elegir'},...choices.slice(1)]}/></>}
 readouts={<><Readout label="Pase del asistente" value={selected?.assistant??'sin casos'}/><Readout label="Juez automático" value={selected?.judge??'salida inválida'}/><Readout label="Tu elección" value={choice}/></>}>
 {selected&&<div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>Pregunta:</strong> {selected.question}</p><p><strong>Referencia:</strong> {selected.reference}</p><p><strong>Respuesta:</strong> {selected.answer}</p><p><strong>Motivo del primer pase:</strong> {selected.evidence}</p><p>La coincidencia exacta puede rechazar una respuesta correcta con explicación. UNKNOWN también incluye casos en que la traza no permite atribuir una causa; no los cuentes como fallos semánticos demostrados.</p></div>}
 </Widget>;
}
