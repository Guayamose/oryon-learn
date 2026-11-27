import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2 } from '@/widgets/kit';
import data from './training-curves.json';

export default function GumbelCurves() {
  const rows = data.series;
  const budgets = useMemo(() => {
    const lower = Math.max(...rows.map(row => row.points[0].forward_examples));
    const upper = Math.min(...rows.map(row => row.points[row.points.length - 1].forward_examples));
    return [...new Set(rows.flatMap(row => row.points.map(point => point.forward_examples)))]
      .filter(value => value >= lower && value <= upper).sort((a, b) => a - b);
  }, []);
  const [index, setIndex] = useState(0);
  const budget = budgets[Math.min(index, budgets.length - 1)] ?? 0;
  const current = rows.map(row => row.points.filter(point => point.forward_examples <= budget).at(-1));
  const xmax = Math.max(...rows.flatMap(row => row.points.map(point => point.forward_examples)));
  const x = (value: number) => r2(52 + 380 * value / xmax);
  const y = (value: number) => r2(205 - 180 * value);
  const color = (method: string) => method === 'PUCT' ? 'var(--viz-1)' : 'var(--viz-2)';
  if (!budgets.length) return <Widget><p>Las cuatro curvas no tienen un intervalo común de presupuestos.</p></Widget>;
  return <Widget layout="bottom" onReset={() => setIndex(0)}
    hint="Desplaza el presupuesto. Cada lectura usa el último checkpoint disponible de esa semilla sin superar el presupuesto."
    controls={<Slider label="Presupuesto de forwards" min={0} max={Math.max(1, budgets.length - 1)} step={1}
      value={index} onChange={setIndex} format={i => num(budgets[Math.min(i, budgets.length - 1)], 0)} />}
    readouts={rows.map((row, i) => <Readout key={`${row.method}-${row.seed}`} label={`${row.method}, semilla ${row.seed}`}
      value={current[i] ? `${num(100 * current[i]!.optimal_fraction, 1)} % · gen ${current[i]!.generation} · ${num(current[i]!.forward_examples, 0)} forwards` : 'Sin evaluación'} />)}>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem' }}>
      Cada línea es una semilla, medida en las mismas 150 posiciones de validación. Las series tienen distinta duración. El eje suma posiciones procesadas en búsqueda y validación más ejemplos de entrenamiento; excluye backward, por lo que no equivale a FLOPs totales.
    </p>
    <svg viewBox="0 0 460 245" role="img" aria-label="Porcentaje de jugadas óptimas frente a ejemplos evaluados por la red" style={{ width: '100%', maxWidth: 700, display: 'block', margin: 'auto' }}>
      {[0, 0.5, 1].map(value => <g key={value}><line x1="52" x2="432" y1={y(value)} y2={y(value)} stroke="var(--viz-grid)" />
        <text x="44" y={y(value) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{100 * value}%</text></g>)}
      <line x1={x(budget)} x2={x(budget)} y1="25" y2="205" stroke="var(--ink-2)" strokeDasharray="4 4" />
      {rows.map(row => <polyline key={`${row.method}-${row.seed}`} fill="none" stroke={color(row.method)} strokeWidth="2"
        strokeDasharray={row.seed ? '5 4' : undefined}
        points={row.points.map(point => `${x(point.forward_examples)},${y(point.optimal_fraction)}`).join(' ')} />)}
      <text x="52" y="226" fill="var(--ink-2)" fontSize="12">0</text>
      <text x="432" y="226" textAnchor="end" fill="var(--ink-2)" fontSize="12">{num(xmax, 0)} forwards</text>
    </svg>
    <Legend items={[
      { label: 'PUCT, dos semillas', color: 'var(--viz-1)', kind: 'line' },
      { label: 'Gumbel, dos semillas', color: 'var(--viz-2)', kind: 'line' },
    ]} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>Trazo continuo: semilla 0; discontinuo: semilla 1. Las lecturas son porcentajes en el conjunto de validación, no una cota de incertidumbre entre entrenamientos.</div>
  </Widget>;
}
