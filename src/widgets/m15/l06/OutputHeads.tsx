import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, pct } from '@/widgets/kit';

type Head = 'softmax' | 'sigmoid';
const CLASSES = ['Gato', 'Perro', 'Bicicleta'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-7)'];
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export default function OutputHeads() {
  const [logits, setLogits] = useState([2, 2, -1]);
  const [head, setHead] = useState<Head>('softmax');
  const max = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - max));
  const denominator = exps.reduce((a, b) => a + b, 0);
  const probabilities = head === 'softmax' ? exps.map((e) => e / denominator) : logits.map(sigmoid);
  const change = (i: number, value: number) => setLogits((old) => old.map((v, j) => i === j ? value : v));
  return <Widget
    hint="Aumenta los logits de gato y perro y alterna la cabeza: observa cómo la normalización de softmax acopla las clases."
    onReset={() => { setLogits([2, 2, -1]); setHead('softmax'); }}
    controls={<>
      <Segmented label="Cabeza" value={head} onChange={setHead} options={[{ value: 'softmax', label: 'Softmax' }, { value: 'sigmoid', label: 'Sigmoides' }]} />
      {logits.map((z, i) => <Slider key={i} label={`Logit: ${CLASSES[i]}`} value={z} min={-6} max={6} step={0.1} onChange={(v) => change(i, v)} color={COLORS[i]} />)}
    </>}
    readouts={<><Readout label="Suma de probabilidades" value={probabilities.reduce((a, b) => a + b, 0).toFixed(3)} /><Readout label="Pérdida compatible" value={head === 'softmax' ? 'Categórica' : 'BCE por etiqueta'} /></>}
  >
    <div style={{ padding: '0.75rem 0.4rem', color: 'var(--ink-2)' }}>
      <p style={{ marginTop: 0 }}>Imagina una imagen que puede contener gato y perro a la vez. Los logits son iguales en ambos modos; la transformación de salida cambia.</p>
      {probabilities.map((p, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(4rem, 6rem) minmax(0, 1fr) 4rem', alignItems: 'center', gap: '0.5rem', margin: '0.7rem 0' }}>
        <span>{CLASSES[i]}</span><div style={{ background: 'var(--surface-3)', height: '1.1rem', borderRadius: '0.2rem', overflow: 'hidden' }}><div style={{ width: `${100 * p}%`, height: '100%', background: COLORS[i] }} /></div><strong style={{ textAlign: 'right', color: 'var(--ink)' }}>{pct(p, 1)}</strong>
      </div>)}
      <p style={{ marginBottom: 0 }}>{head === 'softmax'
        ? 'Las probabilidades suman uno: si una crece con los demás logits fijos, las demás disminuyen. Dos clases no pueden superar simultáneamente el 50 %.'
        : 'Cada probabilidad depende solo de su logit; no tiene que sumar uno con las demás. BCE por etiqueta también se puede usar como pérdida marginal sin suponer que las etiquetas reales sean independientes.'}</p>
    </div>
  </Widget>;
}
