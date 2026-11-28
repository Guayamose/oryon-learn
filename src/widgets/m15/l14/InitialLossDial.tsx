import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';

type Prior = 'uniforme' | 'desbalanceado';
const COUNTS: Record<Prior, number[]> = {
  uniforme: Array(10).fill(10),
  desbalanceado: [30, 20, 15, 10, 7, 5, 4, 4, 3, 2],
};
type Result = { loss: number; entropy: number; priorEntropy: number; prior: number[]; probabilities: number[][]; histogram: number[] };

/** Población explícita: diez valores de x, independientes de la clase por construcción. */
function evaluate(scale: number, priorStrength: number, commonBias: number, counts: number[]): Result {
  const total = counts.reduce((a, b) => a + b, 0);
  const prior = counts.map(c => c / total);
  const priorEntropy = -prior.reduce((s, p) => s + p * Math.log(p), 0);
  let loss = 0, entropy = 0;
  const probabilities: number[][] = [], histogram = Array(10).fill(0);
  for (let r = 0; r < 10; r++) {
    const x = (2 * r - 9) / 9;
    const logits = prior.map((p, c) => scale * x * (2 * c - 9) / 3 + priorStrength * Math.log(p) + commonBias);
    const maximum = Math.max(...logits);
    const shifted = logits.map(z => z - maximum);
    const logDenominator = Math.log(shifted.reduce((s, z) => s + Math.exp(z), 0));
    const logp = shifted.map(z => z - logDenominator);
    const p = logp.map(Math.exp);
    probabilities.push(p);
    for (let c = 0; c < 10; c++) {
      loss -= prior[c] * logp[c] / 10;
      entropy -= p[c] * logp[c] / 10;
      // El margen evita que 0,1 caiga al lado incorrecto por redondeo numérico.
      histogram[Math.min(9, Math.floor((p[c] + 1e-12) * 10))]++;
    }
  }
  return { loss, entropy, priorEntropy, prior, probabilities, histogram };
}

export default function InitialLossDial({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [priorKind, setPriorKind] = useState<Prior>('desbalanceado');
  const [scale, setScale] = useState(0);
  const [priorStrength, setPriorStrength] = useState(0);
  const [commonBias, setCommonBias] = useState(0);
  const [example, setExample] = useState(5);
  const result = evaluate(scale, priorStrength, commonBias, COUNTS[priorKind]);
  const selected = result.probabilities[example];
  const maxCount = Math.max(1, ...result.histogram);
  const expectedCorrect = result.prior.reduce((sum, pi, c) =>
    sum + pi * result.probabilities.reduce((acc, row) => acc + row[c], 0) / 10, 0);

  return <Widget layout="bottom"
    hint={en ? 'Change the scale and class bias; then move the common bias and observe what changes.' : 'Cambia la escala y el sesgo por clase; después mueve el sesgo común y observa qué cambia.'}
    onReset={() => { setPriorKind('desbalanceado'); setScale(0); setPriorStrength(0); setCommonBias(0); setExample(5); }}
    controls={<>
      <Segmented<Prior> label={en ? 'Class distribution' : 'Distribución de clases'} value={priorKind} onChange={setPriorKind} options={[
        { value: 'uniforme', label: en ? 'Uniform' : 'Uniforme' }, { value: 'desbalanceado', label: en ? 'Imbalanced' : 'Desbalanceada' },
      ]} />
      <Slider label={en ? 'Final-layer scale' : 'Escala de la última capa'} min={0} max={5} step={0.1} value={scale} onChange={setScale} format={v => num(v, 1)} />
      <Slider label={en ? 'Log-prior strength κ' : 'Intensidad del log-prior κ'} min={0} max={1} step={0.05} value={priorStrength} onChange={setPriorStrength} format={v => num(v, 2)} />
      <Slider label={en ? 'Bias common to all classes' : 'Sesgo común a todas las clases'} min={-50} max={50} step={1} value={commonBias} onChange={setCommonBias} />
      <Slider label={en ? 'Displayed input r' : 'Entrada mostrada r'} min={0} max={9} step={1} value={example} onChange={setExample} />
    </>}
    readouts={<>
      <Readout label={en ? 'Mean label loss' : 'Pérdida media de etiquetas'} value={num(result.loss, 4)} emphasis />
      <Readout label={en ? 'Mean predicted entropy' : 'Entropía media predicha'} value={num(result.entropy, 4)} />
      <Readout label="ln 10" value={num(Math.log(10), 4)} />
      <Readout label={en ? 'Prior entropy' : 'Entropía del prior'} value={num(result.priorEntropy, 4)} />
      <Readout label={en ? 'Mean true-class probability' : 'Probabilidad media de la clase real'} value={pct(expectedCorrect, 1)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.65rem' }}>{en ? 'Explicit ten-class model: zᵣ꜀ = scale · xᵣ · w꜀ + κ log(π꜀) + b, with xᵣ = (2r − 9)/9 and w꜀ = (2c − 9)/3. π is the selected prior and b is added equally to every logit.' : 'Modelo explícito de diez clases: zᵣ꜀ = escala · xᵣ · w꜀ + κ log(π꜀) + b, con xᵣ = (2r − 9)/9 y w꜀ = (2c − 9)/3. π es el prior elegido y b se suma por igual a todos los logits.'}</p>
      <p style={{ margin: '0 0 0.65rem', fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>{en ? 'Prior π, classes 0 to 9' : 'Prior π, clases 0 a 9'}: {result.prior.map(p => num(p, 2)).join(' · ')}.</p>
      <strong style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{en ? 'Probabilities for input' : 'Probabilidades para la entrada'} r = {example}</strong>
      <div role="img" aria-label={(en ? 'Probabilities of classes 0 to 9: ' : 'Probabilidades de las clases 0 a 9: ') + selected.map(p => pct(p, 1)).join(', ')} style={{ display: 'flex', alignItems: 'end', height: '8rem', gap: '0.3rem', marginTop: '0.5rem', borderBottom: '1px solid var(--line-strong)' }}>
        {selected.map((p, c) => <div key={c} title={(en ? 'Class ' : 'Clase ') + c + ': ' + pct(p, 1)} style={{ position: 'relative', flex: '1 1 0', minWidth: 0, height: num(100 * p, 2) + '%', background: 'var(--viz-1)' }} />)}
      </div>
      <div aria-hidden="true" style={{ display: 'flex', gap: '0.3rem', textAlign: 'center', fontSize: 'var(--text-xs)' }}>
        {selected.map((_, c) => <span key={c} style={{ flex: '1 1 0', minWidth: 0 }}>{c}</span>)}
      </div>
      <p style={{ margin: '0.35rem 0 0.8rem', fontSize: 'var(--text-xs)' }}>{en ? 'Each bar is a class; height uses a 0–100% scale. Probabilities' : 'Cada barra es una clase; la altura usa escala de 0 a 100 %. Probabilidades'}: {selected.map(p => pct(p, 1)).join(' · ')}.</p>
      <strong style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{en ? 'Histogram of initial probabilities' : 'Histograma de probabilidades iniciales'}</strong>
      <div role="img" aria-label={(en ? 'Probability histogram in ten intervals: ' : 'Histograma de probabilidades en diez intervalos: ') + result.histogram.join(', ')} style={{ display: 'flex', alignItems: 'end', height: '7rem', gap: '0.3rem', marginTop: '0.5rem', borderBottom: '1px solid var(--line-strong)' }}>
        {result.histogram.map((count, bin) => <div key={bin} title={(en ? 'Interval ' : 'Intervalo ') + num(bin / 10, 1) + (en ? ' to ' : ' a ') + num((bin + 1) / 10, 1) + ': ' + count + (en ? ' of 100' : ' de 100')} style={{ flex: '1 1 0', minWidth: 0, height: num(100 * count / maxCount, 2) + '%', background: 'var(--viz-2)' }} />)}
      </div>
      <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}><span>0</span><span>{en ? 'Probability' : 'Probabilidad'}</span><span>1</span></div>
      <p style={{ margin: '0.35rem 0 0.65rem', fontSize: 'var(--text-xs)' }}>{en ? 'Ten equal-width intervals; the tallest bar contains ' : 'Diez intervalos de igual anchura; la barra más alta contiene '}{maxCount} {en ? 'of 100 probabilities. At a boundary, the 10⁻¹² tolerance corrects rounding. The distribution includes all ten classes for each of the ten inputs.' : 'de 100 probabilidades. En un borde, la tolerancia de 10⁻¹² corrige el redondeo. La distribución incluye las diez clases para cada una de las diez entradas.'}</p>
      <p style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)' }}>{en ? 'The dataset combines each of ten inputs with classes of frequencies π, so input and label are independent. Loss averages −log p(true class); predicted entropy averages −Σp log p. They are different quantities. This is a synthetic model, not a training result.' : 'El conjunto combina cada una de las diez entradas con clases de frecuencias π, de manera que entrada y etiqueta son independientes. La pérdida promedia −log p(clase real); la entropía predicha promedia −Σp log p. No son la misma cantidad. Es un modelo sintético, no un resultado de entrenamiento.'}</p>
      <p style={{ margin: '0', fontSize: 'var(--text-sm)' }}>{en ? 'With zero scale and κ = 0, prediction is uniform and loss is ln 10. With zero scale and κ = 1, it predicts π and loss is H(π). A common bias cancels in softmax: changing probabilities requires differences between classes. If π is uniform, κ log(π) is also a common bias.' : 'Con escala cero y κ = 0, la predicción es uniforme y la pérdida vale ln 10. Con escala cero y κ = 1, predice π y la pérdida es H(π). Un sesgo común se cancela en softmax: para cambiar las probabilidades hacen falta diferencias entre clases. Si π es uniforme, κ log(π) también es un sesgo común.'}</p>
    </div>
  </Widget>;
}
