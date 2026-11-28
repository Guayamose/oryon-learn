import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Readout, BarChart, num } from '@/widgets/kit';

const DATA = {
  work: {label:'GFLOPs', standard:66.6, flash:75.2},
  traffic: {label:'GB HBM', standard:40.3, flash:4.4},
  time: {label:'ms', standard:41.7, flash:7.3},
};

/** Compara una configuración publicada de atención estándar y FlashAttention en A100. */
export default function Published({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [metric,setMetric] = useState<keyof typeof DATA>('traffic');
  const data=DATA[metric];
  return <Widget locale={locale} hint={tr("Cambia la métrica. Son resultados publicados de una configuración A100, no mediciones de tu equipo.", "Change the metric. These are published results for an A100 configuration, not measurements from your computer.")} onReset={() => setMetric('traffic')}
    controls={<Segmented label={tr("Métrica", "Metric")} value={metric} onChange={setMetric} options={[{value:'work',label:'FLOPs'},{value:'traffic',label:'HBM'},{value:'time',label:tr("Tiempo", "Time")}]} />}
    readouts={<Readout label={tr("Flash / estándar", "Flash / standard")} value={num(data.flash/data.standard,2)} />}>
    <BarChart data={[{label:tr("Estándar", "Standard"),value:data.standard},{label:'Flash',value:data.flash}]} y={{label:data.label}} height={240} />
  </Widget>;
}
