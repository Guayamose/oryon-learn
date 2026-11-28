import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, usePlot, rng, num, r2 } from '@/widgets/kit';

const REPLICAS = 1200;
const STEPS = 80;
const SIGMA = 0.2;
const BINS = 36;
type Point = [number, number];
type Simulation = { returns: number[]; selected: Point[]; selectedJumps: number };

/** Simula el recuento Poisson exacto y la suma condicional de saltos normales. */
function simulate(intensity: number, jumpSd: number, seed: number): Simulation {
  const random = rng(262705 + seed), dt = 1 / STEPS, cutoff = Math.exp(-intensity * dt);
  const returns: number[] = [];
  let selected: Point[] = [], selectedJumps = -1;
  for (let rep = 0; rep < REPLICAS; rep++) {
    let r = 0, jumps = 0;
    const path: Point[] = [[0, 0]];
    for (let j = 1; j <= STEPS; j++) {
      let product = 1, k = 0;
      do { product *= random.uniform(); k++; } while (product > cutoff);
      const count = k - 1;
      jumps += count;
      r += -(SIGMA ** 2) * dt / 2 + SIGMA * Math.sqrt(dt) * random.normal();
      if (count) r += jumpSd * Math.sqrt(count) * random.normal();
      if (rep < 30) path.push([j * dt, r]);
    }
    returns.push(r);
    if (rep < 30 && jumps > selectedJumps) { selected = path; selectedJumps = jumps; }
  }
  return { returns, selected, selectedJumps };
}

/** CDF normal por cuadratura de Simpson; se invierte por bisección para el QQ. */
function normalCdf(x: number): number {
  const z = Math.abs(x), n = 48, h = z / n;
  let sum = 1 + Math.exp(-z * z / 2);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * Math.exp(-0.5 * (i * h) ** 2);
  const integral = h * sum / (3 * Math.sqrt(2 * Math.PI));
  return 0.5 + (x < 0 ? -integral : integral);
}

function normalQuantile(p: number): number {
  let lo = -6, hi = 6;
  for (let i = 0; i < 35; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < p) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function HistogramBars({ bins, min, width }: { bins: number[]; min: number; width: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{bins.map((v, i) => <rect key={i} x={r2(sx(min + i * width))} y={r2(sy(v))} width={r2(Math.max(0, sx(min + (i + 1) * width) - sx(min + i * width) - 0.3))} height={r2(sy(0) - sy(v))} fill="var(--viz-1)" fillOpacity={0.75} />)}</g>;
}

function QuantilePoints({ points }: { points: Point[] }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{points.map(([x, y], i) => <circle key={i} cx={r2(sx(x))} cy={r2(sy(y))} r={2.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />)}</g>;
}

function Axis({ min, max, bottom, top, ticks }: { min: number; max: number; bottom: number; top: number; ticks: number[] }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(min))} x2={r2(sx(max))} y1={r2(sy(bottom))} y2={r2(sy(bottom))} stroke="var(--viz-axis)" />
    {ticks.map((v, i) => <text key={v} x={r2(sx(v))} y={r2(sy(bottom - 0.12 * (top - bottom)))} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{num(v, 2)}</text>)}
    <text x={r2(sx(min) + 3)} y={r2(sy(top) + 10)}>{num(top, 2)}</text>
  </g>;
}

/** Compara retornos de Merton con una normal de la misma media y varianza. */
export default function JumpDiffusionTails({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [intensity, setIntensity] = useState(0.7);
  const [jumpSd, setJumpSd] = useState(0.4);
  const [seed, setSeed] = useState(1);
  const sample = useMemo(() => simulate(intensity, jumpSd, seed), [intensity, jumpSd, seed]);
  const mean = -(SIGMA ** 2) / 2, variance = SIGMA ** 2 + intensity * jumpSd ** 2, sd = Math.sqrt(variance);
  const kurtosis = 3 * intensity * jumpSd ** 4 / (variance * variance);
  const sampleMean = sample.returns.reduce((a, b) => a + b, 0) / REPLICAS;
  const sampleVariance = sample.returns.reduce((a, x) => a + (x - sampleMean) ** 2, 0) / REPLICAS;
  const sampleExcess = sample.returns.reduce((a, x) => a + (x - sampleMean) ** 4, 0) / REPLICAS / sampleVariance ** 2 - 3;
  const min = mean - 4.5 * sd, max = mean + 4.5 * sd, width = (max - min) / BINS;
  const counts = Array(BINS).fill(0) as number[];
  for (const value of sample.returns) {
    const bin = Math.floor((value - min) / width);
    if (bin >= 0 && bin < BINS) counts[bin]++;
  }
  const outside = REPLICAS - counts.reduce((a, b) => a + b, 0);
  const heights = counts.map((n) => n / (REPLICAS * width));
  const gaussian: Point[] = Array.from({ length: 161 }, (_, i) => {
    const x = min + (max - min) * i / 160;
    return [x, Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI))];
  });
  const maxDensity = Math.max(...heights, ...gaussian.map((p) => p[1])) * 1.1;
  const sorted = [...sample.returns].sort((a, b) => a - b);
  const qq: Point[] = Array.from({ length: 41 }, (_, i) => {
    const p = (i + 0.5) / 41;
    return [mean + sd * normalQuantile(p), sorted[Math.min(REPLICAS - 1, Math.floor(p * REPLICAS))]];
  });
  const qqLow = Math.min(...qq.flat()) - 0.1, qqHigh = Math.max(...qq.flat()) + 0.1;
  const pathValues = sample.selected.map((p) => p[1]);
  const pathLow = Math.min(0, ...pathValues) - 0.15, pathHigh = Math.max(0, ...pathValues) + 0.15;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia los saltos y compara con la normal.")}
    onReset={() => { setIntensity(0.7); setJumpSd(0.4); setSeed(1); }}
    controls={<><Slider label={tr("Intensidad λ por unidad de tiempo")} value={intensity} min={0} max={4} step={0.1} onChange={setIntensity} format={(x) => num(x, 1)} />
      <Slider label={tr("Desviación de cada salto")} value={jumpSd} min={0.05} max={0.8} step={0.05} onChange={setJumpSd} format={(x) => num(x, 2)} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} /></>}
    readouts={<><Readout label={tr("Exceso de curtosis teórico")} value={num(kurtosis, 3)} emphasis />
      <Readout label={tr("Exceso de curtosis muestral")} value={num(sampleExcess, 3)} />
      <Readout label={tr("Varianza teórica del retorno")} value={num(variance, 4)} />
      <Readout label={tr("Saltos de la trayectoria elegida")} value={String(sample.selectedJumps)} />
      <Readout label={tr("Fuera del histograma")} value={String(outside)} /></>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Retorno logarítmico acumulado de la trayectoria con más saltos entre las primeras 30 réplicas: se selecciona para hacer visibles los saltos, no como ejemplo típico.")}{""}</p>
    <Legend items={[{ label: tr("Retorno logarítmico"), color: 'var(--viz-1)', kind: 'line' }]} />
    <Plot x={[0, 1]} y={[pathLow - .2 * (pathHigh - pathLow), pathHigh]} height={165} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Trayectoria seleccionada de retorno con saltos")}>
      <Curve points={sample.selected} color="var(--viz-1)" width={1.8} />
      <Axis min={0} max={1} bottom={pathLow} top={pathHigh} ticks={[0, 0.5, 1]} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Histograma de")}{" "}{REPLICAS} {""}{tr("retornos finales frente a la densidad normal con la misma media y varianza teóricas.")}{""}</p>
    <Legend items={[{ label: tr("Merton simulado"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Normal comparable"), color: 'var(--viz-2)', kind: 'line' }]} />
    <Plot x={[min, max]} y={[-.2 * maxDensity, maxDensity]} height={180} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Histograma de retornos y referencia normal")}>
      <HistogramBars bins={heights} min={min} width={width} /><Curve points={gaussian} color="var(--viz-2)" width={2} />
      <Axis min={min} max={max} bottom={0} top={maxDensity} ticks={[min, mean, max]} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("QQ: eje horizontal, cuantiles de la normal; eje vertical, cuantiles empíricos de los retornos. La diagonal indica coincidencia de cuantiles.")}{""}</p>
    <Legend items={[{ label: tr("Cuantiles empíricos"), color: 'var(--viz-1)', kind: 'dot' }, { label: tr("Igualdad"), color: 'var(--viz-2)', kind: 'line' }]} />
    <Plot x={[qqLow, qqHigh]} y={[qqLow - .2 * (qqHigh - qqLow), qqHigh]} height={190} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Cuantiles empíricos frente a los de la normal")}>
      <Curve points={[[qqLow, qqLow], [qqHigh, qqHigh]]} color="var(--viz-2)" width={1.5} />
      <QuantilePoints points={qq} />
      <Axis min={qqLow} max={qqHigh} bottom={qqLow} top={qqHigh} ticks={[qqLow, (qqLow + qqHigh) / 2, qqHigh]} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo a T=1: R=−σ²/2+σB₁+ΣJ, σ=0,2, N~Poisson(λ) y J~N(0,s²), independientes. Los saltos se agrupan en 80 intervalos, con recuentos Poisson exactos; su hora dentro del intervalo no se dibuja. El histograma divide por")}{" "}{REPLICAS} {""}{tr("y el ancho de bin, incluidos en el denominador los valores fuera de escala.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El exceso teórico de curtosis es 3λs⁴/(σ²+λs²)². Es cero cuando λ=0 y no crece siempre con λ: para s>0 alcanza su máximo en λ=σ²/s² y luego disminuye. La curtosis muestral es sensible a observaciones extremas y puede fluctuar; el QQ y el histograma no prueban un comportamiento en todas las colas.")}{""}</p>
  </Widget>;
}
