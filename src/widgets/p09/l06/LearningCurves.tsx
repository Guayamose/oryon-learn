import { useState } from 'react';
import { Widget, Slider, Select, Toggle, Legend, num, r2 } from '@/widgets/kit';

type Method = 'ppo-own' | 'sac-own' | 'sac-cleanrl';
type Summary = { scores: number[]; iqm: number; ci95_percentile: [number, number]; actor_checkpoint_steps?: number[] };
type StepRow = { steps: number; methods: Record<Method, Summary> };
type ClockRow = { elapsed_minutes: number; methods: Record<Method, Summary> };
type Dataset = { step_curves: StepRow[]; clock_curves: ClockRow[]; clock_common_domain_minutes: [number, number] };
const imported = import.meta.glob<Dataset>('./curves.json', { eager: true, import: 'default' });
const dataset = imported['./curves.json'];
const methods: { key: Method; label: string; color: string }[] = [
  { key: 'ppo-own', label: 'PPO propio', color: 'var(--viz-1)' },
  { key: 'sac-own', label: 'SAC propio', color: 'var(--viz-3)' },
  { key: 'sac-cleanrl', label: 'SAC CleanRL', color: 'var(--viz-2)' },
];
const significant = (value: number) => value.toPrecision(5).replace('-', '−');
const axisValue = (value: number) => Math.abs(value) >= 10000 ? value.toExponential(1).replace('-', '−') : num(value, 0);
const validSummary = (s: Summary | undefined, clock: boolean) => !!s && s.scores.length === 5 && s.scores.every(Number.isFinite)
  && Number.isFinite(s.iqm) && s.ci95_percentile.length === 2 && s.ci95_percentile.every(Number.isFinite)
  && s.ci95_percentile[0] <= s.ci95_percentile[1]
  && (!clock || (!!s.actor_checkpoint_steps && s.actor_checkpoint_steps.length === 5 && s.actor_checkpoint_steps.every(Number.isFinite)));
const validDataset = (data: Dataset | undefined): data is Dataset => !!data && data.step_curves.length === 11
  && data.step_curves.every((row, i) => row.steps === i * 100000 && methods.every(m => validSummary(row.methods[m.key], false)))
  && data.clock_curves.length > 0 && data.clock_common_domain_minutes.length === 2
  && data.clock_common_domain_minutes.every(Number.isInteger) && data.clock_common_domain_minutes[0] <= data.clock_common_domain_minutes[1]
  && data.clock_curves[0].elapsed_minutes === data.clock_common_domain_minutes[0]
  && data.clock_curves[data.clock_curves.length - 1].elapsed_minutes === data.clock_common_domain_minutes[1]
  && data.clock_curves.every((row, i) => Number.isInteger(row.elapsed_minutes) && (i === 0 || row.elapsed_minutes > data.clock_curves[i - 1].elapsed_minutes)
    && methods.every(m => validSummary(row.methods[m.key], true)));

export default function LearningCurves() {
  const [axis, setAxis] = useState<'steps' | 'clock'>('steps');
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState<Record<Method, boolean>>({ 'ppo-own': true, 'sac-own': true, 'sac-cleanrl': true });
  const reset = () => { setAxis('steps'); setIndex(0); setVisible({ 'ppo-own': true, 'sac-own': true, 'sac-cleanrl': true }); };
  if (!validDataset(dataset)) return <Widget><p>Las curvas finales aún no están disponibles.</p></Widget>;
  const rows = axis === 'steps' ? dataset.step_curves : dataset.clock_curves;
  const safeIndex = Math.min(index, rows.length - 1);
  const current = rows[safeIndex];
  const coordinate = (row: StepRow | ClockRow) => 'steps' in row ? row.steps : row.elapsed_minutes;
  const xValues = rows.map(coordinate);
  const all = rows.flatMap(row => methods.flatMap(m => [row.methods[m.key].iqm, ...row.methods[m.key].ci95_percentile]));
  const min = Math.min(...all), max = Math.max(...all), padding = Math.max(1, (max - min) * 0.08);
  const left = 72, right = 430, top = 20, bottom = 200;
  const span = xValues[xValues.length - 1] - xValues[0];
  const x = (v: number) => r2(span === 0 ? (left + right) / 2 : left + (right - left) * (v - xValues[0]) / span);
  const y = (v: number) => r2(bottom - (bottom - top) * (v - (min - padding)) / (max - min + 2 * padding));
  const label = (v: number) => axis === 'steps' ? `${num(v, 0)} pasos` : `${num(v, 0)} min`;
  return <Widget layout="bottom" onReset={reset}
    hint="Cambia el eje, elige métodos y desplaza la posición para consultar los intervalos y los pasos de cada actor."
    controls={<>
      <Select label="Eje horizontal" value={axis} options={[{ value: 'steps', label: 'Pasos de entorno' }, { value: 'clock', label: 'Reloj observado' }]} onChange={v => { setAxis(v); setIndex(0); }} />
      {methods.map(m => <Toggle key={m.key} label={m.label} checked={visible[m.key]} color={m.color} onChange={v => setVisible(s => ({ ...s, [m.key]: v }))} />)}
      <Slider label="Posición registrada" value={safeIndex} min={0} max={Math.max(1, rows.length - 1)} step={1} disabled={rows.length === 1} onChange={setIndex} format={v => label(coordinate(rows[Math.min(v, rows.length - 1)]))} />
    </>}
    readouts={methods.filter(m => visible[m.key]).map(m => {
      const s = current.methods[m.key];
      return <div key={m.key} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.15rem 0.4rem', maxWidth: '100%', fontSize: '0.82rem', color: 'var(--ink-2)' }}>
        <span><span aria-hidden="true" style={{ color: m.color }}>■ </span>{m.label}</span>
        <span style={{ fontFamily: 'var(--font-mono)' }}>{significant(s.iqm)}</span>
        <span style={{ fontFamily: 'var(--font-mono)' }}>[{significant(s.ci95_percentile[0])},</span>
        <span style={{ fontFamily: 'var(--font-mono)' }}>{significant(s.ci95_percentile[1])}]</span>
      </div>;
    })}>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem', lineHeight: 1.5 }}>
      HalfCheetah-v5: cada punto resume cinco actores y la puntuación de cada actor es la media de cinco episodios. Las lecturas muestran IQM [intervalo bootstrap puntual al 95 %]; las barras no son bandas simultáneas. {axis === 'steps' ? 'Se muestran únicamente los checkpoints evaluados.' : 'En cada minuto entero se usa el último checkpoint ya evaluado de cada actor; las marcas consecutivas sin cambios se compactan. Un checkpoint se refleja como muy tarde en la siguiente marca de minuto.'}
    </p>
    <svg viewBox="0 0 460 245" role="img" aria-label={axis === 'steps' ? 'IQM por pasos de entorno' : 'IQM por tiempo de reloj observado'} style={{ width: '100%', maxWidth: 700, display: 'block', margin: '0 auto' }}>
      {[min, (min + max) / 2, max].map((v, i) => <g key={i}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--viz-grid)" />
        <text x={left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--ink-2)">{axisValue(v)}</text>
      </g>)}
      <line x1={x(coordinate(current))} x2={x(coordinate(current))} y1={top} y2={bottom} stroke="var(--ink-2)" strokeDasharray="4 4" />
      {methods.filter(m => visible[m.key]).map(m => <g key={m.key}>
        {axis === 'clock' && <path d={rows.map((row, i) => `${i ? `H${x(coordinate(row))} V` : 'M' + x(coordinate(row)) + ','}${y(row.methods[m.key].iqm)}`).join(' ')} fill="none" stroke={m.color} strokeWidth="2" />}
        {axis === 'steps' && rows.map((row, i) => <circle key={i} cx={x(coordinate(row))} cy={y(row.methods[m.key].iqm)} r="3" fill={m.color} />)}
        <line x1={x(coordinate(current))} x2={x(coordinate(current))} y1={y(current.methods[m.key].ci95_percentile[0])} y2={y(current.methods[m.key].ci95_percentile[1])} stroke={m.color} strokeWidth="3" />
        <circle cx={x(coordinate(current))} cy={y(current.methods[m.key].iqm)} r="5" fill={m.color} stroke="var(--surface)" strokeWidth="1.5" />
      </g>)}
      {span === 0 ? <text x={(left + right) / 2} y="220" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{label(xValues[0])}</text> : <>
        <text x={left} y="220" fontSize="12" fill="var(--ink-2)">{label(xValues[0])}</text>
        <text x={right} y="220" textAnchor="end" fontSize="12" fill="var(--ink-2)">{label(xValues[xValues.length - 1])}</text>
      </>}
      <text x={(left + right) / 2} y="242" textAnchor="middle" fontSize="13" fill="var(--ink-2)">{axis === 'steps' ? 'Pasos de entorno' : 'Minutos transcurridos'}</text>
    </svg>
    <Legend items={methods.filter(m => visible[m.key]).map(m => ({ label: m.label, color: m.color, kind: 'line' as const }))} />
    {axis === 'clock' && <div style={{ fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--ink-2)', marginTop: '0.5rem' }}>
      {methods.some(m => visible[m.key]) ? `Checkpoints disponibles en esta posición, en orden de semilla 0 a 4: ${methods.filter(m => visible[m.key]).map(m => `${m.label}: ${current.methods[m.key].actor_checkpoint_steps!.map(v => num(v, 0)).join(', ')}`).join('; ')}.` : 'Activa al menos un método para consultar sus checkpoints.'}
      {' '}El reloj incluye evaluación y guardado y se observó durante una sesión con recursos compartidos; es una aproximación a minutos enteros, no una medida universal de velocidad.
    </div>}
  </Widget>;
}
