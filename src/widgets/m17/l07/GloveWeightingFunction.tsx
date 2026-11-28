import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, pct, r2, useNarrow } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

// Cada valor es el recuento de un par distinto, no el número de pares.
const COUNTS = [1, 1, 1, 2, 2, 5, 10, 25, 50, 100, 250, 500];
const GROUPS = [
  { label: '1 a 4', min: 1, max: 5 },
  { label: '5 a 24', min: 5, max: 25 },
  { label: '25 a 99', min: 25, max: 100 },
  { label: '100 o más', min: 100, max: Infinity },
];

// Salida de loss_by_frequency de la primera celda, con el fragmento real y
// el entrenamiento corto descritos en la lección. No son datos sintéticos.
const OBSERVED = [
  { label: 'x < 1', pairs: 16, weight: 0.30084824744691147, loss: 2.8213141542069224e-6 },
  { label: '1 ≤ x < 10', pairs: 22, weight: 0.7406564046122361, loss: 0.0002118399775130974 },
  { label: '10 ≤ x < 100', pairs: 0, weight: 0, loss: 0 },
  { label: 'x ≥ 100', pairs: 0, weight: 0, loss: 0 },
] as const;
type Metric = 'pairs' | 'weight' | 'loss';

export default function GloveWeightingFunction({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const [xmax, setXmax] = useState(100);
  const [alpha, setAlpha] = useState(.75);
  const [metric, setMetric] = useState<Metric>('pairs');
  const narrow = useNarrow();
  const weight = (x: number) => x >= xmax ? 1 : (x / xmax) ** alpha;
  const totalWeight = COUNTS.reduce((sum, x) => sum + weight(x), 0);
  const groups = GROUPS.map(group => {
    const members = COUNTS.filter(x => x >= group.min && x < group.max);
    return { ...group, count: members.length, weight: members.reduce((sum, x) => sum + weight(x), 0) };
  });
  const width = narrow ? 360 : 620, height = 190;
  const left = 42, right = width - 14, top = 12, bottom = height - 33;
  const logMax = Math.log(500);
  const px = (x: number) => left + Math.log(x) / logMax * (right - left);
  const py = (y: number) => bottom - y * (bottom - top);
  const path = Array.from({ length: 101 }, (_, i) => {
    const x = Math.exp(logMax * i / 100);
    return `${i === 0 ? 'M' : 'L'} ${r2(px(x))} ${r2(py(weight(x)))}`;
  }).join(' ');
  const observedTotal = OBSERVED.reduce((sum, group) => sum + group[metric], 0);
  const reset = () => { setXmax(100); setAlpha(.75); setMetric('pairs'); };

  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'GloVe weight and distribution by interval' : 'Peso de GloVe y distribución por intervalos'} onReset={reset}
    hint={english ? 'Change the cutoff and exponent to compare the share of weight each interval receives.' : 'Modifica el corte y el exponente para comparar qué parte del peso recibe cada intervalo.'}
    controls={<>
      <Slider label={english ? 'Cutoff x maximum' : 'Corte x máximo'} min={10} max={200} step={10} value={xmax} onChange={setXmax} />
      <Slider label={english ? 'Exponent alpha' : 'Exponente alfa'} min={.25} max={1.5} step={.25} value={alpha} onChange={setAlpha} format={v => num(v, 2)} />
    </>}
    readouts={<>
      <Readout label={english ? 'Weight of x = 0' : 'Peso de x = 0'} value={num(weight(0), 4)} />
      <Readout label={english ? 'Weight of x = 1' : 'Peso de x = 1'} value={num(weight(1), 4)} />
      <Readout label={english ? 'Weight of x = 10' : 'Peso de x = 10'} value={num(weight(10), 4)} />
      <Readout label={english ? 'Sum of weights' : 'Suma de pesos'} value={num(totalWeight, 3)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'Twelve toy pairs, with explicit counts: ' : 'Doce pares de juguete, con recuentos explícitos: '}{COUNTS.join(', ')}. {english ? 'Each count belongs to an observed pair; these are not measurements from a corpus.' : 'Cada recuento pertenece a un par observado; no son datos medidos de un corpus.'}</p>
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={english ? 'GloVe weight versus count, with logarithmic horizontal scale' : 'Curva del peso de GloVe frente al recuento, con escala horizontal logarítmica'}>
      {[0, .5, 1].map(y => <g key={y}>
        <line x1={left} x2={right} y1={r2(py(y))} y2={r2(py(y))} stroke="var(--line)" />
        <text x={left - 7} y={r2(py(y) + 4)} textAnchor="end" fill="var(--ink-2)" fontSize="11">{num(y, 1)}</text>
      </g>)}
      {[1, 10, 100, 500].map(x => <g key={x}>
        <line x1={r2(px(x))} x2={r2(px(x))} y1={bottom} y2={bottom + 5} stroke="var(--ink-2)" />
        <text x={r2(px(x))} y={bottom + 18} textAnchor={x === 500 ? 'end' : 'middle'} fill="var(--ink-2)" fontSize="11">{x}</text>
      </g>)}
      <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="3" />
      <line x1={r2(px(xmax))} x2={r2(px(xmax))} y1={top} y2={bottom} stroke="var(--viz-2)" strokeDasharray="4 3" />
      <text x={left} y={height - 1} fill="var(--ink-2)" fontSize="11">{english ? 'Count x, logarithmic scale' : 'Recuento x, escala logarítmica'}</text>
    </svg>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'Curve: f(x) = min((x / x maximum)' : 'Curva: f(x) = min((x / x máximo)'}<sup>{english ? 'alpha' : 'alfa'}</sup>, 1), {english ? 'for positive x. The dashed line marks the cutoff. At x = 0, f(0) = 0: it does not appear on the logarithmic axis and is omitted from the objective without evaluating log(0).' : 'para x positivo. La línea discontinua marca el corte. En x = 0 se define f(0) = 0: no aparece en el eje logarítmico y se omite del objetivo sin evaluar log(0).'}</p>
    <div aria-label={english ? 'Fraction of total weight by interval' : 'Fracción de la suma de pesos por intervalo'}>
      {groups.map(group => <div key={group.label} style={{ margin: '10px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 'var(--text-sm)' }}>
          <strong>{english ? group.label.replace(' a ', ' to ').replace(' o más', ' or more') : group.label}</strong><span>{group.count} {english ? 'of' : 'de'} {COUNTS.length} {english ? 'pairs' : 'pares'} · {pct(group.weight / totalWeight, 1)} {english ? 'of the weight' : 'del peso'}</span>
        </div>
        <div aria-hidden="true" style={{ height: 9, borderRadius: 5, background: 'var(--surface-2)', overflow: 'hidden', marginTop: 4 }}>
          <div style={{ height: '100%', width: `${r2(100 * group.weight / totalWeight)}%`, background: 'var(--viz-1)' }} />
        </div>
      </div>)}
    </div>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'Each bar represents Σ f(x) for the interval divided by Σ f(x) for all twelve pairs. It does not measure model loss or error: the residuals for each pair are missing.' : 'Cada barra representa Σ f(x) del intervalo dividida por Σ f(x) de los doce pares. No mide la pérdida ni el error de un modelo: faltan los residuos de cada par.'}</p>
    <h4>{english ? 'A run on real text' : 'Una ejecución sobre texto real'}</h4>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'The first cell trains GloVe for 15 epochs on a very small excerpt of Don Quixote. These bars come from its ' : 'La primera celda entrena GloVe 15 épocas sobre un fragmento muy pequeño del Quijote. Estas barras proceden de su salida '}<code>loss_by_frequency</code>{english ? ' output, with fixed cutoff 100 and exponent 0.75. The count weights distance, so it can be fractional. The sample does not support extrapolating the distribution to a large corpus; changing the controls above does not retrain this result.' : ', con corte 100 y exponente 0,75 fijos. El recuento pondera la distancia, por eso puede ser fraccionario. La muestra no permite extrapolar la distribución a un corpus grande; cambiar los controles de arriba no reentrena este resultado.'}</p>
    <Segmented<Metric> label={english ? 'Measured quantity in the real run' : 'Magnitud de la ejecución real'} value={metric} onChange={setMetric} options={[{value:'pairs',label:english ? 'Pairs' : 'Pares'},{value:'weight',label:english ? 'Weight' : 'Peso'},{value:'loss',label:english ? 'Loss' : 'Pérdida'}]} />
    <div aria-label={english ? 'Observed distribution by frequency' : 'Distribución observada por frecuencia'}>
      {OBSERVED.map(group => <div key={group.label} style={{ margin: '10px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 'var(--text-sm)' }}>
          <strong>{group.label}</strong><span>{metric === 'loss' ? group[metric].toExponential(3) : num(group[metric], metric === 'pairs' ? 0 : 4)} · {pct(observedTotal ? group[metric] / observedTotal : 0, 1)}</span>
        </div>
        <div aria-hidden="true" style={{ height: 9, borderRadius: 5, background: 'var(--surface-2)', overflow: 'hidden', marginTop: 4 }}>
          <div style={{ height: '100%', width: `${r2(observedTotal ? 100 * group[metric] / observedTotal : 0)}%`, background: 'var(--viz-2)' }} />
        </div>
      </div>)}
    </div>
  </Widget>;
}
