import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Histogram, rng, num, pct, r2 } from '@/widgets/kit';

type Deterministic = 'none' | 'constant' | 'trend';
const REPLICAS = 3000;
const NORMAL_5 = -1.6448536269514722;

/** Coeficiente t de γ al proyectar primero sobre constante y tendencia, si se incluyen. */
function dfStatistic(path: number[], mode: Deterministic): number | null {
  const n = path.length - 1;
  const k = mode === 'none' ? 1 : mode === 'constant' ? 2 : 3;
  if (n <= k) return null;
  const lagged = path.slice(0, n);
  const change = Array.from({ length: n }, (_, i) => path[i + 1] - path[i]);
  if (lagged.some((x) => !Number.isFinite(x)) || change.some((x) => !Number.isFinite(x))) return null;
  const mean = (a: number[]) => a.reduce((sum, x) => sum + x, 0) / n;
  const mx = mode === 'none' ? 0 : mean(lagged);
  const my = mode === 'none' ? 0 : mean(change);
  const center = (n - 1) / 2;
  let tx = 0, ty = 0, tt = 0;
  if (mode === 'trend') {
    for (let i = 0; i < n; i++) {
      const t = i - center;
      tx += t * (lagged[i] - mx);
      ty += t * (change[i] - my);
      tt += t * t;
    }
  }
  const bx = tt > 0 ? tx / tt : 0;
  const by = tt > 0 ? ty / tt : 0;
  let xx = 0, xy = 0, rawXX = 0;
  for (let i = 0; i < n; i++) {
    const x = lagged[i] - mx - bx * (i - center);
    const y = change[i] - my - by * (i - center);
    xx += x * x;
    xy += x * y;
    rawXX += lagged[i] * lagged[i];
  }
  if (!(xx > 1e-14 * Math.max(1, rawXX))) return null;
  const gamma = xy / xx;
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const x = lagged[i] - mx - bx * (i - center);
    const y = change[i] - my - by * (i - center);
    sse += (y - gamma * x) ** 2;
  }
  if (!(sse > 0) || !Number.isFinite(sse)) return null;
  return gamma / Math.sqrt(sse / (n - k) / xx);
}

function simulate(n: number, mode: Deterministic, seed: number): number[] {
  const random = rng(seed);
  const values: number[] = [];
  for (let r = 0; r < REPLICAS; r++) {
    const path = [0];
    for (let t = 0; t < n; t++) path.push(path[t] + random.normal());
    const statistic = dfStatistic(path, mode);
    if (statistic !== null && Number.isFinite(statistic)) values.push(statistic);
  }
  return values;
}

function quantile(sorted: number[], probability: number): number | null {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * probability;
  const lo = Math.floor(index), hi = Math.ceil(index);
  return sorted[lo] + (index - lo) * (sorted[hi] - sorted[lo]);
}

function rejection(values: number[], critical: number | null): number | null {
  return critical === null || !values.length ? null : values.filter((x) => x < critical).length / values.length;
}

export default function DickeyFullerDistribution({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [n, setN] = useState(100);
  const [mode, setMode] = useState<Deterministic>('constant');
  const [seed, setSeed] = useState(1);
  const result = useMemo(() => {
    // Dos flujos pseudoaleatorios distintos: calibración y evaluación no comparten trayectorias.
    const training = simulate(n, mode, 261200 + seed);
    const evaluation = simulate(n, mode, 1261200 + seed);
    const critical = quantile([...training].sort((a, b) => a - b), 0.05);
    const evaluationQuantile = quantile([...evaluation].sort((a, b) => a - b), 0.05);
    return { training, evaluation, critical, evaluationQuantile, normalRate: rejection(evaluation, NORMAL_5), calibratedRate: rejection(evaluation, critical) };
  }, [n, mode, seed]);
  const show = (value: number | null) => value === null ? tr("No definido") : num(value, 3);
  const showRate = (value: number | null) => value === null ? tr("No definida") : pct(value, 1);
  const domain: [number, number] = result.evaluation.length
    ? [r2(Math.floor(Math.min(-4, ...result.evaluation))), r2(Math.ceil(Math.max(4, ...result.evaluation)))]
    : [-4, 4];

  return <Widget locale={locale}
    hint={tr("Cambia los términos deterministas de la regresión y compara el umbral normal con el calibrado.")}
    onReset={() => { setN(100); setMode('constant'); setSeed(1); }}
    controls={<>
      <Segmented label={tr("Regresión de Dickey-Fuller")} value={mode} onChange={setMode} options={[
        { value: 'none', label: tr("Sin constante") },
        { value: 'constant', label: tr("Constante") },
        { value: 'trend', label: tr("Constante y tendencia") },
      ]} />
      <Slider label={tr("Incrementos por paseo n")} value={n} min={50} max={300} step={50} onChange={setN} />
      <Slider label={tr("Semilla de simulación")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Cuantil 5 % de evaluación")} value={show(result.evaluationQuantile)} emphasis />
      <Readout label={tr("Umbral 5 % de calibración independiente")} value={show(result.critical)} />
      <Readout label={tr("Rechazos con umbral normal")} value={showRate(result.normalRate)} />
      <Readout label={tr("Rechazos con umbral calibrado")} value={showRate(result.calibratedRate)} />
      <Readout label={tr("Paseos válidos de calibración / evaluación")} value={`${result.training.length} / ${result.evaluation.length}`} />
    </>}
  >
    <div style={{ minWidth: 0, padding: '0.25rem' }}>
      <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Distribución del estadístico en paseos de evaluación independientes, comparada con la densidad normal estándar.")}{"\n      "}</p>
      {result.evaluation.length ? <Histogram values={result.evaluation} bins={32} domain={domain} density height={245}
        name={tr("Estadístico de Dickey-Fuller")} color="var(--viz-1)" x={{ label: tr("estadístico t") }}
        overlay={{ f: (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), name: tr("Normal estándar"), color: 'var(--viz-2)' }} /> : <p>{""}{tr("No hay estadísticas válidas para dibujar.")}{""}</p>}
      <p style={{ margin: '0.65rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Para cada paseo se ajusta ΔXₜ = γXₜ₋₁ + εₜ, añadiendo constante y tendencia lineal según el control. El estadístico es γ estimado dividido por su error estándar OLS, con grados de libertad n menos el número de coeficientes. Se rechaza en la cola izquierda.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Cada conjunto contiene hasta")}{" "}{REPLICAS} {" "}{tr("paseos: X₀ = 0 y ΔXₜ son normales estándar independientes, sin deriva. El primer conjunto calibra el percentil 5 %; el segundo, con otro flujo pseudoaleatorio, produce el histograma y las dos tasas. La normal usa su percentil 5 %,")}{" "}{num(NORMAL_5, 3)}{""}{tr(". Se excluyen regresiones degeneradas y se muestra cuántas son válidas.")}{"\n      "}</p>
      <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {"\n        "}{tr("Los cuantiles y las tasas tienen incertidumbre de Monte Carlo y corresponden a este n y a este modelo nulo concreto. El valor calibrado no es una tabla universal: cambia con la especificación y las hipótesis. Aquí no se añaden retardos de diferencias como en ADF.")}{"\n      "}</p>
    </div>
  </Widget>;
}
