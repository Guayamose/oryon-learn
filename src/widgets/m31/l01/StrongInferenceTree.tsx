import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';

const HYPOTHESES = [
  'Variabilidad del segundo momento',
  'Gradientes grandes en capas finales',
  'Interacción con la normalización',
  'Magnitud de actualización efectiva',
];
const EXPERIMENTS = {
  variance: { label: 'Segundo momento', description: 'Estabilizar el estimador manteniendo comparable la magnitud de actualización.', predicts: [true, false, false, false] },
  normalization: { label: 'Normalización', description: 'Cambiar la posición de la normalización y medir gradientes por capa.', predicts: [false, true, true, false] },
  scale: { label: 'Tasa menor', description: 'Reducir la tasa inicial sin aislar el mecanismo.', predicts: [true, true, true, true] },
} as const;
type Experiment = keyof typeof EXPERIMENTS;

/** Árbol hipotético de predicciones condicionales, no resultados medidos de warmup. */
export default function StrongInferenceTree() {
  const [experiment, setExperiment] = useState<Experiment>('scale');
  const [outcome, setOutcome] = useState<'yes' | 'no'>('yes');
  const e = EXPERIMENTS[experiment];
  const expected = outcome === 'yes';
  const survivors = e.predicts.filter(p => p === expected).length;
  return <Widget layout="bottom" hint="Elige una intervención y un resultado supuesto. Las ramas solo se eliminan si aceptas la tabla idealizada de predicciones."
    onReset={() => { setExperiment('scale'); setOutcome('yes'); }}
    controls={<><Segmented label="Experimento hipotético" value={experiment} onChange={setExperiment}
      options={(Object.keys(EXPERIMENTS) as Experiment[]).map(key => ({ value: key, label: EXPERIMENTS[key].label }))} />
      <Segmented label="Resultado supuesto: ¿estabiliza?" value={outcome} onChange={setOutcome}
        options={[{ value: 'yes', label: 'Sí' }, { value: 'no', label: 'No' }]} /></>}
    readouts={<><Readout label="Ramas compatibles" value={`${survivors} de 4`} /><Readout label="Ramas incompatibles" value={`${4-survivors} de 4`} /></>}>
    <p style={{ color: 'var(--ink-2)' }}>{e.description}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '0.6rem' }}>
      {HYPOTHESES.map((h, i) => {
        const survives = e.predicts[i] === expected;
        return <div key={h} style={{ padding: '0.7rem', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', opacity: survives ? 1 : 0.55 }}>
          <strong>{h}</strong><div style={{ color: 'var(--ink-2)', fontSize: '0.85rem', marginTop: '0.3rem' }}>
            Predicción supuesta: {e.predicts[i] ? 'sí' : 'no'} · {survives ? 'compatible' : 'incompatible'}
          </div>
        </div>;
      })}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>Modelo didáctico: las predicciones de las ramas se estipulan aquí para mostrar discriminación. Los mecanismos reales pueden coexistir y una intervención puede afectar a varios. Si ninguna rama sobrevive, revisa también el diseño y los supuestos.</p>
  </Widget>;
}
