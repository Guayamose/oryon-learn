import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
import data from './probe-data.json';

/** Resultados de sondas ajustadas: asignaciones aleatorias fijas por tipo. */
export default function ProbeCapacity({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [i,setI]=useState(0);const row=data.curves[i];
 return <Widget locale={locale} layout="bottom" hint={en ? "Occurrences of the same types appear in both splits, so the control measures memorization. Change the capacity and compare the difference." : "Las ocurrencias de los mismos tipos aparecen en ambas particiones: el control mide su memorización. Cambia la capacidad y compara la diferencia."}
  onReset={()=>setI(0)} controls={<Slider label={en ? "Capacity (0=linear, 1–3=MLP)" : "Capacidad (0=lineal; 1–3=MLP)"} value={i} min={0} max={3} step={1} onChange={setI}/>}
  readouts={<><Readout label={en ? "Probe" : "Sonda"} value={row.width?`MLP ${row.width}`:(en ? "Linear" : 'Lineal')}/><Readout label={en ? "Task accuracy" : "Exactitud tarea"} value={num(row.task,3)}/><Readout label={en ? "Control accuracy" : "Exactitud control"} value={num(row.control,3)}/><Readout label={en ? "Selectivity" : "Selectividad"} value={num(row.selectivity,3)}/></>}>
 <LineChart height={260} x={{label:(en ? "Capacity: linear, 16, 64, 256" : 'Capacidad: lineal, 16, 64, 256'),domain:[0,3]}} y={{label:(en ? "Accuracy" : 'Exactitud'),domain:[0,1]}} series={[
  {name:(en ? "Task" : 'Tarea'),color:'var(--viz-1)',points:data.curves.map((v,j)=>[j,v.task] as [number,number])},
  {name:'Control',color:'var(--viz-2)',points:data.curves.map((v,j)=>[j,v.control] as [number,number])}]}/>
 </Widget>;
}
