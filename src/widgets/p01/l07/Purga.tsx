import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
export default function Purga(){
 const [start,setStart]=useState(5),[embargo,setEmbargo]=useState(2),events=Array.from({length:14},(_,i)=>i);
 const test=events.filter(i=>i>=start&&i<start+3),lastEnd=start+5;
 const category=(i:number)=>test.includes(i)?'prueba':i<=lastEnd&&i+3>=start?'purga':i>lastEnd&&i<=lastEnd+embargo?'embargo':'entrenamiento';
 const pick=(name:string)=>events.filter(i=>category(i)===name).join(', ')||'ninguno';
 const colors:Record<string,string>={prueba:'var(--viz-1)',purga:'var(--viz-2)',embargo:'var(--viz-3)',entrenamiento:'var(--ink-2)'};
 return <Widget layout="bottom" hint="Los extremos cuentan como solapamiento; el embargo comienza después del último fin de etiqueta de prueba." onReset={()=>{setStart(5);setEmbargo(2)}} controls={<><Slider label="Primer índice de prueba" min={3} max={8} step={1} value={start} onChange={setStart}/><Slider label="Embargo tras último fin" min={0} max={3} step={1} value={embargo} onChange={setEmbargo}/></>} readouts={<><Readout label="Prueba" value={pick('prueba')}/><Readout label="Purga" value={pick('purga')}/><Readout label="Embargo" value={pick('embargo')}/><Readout label="Entrenamiento" value={pick('entrenamiento')}/></>}>
 <p>Cada evento i cubre el intervalo cerrado [i, i+3]. La prueba contiene tres índices consecutivos y sus intervalos unidos van de {num(start,0)} a {num(lastEnd,0)}. Una etiqueta de entrenamiento que toca ese intervalo se purga.</p>
 <p><span style={{color:'var(--viz-1)'}}>■ prueba</span> · <span style={{color:'var(--viz-2)'}}>■ purga</span> · <span style={{color:'var(--viz-3)'}}>■ embargo</span> · <span style={{color:'var(--ink-2)'}}>■ entrenamiento</span></p>
 <svg viewBox="0 0 520 240" style={{width:'100%',maxWidth:650}} role="img" aria-label="Intervalos de etiquetas en orden de índice">{events.map((i)=><line key={i} x1={35+i*25} x2={35+(i+3)*25} y1={20+i*15} y2={20+i*15} stroke={colors[category(i)]} strokeWidth="6" strokeLinecap="round"/>)}</svg>
 <p>Las líneas están ordenadas de arriba abajo por índice 0 a 13. El embargo retira inicios posteriores próximos; no garantiza por sí solo que todas las features sean causales.</p>
 </Widget>
}
