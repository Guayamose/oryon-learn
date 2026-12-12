import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Polygon, Readout, Segment, Segmented, Slider, Toggle, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Noise = 'normal' | 'heavy';
type Fit = { mean: number; sd: number };
type Quantiles = { lo95: number[]; lo80: number[]; hi80: number[]; hi95: number[] };
type Trial = { history: number[]; origin: number; fit: Fit; future: number[] };
const SERIES = 64;
const ORIGINS = 20;
const MAX_HORIZON = 8;
const FAN_DRAWS = 2500;
const BOOTSTRAPS = 500;
const INITIAL_SEED = 2613;
const DRIFT = 0.12;

function innovations(random: ReturnType<typeof rng>, noise: Noise): number {
  const z = random.normal();
  if (noise === 'normal') return z;
  const a = random.normal(); const b = random.normal(); const c = random.normal();
  // t(3) / √3: varianza unitaria, sin truncar sus colas.
  return z / Math.sqrt(a * a + b * b + c * c);
}

function fitWindow(increments: number[], end: number, window: number): Fit {
  const values = increments.slice(end - window, end);
  const mean = values.reduce((sum, value) => sum + value, 0) / window;
  const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (window - 1));
  return { mean, sd };
}

/** 64 trayectorias independientes; cada una aporta 20 orígenes consecutivos. */
function simulateTrials(noise: Noise, window: number, seed: number): Trial[][] {
  const random = rng(seed + 100000);
  return Array.from({ length: SERIES }, () => {
    // Igual longitud para que cambiar la ventana conserve las mismas trayectorias.
    const increments = Array.from({ length: 80 + ORIGINS - 1 + MAX_HORIZON }, () => DRIFT + innovations(random, noise));
    const values = [0];
    for (const delta of increments) values.push(values[values.length - 1] + delta);
    return Array.from({ length: ORIGINS }, (_, j) => {
      const origin = window + j;
      return { history: values.slice(origin - window, origin + 1), origin: values[origin], fit: fitWindow(increments, origin, window), future: values.slice(origin + 1, origin + MAX_HORIZON + 1) };
    });
  });
}

function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p;
  const j = Math.floor(i);
  return sorted[j] + (i - j) * (sorted[Math.min(j + 1, sorted.length - 1)] - sorted[j]);
}

/** Simulación gaussiana estandarizada compartida por los orígenes, sin fijar cuantiles a mano. */
function forecastQuantiles(window: number, parameter: boolean, seed: number): Quantiles {
  const random = rng(seed + 200000);
  const draws = Array.from({ length: MAX_HORIZON }, () => [] as number[]);
  for (let rep = 0; rep < FAN_DRAWS; rep++) for (let h = 1; h <= MAX_HORIZON; h++) {
    // Marginal exacta del error gaussiano: h innovaciones y, opcionalmente, h veces el error de la deriva.
    const variance = h + (parameter ? h * h / window : 0);
    draws[h - 1].push(random.normal() * Math.sqrt(variance));
  }
  for (const values of draws) values.sort((a, b) => a - b);
  const at = (p: number) => [0, ...draws.map((values) => quantile(values, p))];
  return { lo95: at(0.025), lo80: at(0.10), hi80: at(0.90), hi95: at(0.975) };
}

/** Reamuestra trayectorias enteras, conservando la dependencia entre sus orígenes. */
function coverage(trials: Trial[][], quantiles: Quantiles, horizon: number, seed: number) {
  const perSeries = trials.map((trajectory) => {
    let c80 = 0; let c95 = 0;
    for (const trial of trajectory) {
      const actual = trial.future[horizon - 1];
      const center = trial.origin + horizon * trial.fit.mean;
      const z = (actual - center) / trial.fit.sd;
      if (z >= quantiles.lo80[horizon] && z <= quantiles.hi80[horizon]) c80++;
      if (z >= quantiles.lo95[horizon] && z <= quantiles.hi95[horizon]) c95++;
    }
    return [c80, c95];
  });
  const counts = [0, 1].map((j) => perSeries.reduce((sum, item) => sum + item[j], 0));
  const random = rng(seed + 300000);
  const boots = [[], []] as number[][];
  for (let b = 0; b < BOOTSTRAPS; b++) {
    const totals = [0, 0];
    for (let j = 0; j < SERIES; j++) {
      const cluster = perSeries[random.int(0, SERIES - 1)];
      totals[0] += cluster[0]; totals[1] += cluster[1];
    }
    boots[0].push(totals[0] / (SERIES * ORIGINS)); boots[1].push(totals[1] / (SERIES * ORIGINS));
  }
  for (const values of boots) values.sort((a, b) => a - b);
  const intervals = boots.map((values) => [quantile(values, 0.025), quantile(values, 0.975)]);
  return { counts, intervals };
}

function Axes({ window, low, high, labelY }: { window: number; low: number; high: number; labelY: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[-window, 0, MAX_HORIZON].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(labelY))} textAnchor="middle">{x}</text>)}
    {[low, (low + high) / 2, high].map((y, i) => <text key={i} x={r2(sx(-window) - 5)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

/** Abanico gaussiano simulado y cobertura al evaluar orígenes móviles. */
export default function ForecastFanCoverage({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [window, setWindow] = useState(20);
  const [horizon, setHorizon] = useState(1);
  const [noise, setNoise] = useState<Noise>('normal');
  const [parameter, setParameter] = useState(false);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const trials = useMemo(() => simulateTrials(noise, window, seed), [noise, window, seed]);
  const quantiles = useMemo(() => forecastQuantiles(window, parameter, seed), [window, parameter, seed]);
  const result = useMemo(() => coverage(trials, quantiles, horizon, seed), [trials, quantiles, horizon, seed]);
  const trial = trials[0][ORIGINS - 1];
  const center = (h: number) => trial.origin + h * trial.fit.mean;
  const series = (offsets: number[]): Vec2[] => offsets.map((z, h) => [h, center(h) + trial.fit.sd * z]);
  const lo95 = series(quantiles.lo95); const hi95 = series(quantiles.hi95);
  const lo80 = series(quantiles.lo80); const hi80 = series(quantiles.hi80);
  const history: Vec2[] = trial.history.map((value, i) => [i - window, value]);
  const actual: Vec2[] = [[0, trial.origin], ...trial.future.map((value, i): Vec2 => [i + 1, value])];
  const all = [...history, ...actual, ...lo95, ...hi95].map((point) => point[1]);
  const low = Math.min(...all); const high = Math.max(...all); const pad = Math.max((high - low) * 0.12, 0.4);
  const denom = SERIES * ORIGINS;
  const intervalText = (index: number) => `${pct(result.intervals[index][0], 1)} a ${pct(result.intervals[index][1], 1)}`;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia el tamaño de ajuste, las colas y la incertidumbre de deriva; compara cobertura y niveles nominales.")} onReset={() => { setWindow(20); setHorizon(1); setNoise('normal'); setParameter(false); setSeed(INITIAL_SEED); }} controls={<>
    <Segmented label={tr("Innovaciones reales")} value={noise} onChange={setNoise} options={[{ value: 'normal', label: tr("Normales") }, { value: 'heavy', label: tr("Colas t(3)") }]} />
    <Slider label={tr("Incrementos en cada ajuste m")} value={window} min={8} max={80} step={4} onChange={setWindow} />
    <Slider label={tr("Horizonte de cobertura h")} value={horizon} min={1} max={MAX_HORIZON} step={1} onChange={setHorizon} />
    <Toggle label={tr("Incluir incertidumbre de deriva")} checked={parameter} onChange={setParameter} />
    <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas trayectorias")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Cobertura 80 %")} value={`${result.counts[0]} / ${denom} · ${pct(result.counts[0] / denom, 1)}`} />
    <Readout label={tr("Bootstrap por trayectoria, 80 %")} value={intervalText(0)} />
    <Readout label={tr("Cobertura 95 %")} value={`${result.counts[1]} / ${denom} · ${pct(result.counts[1] / denom, 1)}`} />
    <Readout label={tr("Bootstrap por trayectoria, 95 %")} value={intervalText(1)} />
    <Readout label={tr("Deriva y desviación estimadas en la trayectoria mostrada")} value={`${num(trial.fit.mean, 3)} · ${num(trial.fit.sd, 3)}`} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <Plot x={[-window - Math.max(5, window * 0.15), MAX_HORIZON + 2]} y={[low - 2 * pad, high + pad]} equal={false} height={260} grid="major" axes={false} margin={{ left: 8, right: 10, top: 10, bottom: 8 }} ariaLabel={tr("Abanico de predicción y futuro observado")}>
      <Axes window={window} low={low} high={high} labelY={low - 1.2 * pad} />
      <Polygon points={[...lo95, ...hi95.slice().reverse()]} fill="var(--viz-1)" fillOpacity={0.15} stroke="var(--viz-1)" width={0.7} />
      <Polygon points={[...lo80, ...hi80.slice().reverse()]} fill="var(--viz-3)" fillOpacity={0.24} stroke="var(--viz-3)" width={0.7} />
      <Curve points={lo80} color="var(--viz-3)" width={1.5} dashed />
      <Curve points={hi80} color="var(--viz-3)" width={1.5} dashed />
      <Segment from={[0, low - 0.3 * pad]} to={[0, high]} color="var(--ink-2)" width={1} dashed />
      <Curve points={history} color="var(--viz-1)" width={2} />
      <Curve points={Array.from({ length: MAX_HORIZON + 1 }, (_, h): Vec2 => [h, center(h)])} color="var(--viz-3)" width={1.5} dashed />
      <Curve points={actual} color="var(--viz-8)" width={2} />
      <PointMark at={[horizon, trial.future[horizon - 1]]} color="var(--viz-8)" r={4} />
    </Plot>
    <div style={{ color: 'var(--ink-2)', textAlign: 'center', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo relativo al origen; el punto marca el horizonte evaluado")}{""}</div>
    <Legend items={[{ label: tr("Historia de ajuste"), color: 'var(--viz-1)' }, { label: en ? '95% interval: solid boundaries' : 'Intervalo 95 %: bordes continuos', color: 'var(--viz-1)', kind: 'line' }, { label: en ? '80% interval: dashed boundaries' : 'Intervalo 80 %: bordes discontinuos', color: 'var(--viz-3)', kind: 'dash' }, { label: tr("Futuro observado"), color: 'var(--viz-8)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("La serie cumple ΔXₜ = 0.12 + εₜ, con varianza de innovación 1. La opción t(3) usa t de tres grados de libertad dividida por √3 para conservar esa varianza. En cada origen ajustamos la media y la desviación muestral de los últimos m incrementos. La figura muestra la primera trayectoria y su último origen; el futuro observado se genera aparte del ajuste.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Para ambos tipos de innovación, el abanico supone errores gaussianos con la desviación estimada y usa")}{" "}{FAN_DRAWS} {" "}{tr("simulaciones compartidas entre orígenes para obtener cuantiles marginales en cada horizonte, no una banda simultánea para toda la trayectoria. Al incluir incertidumbre de deriva, la varianza de ese error se aproxima por σ̂²(h + h²/m), sumando a las innovaciones una perturbación normal de desviación σ̂/√m en la deriva. Es una aproximación plug-in: no integra la incertidumbre de σ ni garantiza cobertura exacta, especialmente con colas gruesas.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La cobertura evalúa")}{" "}{SERIES} {" "}{tr("trayectorias independientes y")}{" "}{ORIGINS} {" "}{tr("orígenes consecutivos por trayectoria a un mismo horizonte. Las ventanas de ajuste se solapan y, si h > 1, los periodos futuros también; por eso los")}{" "}{denom} {" "}{tr("casos no son independientes. Los intervalos del contador usan")}{" "}{BOOTSTRAPS} {" "}{tr("remuestreos de trayectorias completas y describen variación Monte Carlo aproximada, condicionada a los cuantiles simulados del abanico. Una ejecución finita puede superar o quedar por debajo del nivel nominal.")}{"\n    "}</p>
  </Widget>;
}
