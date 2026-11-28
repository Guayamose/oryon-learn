import { useId, useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, r2 } from '@/widgets/kit';

type Pair = [number, number];
type Power = '0' | '0.75' | '1';
const LABELS = ['sol', 'luna', 'mar'] as const;
const OUTPUT: Pair[] = [[1, 0.5], [-1, 1], [0.5, -1]];
const COUNTS = [4, 2, 1];
const INITIAL = [1, 1, 2];
const POSITIVE = 0;
const selectStyle = { padding: '6px 8px', background: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 5, font: 'inherit' };
const td = { padding: '6px 5px', borderBottom: '1px solid var(--line)', textAlign: 'left' as const };

// Estables para logits finitos, también fuera del rango de los controles.
function sigmoid(x: number) { return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)); }
function softplus(x: number) { return Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x))); }
const dot = (a: Pair, b: Pair) => a[0] * b[0] + a[1] * b[1];
const show = (v: Pair) => `(${num(v[0], 3)}, ${num(v[1], 3)})`;

function calculate(center: Pair, negativeIds: number[]) {
  const terms = [{ id: POSITIVE, positive: true }, ...negativeIds.map(id => ({ id, positive: false }))].map(term => {
    const logit = dot(center, OUTPUT[term.id]);
    // −σ(−s) evita cancelar 1−σ(s) cuando s positivo es grande.
    const coefficient = term.positive ? -sigmoid(-logit) : sigmoid(logit);
    const contribution: Pair = [coefficient * OUTPUT[term.id][0], coefficient * OUTPUT[term.id][1]];
    return { ...term, logit, coefficient, contribution, loss: softplus(term.positive ? -logit : logit) };
  });
  const centerGradient: Pair = [0, 0];
  const outputGradient: Pair[] = LABELS.map(() => [0, 0]);
  for (const term of terms) {
    centerGradient[0] += term.contribution[0]; centerGradient[1] += term.contribution[1];
    outputGradient[term.id][0] += term.coefficient * center[0];
    outputGradient[term.id][1] += term.coefficient * center[1];
  }
  return { terms, centerGradient, outputGradient, loss: terms.reduce((sum, term) => sum + term.loss, 0) };
}

export default function NegativeSamplingGradients({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [x, setX] = useState(1), [y, setY] = useState(0.5), [k, setK] = useState(2);
  const [negatives, setNegatives] = useState<number[]>(INITIAL);
  const [power, setPower] = useState<Power>('0.75');
  const controlId = useId();
  const center: Pair = [x, y];
  const selected = negatives.slice(0, k);
  const result = useMemo(() => calculate([x, y], negatives.slice(0, k)), [x, y, k, negatives]);
  const weights = COUNTS.map(count => count ** Number(power));
  const total = weights.reduce((a, b) => a + b, 0);
  const q = weights.map(weight => weight / total);
  const reset = () => { setX(1); setY(0.5); setK(2); setNegatives([...INITIAL]); setPower('0.75'); };

  return <Widget locale={locale} layout="bottom" ariaLabel={tr("Pérdida y gradientes del muestreo negativo", "Negative sampling loss and gradients")} onReset={reset}
    hint={tr("Mueve el vector central y cambia las muestras negativas; repite un índice o elige el contexto positivo como negativo.", "Move the center vector and change negative samples; repeat an index or choose the positive context as a negative.")}
    controls={<>
      <Slider label={tr("Centro v, coordenada x", "Center v, x coordinate")} min={-3} max={3} step={0.5} value={x} onChange={setX} />
      <Slider label={tr("Centro v, coordenada y", "Center v, y coordinate")} min={-3} max={3} step={0.5} value={y} onChange={setY} />
      <Slider label={tr("Número de negativos k", "Number of negatives k")} min={1} max={3} step={1} value={k} onChange={setK} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{selected.map((id, index) => <label key={index} htmlFor={`${controlId}-${index}`} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-sm)' }}>
        {tr(" Negativo ", " Negative ")}{index + 1}
        <select id={`${controlId}-${index}`} value={id} style={selectStyle} onChange={event => { const next = [...negatives]; next[index] = Number(event.target.value); setNegatives(next); }}>
          {LABELS.map((word, i) => <option key={word} value={i}>{word}{i === POSITIVE ? tr(" · positivo", " · positive") : ''}</option>)}
        </select>
      </label>)}</div>
      <Segmented<Power> label={tr("Exponente de la distribución ilustrativa", "Illustrative distribution exponent")} value={power} onChange={setPower} options={[{ value: '0', label: '0' }, { value: '0.75', label: '0,75' }, { value: '1', label: '1' }]} />
    </>}
    readouts={<>
      <Readout label={tr("Pérdida SGNS, suma", "SGNS loss, sum")} value={num(result.loss, 4)} />
      <Readout label={tr("Gradiente del centro", "Center gradient")} value={show(result.centerGradient)} />
      <Readout label={tr("Negativos efectivos", "Effective negatives")} value={num(k, 0)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Modelo de juguete sin entrenamiento: el centro es ", "Untrained toy model: the center is ")}<strong>{show(center)}</strong> {tr(" y el contexto positivo es ", " and the positive context is ")}<strong>sol</strong>{tr(". Los vectores de salida fijos son sol ", ". The fixed output vectors are sol ")}{show(OUTPUT[0])}{tr(", luna ", ", luna ")}{show(OUTPUT[1])} {tr(" y mar ", " and mar ")}{show(OUTPUT[2])}{tr(". Todos los términos usan esos mismos valores antes de cualquier actualización.", ". All terms use those same values before any update.")}</p>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Para cada logit s = u · v, el coeficiente es σ(s) − 1 en el positivo y σ(s) en un negativo. Multiplicar ese coeficiente por u da la contribución al gradiente de v.", "For each logit s = u · v, the coefficient is σ(s) − 1 for the positive and σ(s) for a negative. Multiplying that coefficient by u gives the contribution to the gradient of v.")}</p>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 330, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>{tr("Términos y derivada respecto al centro", "Terms and derivative with respect to the center")}</caption>
      <thead><tr><th scope="col" style={td}>{tr("Término", "Term")}</th><th scope="col" style={td}>Logit</th><th scope="col" style={td}>{tr("Coeficiente", "Coefficient")}</th><th scope="col" style={td}>{tr("Contribución", "Contribution")}</th></tr></thead>
      <tbody>{result.terms.map((term, index) => <tr key={index}><th scope="row" style={td}>{term.positive ? tr("Positivo", "Positive") : (locale === 'en' ? `Negative ${index}` : `Negativo ${index}`)} · {LABELS[term.id]}</th><td style={td}>{num(term.logit, 3)}</td><td style={td}>{num(term.coefficient, 3)}</td><td style={td}>{show(term.contribution)}</td></tr>)}</tbody>
    </table></div>
    <div role="img" aria-label={(locale === 'en' ? `Coefficients by term: ${result.terms.map((term, index) => `${term.positive ? 'positive' : `negative ${index}`}, ${num(term.coefficient, 3)}`).join('; ')}` : `Coeficientes por término: ${result.terms.map((term, index) => `${term.positive ? 'positivo' : `negativo ${index}`}, ${num(term.coefficient, 3)}`).join('; ')}`)} style={{ display: 'grid', gap: 4, margin: '12px 0' }}>
      {result.terms.map((term, index) => <div key={index} aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: '82px 1fr 54px', alignItems: 'center', gap: 5, fontSize: 'var(--text-xs)' }}>
        <span>{term.positive ? tr("Positivo", "Positive") : (locale === 'en' ? `Negative ${index}` : `Negativo ${index}`)}</span><span style={{ height: 12, position: 'relative', background: 'var(--surface-2)' }}><span style={{ position: 'absolute', left: '50%', width: 1, height: '100%', background: 'var(--ink-2)' }} /><span style={{ position: 'absolute', height: '100%', left: `${r2(term.coefficient < 0 ? 50 + 50 * term.coefficient : 50)}%`, width: `${r2(50 * Math.abs(term.coefficient))}%`, background: term.positive ? 'var(--viz-1)' : 'var(--viz-2)' }} /></span><span>{num(term.coefficient, 3)}</span>
      </div>)}
    </div>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', minWidth: 290, borderCollapse: 'collapse', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600, marginBottom: 5 }}>{tr("Gradiente acumulado de cada vector de salida", "Accumulated gradient of each output vector")}</caption>
      <thead><tr><th scope="col" style={td}>Vector</th><th scope="col" style={td}>{tr("Número de rutas", "Number of paths")}</th><th scope="col" style={td}>{tr("Gradiente", "Gradient")}</th></tr></thead>
      <tbody>{LABELS.map((word, id) => <tr key={word}><th scope="row" style={td}>{word}</th><td style={td}>{result.terms.filter(term => term.id === id).length}</td><td style={td}>{show(result.outputGradient[id])}</td></tr>)}</tbody>
    </table></div>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("La pérdida suma softplus(−s) para el positivo y softplus(s) por cada negativo. El gradiente de una fila de salida suma coeficiente × v por cada ruta que la usa, incluso cuando coincide con la positiva.", "The loss sums softplus(−s) for the positive and softplus(s) for each negative. An output row gradient sums coefficient × v for each path using it, even when it coincides with the positive.")}</p>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Distribución ilustrativa q ∝ frecuencia", "Illustrative distribution q ∝ frequency")}<sup>{power === '0.75' ? '0,75' : power}</sup> {tr(" con recuentos explícitos [4, 2, 1]: ", " with explicit counts [4, 2, 1]: ")}{LABELS.map((word, i) => `${word} ${pct(q[i], 2)}`).join(' · ')}{tr(". Las muestras se eligen manualmente y no son sorteos de q; cambiar el exponente no altera la pérdida de las muestras ya seleccionadas.", ". Samples are chosen manually and are not draws from q; changing the exponent does not change the loss of already selected samples.")}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("La visualización calcula derivadas, no una medición ni una trayectoria de entrenamiento. Se usa softplus estable; los coeficientes indican la derivada respecto al logit. Una actualización simultánea de vectores puede afectar varios logits a la vez, por lo que no garantiza que cada distancia cambie en un sentido concreto.", "The visualization calculates derivatives, not a measurement or training trajectory. Stable softplus is used; coefficients indicate the derivative with respect to the logit. Simultaneous vector updates can affect several logits at once, so they do not guarantee that each distance changes in a particular direction.")}</p>
  </Widget>;
}
