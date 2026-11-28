import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart } from '@/widgets/kit';

// Medidas al final de 12 pasos, lr=0.01, checkpoint pequeño real y corpus de l11.
const runs = [
  {seed:11,max:[[6.422,5.981],[3.718,3.439]],entropy:[[2.303,2.364],[1.974,2.394]]},
  {seed:22,max:[[8.416,2.804],[3.635,3.423]],entropy:[[1.947,2.364],[1.754,2.447]]},
  {seed:33,max:[[9.660,5.081],[3.670,3.346]],entropy:[[1.810,2.469],[2.110,2.332]]},
];

/** Visualiza el resultado final de tres ejecuciones cortas, no una predicción. */
export default function AblationResults({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [choice,setChoice] = useState(1);
  const [metric,setMetric] = useState<'max'|'entropy'>('max');
  const run=runs[choice-1], rows=run[metric];
  return <Widget locale={locale} hint={tr("Cambia semilla y métrica. Una ventana y doce pasos no establecen una ventaja general de entrenamiento.", "Change seed and metric. One window and twelve steps do not establish a general training advantage.")} onReset={() => {setChoice(1);setMetric('max');}}
    controls={<><Slider label={tr("Ejecución: 1, 2 o 3", "Run: 1, 2 or 3")} value={choice} min={1} max={3} step={1} onChange={setChoice} /><Segmented label={tr("Métrica", "Metric")} value={metric} onChange={setMetric} options={[{value:'max',label:tr("Logit máximo", "Maximum logit")},{value:'entropy',label:tr("Entropía", "Entropy")}]} /></>}>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{tr("Semilla ", "Seed ")}{run.seed}{tr(". S: sin QK-norm; C: con QK-norm. Los números indican bloque 0 o 1.", ". S: without QK-norm; C: with QK-norm. Numbers indicate block 0 or 1.")}</p>
    <BarChart data={[{label:'S 0',value:rows[0][0]},{label:'C 0',value:rows[1][0]},{label:'S 1',value:rows[0][1]},{label:'C 1',value:rows[1][1]}]} y={{label:metric==='max' ? tr("Máximo absoluto", "Absolute maximum") : tr("Entropía media", "Mean entropy")}} height={250} />
  </Widget>;
}
