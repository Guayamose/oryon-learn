import type { Locale } from '@/lib/i18n';
import { english } from './translations';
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
export default function StrongInferenceTree({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [experiment, setExperiment] = useState<Experiment>('scale');
  const [outcome, setOutcome] = useState<'yes' | 'no'>('yes');
  const e = EXPERIMENTS[experiment];
  const expected = outcome === 'yes';
  const survivors = e.predicts.filter(p => p === expected).length;
  return <Widget locale={locale} layout="bottom" hint={tr("Elige una intervención y un resultado supuesto. Las ramas solo se eliminan si aceptas la tabla idealizada de predicciones.")}
    onReset={() => { setExperiment('scale'); setOutcome('yes'); }}
    controls={<><Segmented label={tr("Experimento hipotético")} value={experiment} onChange={setExperiment}
      options={(Object.keys(EXPERIMENTS) as Experiment[]).map(key => ({ value: key, label: tr(EXPERIMENTS[key].label) }))} />
      <Segmented label={tr("Resultado supuesto: ¿estabiliza?")} value={outcome} onChange={setOutcome}
        options={[{ value: 'yes', label: tr("Sí") }, { value: 'no', label: 'No' }]} /></>}
    readouts={<><Readout label={tr("Ramas compatibles")} value={`${survivors}${en ? " of 4" : " de 4"}`} /><Readout label={tr("Ramas incompatibles")} value={`${4-survivors}${en ? " of 4" : " de 4"}`} /></>}>
    <p style={{ color: 'var(--ink-2)' }}>{tr(e.description)}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '0.6rem' }}>
      {HYPOTHESES.map((h, i) => {
        const survives = e.predicts[i] === expected;
        return <div key={h} style={{ padding: '0.7rem', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', opacity: survives ? 1 : 0.55 }}>
          <strong>{tr(h)}</strong><div style={{ color: 'var(--ink-2)', fontSize: '0.85rem', marginTop: '0.3rem' }}>
            {"\n            "}{tr("Predicción supuesta:")}{" "}{e.predicts[i] ? tr("sí") : 'no'} · {survives ? 'compatible' : 'incompatible'}
          </div>
        </div>;
      })}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>{""}{tr("Modelo didáctico: las predicciones de las ramas se estipulan aquí para mostrar discriminación. Los mecanismos reales pueden coexistir y una intervención puede afectar a varios. Si ninguna rama sobrevive, revisa también el diseño y los supuestos.")}{""}</p>
  </Widget>;
}
