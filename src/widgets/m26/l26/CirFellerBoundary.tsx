import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Curve, Legend, Plot, Readout, Segment, Slider, Widget, Button, num, pct, r2, rng, useNarrow, usePlot, useWidth, type Vec2 } from '@/widgets/kit';

const PATHS = 500;
const STEPS = 60;
const HORIZON = 5;
const DISPLAY_PATHS = 12;
const INITIAL_SEED = 2626;
type Random = ReturnType<typeof rng>;
type CirParameters = { kappa: number; theta: number; sigma: number };
type CirData = { paths: number[][]; terminals: number[]; nearCount: number; threshold: number };

/** Poisson por suma de variables independientes de media como máximo 20. */
export function poisson(random: Random, mean: number): number {
  if (mean <= 0) return 0;
  const parts = Math.ceil(mean / 20), partMean = mean / parts, cutoff = Math.exp(-partMean);
  let sum = 0;
  for (let part = 0; part < parts; part++) {
    let product = 1, count = 0;
    do { count++; product *= random.uniform(); } while (product > cutoff);
    sum += count - 1;
  }
  return sum;
}

function positiveUniform(random: Random): number {
  let u = random.uniform();
  while (u === 0) u = random.uniform();
  return u;
}

/** Gamma(a, escala 1): Marsaglia y Tsang, con aumento de forma si a < 1. */
export function gammaShape(random: Random, shape: number): number {
  if (shape < 1) return gammaShape(random, shape + 1) * Math.pow(positiveUniform(random), 1 / shape);
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  while (true) {
    const z = random.normal(), root = 1 + c * z;
    if (root <= 0) continue;
    const v = root ** 3, u = positiveUniform(random);
    if (u < 1 - 0.0331 * z ** 4 || Math.log(u) < z * z / 2 + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Transición exacta en la malla: c χ² no central, sin truncar ni discretizar Euler. */
export function cirTransition(random: Random, x: number, p: CirParameters, dt: number): number {
  const decay = Math.exp(-p.kappa * dt);
  const oneMinus = -Math.expm1(-p.kappa * dt);
  const c = p.sigma * p.sigma * oneMinus / (4 * p.kappa);
  const degrees = 4 * p.kappa * p.theta / (p.sigma * p.sigma);
  const noncentral = decay * x / c;
  const k = poisson(random, noncentral / 2);
  return 2 * c * gammaShape(random, degrees / 2 + k);
}

export function simulate(seed: number, p: CirParameters): CirData {
  const random = rng(seed), dt = HORIZON / STEPS, threshold = 0.05 * p.theta;
  const paths: number[][] = [], terminals: number[] = [];
  let nearCount = 0;
  for (let j = 0; j < PATHS; j++) {
    const path = [p.theta]; let near = false;
    for (let i = 0; i < STEPS; i++) {
      const next = cirTransition(random, path[i], p, dt);
      path.push(next);
      if (next <= threshold) near = true;
    }
    if (near) nearCount++;
    paths.push(path); terminals.push(path[STEPS]);
  }
  return { paths, terminals, nearCount, threshold };
}

/** Aproximación de Lanczos de log Γ para argumentos positivos. */
function logGamma(z: number): number {
  const coefficients = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  let sum = 0.9999999999998099;
  coefficients.forEach((coefficient, i) => { sum += coefficient / (x + i + 1); });
  const t = x + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}

/** CDF gamma regularizada mediante serie o fracción continua, sin evaluar la densidad en cero. */
export function gammaCdf(x: number, shape: number, scale: number): number {
  if (x <= 0) return 0;
  const z = x / scale, logFactor = shape * Math.log(z) - z - logGamma(shape), eps = 1e-14;
  if (z < shape + 1) {
    let term = 1 / shape, sum = term;
    for (let n = 1; n < 10000; n++) { term *= z / (shape + n); sum += term; if (Math.abs(term) < Math.abs(sum) * eps) break; }
    return Math.max(0, Math.min(1, sum * Math.exp(logFactor)));
  }
  const tiny = 1e-300;
  let b = z + 1 - shape, c = 1 / tiny, d = 1 / b, h = d;
  for (let n = 1; n < 10000; n++) {
    const a = -n * (n - shape); b += 2;
    d = a * d + b; if (Math.abs(d) < tiny) d = tiny;
    c = b + a / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c; h *= delta;
    if (Math.abs(delta - 1) < eps) break;
  }
  return Math.max(0, Math.min(1, 1 - Math.exp(logFactor) * h));
}

function ChartLabels({ top, threshold }: { top: number; threshold: number }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    {[0, 1, 2, 3, 4, 5].map((t) => <text key={t} x={r2(sx(t))} y={r2(sy(-0.09 * top))} textAnchor="middle">{t}</text>)}
    <text x={r2(sx(0) - 5)} y={r2(sy(top * 0.92) + 3)} textAnchor="end">{num(top * 0.92, 2)}</text>
    <text x={r2(sx(0) - 5)} y={r2(sy(0) + 3)} textAnchor="end">0</text>
    <text x={r2(sx(5))} y={r2(sy(threshold) - 4)} textAnchor="end">ε</text>
  </g>;
}

function Histogram({ terminals, shape, scale, theta, locale }: { terminals: number[]; shape: number; scale: number; theta: number; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const narrow = useNarrow(), sorted = [...terminals].sort((a, b) => a - b);
  const upper = Math.max(theta * 2, sorted[Math.floor(0.99 * (sorted.length - 1))]);
  const bins = 24, counts = Array(bins).fill(0) as number[];
  let outside = 0;
  for (const x of terminals) { if (x > upper) outside++; else counts[Math.min(bins - 1, Math.floor(x / upper * bins))]++; }
  const expected = Array.from({ length: bins }, (_, i) => gammaCdf(upper * (i + 1) / bins, shape, scale) - gammaCdf(upper * i / bins, shape, scale));
  const maxFraction = Math.max(...counts.map((count) => count / terminals.length), ...expected, 0.01) * 1.1;
  const height = narrow ? 190 : 210, left = 42, right = 12, top = 10, bottom = 30, w = width - left - right, h = height - top - bottom;
  const y = (v: number) => top + h * (1 - v / maxFraction);
  return <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${locale === "en" ? "Final histogram and stationary gamma probabilities" : "Histograma final y probabilidades de la gamma estacionaria"}; ${outside} ${locale === "en" ? "terminal values outside the axis" : "valores terminales fuera del eje"}`}>
      {counts.map((count, i) => <rect key={i} x={r2(left + i * w / bins + 0.5)} y={r2(y(count / terminals.length))} width={r2(Math.max(0, w / bins - 1))} height={r2(top + h - y(count / terminals.length))} fill="var(--viz-1)" opacity={0.65} />)}
      <polyline points={expected.map((v, i) => `${r2(left + (i + 0.5) * w / bins)},${r2(y(v))}`).join(' ')} fill="none" stroke="var(--viz-3)" strokeWidth={2} />
      <line x1={left} x2={r2(left + w)} y1={r2(top + h)} y2={r2(top + h)} stroke="var(--line-strong)" />
      <text x={left - 5} y={top + 5} textAnchor="end" fontSize="10" fill="var(--ink-2)">{pct(maxFraction, 0)}</text>
      {[0, upper / 2, upper].map((x, i) => <text key={i} x={r2(left + i * w / 2)} y={height - 10} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize="10" fill="var(--ink-2)">{num(x, 3)}</text>)}
    </svg>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', textAlign: 'center' }}>{locale === 'en' ? 'Value at t = ' : 'Valor en t = '}{HORIZON}{locale === 'en' ? ' · outside axis: ' : ' · fuera del eje: '}{outside}{locale === 'en' ? ' of ' : ' de '}{terminals.length}{locale === 'en' ? ' terminal values' : ' terminales'}</div>
  </div>;
}

export default function CirFellerBoundary({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [kappa, setKappa] = useState(1.5);
  const [theta, setTheta] = useState(0.04);
  const [sigma, setSigma] = useState(0.3);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const p = useMemo(() => ({ kappa, theta, sigma }), [kappa, theta, sigma]);
  const result = useMemo(() => simulate(seed, p), [seed, p]);
  // Los controles son decimales exactos de una o dos cifras: preserva α = 1 en la frontera.
  const kappaUnits = Math.round(kappa * 10), thetaUnits = Math.round(theta * 100), sigmaUnits = Math.round(sigma * 100);
  const shape = 20 * kappaUnits * thetaUnits / (sigmaUnits * sigmaUnits), scale = sigma * sigma / (2 * kappa);
  const shown = result.paths.slice(0, DISPLAY_PATHS);
  const top = Math.max(2 * theta, ...shown.flat()) * 1.08;
  const near = result.nearCount / PATHS, se = Math.sqrt(near * (1 - near) / (PATHS - 1));
  const meanTerminal = result.terminals.reduce((a, b) => a + b, 0) / PATHS;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia los parámetros y compara la proximidad a cero en los nodos con la condición de Feller y la gamma estacionaria.")} onReset={() => { setKappa(1.5); setTheta(0.04); setSigma(0.3); setSeed(INITIAL_SEED); }} controls={<>
    <Slider label={tr("Velocidad de reversión κ")} value={kappa} min={0.5} max={2.5} step={0.1} onChange={setKappa} />
    <Slider label={tr("Nivel de reversión θ")} value={theta} min={0.04} max={0.12} step={0.01} onChange={setTheta} />
    <Slider label={tr("Volatilidad σ")} value={sigma} min={0.2} max={0.6} step={0.02} onChange={setSigma} />
    <Button onClick={() => setSeed((previous) => previous + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label="Feller α = 2κθ/σ²" value={num(shape, 3)} />
    <Readout label={tr("Frontera cero")} value={shape >= 1 ? tr("Inaccesible") : tr("Accesible")} />
    <Readout label={tr("Nodos ≤ ε, al menos una vez")} value={pct(near, 1)} />
    <Readout label={tr("Error estándar estimado")} value={pct(se, 2)} />
    <Readout label={tr("Media terminal muestral")} value={num(meanTerminal, 4)} />
    <Readout label={tr("Media terminal teórica")} value={num(theta, 4)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("Cada línea es una de las primeras")}{" "}{DISPLAY_PATHS} {""}{tr("trayectorias, iniciadas en X₀ = θ. La línea discontinua marca ε = 0,05θ =")}{" "}{num(result.threshold, 4)}{""}{tr(". Estar por debajo de ε en un nodo indica proximidad, no que se haya tocado cero.")}{""}</p>
    <Plot x={[-0.45, HORIZON + 0.1]} y={[-0.13 * top, top]} height={215} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Trayectorias CIR simuladas en nodos y umbral positivo de proximidad")}>
      <ChartLabels top={top} threshold={result.threshold} />
      <Segment from={[0, result.threshold]} to={[HORIZON, result.threshold]} color="var(--viz-3)" dashed />
      {shown.map((path, i) => <Curve key={i} points={path.map((x, j) => [HORIZON * j / STEPS, x] as Vec2)} color="var(--viz-1)" width={1.4} opacity={0.45 + 0.5 * i / DISPLAY_PATHS} />)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Tiempo · eje vertical: X")}{""}</div>
    <Legend items={[{ label: tr("Trayectorias en malla"), color: 'var(--viz-1)' }, { label: tr("Umbral ε > 0"), color: 'var(--viz-3)', kind: 'dash' }]} />
    <p style={paragraph}>{""}{tr("Barras: valores terminales de las")}{" "}{PATHS} {""}{tr("trayectorias en t =")}{" "}{HORIZON}{""}{tr(". Línea: probabilidades de los mismos intervalos según la gamma estacionaria, no una curva ajustada a los terminales. El proceso parte de θ, no de la distribución estacionaria: ambas leyes pueden diferir a tiempo finito. Los valores fuera del eje cuentan en las lecturas; la línea también tiene masa fuera del eje.")}{""}</p>
    <Histogram locale={locale} terminals={result.terminals} shape={shape} scale={scale} theta={theta} />
    <Legend items={[{ label: tr("Distribución terminal simulada"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Gamma estacionaria"), color: 'var(--viz-3)' }]} />
    <p style={paragraph}>{""}{tr("Modelo: dX = κ(θ−X)dt + σ√X dB, con parámetros positivos. La estacionaria es Gamma de forma α = 2κθ/σ² y escala σ²/(2κ). Cuando α < 1, su densidad diverge al acercarse a cero; aquí se calculan probabilidades de intervalos mediante la CDF, incluida la primera barra, sin evaluar la densidad en cero.")}{""}</p>
    <p style={paragraph}>{""}{tr("Con X₀ > 0, si α ≥ 1 el cero es inaccesible; si 0 < α < 1 puede alcanzarse y el CIR estándar sale de él instantáneamente. Una malla, aunque use transiciones exactas, no revela todos los cruces entre nodos. Por tanto el porcentaje de nodos ≤ ε no es una probabilidad estimada de tocar cero y depende de ε y de la malla. Si no observamos proximidades, el error estándar estimado es cero, pero eso no descarta una probabilidad positiva.")}{""}</p>
    <p style={paragraph}>{""}{tr("Simulamos")}{" "}{PATHS} {""}{tr("trayectorias independientes con")}{" "}{STEPS} {""}{tr("intervalos y semilla")}{" "}{seed}{""}{tr(". Cada transición es una chi-cuadrado no central escalada, generada como mezcla exacta de Poisson y gamma; la suma de Poisson de medias pequeñas evita el subdesbordamiento para parámetros grandes. La curva une nodos solo para visualizar. Referencia:")}{" "}<a href="https://arxiv.org/abs/0802.4411" target="_blank" rel="noreferrer">{""}{tr("Malham y Wiese, simulación chi-cuadrado de CIR")}{""}</a>.</p>
  </Widget>;
}
