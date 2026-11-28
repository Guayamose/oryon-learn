import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Select, Button, Readout, num, r2 } from '@/widgets/kit';
import rawCases from './diagnostics.json';

type Intervention = 'control' | 'high_lr' | 'no_adv_norm' | 'actor_sign' | 'no_trunc_bootstrap';
type Metric = 'kl' | 'clip' | 'ev' | 'entropy' | 'grad' | 'valueMse';
type Point = { steps: number; kl: number | null; clip: number | null; ev: number | null; entropy: number | null; grad: number | null; valueMse: number | null };
type Case = { intervention: Intervention; seed: number; points: Point[] };

// Cinco ejecuciones definitivas: cada número se imprime en las celdas de la lección.
const CASES: Case[] = rawCases as Case[];
const showMetric = (v: number) => v !== 0 && (Math.abs(v) < 0.01 || Math.abs(v) >= 10000) ? v.toExponential(3) : num(v, 4);
const interventionChoices = (en: boolean): { value: Intervention; label: string }[] => [
  { value: 'control', label: 'Control' },
  { value: 'high_lr', label: (en ? "High learning rate" : "Tasa de aprendizaje alta") },
  { value: 'no_adv_norm', label: (en ? "Unnormalized advantages" : "Ventajas sin normalizar") },
  { value: 'actor_sign', label: (en ? "Reversed actor sign" : "Signo invertido en el actor") },
  { value: 'no_trunc_bootstrap', label: (en ? "No bootstrap on truncation" : "Sin bootstrap al truncar") },
];
type MetricLabel = { key: Metric; label: string };
const metricLabels = (en: boolean): MetricLabel[] => [
  { key: 'kl', label: (en ? "Approx. KL, mean(r − 1 − log r)" : "KL aprox. media(r − 1 − log r)") },
  { key: 'clip', label: (en ? "Fraction outside the clipping band" : "Fracción fuera de la banda") },
  { key: 'ev', label: (en ? "Explained variance" : "Varianza explicada") },
  { key: 'entropy', label: (en ? "Latent policy entropy" : "Entropía de la política latente") },
  { key: 'grad', label: (en ? "Gradient norm before clipping" : "Norma del gradiente antes del recorte") },
  { key: 'valueMse', label: (en ? "Squared value error" : "Error cuadrático del valor") },
];

function MetricPlot({ item, selected, index, scale, en }: { item: MetricLabel; selected: Case; index: number; scale: 'common' | 'individual'; en: boolean }) {
  const values = (scale === 'common' ? CASES : [selected]).flatMap(c => c.points.flatMap(p => p[item.key] === null ? [] : [p[item.key] as number]));
  if (!values.length) return <div>{item.label}: {en ? 'unrecorded.' : 'no registrada.'}</div>;
  const lowValue = Math.min(...values), highValue = Math.max(...values);
  const padding = Math.max((highValue - lowValue) * 0.08, Math.abs(highValue) * 0.01, 0.001);
  const lo = lowValue - padding, hi = highValue + padding;
  const left = 78, right = 410, top = 16, bottom = 125;
  const end = Math.max(...CASES.flatMap(c => c.points.map(p => p.steps)));
  const x = (v: number) => r2(left + (right - left) * v / end);
  const y = (v: number) => r2(bottom - (bottom - top) * (v - lo) / (hi - lo));
  const point = selected.points[index];
  const selectedValue = point[item.key];
  return <div style={{ minWidth: 0 }}>
    <div style={{ color: 'var(--ink)', fontWeight: 650, fontSize: '0.86rem', marginTop: '0.8rem' }}>{item.label}</div>
    <svg viewBox="0 0 430 160" role="img" aria-label={(en ? `${item.label} by environment step` : `${item.label} frente a pasos de entorno`)} style={{ display: 'block', width: '100%' }}>
      {[lowValue, (lowValue + highValue) / 2, highValue].map((v, i) => <g key={i}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)" />
        <text x={left - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--ink-2)">{showMetric(v)}</text>
      </g>)}
      <line x1={x(point.steps)} x2={x(point.steps)} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="3 4" />
      {selected.points.map((p, i) => p[item.key] === null ? null : <circle key={i} cx={x(p.steps)} cy={y(p[item.key] as number)} r="2" fill="var(--viz-1)" />)}
      {selectedValue !== null && <circle cx={x(point.steps)} cy={y(selectedValue)} r="4.5" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="1" />}
      <text x={left} y="145" fontSize="12" fill="var(--ink-2)">0</text>
      <text x={right} y="145" textAnchor="end" fontSize="12" fill="var(--ink-2)">{num(end, 0)} {en ? 'steps' : 'pasos'}</text>
    </svg>
  </div>;
}

export default function FailureSignatures({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [caseIndex, setCaseIndex] = useState('0');
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Intervention | ''>('');
  const [revealed, setRevealed] = useState(false);
  const [scale, setScale] = useState<'common' | 'individual'>('common');
  const choices = interventionChoices(en);
  const metrics = metricLabels(en);
  const complete = CASES.length === choices.length
    && choices.every(choice => CASES.filter(c => c.intervention === choice.value).length === 1)
    && CASES.every(c => c.points.length > 1 && c.points.every((p, i) =>
      Number.isFinite(p.steps) && p.steps > 0 && (i === 0 || p.steps > c.points[i - 1].steps)
      && (['kl', 'clip', 'entropy', 'grad', 'valueMse'] as Metric[]).every(key => p[key] !== null && Number.isFinite(p[key]))
      && (p.ev === null || Number.isFinite(p.ev))));
  if (!complete) return <Widget><p>{en ? "The final recorded series for this lab are unavailable." : "Las series definitivas del laboratorio aún no están disponibles."}</p></Widget>;
  const selected = CASES[Number(caseIndex)];
  const safeIndex = Math.min(index, selected.points.length - 1);
  const current = selected.points[safeIndex];
  const actual = choices.find(c => c.value === selected.intervention)!;
  const ambiguous = selected.intervention === 'control' || selected.intervention === 'no_trunc_bootstrap';
  const compatible = answer === selected.intervention || (ambiguous && (answer === 'control' || answer === 'no_trunc_bootstrap'));
  const reset = () => { setCaseIndex('0'); setIndex(0); setAnswer(''); setRevealed(false); setScale('common'); };
  return <Widget layout="bottom" onReset={reset}
    hint={en ? "Examine the measurements, choose the intervention you think was applied, and check the experiment label." : "Examina las mediciones y elige la intervención que crees que se aplicó. Después comprueba la etiqueta del experimento."}
    controls={<>
      <Select label={en ? "Anonymous run" : "Ejecución anónima"} value={caseIndex} options={CASES.map((_, i) => ({ value: String(i), label: (en ? `Case ${String.fromCharCode(65 + i)}` : `Caso ${String.fromCharCode(65 + i)}`) }))} onChange={v => { setCaseIndex(v); setIndex(0); setAnswer(''); setRevealed(false); }} />
      <Select label={en ? "Vertical scale" : "Escala vertical"} value={scale} options={[{ value: 'common', label: (en ? "Shared across all five cases" : "Común a los cinco casos") }, { value: 'individual', label: (en ? "Specific to this case" : "Individual para este caso") }]} onChange={setScale} />
      <Slider label={en ? "Recorded update" : "Actualización registrada"} min={0} max={selected.points.length - 1} step={1} value={safeIndex} onChange={setIndex} format={v => (en ? `${num(selected.points[v].steps, 0)} steps` : `${num(selected.points[v].steps, 0)} pasos`)} />
      <Select label={en ? "Your hypothesis" : "Tu hipótesis"} value={answer} options={[{ value: '', label: (en ? "Choose an intervention" : "Elige una intervención") }, ...choices]} onChange={v => { setAnswer(v); setRevealed(false); }} />
      <Button variant="primary" disabled={!answer} onClick={() => setRevealed(true)}>{en ? 'Check' : 'Comprobar'}</Button>
    </>}
    readouts={metrics.map(m => <Readout key={m.key} label={m.label} value={current[m.key] === null ? (en ? "Undefined or unrecorded" : "No definida o no registrada") : showMetric(current[m.key] as number)} />)}>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      {en ? <>Hopper-v5, training seed {selected.seed}. Each point is a recorded measurement. {scale === 'common' ? 'The vertical scale for each signal is shared across the five cases.' : 'The vertical scale is specific to this case. Compare values on the axes.'} The vertical line marks the selected update. For r = new π / old π, the approximate KL is the mean of r − 1 − log r. Diagnostics use the full batch after optimization, and the gradient norm is the minibatch average before clipping. The out-of-band fraction counts ratios outside the clipping interval.</> : <>Hopper-v5, semilla de entrenamiento {selected.seed}. Cada punto es una medición registrada. {scale === 'common' ? 'La escala vertical de cada señal es común a los cinco casos.' : 'La escala vertical se ajusta a este caso: no compares alturas entre casos.'} La línea vertical marca la actualización seleccionada. Para r = π nueva / π anterior, la KL aproximada es la media de r − 1 − log r. Los diagnósticos se miden sobre el lote completo tras optimizar; la norma es la media de los minibatches antes del recorte. La fracción fuera de banda cuenta razones fuera del intervalo de recorte, no necesariamente muestras con gradiente anulado.</>}
    </p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: '0 1rem' }}>
      {metrics.map(m => <MetricPlot en={en} key={m.key} item={m} selected={selected} index={safeIndex} scale={scale} />)}
    </div>
    {revealed && <p role="status" style={{ lineHeight: 1.5 }}>
      <strong>{compatible ? (en ? "Compatible hypothesis." : "Hipótesis compatible.") : (en ? "Your hypothesis differs from this case label." : "No coincide con la etiqueta de este caso.")}</strong> {en ? 'The intervention was:' : 'La intervención aplicada fue:'} {actual.label}. {ambiguous && (en ? "The control and the run with no bootstrap on truncation have identical curves. Neither run had a truncation for this seed, so both hypotheses are compatible with the measurements. " : "El control y la ejecución sin bootstrap al truncar tienen las mismas curvas: no hubo truncamientos en ninguna de las dos ejecuciones de esta semilla, así que ambas hipótesis son compatibles con estas mediciones. ")}{en ? "Curves can overlap, so multiple causes may explain the same anomaly." : "Las curvas pueden solaparse: por sí solas no identifican de forma única la causa de una anomalía."}
    </p>}
  </Widget>;
}
