import { useState } from 'react';
import { Widget, Slider, Segmented, Readout } from '@/widgets/kit';

const source = ['rojo', 'azul', 'verde'];
const gold = ['red', 'blue', 'green'];
// Tabla explícita de un decoder hipotético: un error inicial altera los siguientes prefijos.
const predictions: Record<string, string> = { '<bos>': 'red', 'red': 'green', 'blue': 'green', 'green': '<eos>' };

/** Expone la entrada y la predicción de un decoder hipotético con dos reglas de alimentación. */
export default function SequenceStepper() {
  const [step, setStep] = useState(5);
  const [mode, setMode] = useState('teacher');
  let previous = '<bos>';
  const rows = gold.map((target, i) => {
    const input = mode === 'teacher' && i > 0 ? gold[i - 1] : previous;
    const prediction = predictions[input] ?? '<eos>';
    previous = prediction;
    return { input, prediction, target };
  });
  return <Widget
    hint="Avanza y compara qué token entra al decoder después de su error en el segundo paso."
    onReset={() => { setStep(5); setMode('teacher'); }}
    controls={<><Slider label="Paso" value={step} min={0} max={6} step={1} onChange={setStep} /><Segmented label="Entrada del decoder" value={mode} onChange={setMode} options={[{ value: 'teacher', label: 'Referencia' }, { value: 'greedy', label: 'Predicción' }]} /></>}
    readouts={<Readout label="Fase" value={step < 3 ? 'Codificación' : step < 6 ? 'Decodificación' : 'Fin'} />}
  >
    <div style={{ padding: '1rem', display: 'grid', gap: '0.7rem', color: 'var(--ink)' }}>
      <div>Fuente: {source.map((token, i) => <span key={token} style={{ display: 'inline-block', padding: '0.3rem', marginRight: '0.25rem', background: i < Math.min(step + 1, 3) ? 'var(--surface-3)' : 'var(--surface)' }}>{token}</span>)}</div>
      <div>Contexto: {step >= 3 ? 'estado final del encoder' : 'se está construyendo'}</div>
      {rows.map((row, i) => step >= i + 3 && <div key={i} style={{ borderLeft: '3px solid var(--viz-1)', paddingLeft: '0.6rem' }}>Paso {i + 1}: entra <b>{row.input}</b>; predice <b>{row.prediction}</b>; referencia <b>{row.target}</b>.</div>)}
      <small style={{ color: 'var(--ink-2)' }}>Modelo hipotético determinista, no una traducción medida.</small>
    </div>
  </Widget>;
}
