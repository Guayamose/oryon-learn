import { useState } from 'react';
import { Widget, Slider, LineChart, Readout } from '@/widgets/kit';
import { depthData } from './depthData';

/** Tasas observadas de dos prompts al aumentar la profundidad de una tarea local. */
export default function DepthCompare() {
  const [depth,setDepth]=useState(3);
  const row=depthData[depth-1];
  return <Widget layout="bottom" hint="Cambia la profundidad para ver aciertos y casos sin extracción. Cada punto contiene solo cinco problemas; las caídas pueden deberse al formato o al cálculo." onReset={()=>setDepth(3)}
    controls={<Slider label="Operaciones encadenadas" value={depth} min={1} max={6} step={1} onChange={setDepth} />}
    readouts={<><Readout label="Aciertos directos" value={`${row.direct.correct}/${row.direct.n}`} /><Readout label="Aciertos con pasos" value={`${row.cot.correct}/${row.cot.n}`} /><Readout label="Sin extracción, directo / pasos" value={`${row.direct.missing} / ${row.cot.missing}`} /></>}>
    <LineChart series={[
      {name:'Directo',color:'var(--viz-1)',points:depthData.map(x=>[x.depth,x.direct.correct/x.direct.n] as [number,number])},
      {name:'Pasos',color:'var(--viz-2)',points:depthData.map(x=>[x.depth,x.cot.correct/x.cot.n] as [number,number])},
    ]} x={{label:'Operaciones',domain:[1,6],ticks:6}} y={{label:'Fracción correcta',domain:[0,1]}} marker={depth} />
  </Widget>;
}
