import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart } from '@/widgets/kit';

// Medidas al final de 12 pasos, lr=0.01, checkpoint pequeño real y corpus de l11.
const runs = [
  {seed:11,max:[[6.422,5.981],[3.718,3.439]],entropy:[[2.303,2.364],[1.974,2.394]]},
  {seed:22,max:[[8.416,2.804],[3.635,3.423]],entropy:[[1.947,2.364],[1.754,2.447]]},
  {seed:33,max:[[9.660,5.081],[3.670,3.346]],entropy:[[1.810,2.469],[2.110,2.332]]},
];

/** Visualiza el resultado final de tres ejecuciones cortas, no una predicción. */
export default function AblationResults() {
  const [choice,setChoice] = useState(1);
  const [metric,setMetric] = useState<'max'|'entropy'>('max');
  const run=runs[choice-1], rows=run[metric];
  return <Widget hint="Cambia semilla y métrica. Una ventana y doce pasos no establecen una ventaja general de entrenamiento." onReset={() => {setChoice(1);setMetric('max');}}
    controls={<><Slider label="Ejecución: 1, 2 o 3" value={choice} min={1} max={3} step={1} onChange={setChoice} /><Segmented label="Métrica" value={metric} onChange={setMetric} options={[{value:'max',label:'Logit máximo'},{value:'entropy',label:'Entropía'}]} /></>}>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Semilla {run.seed}. S: sin QK-norm; C: con QK-norm. Los números indican bloque 0 o 1.</p>
    <BarChart data={[{label:'S 0',value:rows[0][0]},{label:'C 0',value:rows[1][0]},{label:'S 1',value:rows[0][1]},{label:'C 1',value:rows[1][1]}]} y={{label:metric==='max' ? 'Máximo absoluto' : 'Entropía media'}} height={250} />
  </Widget>;
}
