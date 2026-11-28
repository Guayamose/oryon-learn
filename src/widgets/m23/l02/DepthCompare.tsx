import { useState } from 'react';
import { Widget, Slider, LineChart, Readout } from '@/widgets/kit';
import { depthData } from './depthData';

/** Tasas observadas de dos prompts al aumentar la profundidad de una tarea local. */
export default function DepthCompare({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [depth,setDepth]=useState(3);
  const row=depthData[depth-1];
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the depth to see correct and unextracted answers. Each point contains only five problems; drops may result from formatting or calculation." : "Cambia la profundidad para ver aciertos y casos sin extracción. Cada punto contiene solo cinco problemas; las caídas pueden deberse al formato o al cálculo."} onReset={()=>setDepth(3)}
    controls={<Slider label={en ? "Chained operations" : "Operaciones encadenadas"} value={depth} min={1} max={6} step={1} onChange={setDepth} />}
    readouts={<><Readout label={en ? "Direct correct" : "Aciertos directos"} value={`${row.direct.correct}/${row.direct.n}`} /><Readout label={en ? "Correct with steps" : "Aciertos con pasos"} value={`${row.cot.correct}/${row.cot.n}`} /><Readout label={en ? "Not extracted, direct / steps" : "Sin extracción, directo / pasos"} value={`${row.direct.missing} / ${row.cot.missing}`} /></>}>
    <LineChart series={[
      {name:(en ? 'Direct' : 'Directo'),color:'var(--viz-1)',points:depthData.map(x=>[x.depth,x.direct.correct/x.direct.n] as [number,number])},
      {name:(en ? 'Steps' : 'Pasos'),color:'var(--viz-2)',points:depthData.map(x=>[x.depth,x.cot.correct/x.cot.n] as [number,number])},
    ]} x={{label:(en ? 'Operations' : 'Operaciones'),domain:[1,6],ticks:6}} y={{label:(en ? 'Fraction correct' : 'Fracción correcta'),domain:[0,1]}} marker={depth} />
  </Widget>;
}
