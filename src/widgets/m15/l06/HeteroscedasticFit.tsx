import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Polygon, Readout, Segmented, Slider, Widget, num, rng, useNarrow, type Vec2 } from '@/widgets/kit';

type Method = 'mse' | 'nll' | 'beta';
type Sample = { x: number; y: number; train: boolean };
type Fit = { mean: number[]; logvar: number[]; constantVariance: number; low: number; high: number; observed: number };
const meanTruth = (x: number) => x * x;
const noise = (x: number) => 0.08 + 0.7 * ((x + 1) / 2) ** 2;
const random = rng(42);
const DATA: Sample[] = Array.from({ length: 120 }, (_, i) => {
  const x = -1 + 2 * i / 119;
  return { x, y: meanTruth(x) + noise(x) * random.normal(), train: i % 3 !== 0 };
});
const TRAIN = DATA.filter((p) => p.train);
const TEST = DATA.filter((p) => !p.train);
const features = (x: number) => [1, x, x * x, x * x * x];
const dot = (a: number[], b: number[]) => a.reduce((total, value, i) => total + value * b[i], 0);
const mu = (x: number, theta: number[]) => theta[0] + theta[1] * x;
// Esta parametrización limita s = log σ² entre −3 y 3; el gradiente incluye su derivada.
const logVariance = (x: number, params: number[]) => 3 * Math.tanh(dot(params, features(x)) / 3);

/** SGD de lote completo con las mismas muestras, paso e inicialización en los tres casos. */
function fit(method: Method, steps: number, beta: number): Fit {
  const theta = [0, 0];
  const varianceWeights = [0, 0, 0, 0];
  const eta = 0.08;
  for (let step = 0; step < steps; step++) {
    const gradMean = [0, 0];
    const gradVariance = [0, 0, 0, 0];
    for (const point of TRAIN) {
      const phi = features(point.x);
      const residual = mu(point.x, theta) - point.y;
      const tanh = Math.tanh(dot(varianceWeights, phi) / 3);
      const s = 3 * tanh;
      const precision = Math.exp(-s);
      // En β-NLL esta ponderación se trata como constante en el backward.
      const weight = method === 'beta' ? Math.exp(beta * s) : 1;
      const dMean = method === 'mse' ? residual : weight * residual * precision;
      const dRaw = method === 'mse' ? 0 : weight * 0.5 * (1 - residual * residual * precision) * (1 - tanh * tanh);
      gradMean[0] += dMean / TRAIN.length;
      gradMean[1] += dMean * point.x / TRAIN.length;
      for (let j = 0; j < 4; j++) gradVariance[j] += dRaw * phi[j] / TRAIN.length;
    }
    for (let j = 0; j < 2; j++) theta[j] -= eta * gradMean[j];
    for (let j = 0; j < 4; j++) varianceWeights[j] -= eta * gradVariance[j];
  }
  // MSE no aprende una varianza; su banda usa la varianza global de residuos de entrenamiento.
  const constantVariance = Math.max(1e-8, TRAIN.reduce((sum, p) => sum + (mu(p.x, theta) - p.y) ** 2, 0) / TRAIN.length);
  const low = TEST.filter((p) => p.x < 0);
  const high = TEST.filter((p) => p.x >= 0);
  const truthRMSE = (points: Sample[]) => Math.sqrt(points.reduce((sum, p) => sum + (mu(p.x, theta) - meanTruth(p.x)) ** 2, 0) / points.length);
  const observed = Math.sqrt(TEST.reduce((sum, p) => sum + (mu(p.x, theta) - p.y) ** 2, 0) / TEST.length);
  return { mean: theta, logvar: varianceWeights, constantVariance, low: truthRMSE(low), high: truthRMSE(high), observed };
}

const varianceAt = (x: number, result: Fit, method: Method) => method === 'mse' ? result.constantVariance : Math.exp(logVariance(x, result.logvar));
const names: Record<Method, string> = { mse: 'MSE', nll: 'NLL', beta: 'β-NLL' };

export default function HeteroscedasticFit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [method, setMethod] = useState<Method>('nll');
  const [steps, setSteps] = useState(1500);
  const [beta, setBeta] = useState(0.5);
  const narrow = useNarrow();
  const fits = useMemo(() => ({ mse: fit('mse', steps, beta), nll: fit('nll', steps, beta), beta: fit('beta', steps, beta) }), [steps, beta]);
  const chosen = fits[method];
  const xgrid = Array.from({ length: 101 }, (_, i) => -1 + 2 * i / 100);
  const predicted: Vec2[] = xgrid.map((x) => [x, mu(x, chosen.mean)]);
  const reference: Vec2[] = xgrid.map((x) => [x, meanTruth(x)]);
  const top: Vec2[] = xgrid.map((x) => [x, mu(x, chosen.mean) + Math.sqrt(varianceAt(x, chosen, method))]);
  const bottom: Vec2[] = xgrid.map((x) => [x, mu(x, chosen.mean) - Math.sqrt(varianceAt(x, chosen, method))]);
  const values = [...DATA.map((p) => p.y), ...top.map((p) => p[1]), ...bottom.map((p) => p[1])];
  const yMin = Math.min(...values) - 0.2;
  const yMax = Math.max(...values) + 0.2;

  return <Widget
    hint={en ? 'Switch the loss and compare the mean and band. Noise increases to the right; also observe the metrics by region.' : 'Alterna la pérdida y compara la media y la banda. El ruido crece hacia la derecha; observa también las métricas separadas por zona.'}
    onReset={() => { setMethod('nll'); setSteps(1500); setBeta(0.5); }}
    controls={<>
      <Segmented label={en ? 'Training objective' : 'Objetivo de entrenamiento'} value={method} onChange={setMethod} options={[
        { value: 'mse', label: 'MSE' }, { value: 'nll', label: 'NLL' }, { value: 'beta', label: 'β-NLL' },
      ]} />
      <Slider label={en ? 'SGD steps' : 'Pasos de SGD'} min={0} max={1500} step={100} value={steps} onChange={setSteps} />
      <Slider label={en ? 'β-NLL weighting β' : 'Ponderación β de β-NLL'} min={0} max={1} step={0.1} value={beta} onChange={setBeta} />
    </>}
    readouts={<>
      <Readout label={en ? 'Displayed model' : 'Modelo mostrado'} value={names[method]} />
      <Readout label={en ? 'RMSE of test observations' : 'RMSE de observaciones de prueba'} value={num(chosen.observed, 3)} />
      <Readout label={en ? 'Training / test examples' : 'Ejemplos de entrenamiento / prueba'} value={`${TRAIN.length} / ${TEST.length}`} />
    </>}
  >
    <div style={{ color: 'var(--ink-2)', fontSize: '0.75rem', margin: '0.5rem 0.75rem 0' }}>{en ? 'Horizontal axis: x · vertical axis: observation y' : 'Eje horizontal: x · eje vertical: observación y'}</div>
    <Plot x={[-1.1, 1.1]} y={[yMin, yMax]} equal={false} height={narrow ? 290 : 380} grid="major" ariaLabel={en ? 'Synthetic data, fitted mean and one-standard-deviation band' : 'Datos sintéticos, media ajustada y banda de una desviación típica'}>
      <Polygon points={[...top, ...bottom.slice().reverse()]} fill="var(--viz-1)" fillOpacity={0.16} stroke="none" width={0} />
      <Curve points={reference} color="var(--ink-2)" dashed width={2} />
      <Curve points={predicted} color="var(--viz-1)" width={2.5} />
      {DATA.map((p, i) => <PointMark key={i} at={[p.x, p.y]} color={p.train ? 'var(--ink-3)' : 'var(--viz-2)'} r={p.train ? 2.3 : 3} />)}
    </Plot>
    <Legend items={[
      { label: en ? 'True synthetic mean' : 'Media real sintética', color: 'var(--ink-2)', kind: 'dash' },
      { label: en ? 'Fitted mean' : 'Media ajustada', color: 'var(--viz-1)', kind: 'line' },
      { label: en ? 'Mean ± one deviation' : 'Media ± una desviación', color: 'var(--viz-1)', kind: 'area' },
      { label: en ? 'Training' : 'Entrenamiento', color: 'var(--ink-3)', kind: 'dot' },
      { label: en ? 'Test' : 'Prueba', color: 'var(--viz-2)', kind: 'dot' },
    ]} />
    <div style={{ marginTop: '0.8rem', color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en ? 'RMSE against the true mean at test points; it is known here because the data are synthetic.' : 'RMSE frente a la media real en puntos de prueba; aquí se conoce porque los datos son sintéticos.'}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.4rem', fontSize: '0.8rem', margin: '0.4rem 0', color: 'var(--ink-2)' }}>
      <span>{en ? 'Model' : 'Modelo'}</span><span>{en ? 'Region x < 0' : 'Zona x < 0'}</span><span>{en ? 'Region x ≥ 0' : 'Zona x ≥ 0'}</span>
      {(['mse', 'nll', 'beta'] as Method[]).map((key) => <div key={key} style={{ display: 'contents', color: key === method ? 'var(--ink)' : 'var(--ink-2)' }}>
        <span>{names[key]}</span><span>{num(fits[key].low, 3)}</span><span>{num(fits[key].high, 3)}</span>
      </div>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
      {en ? 'The 120 points are generated with seed 42: the true mean is x² and the normal noise has standard deviation 0.08 + 0.7((x + 1)/2)². Indices divisible by three, counting from 0, are held out for testing; the other 80 fit a linear mean, insufficient to represent x² exactly. The band is ± one predicted deviation, not a confidence interval for the mean.' : 'Los 120 puntos se generan con semilla 42: la media real es x² y el ruido normal tiene desviación 0.08 + 0.7((x + 1)/2)². Se reservan para prueba los índices múltiplos de tres, contados desde 0; los 80 restantes ajustan una media lineal, insuficiente para representar exactamente x². La banda es ± una desviación predicha, no un intervalo de confianza para la media.'}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
      {en ? 'NLL and β-NLL learn log variance with a cubic polynomial bounded by 3 tanh(q/3); MSE fits only the mean and uses a global variance of training residuals for its band. All three use full-batch SGD, zero initialization and rate 0.08. In β-NLL the factor (σ²)ᵝ multiplies both gradients with ' : 'La NLL y β-NLL aprenden log varianza con un polinomio cúbico limitado mediante 3 tanh(q/3); MSE ajusta solo la media y usa una varianza global de residuos de entrenamiento para su banda. Las tres usan SGD de lote completo, inicialización cero y tasa 0.08. En β-NLL el factor (σ²)ᵝ multiplica ambos gradientes con '}<em>stop-gradient</em>{en ? '; β = 0 recovers NLL. In this realization weighting changes the trade-off between regions, without guaranteeing that NLL is worse in general.' : '; β = 0 recupera NLL. En esta realización la ponderación cambia el compromiso entre zonas, sin garantizar que NLL sea peor en general.'}
    </p>
  </Widget>;
}
