import {useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
import data from './probe-data.json';

/** Resultados de sondas ajustadas: asignaciones aleatorias fijas por tipo. */
export default function ProbeCapacity(){
 const [i,setI]=useState(0);const row=data.curves[i];
 return <Widget layout="bottom" hint="Las ocurrencias de los mismos tipos aparecen en ambas particiones: el control mide su memorización. Cambia la capacidad y compara la diferencia."
  onReset={()=>setI(0)} controls={<Slider label="Capacidad (0=lineal; 1–3=MLP)" value={i} min={0} max={3} step={1} onChange={setI}/>}
  readouts={<><Readout label="Sonda" value={row.width?`MLP ${row.width}`:'Lineal'}/><Readout label="Exactitud tarea" value={num(row.task,3)}/><Readout label="Exactitud control" value={num(row.control,3)}/><Readout label="Selectividad" value={num(row.selectivity,3)}/></>}>
 <LineChart height={260} x={{label:'Capacidad: lineal, 16, 64, 256',domain:[0,3]}} y={{label:'Exactitud',domain:[0,1]}} series={[
  {name:'Tarea',color:'var(--viz-1)',points:data.curves.map((v,j)=>[j,v.task] as [number,number])},
  {name:'Control',color:'var(--viz-2)',points:data.curves.map((v,j)=>[j,v.control] as [number,number])}]}/>
 </Widget>;
}
