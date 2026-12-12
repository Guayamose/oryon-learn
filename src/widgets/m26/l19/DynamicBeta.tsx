import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

const N = 240;
const TRUE_Q = 0.0025;
const OBSERVATION_VARIANCE = 0.16;
const INITIAL_SEED = 2619;
const INITIAL_WINDOW = 40;
const INITIAL_Q_EXPONENT_TENTHS = -25;

type Sample = { x: number[]; y: number[]; beta: number[] };
type Estimates = { kalman: number[]; rolling: (number | null)[]; kalmanRmse: number; rollingRmse: number; count: number };

/** Dos rendimientos sintéticos y un paseo aleatorio independiente para la beta. */
export function simulateBeta(seed: number): Sample {
  const random = rng(seed);
  const x: number[] = []; const y: number[] = []; const beta: number[] = [];
  let state = 0.8;
  for (let t = 0; t < N; t++) {
    if (t > 0) state += random.normal(0, Math.sqrt(TRUE_Q));
    const factor = random.normal();
    const residual = random.normal(0, Math.sqrt(OBSERVATION_VARIANCE));
    beta.push(state); x.push(factor); y.push(state * factor + residual);
  }
  return { x, y, beta };
}

/** En la fecha t se devuelve la predicción antes de observar yₜ y xₜ. */
export function estimateBeta(sample: Sample, q: number, window: number): Estimates {
  let mean = 0; let variance = 1;
  let sumXX = 0; let sumXY = 0;
  let squaredKalman = 0; let squaredRolling = 0; let count = 0;
  const kalman: number[] = []; const rolling: (number | null)[] = [];
  for (let t = 0; t < sample.x.length; t++) {
    if (t > 0) variance += q;
    const moving = t >= window && sumXX > 1e-12 ? sumXY / sumXX : null;
    kalman.push(mean); rolling.push(moving);
    if (moving !== null) {
      squaredKalman += (mean - sample.beta[t]) ** 2;
      squaredRolling += (moving - sample.beta[t]) ** 2;
      count++;
    }
    const x = sample.x[t];
    const gain = variance * x / (x * x * variance + OBSERVATION_VARIANCE);
    mean += gain * (sample.y[t] - x * mean);
    variance *= 1 - gain * x;
    sumXX += x * x; sumXY += x * sample.y[t];
    if (t >= window) {
      sumXX -= sample.x[t - window] ** 2;
      sumXY -= sample.x[t - window] * sample.y[t - window];
    }
  }
  return { kalman, rolling, kalmanRmse: Math.sqrt(squaredKalman / count), rollingRmse: Math.sqrt(squaredRolling / count), count };
}

function ChartLabels({ low, high, labelY }: { low: number; high: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[0, 60, 120, 180, 239].map((t) => <text key={t} x={r2(sx(t))} y={r2(sy(labelY))} textAnchor="middle">{t}</text>)}
    {[low, (low + high) / 2, high].map((y, i) => <text key={i} x={r2(sx(0) - 6)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

export default function DynamicBeta({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [window, setWindow] = useState(INITIAL_WINDOW);
  const [exponentTenths, setExponentTenths] = useState(INITIAL_Q_EXPONENT_TENTHS);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const sample = useMemo(() => simulateBeta(seed), [seed]);
  const q = 10 ** (exponentTenths / 10);
  const estimate = useMemo(() => estimateBeta(sample, q, window), [sample, q, window]);
  const truth: Vec2[] = sample.beta.map((value, t) => [t, value]);
  const filtered: Vec2[] = estimate.kalman.map((value, t) => [t, value]);
  const moving: Vec2[] = estimate.rolling.flatMap((value, t) => value === null ? [] : [[t, value] as Vec2]);
  const allValues = [...truth, ...filtered, ...moving].map((point) => point[1]);
  const rawLow = Math.min(...allValues); const rawHigh = Math.max(...allValues);
  const padding = Math.max(0.12, 0.12 * (rawHigh - rawLow));
  const low = rawLow - padding; const high = rawHigh + padding; const span = high - low;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la ventana y la varianza q que supone Kalman. Después genera otra trayectoria.")} onReset={() => { setWindow(INITIAL_WINDOW); setExponentTenths(INITIAL_Q_EXPONENT_TENTHS); setSeed(INITIAL_SEED); }} controls={<>
    <Slider label={tr("Ventana de regresión, observaciones")} value={window} min={20} max={100} step={10} onChange={setWindow} />
    <Slider label={tr("Varianza q supuesta por Kalman")} value={exponentTenths} min={-40} max={-10} step={1} onChange={setExponentTenths} format={(value) => num(10 ** (value / 10), 5)} />
    <button type="button" onClick={() => setSeed((previous) => previous + 1)} style={{ color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', padding: '0.5rem 0.8rem', cursor: 'pointer' }}>{""}{tr("Generar otra trayectoria")}{""}</button>
  </>} readouts={<>
    <Readout label={tr("RMSE de Kalman")} value={num(estimate.kalmanRmse, 3)} />
    <Readout label={tr("RMSE de ventana")} value={num(estimate.rollingRmse, 3)} />
    <Readout label={tr("Fechas comparadas")} value={String(estimate.count)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("La beta de cada fecha se predice antes de observar los rendimientos de esa misma fecha. La línea de ventana empieza cuando hay suficientes observaciones anteriores.")}{""}</p>
    <Plot x={[-22, 246]} y={[low - 0.2 * span, high + 0.05 * span]} equal={false} height={260} grid="major" axes={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={tr("Beta verdadera, predicción de Kalman y estimación por ventana móvil")}>
      <ChartLabels low={low} high={high} labelY={low - 0.12 * span} />
      {low < 0 && high > 0 && <Segment from={[0, 0]} to={[N - 1, 0]} color="var(--ink-2)" width={1} />}
      <Curve points={truth} color="var(--ink-2)" width={2.2} dashed />
      <Curve points={filtered} color="var(--viz-1)" width={2.2} />
      <Curve points={moving} color="var(--viz-3)" width={2.2} />
      {moving.filter((_, i) => i % 20 === 0).map((point, i) => <PointMark key={i} at={point} color="var(--viz-3)" r={3.5} hollow />)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Fecha t")}{""}</div>
    <Legend items={[{ label: tr("Beta verdadera"), color: 'var(--ink-2)', kind: 'dash' }, { label: tr("Kalman, predicción"), color: 'var(--viz-1)' }]} />
    <div style={{display:'flex',alignItems:'center',gap:6,fontSize:'var(--text-sm)'}}><svg width="32" height="14" aria-hidden="true"><line x1="1" y1="7" x2="31" y2="7" stroke="var(--viz-3)" strokeWidth="2"/><circle cx="16" cy="7" r="4" fill="var(--viz-surface)" stroke="var(--viz-3)" strokeWidth="2"/></svg>{en ? 'Previous window (hollow markers)' : 'Ventana anterior (marcadores huecos)'}</div>
    <p style={paragraph}>{""}{tr("El RMSE compara cada estimación con la beta verdadera de la simulación, solo en las")}{" "}{estimate.count} {""}{tr("fechas donde ambas están disponibles. En datos reales la beta latente no es observable y este RMSE no se puede calcular directamente. Una trayectoria no determina qué método ganará siempre.")}{""}</p>
    <p style={paragraph}>{""}{tr("Modelo reproducible: β₀ = 0,8 y βₜ = βₜ₋₁ + ηₜ, con ηₜ normal de varianza")}{" "}{num(TRUE_Q, 4)}{""}{tr(". El rendimiento del primer activo es xₜ normal estándar y el del segundo es yₜ = βₜxₜ + εₜ, con εₜ normal de varianza")}{" "}{num(OBSERVATION_VARIANCE, 2)}{""}{tr(". Las innovaciones y los rendimientos x son independientes. No hay intercepto y los rendimientos son sintéticos, en puntos porcentuales.")}{""}</p>
    <p style={paragraph}>{""}{tr("Kalman supone β₀ con media 0 y varianza 1, y varianza observacional 0,16. Para t posterior a 0 suma q a la varianza filtrada; después de registrar la predicción, actualiza con xₜ e yₜ. La ventana estima Σxᵢyᵢ/Σxᵢ² usando solamente las fechas de t−")}{""}{window} {""}{tr("a t−1. El valor inicial supuesto del filtro no revela la beta verdadera.")}{""}</p>
    <p style={paragraph}>{""}{tr("El control q expresa cuánto puede cambiar la beta según el filtro. La varianza real del paseo es 0,0025 en esta simulación, pero se desconoce en una aplicación real y debe estimarse o elegirse sin usar información futura. Un q mayor suele hacer el filtro más sensible a observaciones recientes; no garantiza menor error en cada muestra.")}{""}</p>
  </Widget>;
}
