import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, num } from '@/widgets/kit';
import trace from './attention-trace.json';

/** Trayectoria realmente registrada durante una ablación corta, no simulada. */
export default function AttentionTrace({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [layer,setLayer]=useState(0);
  const [metric,setMetric]=useState<'maxima'|'entropias'>('maxima');
  const series=(rows:typeof trace.sin): [number,number][] => rows.map((row,i)=>[i+1,row[metric][layer]]);
  const without=series(trace.sin), withNorm=series(trace.con);
  return <Widget locale={locale} hint={tr("Cambia bloque y métrica. Cada punto usa el lote de entrenamiento de ese paso; son solo doce pasos de una semilla.", "Change block and metric. Each point uses that step's training batch; these are only twelve steps from one seed.")} onReset={() => {setLayer(0);setMetric('maxima');}}
    controls={<><Slider label={tr("Bloque", "Block")} value={layer} min={0} max={1} step={1} onChange={setLayer} /><Segmented label={tr("Métrica", "Metric")} value={metric} onChange={setMetric} options={[{value:'maxima',label:tr("Logit máximo", "Maximum logit")},{value:'entropias',label:tr("Entropía", "Entropy")}]} /></>}
    readouts={<><Readout label={tr("Sin QK-norm, último paso", "Without QK-norm, last step")} value={num(without[without.length-1][1],3)} /><Readout label={tr("Con QK-norm, último paso", "With QK-norm, last step")} value={num(withNorm[withNorm.length-1][1],3)} /></>}>
    <LineChart series={[{name:tr("Sin QK-norm", "Without QK-norm"),points:without,color:'var(--viz-1)'},{name:tr("Con QK-norm", "With QK-norm"),points:withNorm,color:'var(--viz-2)'}]} x={{label:tr("Paso", "Step"),domain:[1,12]}} y={{label:metric==='maxima'?tr("Máximo absoluto de logit", "Absolute maximum logit"):tr("Entropía media", "Mean entropy")}} height={260} />
  </Widget>;
}
