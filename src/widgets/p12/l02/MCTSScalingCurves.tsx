import { useState } from 'react';
import { LineChart, Readout, Segmented, Slider, Widget, fmt } from '@/widgets/kit';

// Salida de las celdas «Torneo y bootstrap» y «Evaluación frente a valores externos» de p12-l02.
// Cada fila de aciertos procede de 100 posiciones de cada conjunto; los intervalos son bootstrap.
const rows = [
  { sims: 100, elo: 0, lo: 0, hi: 0, easy: 100, decisive: 86 },
  { sims: 200, elo: 76.3, lo: -12.1, hi: 174.4, easy: 100, decisive: 90 },
  { sims: 400, elo: 137.5, lo: 38.8, hi: 252.9, easy: 99, decisive: 93 },
  { sims: 800, elo: 294.8, lo: 157.8, hi: 474.6, easy: 100, decisive: 93 },
  { sims: 1600, elo: 312, lo: 172, hi: 477.8, easy: 100, decisive: 96 },
  { sims: 3200, elo: 351, lo: 212.6, hi: 507.4, easy: 100, decisive: 97 },
  { sims: 6400, elo: 375.5, lo: 242.7, hi: 563.3, easy: 100, decisive: 98 },
  { sims: 10000, elo: 459.3, lo: 320.2, hi: 656.2, easy: 100, decisive: 97 },
];
type Selection = 'both' | 'easy' | 'decisive';
type Scale = 'full' | 'detail';

export default function MCTSScalingCurves({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [index, setIndex] = useState(3);
  const [selection, setSelection] = useState<Selection>('both');
  const [scale, setScale] = useState<Scale>('full');
  const row = rows[index];
  const series = [
    ...(selection !== 'decisive' ? [{ name: en ? 'Easy endgames' : 'Finales fáciles', color: 'var(--viz-1)', points: rows.map(r => [r.sims, r.easy] as [number, number]) }] : []),
    ...(selection !== 'easy' ? [{ name: en ? 'Decisive positions' : 'Posiciones decisivas', color: 'var(--viz-2)', points: rows.map(r => [r.sims, r.decisive] as [number, number]) }] : []),
  ];
  const x = { label: en ? 'Simulations per move (log scale)' : 'Simulaciones por jugada (escala logarítmica)', log: true, domain: [100, 10000] as [number, number] };
  return <Widget layout="bottom" ariaLabel={en ? 'Tournament and oracle evaluation results' : 'Resultados del torneo y de la evaluación contra el oráculo'}
    hint={en ? 'Choose a budget and compare sets. Zooming accuracy changes the vertical scale, not the data.' : 'Elige un presupuesto y compara conjuntos. La ampliación de aciertos cambia la escala vertical, no los datos.'}
    onReset={() => { setIndex(3); setSelection('both'); setScale('full'); }}
    controls={<>
      <Slider label={en ? 'Selected budget' : 'Presupuesto seleccionado'} value={index} min={0} max={rows.length - 1} step={1}
        onChange={setIndex} format={i => String(rows[i].sims)} />
      <Segmented label={en ? 'Evaluation set' : 'Conjunto de evaluación'} value={selection} onChange={setSelection} options={[
        { value: 'both', label: en ? 'Both' : 'Ambos' }, { value: 'easy', label: en ? 'Easy' : 'Fáciles' }, { value: 'decisive', label: en ? 'Decisive' : 'Decisivas' },
      ]} />
      <Segmented label={en ? 'Accuracy axis' : 'Eje de aciertos'} value={scale} onChange={setScale} options={[
        { value: 'full', label: en ? '0 to 100%' : '0 a 100 %' }, { value: 'detail', label: en ? '80 to 100%' : '80 a 100 %' },
      ]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Simulations per move' : 'Simulaciones por jugada'} value={String(row.sims)} emphasis />
      <Readout label={en ? 'Relative Elo and interval' : 'Elo relativo e intervalo'} value={`${fmt(row.elo, 1)} [${fmt(row.lo, 1)}, ${fmt(row.hi, 1)}]`} />
      {selection !== 'decisive' && <Readout label={en ? 'Easy endgames: optimal moves' : 'Finales fáciles: jugadas óptimas'} value={`${row.easy}/100`} color="var(--viz-1)" />}
      {selection !== 'easy' && <Readout label={en ? 'Decisive positions: optimal moves' : 'Posiciones decisivas: jugadas óptimas'} value={`${row.decisive}/100`} color="var(--viz-2)" />}
    </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1.5rem', minWidth: 0 }}>
      <section aria-label={en ? 'Relative Elo and bootstrap interval' : 'Elo relativo y su intervalo de bootstrap'} style={{ minWidth: 0 }}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{en ? 'Elo against 100 simulations' : 'Elo frente a 100 simulaciones'}</strong>
        <LineChart x={x} y={{ label: en ? 'Relative Elo' : 'Elo relativo' }} height={250} marker={row.sims}
          series={[{ name: en ? 'Elo and bootstrap interval' : 'Elo e intervalo bootstrap', color: 'var(--viz-5)',
            points: rows.map(r => [r.sims, r.elo]), band: rows.map(r => [r.sims, r.lo, r.hi]) }]} />
      </section>
      <section aria-label={en ? 'Accuracy on oracle position sets' : 'Acierto en los conjuntos de posiciones del oráculo'} style={{ minWidth: 0 }}>
        <strong style={{ fontSize: 'var(--text-sm)' }}>{en ? 'Optimal moves according to oracle' : 'Jugadas óptimas según el oráculo'}</strong>
        <LineChart x={x} y={{ label: en ? 'Accuracy (%)' : 'Aciertos (%)', domain: scale === 'full' ? [0, 100] : [80, 100], format: v => `${v}%` }}
          height={250} marker={row.sims} series={series} />
      </section>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {en ? 'Data from this lesson’s tournament and evaluation cells. The band shows bootstrap intervals for relative Elo, conditional on resamples with a valid fit; the reference is fixed at zero. Each accuracy set contains 100 positions. Lines connect measured budgets for readability, not measurements between them. Selected sets do not represent all positions.' : 'Datos de las celdas del torneo y de la evaluación de esta lección. La banda muestra intervalos bootstrap del Elo relativo, condicionados a las remuestras con ajuste válido; el valor de referencia se fija en cero. Cada conjunto de acierto contiene 100 posiciones. Las líneas unen presupuestos medidos para facilitar la lectura, no son mediciones entre ellos. Los conjuntos seleccionados no representan todas las posiciones.'}
    </p>
  </Widget>;
}
