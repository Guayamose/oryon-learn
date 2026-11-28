import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Legend, Parametric, Plot, PointMark, Polygon, Segmented, Widget, num, type Vec2 } from '@/widgets/kit';
import experiment from './topology-trained.json';

const displayProbability = (value: number) => value < 0.0001 ? value.toExponential(3) : num(value, 6);

/** Tres ajustes RealNVP reales a mezclas de gaussianas. */
export default function TrainedTopology({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [selected, setSelected] = useState('1');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const row = experiment.rows[Number(selected)];
  const band = experiment.bridge_halfwidth;
  return <Widget locale={locale} layout="bottom" hint={en ? "Separate the means and compare the flow’s bridge frequency with the target’s analytic probability mass." : "Compara la frecuencia del puente con la masa analítica del objetivo al separar sus medias."} onReset={() => setSelected('1')}
    controls={<Segmented label={en ? "Positions of the means ±a" : "Posición de las medias ±a"} value={selected} onChange={setSelected} options={experiment.rows.map((r, i) => ({ value: String(i), label: `a = ${num(r.a, 1)}` }))} />}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Flow bridge frequency</> : <>Puente del flujo, frecuencia</>}</span><br /><strong>{displayProbability(row.bridge_probability)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? <>95% Wilson interval</> : <>Intervalo Wilson 95 %</>}</span><br /><strong>[{displayProbability(row.bridge_wilson_95[0])}, {displayProbability(row.bridge_wilson_95[1])}]</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Exact target bridge mass</> : <>Puente del objetivo, masa exacta</>}</span><br /><strong>{displayProbability(row.target_bridge_probability)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Generation log |det J| at the center</> : <>log |det J| de generación en el centro</>}</span><br /><strong>{num(row.center_forward_logdet, 4)}</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? <>The plot shows 256 generated samples. The shaded strip marks |x₁| &lt; {num(band, 2)}. Each circle marks one component’s standard deviation.</> : <>256 muestras generadas; la franja sombreada marca |x₁| &lt; {num(band, 2)}. Los círculos indican una desviación típica de cada componente, no su soporte.</>}</p>
      <div style={{ maxWidth: 620, margin: '0 auto' }}>{mounted ? <Plot x={[-4, 4]} y={[-2.5, 2.5]} height={300} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Samples from a fitted RealNVP and target regions" : "Muestras de un RealNVP entrenado y regiones del objetivo"}>
        <Polygon points={[[-band, -2.5], [band, -2.5], [band, 2.5], [-band, 2.5]]} fill="var(--viz-3)" fillOpacity={0.1} stroke="var(--line)" />
        {[-1, 1].map(sign => <Parametric key={sign} f={t => [sign * row.a + experiment.component_sigma * Math.cos(t), experiment.component_sigma * Math.sin(t)]} color="var(--viz-2)" width={2} closed />)}
        {row.sample_points.map((p, i) => <PointMark key={i} at={p as Vec2} color="var(--viz-1)" r={2.5} />)}
      </Plot> : <div style={{ height: 300 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Flow samples" : 'Muestras del flujo'), color: 'var(--viz-1)' }, { label: (en ? "One-standard-deviation circles" : 'Círculos de una desviación típica'), color: 'var(--viz-2)', kind: 'line' }, { label: (en ? "Bridge strip" : 'Franja del puente'), color: 'var(--viz-3)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>Three separate RealNVP fits use {experiment.layer_count} layers, {experiment.hidden_dim} hidden units, {experiment.steps} steps, and batch size {experiment.batch_size}. Each uses {experiment.train_count} training examples and {experiment.test_count} test examples. The means are (±a, 0) and each component has covariance 0.35² I. The seeds are 1221 for initialization, {experiment.train_seed} for training, {experiment.test_seed} for testing, {experiment.batch_seed} for minibatches, and {experiment.base_seed} for latents. The fits share seeds and latents so the separations can be compared. In this fit the mean test NLL goes from {num(row.nll_test_before, 3)} to {num(row.nll_test, 3)} nats. Source: train-topology.py and topology-trained.json, based on the previous lesson’s RealNVP.</> : <>Tres ajustes por separado de RealNVP con {experiment.layer_count} capas y {experiment.hidden_dim} unidades ocultas, {experiment.steps} pasos y lote {experiment.batch_size}. En cada caso se usan {experiment.train_count} ejemplos de entrenamiento y {experiment.test_count} de test; las medias son (±a, 0) y cada componente tiene covarianza 0,35² I. Las semillas son 1221 para la inicialización, {experiment.train_seed} para entrenamiento, {experiment.test_seed} para test, {experiment.batch_seed} para lotes y {experiment.base_seed} para latentes. Los ajustes comparten semillas y latentes para facilitar la comparación entre separaciones. La NLL media de test de este ajuste pasa de {num(row.nll_test_before, 3)} a {num(row.nll_test, 3)} nats. Procedencia: train-topology.py y topology-trained.json, a partir del RealNVP de la lección anterior.</>}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>There are {row.bridge_count} hits in the full strip out of {row.bridge_n} independent samples. The reported uncertainty uses a Wilson interval. The plot shows the first 256 samples. The target mass is calculated analytically for the same strip. The log determinant is local to the noise-to-data map and is evaluated at the latent point that maps to the origin. Its sign and magnitude depend on the fit. The measured frequency alone cannot establish zero probability. Both Gaussians have positive density throughout the plane, so the mixture has full support even when the bridge is tiny. The analytical comparison shows the exact obstruction for disconnected support.</> : <>La frecuencia usa {row.bridge_count} de {row.bridge_n} muestras independientes en toda la franja y su intervalo Wilson; la figura enseña solo las primeras 256. La masa del objetivo se calcula analíticamente para la misma franja. El logdet es local del mapa ruido a datos en el latente que llega al origen, y su signo y magnitud dependen del ajuste: no se supone grande. Una frecuencia medida no demuestra probabilidad cero. Ambas gaussianas tienen densidad positiva en todo el plano; su mezcla tiene soporte completo, aunque su puente pueda ser diminuto. Para la obstrucción exacta, consulta la comparación analítica con soporte desconectado.</>}</p>
    </div>
  </Widget>;
}
