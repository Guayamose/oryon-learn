import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, pct, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

type Target = 'normal' | 'cauchy';
type Experiment = { distance: number[]; counts: number[][]; acceptance: number[]; target: number[] };
const EDGES = [-8, -4, -2, -1, -0.5, 0, 0.5, 1, 2, 4, 8];
const TIMES = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
const REPLICATES = 4000;
const INITIAL_SEED = 2615;
const BINS = EDGES.length + 1;

/** Integral de la densidad normal por Simpson, con simetría y extremos infinitos. */
function normalCdf(x: number): number {
  if (x === Infinity) return 1;
  if (x === -Infinity) return 0;
  const upper = Math.abs(x); const steps = 1024; const h = upper / steps;
  let sum = 1 + Math.exp(-0.5 * upper * upper);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * Math.exp(-0.5 * (i * h) ** 2);
  const integral = sum * h / (3 * Math.sqrt(2 * Math.PI));
  return Math.max(0, Math.min(1, 0.5 + Math.sign(x) * integral));
}

function cauchyCdf(x: number): number { return 0.5 + Math.atan(x) / Math.PI; }

function targetProbabilities(target: Target): number[] {
  const cdf = target === 'normal' ? normalCdf : cauchyCdf;
  const edges = [-Infinity, ...EDGES, Infinity];
  return Array.from({ length: BINS }, (_, i) => cdf(edges[i + 1]) - cdf(edges[i]));
}

function bin(value: number): number {
  let i = 0;
  while (i < EDGES.length && value >= EDGES[i]) i++;
  return i;
}

/** Propuesta simétrica y aceptación min(1, π(y)/π(x)), calculada en logaritmos. */
function logRatio(target: Target, x: number, y: number): number {
  return target === 'normal' ? -0.5 * (y * y - x * x) : Math.log1p(x * x) - Math.log1p(y * y);
}

/** Una trayectoria por réplica, registrada en tiempos finitos prefijados. */
function simulate(target: Target, start: number, scale: number, seed: number): Experiment {
  const random = rng(seed + (target === 'normal' ? 100000 : 200000));
  const counts = TIMES.map(() => Array(BINS).fill(0));
  const accepted = TIMES.map(() => 0);
  const targetMass = targetProbabilities(target);
  for (let rep = 0; rep < REPLICATES; rep++) {
    let x = start; let totalAccepted = 0; let checkpoint = 1;
    counts[0][bin(x)]++;
    for (let t = 1; t <= TIMES[TIMES.length - 1]; t++) {
      const proposal = x + scale * random.normal();
      if (Math.log(Math.max(Number.MIN_VALUE, random.uniform())) < Math.min(0, logRatio(target, x, proposal))) {
        x = proposal; totalAccepted++;
      }
      if (t === TIMES[checkpoint]) {
        counts[checkpoint][bin(x)]++;
        accepted[checkpoint] += totalAccepted;
        checkpoint++;
      }
    }
  }
  const distance = counts.map((row) => row.reduce((sum, value, i) => sum + Math.abs(value / REPLICATES - targetMass[i]), 0) / 2);
  const acceptance = TIMES.map((t, i) => t === 0 ? 0 : accepted[i] / (REPLICATES * t));
  return { distance, counts, acceptance, target: targetMass };
}

/** Cota simultánea: E TV(empírica, real) ≤ ½√((B−1)/N), más McDiarmid y unión. */
function monteCarloBound(): number {
  return 0.5 * Math.sqrt((BINS - 1) / REPLICATES) + Math.sqrt(Math.log(2 * TIMES.length / 0.05) / (2 * REPLICATES));
}

const logY = (value: number) => Math.log10(Math.max(value, 0.001));
const logTime = (time: number) => Math.log2(1 + time);

function LineLabels() {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[0, 4, 16, 64, 256, 512].map((t) => <text key={t} x={r2(sx(logTime(t)))} y={r2(sy(-3.22))} textAnchor="middle">{t}</text>)}
    {[1, 0.1, 0.01, 0.001].map((v) => <text key={v} x={r2(sx(-0.05) - 5)} y={r2(sy(logY(v)) + 3)} textAnchor="end">{num(v, v === 1 ? 0 : v === 0.1 ? 1 : v === 0.01 ? 2 : 3)}</text>)}
  </g>;
}

function BarsLabels({ maximum }: { maximum: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="9">
    {Array.from({ length: BINS }, (_, i) => <text key={i} x={r2(sx(i + 1))} y={r2(sy(-0.16 * maximum))} textAnchor="middle">{i + 1}</text>)}
    {[0, maximum].map((v, i) => <text key={i} x={r2(sx(0.65) - 4)} y={r2(sy(v) + 3)} textAnchor="end">{num(v, 2)}</text>)}
  </g>;
}

function Distribution({ title, experiment, index, color, locale = 'es' }: { title: string; experiment: Experiment; index: number; color: string; locale?: Locale }) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const empirical = experiment.counts[index].map((value) => value / REPLICATES);
  const maximum = Math.max(...empirical, ...experiment.target, 0.01) * 1.18;
  return <section style={{ minWidth: 0 }} aria-label={`${title}${en ? ": mass by interval" : ": masas por intervalos"}`}>
    <p style={{ margin: '0.3rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{title}: masas observadas y objetivo</p>
    <Plot x={[-0.8, BINS + 0.8]} y={[-0.22 * maximum, 1.05 * maximum]} equal={false} height={165} grid="major" axes={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={`${title}${en ? ", binned distribution" : ", distribución agrupada"}`}>
      <BarsLabels maximum={maximum} />
      {empirical.map((value, i) => <g key={i}>
        <Segment from={[i + 0.86, 0]} to={[i + 0.86, experiment.target[i]]} color="var(--ink-2)" width={4} />
        <Segment from={[i + 1.14, 0]} to={[i + 1.14, value]} color={color} width={4} />
      </g>)}
    </Plot>
  </section>;
}

/** Distancia agrupada estimada para dos RWM con colas distintas. */
export default function GeometricVsPolynomial({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [start, setStart] = useState(6);
  const [scale, setScale] = useState(1.5);
  const [index, setIndex] = useState(6);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const normal = useMemo(() => simulate('normal', start, scale, seed), [start, scale, seed]);
  const cauchy = useMemo(() => simulate('cauchy', start, scale, seed), [start, scale, seed]);
  const bound = monteCarloBound();
  const points = (values: number[]): Vec2[] => values.map((d, i) => [logTime(TIMES[i]), logY(d)]);
  return <Widget locale={locale} layout="bottom" hint={tr("Mueve el tiempo, el inicio y la escala de propuesta; compara las colas y la cota de error Monte Carlo.")} onReset={() => { setStart(6); setScale(1.5); setIndex(6); setSeed(INITIAL_SEED); }} controls={<>
    <Slider label={tr("Estado inicial x₀")} value={start} min={0} max={10} step={1} onChange={setStart} />
    <Slider label={tr("Desviación de propuesta σ")} value={scale} min={0.5} max={3} step={0.5} onChange={setScale} />
    <Slider label={tr("Tiempo mostrado")} value={index} min={0} max={TIMES.length - 1} step={1} onChange={setIndex} format={(i) => String(TIMES[i])} />
    <Button onClick={() => setSeed((value) => value + 1)}>{""}{tr("Nuevas réplicas")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Tiempo t")} value={String(TIMES[index])} />
    <Readout label={tr("TV agrupada estimada: normal")} value={num(normal.distance[index], 4)} />
    <Readout label={tr("TV agrupada estimada: Cauchy")} value={num(cauchy.distance[index], 4)} />
    <Readout label={tr("Cota simultánea MC, 95 %")} value={`±${num(bound, 3)}`} />
    <Readout label={tr("Aceptación acumulada normal · Cauchy")} value={index ? `${pct(normal.acceptance[index], 1)} · ${pct(cauchy.acceptance[index], 1)}` : tr("sin propuestas")} />
    <Readout label={tr("Cadenas y semilla")} value={`${REPLICATES}${en ? " per target · " : " por objetivo · "}${seed}`} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.3rem 0.4rem' }}>{""}{tr("Evolución de la distancia agrupada estimada; ambos ejes usan escala logarítmica")}{""}</p>
    <Plot x={[-1.4, 9.35]} y={[-3.42, 0.13]} equal={false} height={220} axes={false} grid="major" margin={{ left: 8, right: 10, top: 8, bottom: 8 }} ariaLabel={tr("Distancia agrupada frente a tiempo para ambas cadenas")}>
      <LineLabels />
      <Segment from={[0, logY(bound)]} to={[logTime(512), logY(bound)]} color="var(--ink-2)" width={1.2} dashed />
      <Curve points={points(normal.distance)} color="var(--viz-1)" width={2} />
      <Curve points={points(cauchy.distance)} color="var(--viz-8)" width={2} />
      <PointMark at={[logTime(TIMES[index]), logY(normal.distance[index])]} color="var(--viz-1)" r={4} />
      <PointMark at={[logTime(TIMES[index]), logY(cauchy.distance[index])]} color="var(--viz-8)" r={4} />
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>{""}{tr("Pasos t, eje log₂(1 + t); distancia, escala log₁₀")}{""}</div>
    <Legend items={[{ label: tr("Objetivo normal"), color: 'var(--viz-1)' }, { label: tr("Objetivo Cauchy"), color: 'var(--viz-8)' }, { label: tr("Cota de error MC"), color: 'var(--ink-2)', kind: 'dash' }]} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.6rem' }}>
      <Distribution locale={locale} title="Normal" experiment={normal} index={index} color="var(--viz-1)" />
      <Distribution locale={locale} title="Cauchy" experiment={cauchy} index={index} color="var(--viz-8)" />
    </div>
    <Legend items={[{ label: tr("Masa objetivo"), color: 'var(--ink-2)' }, { label: tr("Masa simulada normal"), color: 'var(--viz-1)' }, { label: tr("Masa simulada Cauchy"), color: 'var(--viz-8)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' }}>
      {"\n      "}{tr("Cada objetivo tiene")}{" "}{REPLICATES} {" "}{tr("cadenas simuladas desde el mismo x₀. Se propone Y = X + σZ, con Z normal estándar, y se acepta con min(1, π(Y)/π(X)); la propuesta es simétrica. Las barras comparan frecuencias empíricas con masas calculadas mediante las funciones de distribución. Las 12 regiones se cortan en −8, −4, −2, −1, −0.5, 0, 0.5, 1, 2, 4 y 8; las regiones 1 y 12 incluyen las colas completas.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La distancia graficada es ½Σ|p̂ᵢ − πᵢ| en esa partición. No es la TV continua exacta: la medida empírica discreta tiene TV 1 respecto a una distribución continua. La TV de la partición para la ley verdadera es una cota inferior de la TV completa; su estimación tiene ruido y sesgo positivo. En la escala log se representa cualquier valor menor que 0.001 en 0.001.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("La cota mostrada usa")}{" "}{REPLICATES} {" "}{tr("réplicas independientes, 12 regiones, la desigualdad de McDiarmid y una unión sobre ambos objetivos y los")}{" "}{TIMES.length} {" "}{tr("tiempos: con probabilidad al menos 95 %, cada distancia agrupada verdadera está dentro de esa cantidad de su estimación. Es conservadora y no es un límite de la distancia completa a estacionariedad. La línea discontinua indica su magnitud, no un umbral de convergencia.")}{"\n    "}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Una curva finita no demuestra un ritmo asintótico. Para Metropolis de paseo simétrico, una objetivo Cauchy no tiene momentos exponenciales y la cadena no es geométricamente ergódica; véase")}{" "}<a href="https://arxiv.org/pdf/math/0404033#page=18" target="_blank" rel="noreferrer">{""}{tr("Roberts y Rosenthal, sección 3.4")}{""}</a>{""}{tr(". La velocidad y el error de promedios también dependen de la función estudiada, del inicio y de la escala de propuesta.")}{"\n    "}</p>
  </Widget>;
}
