import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, pct } from '@/widgets/kit';

type Head = 'softmax' | 'sigmoid';
const CLASSES = ['Gato', 'Perro', 'Bicicleta'];
const COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-7)'];
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export default function OutputHeads({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const classes = en ? ['Cat', 'Dog', 'Bicycle'] : CLASSES;
  const [logits, setLogits] = useState([2, 2, -1]);
  const [head, setHead] = useState<Head>('softmax');
  const max = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - max));
  const denominator = exps.reduce((a, b) => a + b, 0);
  const probabilities = head === 'softmax' ? exps.map((e) => e / denominator) : logits.map(sigmoid);
  const change = (i: number, value: number) => setLogits((old) => old.map((v, j) => i === j ? value : v));
  return <Widget
    hint={en ? 'Increase the cat and dog logits and switch heads: observe how softmax normalization couples the classes.' : 'Aumenta los logits de gato y perro y alterna la cabeza: observa cómo la normalización de softmax acopla las clases.'}
    onReset={() => { setLogits([2, 2, -1]); setHead('softmax'); }}
    controls={<>
      <Segmented label={en ? 'Head' : 'Cabeza'} value={head} onChange={setHead} options={[{ value: 'softmax', label: 'Softmax' }, { value: 'sigmoid', label: en ? 'Sigmoids' : 'Sigmoides' }]} />
      {logits.map((z, i) => <Slider key={i} label={`Logit: ${classes[i]}`} value={z} min={-6} max={6} step={0.1} onChange={(v) => change(i, v)} color={COLORS[i]} />)}
    </>}
    readouts={<><Readout label={en ? 'Sum of probabilities' : 'Suma de probabilidades'} value={probabilities.reduce((a, b) => a + b, 0).toFixed(3)} /><Readout label={en ? 'Compatible loss' : 'Pérdida compatible'} value={head === 'softmax' ? (en ? 'Categorical' : 'Categórica') : (en ? 'BCE per label' : 'BCE por etiqueta')} /></>}
  >
    <div style={{ padding: '0.75rem 0.4rem', color: 'var(--ink-2)' }}>
      <p style={{ marginTop: 0 }}>{en ? 'Imagine an image that can contain a cat and a dog at once. The logits are the same in both modes; the output transformation changes.' : 'Imagina una imagen que puede contener gato y perro a la vez. Los logits son iguales en ambos modos; la transformación de salida cambia.'}</p>
      {probabilities.map((p, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(4rem, 6rem) minmax(0, 1fr) 4rem', alignItems: 'center', gap: '0.5rem', margin: '0.7rem 0' }}>
        <span>{classes[i]}</span><div style={{ background: 'var(--surface-3)', height: '1.1rem', borderRadius: '0.2rem', overflow: 'hidden' }}><div style={{ width: `${100 * p}%`, height: '100%', background: COLORS[i] }} /></div><strong style={{ textAlign: 'right', color: 'var(--ink)' }}>{pct(p, 1)}</strong>
      </div>)}
      <p style={{ marginBottom: 0 }}>{head === 'softmax'
        ? (en ? 'Probabilities sum to one: if one increases with the other logits fixed, the others decrease. Two classes cannot simultaneously exceed 50%.' : 'Las probabilidades suman uno: si una crece con los demás logits fijos, las demás disminuyen. Dos clases no pueden superar simultáneamente el 50 %.')
        : (en ? 'Each probability depends only on its logit; it need not sum to one with the others. BCE per label can also be used as a marginal loss without assuming the true labels are independent.' : 'Cada probabilidad depende solo de su logit; no tiene que sumar uno con las demás. BCE por etiqueta también se puede usar como pérdida marginal sin suponer que las etiquetas reales sean independientes.')}</p>
    </div>
  </Widget>;
}
