import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import trace from './attention-trace.json';

/** Trayectoria realmente registrada durante una ablación corta, no simulada. */
export default function AttentionTrace() {
  const [layer,setLayer]=useState(0);
  const [metric,setMetric]=useState<'maxima'|'entropias'>('maxima');
  const series=(rows:typeof trace.sin): [number,number][] => rows.map((row,i)=>[i+1,row[metric][layer]]);
  const without=series(trace.sin), withNorm=series(trace.con);
  return <Widget hint="Cambia bloque y métrica. Cada punto usa el lote de entrenamiento de ese paso; son solo doce pasos de una semilla." onReset={() => {setLayer(0);setMetric('maxima');}}
    controls={<><Slider label="Bloque" value={layer} min={0} max={1} step={1} onChange={setLayer} /><Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'maxima',label:'Logit máximo'},{value:'entropias',label:'Entropía'}]} /></>}
    readouts={<><Readout label="Sin QK-norm, último paso" value={num(without[without.length-1][1],3)} /><Readout label="Con QK-norm, último paso" value={num(withNorm[withNorm.length-1][1],3)} /></>}>
    <LineChart series={[{name:'Sin QK-norm',points:without,color:'var(--viz-1)'},{name:'Con QK-norm',points:withNorm,color:'var(--viz-2)'}]} x={{label:'Paso',domain:[1,12]}} y={{label:metric==='maxima'?'Máximo absoluto de logit':'Entropía media'}} height={260} />
  </Widget>;
}
