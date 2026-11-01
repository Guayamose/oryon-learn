import { useEffect, useState } from 'react';
import { Legend, Parametric, Plot, PointMark, Polygon, Segmented, Widget, num, type Vec2 } from '@/widgets/kit';
import experiment from './topology-trained.json';

const displayProbability = (value: number) => value < 0.0001 ? value.toExponential(3) : num(value, 6);

/** Tres ajustes RealNVP reales a mezclas de gaussianas. */
export default function TrainedTopology() {
  const [selected, setSelected] = useState('1');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const row = experiment.rows[Number(selected)];
  const band = experiment.bridge_halfwidth;
  return <Widget layout="bottom" hint="Compara la frecuencia del puente con la masa analítica del objetivo al separar sus medias." onReset={() => setSelected('1')}
    controls={<Segmented label="Posición de las medias ±a" value={selected} onChange={setSelected} options={experiment.rows.map((r, i) => ({ value: String(i), label: `a = ${num(r.a, 1)}` }))} />}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>Puente del flujo, frecuencia</span><br /><strong>{displayProbability(row.bridge_probability)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Intervalo Wilson 95 %</span><br /><strong>[{displayProbability(row.bridge_wilson_95[0])}, {displayProbability(row.bridge_wilson_95[1])}]</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Puente del objetivo, masa exacta</span><br /><strong>{displayProbability(row.target_bridge_probability)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>log |det J| de generación en el centro</span><br /><strong>{num(row.center_forward_logdet, 4)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>256 muestras generadas; la franja sombreada marca |x₁| &lt; {num(band, 2)}. Los círculos indican una desviación típica de cada componente, no su soporte.</p>
      <div style={{ maxWidth: 620, margin: '0 auto' }}>{mounted ? <Plot x={[-4, 4]} y={[-2.5, 2.5]} height={300} equal xLabel="x₁" yLabel="x₂" ariaLabel="Muestras de un RealNVP entrenado y regiones del objetivo">
        <Polygon points={[[-band, -2.5], [band, -2.5], [band, 2.5], [-band, 2.5]]} fill="var(--viz-3)" fillOpacity={0.1} stroke="var(--line)" />
        {[-1, 1].map(sign => <Parametric key={sign} f={t => [sign * row.a + experiment.component_sigma * Math.cos(t), experiment.component_sigma * Math.sin(t)]} color="var(--viz-2)" width={2} closed />)}
        {row.sample_points.map((p, i) => <PointMark key={i} at={p as Vec2} color="var(--viz-1)" r={2.5} />)}
      </Plot> : <div style={{ height: 300 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: 'Muestras del flujo', color: 'var(--viz-1)' }, { label: 'Círculos de una desviación típica', color: 'var(--viz-2)', kind: 'line' }, { label: 'Franja del puente', color: 'var(--viz-3)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>Tres ajustes por separado de RealNVP con {experiment.layer_count} capas y {experiment.hidden_dim} unidades ocultas, {experiment.steps} pasos y lote {experiment.batch_size}. En cada caso se usan {experiment.train_count} ejemplos de entrenamiento y {experiment.test_count} de test; las medias son (±a, 0) y cada componente tiene covarianza 0,35² I. Las semillas son 1221 para la inicialización, {experiment.train_seed} para entrenamiento, {experiment.test_seed} para test, {experiment.batch_seed} para lotes y {experiment.base_seed} para latentes. Los ajustes comparten semillas y latentes para facilitar la comparación entre separaciones. La NLL media de test de este ajuste pasa de {num(row.nll_test_before, 3)} a {num(row.nll_test, 3)} nats. Procedencia: train-topology.py y topology-trained.json, a partir del RealNVP de la lección anterior.</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>La frecuencia usa {row.bridge_count} de {row.bridge_n} muestras independientes en toda la franja y su intervalo Wilson; la figura enseña solo las primeras 256. La masa del objetivo se calcula analíticamente para la misma franja. El logdet es local del mapa ruido a datos en el latente que llega al origen, y su signo y magnitud dependen del ajuste: no se supone grande. Una frecuencia medida no demuestra probabilidad cero. Ambas gaussianas tienen densidad positiva en todo el plano; su mezcla tiene soporte completo, aunque su puente pueda ser diminuto. Para la obstrucción exacta, consulta la comparación analítica con soporte desconectado.</p>
    </div>
  </Widget>;
}
