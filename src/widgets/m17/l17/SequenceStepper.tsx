import { useState } from 'react';
import { Widget, Slider, Segmented, Readout } from '@/widgets/kit';

const source = ['rojo', 'azul', 'verde'];
const gold = ['red', 'blue', 'green'];
// Tabla explícita de un decoder hipotético: un error inicial altera los siguientes prefijos.
const predictions: Record<string, string> = { '<bos>': 'red', 'red': 'green', 'blue': 'green', 'green': '<eos>' };

/** Expone la entrada y la predicción de un decoder hipotético con dos reglas de alimentación. */
export default function SequenceStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [step, setStep] = useState(5);
  const [mode, setMode] = useState('teacher');
  let previous = '<bos>';
  const rows = gold.map((target, i) => {
    const input = mode === 'teacher' && i > 0 ? gold[i - 1] : previous;
    const prediction = predictions[input] ?? '<eos>';
    previous = prediction;
    return { input, prediction, target };
  });
  return <Widget locale={locale}
    hint={tr("Avanza y compara qué token entra al decoder después de su error en el segundo paso.", "Step forward and compare which token enters the decoder after its error at the second step.")}
    onReset={() => { setStep(5); setMode('teacher'); }}
    controls={<><Slider label={tr("Paso", "Step")} value={step} min={0} max={6} step={1} onChange={setStep} /><Segmented label={tr("Entrada del decoder", "Decoder input")} value={mode} onChange={setMode} options={[{ value: 'teacher', label: tr("Referencia", "Reference") }, { value: 'greedy', label: tr("Predicción", "Prediction") }]} /></>}
    readouts={<Readout label={tr("Fase", "Phase")} value={step < 3 ? tr("Codificación", "Encoding") : step < 6 ? tr("Decodificación", "Decoding") : tr("Fin", "End")} />}
  >
    <div style={{ padding: '1rem', display: 'grid', gap: '0.7rem', color: 'var(--ink)' }}>
      <div>{tr("Fuente: ", "Source: ")}{source.map((token, i) => <span key={token} style={{ display: 'inline-block', padding: '0.3rem', marginRight: '0.25rem', background: i < Math.min(step + 1, 3) ? 'var(--surface-3)' : 'var(--surface)' }}>{token}</span>)}</div>
      <div>{tr("Contexto: ", "Context: ")}{step >= 3 ? tr("estado final del encoder", "final encoder state") : tr("se está construyendo", "being constructed")}</div>
      {rows.map((row, i) => step >= i + 3 && <div key={i} style={{ borderLeft: '3px solid var(--viz-1)', paddingLeft: '0.6rem' }}>{tr("Paso ", "Step ")}{i + 1}{tr(": entra ", ": input ")}<b>{row.input}</b>{tr("; predice ", "; predicts ")}<b>{row.prediction}</b>{tr("; referencia ", "; reference ")}<b>{row.target}</b>.</div>)}
      <small style={{ color: 'var(--ink-2)' }}>{tr("Modelo hipotético determinista, no una traducción medida.", "Deterministic hypothetical model, not a measured translation.")}</small>
    </div>
  </Widget>;
}
