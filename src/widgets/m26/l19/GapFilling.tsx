import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Widget, Slider, Segmented, Button, Toggle, Readout, Legend, Plot, Polygon, Curve, PointMark, Segment, usePlot, rng, num, r2, type Vec2 } from '@/widgets/kit';

const N = 60;
const INITIAL_VARIANCE = 4;
const Z95 = 1.959963984540054;
type EditMode = 'hide' | 'restore';
type FilterResult = { predictedMean: number[]; predictedVariance: number[]; filteredMean: number[]; filteredVariance: number[]; smoothedMean: number[]; smoothedVariance: number[] };

function baseNoise(seed: number) {
  const random = rng(261900 + seed);
  return { x0: random.normal(), state: Array.from({ length: N }, () => random.normal()), observation: Array.from({ length: N }, () => random.normal()) };
}

function makeSeries(seed: number, q: number, r: number) {
  const noise = baseNoise(seed);
  const state = Array(N).fill(0) as number[];
  const observed = Array(N).fill(0) as number[];
  state[0] = Math.sqrt(INITIAL_VARIANCE) * noise.x0;
  observed[0] = state[0] + Math.sqrt(r) * noise.observation[0];
  for (let t = 1; t < N; t++) {
    state[t] = state[t - 1] + Math.sqrt(q) * noise.state[t];
    observed[t] = state[t] + Math.sqrt(r) * noise.observation[t];
  }
  return { state, observed };
}

/** Filtro escalar con prior propio; sin observación, no se hace actualización. */
function filterAndSmooth(y: number[], missing: boolean[], q: number, r: number): FilterResult {
  const predictedMean = Array(N).fill(0) as number[];
  const predictedVariance = Array(N).fill(0) as number[];
  const filteredMean = Array(N).fill(0) as number[];
  const filteredVariance = Array(N).fill(0) as number[];
  for (let t = 0; t < N; t++) {
    predictedMean[t] = t ? filteredMean[t - 1] : 0;
    predictedVariance[t] = t ? filteredVariance[t - 1] + q : INITIAL_VARIANCE;
    const gain = missing[t] ? 0 : predictedVariance[t] / (predictedVariance[t] + r);
    filteredMean[t] = predictedMean[t] + gain * (y[t] - predictedMean[t]);
    filteredVariance[t] = (1 - gain) * predictedVariance[t];
  }
  const smoothedMean = [...filteredMean], smoothedVariance = [...filteredVariance];
  for (let t = N - 2; t >= 0; t--) {
    const gain = filteredVariance[t] / predictedVariance[t + 1];
    smoothedMean[t] = filteredMean[t] + gain * (smoothedMean[t + 1] - predictedMean[t + 1]);
    smoothedVariance[t] = Math.max(0, filteredVariance[t] + gain * gain * (smoothedVariance[t + 1] - predictedVariance[t + 1]));
  }
  return { predictedMean, predictedVariance, filteredMean, filteredVariance, smoothedMean, smoothedVariance };
}

/** Interpola únicamente huecos delimitados por observaciones a ambos lados. */
function interpolation(y: number[], missing: boolean[]) {
  const values: (number | null)[] = Array(N).fill(null);
  const segments: Vec2[][] = [];
  let t = 0;
  while (t < N) {
    if (!missing[t]) { t++; continue; }
    const first = t;
    while (t < N && missing[t]) t++;
    const left = first - 1, right = t;
    if (left >= 0 && right < N) {
      for (let k = first; k < right; k++) values[k] = y[left] + (y[right] - y[left]) * (k - left) / (right - left);
      segments.push([[left, y[left]], [right, y[right]]]);
    }
  }
  return { values, segments };
}

function AxisLabels({ low, high }: { low: number; high: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[0, 10, 20, 30, 40, 50, 59].map((v) => <text key={v} x={sx(v)} y={sy(low + (high - low) * 0.035)} textAnchor="middle">{v}</text>)}
    {[0.2, 0.5, 0.8].map((fraction) => { const value = low + (high - low) * fraction; return <text key={fraction} x={sx(-1)} y={r2(sy(value) + 3)} textAnchor="end">{num(value, 1)}</text>; })}
  </g>;
}

/** Superficie transparente para seleccionar un intervalo con el puntero. */
function Brush({ low, high, apply }: { low: number; high: number; apply: (start: number, end: number) => void }) {
  const { sx, sy, svg, invert, width, height } = usePlot();
  const start = useRef<number | null>(null);
  const index = (event: ReactPointerEvent<SVGRectElement>) => {
    if (!svg) return 0;
    const bounds = svg.getBoundingClientRect();
    const [x] = invert((event.clientX - bounds.left) * width / bounds.width, (event.clientY - bounds.top) * height / bounds.height);
    return Math.max(0, Math.min(N - 1, Math.round(x)));
  };
  return <rect x={sx(-0.5)} y={sy(high)} width={r2(sx(N - 0.5) - sx(-0.5))} height={r2(sy(low) - sy(high))} fill="transparent" style={{ cursor: 'crosshair', touchAction: 'none' }}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = index(event); }}
    onPointerUp={(event) => { if (start.current !== null) apply(start.current, index(event)); start.current = null; }}
    onPointerCancel={() => { start.current = null; }} />;
}

export default function GapFilling({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [seed, setSeed] = useState(1);
  const [q, setQ] = useState(0.12);
  const [r, setR] = useState(0.4);
  const [mode, setMode] = useState<EditMode>('hide');
  const [missing, setMissing] = useState<boolean[]>(() => Array.from({ length: N }, (_, t) => t >= 20 && t <= 39));
  const [first, setFirst] = useState(20);
  const [last, setLast] = useState(39);
  const [selected, setSelected] = useState(29);
  const [showTruth, setShowTruth] = useState(false);
  const data = useMemo(() => makeSeries(seed, q, r), [seed, q, r]);
  const fit = useMemo(() => filterAndSmooth(data.observed, missing, q, r), [data, missing, q, r]);
  const linear = useMemo(() => interpolation(data.observed, missing), [data, missing]);
  const applyRange = (a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    setFirst(lo); setLast(hi);
    setMissing((old) => old.map((value, i) => i >= lo && i <= hi ? mode === 'hide' : value));
  };
  const lowBand = (m: number[], v: number[]) => m.map((x, t) => x - Z95 * Math.sqrt(v[t]));
  const highBand = (m: number[], v: number[]) => m.map((x, t) => x + Z95 * Math.sqrt(v[t]));
  const fl = lowBand(fit.filteredMean, fit.filteredVariance), fh = highBand(fit.filteredMean, fit.filteredVariance);
  const sl = lowBand(fit.smoothedMean, fit.smoothedVariance), sh = highBand(fit.smoothedMean, fit.smoothedVariance);
  const observedValues = data.observed.filter((_, i) => !missing[i]);
  const all = [...fl, ...fh, ...sl, ...sh, ...observedValues, ...(showTruth ? data.state : [])];
  const pad = (Math.max(...all) - Math.min(...all)) * 0.12 + 0.5;
  const low = Math.min(...all) - pad, high = Math.max(...all) + pad;
  const band = (lower: number[], upper: number[]): Vec2[] => [...upper.map((v, t) => [t, v] as Vec2), ...lower.map((v, t) => [t, v] as Vec2).reverse()];
  const curve = (values: number[]): Vec2[] => values.map((v, t) => [t, v]);
  const estimate = (value: number | null) => value === null ? tr("Sin dos bordes") : num(value, 3);

  return <Widget locale={locale}
    hint={tr("Arrastra sobre la gráfica para borrar o restaurar un tramo. También puedes elegir sus extremos con los deslizadores.")}
    onReset={() => { setSeed(1); setQ(0.12); setR(0.4); setMode('hide'); setMissing(Array.from({ length: N }, (_, t) => t >= 20 && t <= 39)); setFirst(20); setLast(39); setSelected(29); setShowTruth(false); }}
    controls={<>
      <Segmented label={tr("Acción sobre el tramo")} value={mode} onChange={setMode} options={[{ value: 'hide', label: tr("Borrar") }, { value: 'restore', label: tr("Restaurar") }]} />
      <Slider label={tr("Inicio del tramo")} value={first} min={0} max={N - 1} step={1} onChange={setFirst} />
      <Slider label={tr("Fin del tramo")} value={last} min={0} max={N - 1} step={1} onChange={setLast} />
      <Button onClick={() => applyRange(first, last)}>{""}{tr("Aplicar al tramo")}{""}</Button>
      <Slider label={tr("Índice de inspección")} value={selected} min={0} max={N - 1} step={1} onChange={setSelected} />
      <Slider label={tr("Varianza del estado Q")} value={q} min={0.02} max={0.5} step={0.02} onChange={setQ} format={(v) => num(v, 2)} />
      <Slider label={tr("Varianza de observación R")} value={r} min={0.1} max={1.5} step={0.1} onChange={setR} format={(v) => num(v, 1)} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
      <Toggle label={tr("Mostrar estado simulado")} checked={showTruth} onChange={setShowTruth} />
    </>}
    readouts={<>
      <Readout label={tr("Observaciones ausentes")} value={`${missing.filter(Boolean).length} / ${N}`} />
      <Readout label={`${en ? "Index" : "Índice"} ${selected}`} value={missing[selected] ? tr("Ausente") : tr("Observado")} />
      <Readout label={tr("Filtro: media / desviación")} value={`${num(fit.filteredMean[selected], 3)} / ${num(Math.sqrt(fit.filteredVariance[selected]), 3)}`} />
      <Readout label={tr("Suavizador: media / desviación")} value={`${num(fit.smoothedMean[selected], 3)} / ${num(Math.sqrt(fit.smoothedVariance[selected]), 3)}`} emphasis />
      <Readout label={tr("Interpolación en el índice")} value={missing[selected] ? estimate(linear.values[selected]) : tr("Observado")} />
      {showTruth && <Readout label={en ? 'Simulated state at index' : 'Estado simulado en el índice'} value={num(data.state[selected], 3)} />}
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <Legend items={[
        { label: tr("Observación disponible"), color: 'var(--ink-2)', kind: 'dot' },
        { label: tr("Filtro y banda"), color: 'var(--viz-1)', kind: 'line' },
        { label: tr("Suavizador y banda"), color: 'var(--viz-5)', kind: 'dash' },
        { label: tr("Interpolación lineal"), color: 'var(--viz-3)', kind: 'line' },
        ...(showTruth ? [{ label: tr("Estado simulado"), color: 'var(--viz-2)', kind: 'line' as const }] : []),
      ]} />
      <Plot x={[-7, N + 0.5]} y={[low, high]} height={290} equal={false} grid="major" axes={false} ariaLabel={tr("Filtro y suavizador con huecos y bandas para el estado latente")}>
        <Polygon points={band(fl, fh)} fill="var(--viz-1)" fillOpacity={0.1} stroke="none" width={0} />
        <Polygon points={band(sl, sh)} fill="var(--viz-5)" fillOpacity={0.12} stroke="none" width={0} />
        <Segment from={[selected, low]} to={[selected, high]} color="var(--ink-3)" width={1} dashed />
        {showTruth && <Curve points={curve(data.state)} color="var(--viz-2)" width={1.3} />}
        <Curve points={curve(fit.filteredMean)} color="var(--viz-1)" width={2} />
        <Curve points={curve(fit.smoothedMean)} color="var(--viz-5)" width={2} dashed />
        {linear.segments.map((segment, i) => <Curve key={i} points={segment} color="var(--viz-3)" width={2} />)}
        {data.observed.map((value, i) => missing[i] ? null : <PointMark key={i} at={[i, value]} color="var(--ink-2)" r={2.5} />)}
        <AxisLabels low={low} high={high} />
        <Brush low={low} high={high} apply={applyRange} />
      </Plot>
      <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Índice temporal de 0 a 59. El modelo es x₀ ∼ N(0, 4), xₜ = xₜ₋₁ + ηₜ e yₜ = xₜ + εₜ, con ηₜ ∼ N(0, Q), εₜ ∼ N(0, R) y perturbaciones independientes. Los controles Q y R modifican la escala de las mismas perturbaciones reproducibles. El estado verdadero solo puede mostrarse porque estos datos están simulados.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("Sin observación, el filtro predice sin corregir: la varianza del estado aumenta en Q por paso. El suavizador RTS usa también los datos posteriores y no debe utilizarse como pronóstico en un backtest. Las bandas son medias ±1.96 desviaciones condicionales del estado latente bajo el modelo y parámetros conocidos; para una observación futura habría que añadir R a la varianza.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {""}{tr("La interpolación lineal conecta las observaciones que delimitan cada hueco y solo existe si hay datos a ambos lados. No proporciona una banda de incertidumbre ni extrapola huecos en los extremos.")}{"\n      "}</p>
    </div>
  </Widget>;
}
