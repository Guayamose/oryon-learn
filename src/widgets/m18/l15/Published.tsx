import { useState } from 'react';
import { Widget, Segmented, Readout, BarChart, num } from '@/widgets/kit';

const DATA = {
  work: {label:'GFLOPs', standard:66.6, flash:75.2},
  traffic: {label:'GB HBM', standard:40.3, flash:4.4},
  time: {label:'ms', standard:41.7, flash:7.3},
};

/** Compara una configuración publicada de atención estándar y FlashAttention en A100. */
export default function Published() {
  const [metric,setMetric] = useState<keyof typeof DATA>('traffic');
  const data=DATA[metric];
  return <Widget hint="Cambia la métrica. Son resultados publicados de una configuración A100, no mediciones de tu equipo." onReset={() => setMetric('traffic')}
    controls={<Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'work',label:'FLOPs'},{value:'traffic',label:'HBM'},{value:'time',label:'Tiempo'}]} />}
    readouts={<Readout label="Flash / estándar" value={num(data.flash/data.standard,2)} />}>
    <BarChart data={[{label:'Estándar',value:data.standard},{label:'Flash',value:data.flash}]} y={{label:data.label}} height={240} />
  </Widget>;
}
