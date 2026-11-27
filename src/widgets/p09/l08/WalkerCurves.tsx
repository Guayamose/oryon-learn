import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';
import measurements from './walker-curves.json';

type Kind = 'force' | 'noise' | 'mass';
type Metric = 'return' | 'fall';
type Row = typeof measurements[number];
const values: Record<Kind, number[]> = { force: [0, 50, 100, 200], noise: [0, .01, .05, .1], mass: [.5, 1, 1.5, 2] };
const titles: Record<Kind, string> = { force: 'Fuerza máxima (N)', noise: 'Desviación de ruido', mass: 'Masa e inercia del torso' };

export default function WalkerCurves() {
  const [kind, setKind] = useState<Kind>('force');
  const [metric, setMetric] = useState<Metric>('return');
  const [index, setIndex] = useState(0);
  const curves = useMemo(() => ['PPO', 'SAC'].map(algorithm => ({ algorithm,
    points: values[kind].map(magnitude => {
      const isReference = (kind === 'noise' && magnitude === 0) || (kind === 'mass' && magnitude === 1);
      const row = measurements.find(item => item.algorithm === algorithm &&
        item.kind === (isReference ? 'force' : kind) && item.magnitude === (isReference ? 0 : magnitude));
      if (!row) throw new Error(`Falta la condición ${algorithm} ${kind} ${magnitude}`);
      return { magnitude, row: row as Row };
    }),
  })), [kind]);
  const limits = curves.flatMap(curve => curve.points.flatMap(({ row }) =>
    metric === 'return' ? [...row.interval95, row.mean_return] : [...row.fall_wilson95, row.fall_rate]));
  const minimum = metric === 'fall' ? 0 : Math.min(...limits);
  const maximum = metric === 'fall' ? 1 : Math.max(...limits);
  const span = Math.max(maximum - minimum, 1e-6);
  const x = (i: number) => {
    const domain = values[kind];
    return r2(66 + 336 * (domain[i] - domain[0]) / (domain[domain.length - 1] - domain[0]));
  };
  const y = (value: number) => r2(208 - 158 * (value - minimum) / span);
  const color = (algorithm: string) => algorithm === 'PPO' ? 'var(--viz-1)' : 'var(--viz-2)';
  const chosen = Math.min(index, values[kind].length - 1);
  return <Widget layout="bottom" onReset={() => { setKind('force'); setMetric('return'); setIndex(0); }}
    hint="Selecciona una perturbación y compara dos políticas congeladas sobre las mismas semillas de evaluación."
    controls={<>
      <Segmented label="Perturbación" value={kind} onChange={value => { setKind(value); setIndex(0); }} options={[
        { value: 'force', label: 'Fuerza' }, { value: 'noise', label: 'Ruido' }, { value: 'mass', label: 'Masa' },
      ]} />
      <Segmented label="Medida" value={metric} onChange={setMetric} options={[
        { value: 'return', label: 'Retorno' }, { value: 'fall', label: 'Caídas' },
      ]} />
      <Slider label={titles[kind]} min={0} max={values[kind].length - 1} step={1} value={chosen}
        onChange={setIndex} format={value => num(values[kind][value], kind === 'noise' ? 2 : 1)} />
    </>}
    readouts={curves.map(curve => {
      const row = curve.points[chosen].row;
      return <Readout key={curve.algorithm} label={curve.algorithm}
        value={metric === 'return' ? num(row.mean_return, 1) : `${num(row.fall_rate * 100, 1)} %`} />;
    })}>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem' }}>
      Una política entrenada por algoritmo y 30 episodios por condición. Las barras son intervalos de episodios: bootstrap para retorno y Wilson para caídas. No miden variación entre entrenamientos.
    </p>
    <svg viewBox="0 0 470 250" role="img" aria-label="Curvas de robustez de dos políticas y sus intervalos" style={{ width: '100%', maxWidth: 700, display: 'block', margin: 'auto' }}>
      {[0, .5, 1].map(t => { const value = minimum + t * span; return <g key={t}>
        <line x1="66" x2="402" y1={y(value)} y2={y(value)} stroke="var(--viz-grid)" />
        <text x="58" y={y(value) + 5} textAnchor="end" fill="var(--ink-2)" fontSize="15">{metric === 'fall' ? `${num(value * 100, 0)}%` : num(value, 0)}</text>
      </g>; })}
      <line x1={x(chosen)} x2={x(chosen)} y1="36" y2="208" stroke="var(--ink-3)" strokeDasharray="4 4" />
      {curves.map(curve => <g key={curve.algorithm}>
        <polyline fill="none" stroke={color(curve.algorithm)} strokeWidth="2.5" points={curve.points.map(({ row }, i) => `${x(i)},${y(metric === 'return' ? row.mean_return : row.fall_rate)}`).join(' ')} />
        {curve.points.map(({ row }, i) => {
          const bounds = metric === 'return' ? row.interval95 : row.fall_wilson95;
          const value = metric === 'return' ? row.mean_return : row.fall_rate;
          return <g key={i} stroke={color(curve.algorithm)}><line x1={x(i)} x2={x(i)} y1={y(bounds[0])} y2={y(bounds[1])} strokeWidth="2" />
            <circle cx={x(i)} cy={y(value)} r="4" fill={color(curve.algorithm)} /></g>;
        })}
      </g>)}
      {values[kind].map((value, i) => kind === 'noise' && i === 1 ? null : <text key={value} x={x(i)} y="230" textAnchor="middle" fill="var(--ink-2)" fontSize="15">{num(value, kind === 'noise' ? 2 : 1)}</text>)}
    </svg>
    <Legend items={[{ label: 'PPO', color: 'var(--viz-1)', kind: 'line' }, { label: 'SAC', color: 'var(--viz-2)', kind: 'line' }]} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0 0.75rem 0.5rem' }}>
      El punto nominal de ruido y masa reutiliza la misma evaluación sin perturbación. En ruido, el punto 0.01 no tiene etiqueta en el eje para evitar solapes; selecciónalo para leerlo. Una banda bootstrap puede degenerar si las observaciones son idénticas; estos resultados no establecen un ranking universal.
    </div>
  </Widget>;
}
