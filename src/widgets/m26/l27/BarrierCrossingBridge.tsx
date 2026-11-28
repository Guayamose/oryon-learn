import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Slider, Widget, num, pct, rng, type Series } from '@/widgets/kit';

const FINE_STEPS = 128;
const PATHS = 3000;
const INITIAL_SEED = 2627;
const INITIAL_MU = 0;
const INITIAL_SIGMA = 1;
const INITIAL_BARRIER = 1;
const INITIAL_POWER = 3;
type Params = { mu: number; sigma: number; barrier: number; coarseSteps: number };
type Summary = { coarse: number; fine: number; bridge: number; coarseSe: number; fineSe: number; bridgeSe: number; pairedDifference: number; pairedSe: number; example: number[]; exampleMissed: boolean };

function probabilityText(value: number): string {
  return value > 0 && value < 0.0005 ? '<0,1 %' : pct(value, 1);
}

/** Integración de la cola normal por Simpson, sin restar números casi iguales. */
export function normalCdf(x: number): number {
  const intervals = 512, width = 12 / intervals, a = Math.abs(x);
  let sum = 1 + Math.exp(-12 * a - 72);
  for (let i = 1; i < intervals; i++) {
    const u = i * width;
    sum += (i % 2 ? 4 : 2) * Math.exp(-a * u - u * u / 2);
  }
  const tail = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI) * sum * width / 3;
  return x <= 0 ? tail : 1 - tail;
}

/** Reflexión para X_t = μt + σB_t, barrera b > 0, horizonte 1. */
export function analyticCrossing(mu: number, sigma: number, barrier: number): number {
  return normalCdf((mu - barrier) / sigma) + Math.exp(2 * mu * barrier / (sigma * sigma)) * normalCdf((-mu - barrier) / sigma);
}

export function makePaths(seed: number): Float64Array[] {
  const random = rng(seed);
  return Array.from({ length: PATHS }, () => {
    const b = new Float64Array(FINE_STEPS + 1);
    for (let i = 1; i <= FINE_STEPS; i++) b[i] = b[i - 1] + random.normal() / Math.sqrt(FINE_STEPS);
    return b;
  });
}

/** Probabilidad de cruce condicional en los nodos de la malla gruesa. */
export function conditionalCrossing(nodes: number[], barrier: number, sigma: number): number {
  const dt = 1 / (nodes.length - 1);
  let logSurvival = 0;
  for (let i = 1; i < nodes.length; i++) {
    const x = nodes[i - 1], y = nodes[i];
    if (x >= barrier || y >= barrier) return 1;
    const probability = Math.exp(-2 * (barrier - x) * (barrier - y) / (sigma * sigma * dt));
    if (probability >= 1) return 1;
    logSurvival += Math.log1p(-probability);
  }
  return -Math.expm1(logSurvival);
}

export function evaluate(paths: Float64Array[], p: Params): Summary {
  const stride = FINE_STEPS / p.coarseSteps;
  let coarseSum = 0, fineSum = 0, bridgeSum = 0, bridgeSquares = 0, diffSum = 0, diffSquares = 0;
  let example: number[] | null = null;
  for (const b of paths) {
    const x = Array.from(b, (bt, i) => p.mu * i / FINE_STEPS + p.sigma * bt);
    const nodes = Array.from({ length: p.coarseSteps + 1 }, (_, i) => x[i * stride]);
    const coarse = nodes.some((v) => v >= p.barrier) ? 1 : 0;
    const fine = x.some((v) => v >= p.barrier) ? 1 : 0;
    const bridge = conditionalCrossing(nodes, p.barrier, p.sigma);
    const difference = bridge - fine;
    coarseSum += coarse; fineSum += fine; bridgeSum += bridge; bridgeSquares += bridge * bridge;
    diffSum += difference; diffSquares += difference * difference;
    if (!example && fine && !coarse) example = x;
  }
  const n = paths.length, coarse = coarseSum / n, fine = fineSum / n, bridge = bridgeSum / n, pairedDifference = diffSum / n;
  return {
    coarse, fine, bridge,
    coarseSe: Math.sqrt(coarse * (1 - coarse) / (n - 1)),
    fineSe: Math.sqrt(fine * (1 - fine) / (n - 1)),
    bridgeSe: Math.sqrt(Math.max(0, bridgeSquares / n - bridge * bridge) / (n - 1)),
    pairedDifference,
    pairedSe: Math.sqrt(Math.max(0, diffSquares / n - pairedDifference * pairedDifference) / (n - 1)),
    example: example ?? Array.from(paths[0], (bt, i) => p.mu * i / FINE_STEPS + p.sigma * bt),
    exampleMissed: example !== null,
  };
}

export default function BarrierCrossingBridge({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [mu, setMu] = useState(INITIAL_MU);
  const [sigma, setSigma] = useState(INITIAL_SIGMA);
  const [barrier, setBarrier] = useState(INITIAL_BARRIER);
  const [power, setPower] = useState(INITIAL_POWER);
  const [seed, setSeed] = useState(INITIAL_SEED);
  const paths = useMemo(() => makePaths(seed), [seed]);
  const coarseSteps = 2 ** power;
  const params = useMemo(() => ({ mu, sigma, barrier, coarseSteps }), [mu, sigma, barrier, coarseSteps]);
  const result = useMemo(() => evaluate(paths, params), [paths, params]);
  const theory = analyticCrossing(mu, sigma, barrier);
  const stride = FINE_STEPS / coarseSteps;
  const finePoints: [number, number][] = result.example.map((x, i) => [i / FINE_STEPS, x]);
  const coarsePoints: [number, number][] = Array.from({ length: coarseSteps + 1 }, (_, i) => [i / coarseSteps, result.example[i * stride]]);
  const allValues = [...result.example, barrier, 0];
  const lower = Math.min(...allValues), upper = Math.max(...allValues), margin = Math.max(0.1, (upper - lower) * 0.12);
  // El dominio redondeado evita diferencias de precisión entre SSR y navegador en las marcas SVG.
  const plotMin = Math.floor((lower - margin) * 4) / 4, plotMax = Math.ceil((upper + margin) * 4) / 4;
  const series: Series[] = [
    { name: tr("Malla fina"), color: 'var(--viz-1)', points: finePoints },
    { name: tr("Malla gruesa"), color: 'var(--viz-3)', points: coarsePoints, dashed: true },
    { name: tr("Barrera"), color: 'var(--ink-2)', points: [[0, barrier], [1, barrier]], dashed: true },
  ];
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la barrera, la deriva y la malla. Compara los nodos con los puentes, usando las mismas trayectorias.")} onReset={() => { setMu(INITIAL_MU); setSigma(INITIAL_SIGMA); setBarrier(INITIAL_BARRIER); setPower(INITIAL_POWER); setSeed(INITIAL_SEED); }} controls={<>
    <Slider label={tr("Barrera logarítmica b")} value={barrier} min={0.5} max={2} step={0.1} onChange={setBarrier} />
    <Slider label={tr("Deriva logarítmica μ")} value={mu} min={-0.6} max={0.6} step={0.1} onChange={setMu} />
    <Slider label={tr("Volatilidad σ")} value={sigma} min={0.4} max={1.4} step={0.1} onChange={setSigma} />
    <Slider label={tr("Intervalos de la malla gruesa, 2ᵏ")} value={power} min={2} max={5} step={1} onChange={setPower} format={(value) => String(2 ** value)} />
    <Button onClick={() => setSeed((previous) => previous + 1)}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Cruce en nodos gruesos")} value={probabilityText(result.coarse)} />
    <Readout label={tr("Cruce en nodos finos")} value={probabilityText(result.fine)} />
    <Readout label={tr("Puentes, malla gruesa")} value={probabilityText(result.bridge)} />
    <Readout label={tr("Probabilidad continua teórica")} value={probabilityText(theory)} />
    <Readout label={tr("Error estándar gruesa")} value={pct(result.coarseSe, 2)} />
    <Readout label={tr("Error estándar fina")} value={pct(result.fineSe, 2)} />
    <Readout label={tr("Error estándar puentes")} value={pct(result.bridgeSe, 2)} />
    <Readout label={tr("Puentes menos fina")} value={pct(result.pairedDifference, 2)} />
    <Readout label={tr("Error estándar de diferencia")} value={pct(result.pairedSe, 2)} />
    <Readout label={tr("Trayectorias")} value={String(PATHS)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{result.exampleMissed ? tr("La figura elige la primera trayectoria que cruza en un nodo fino y no en uno grueso: es un ejemplo seleccionado, no una muestra típica.") : tr("En esta muestra no hay una trayectoria que cruce solo en nodos finos; se muestra la primera trayectoria simulada.")} {""}{tr("Las líneas entre nodos son interpolaciones: incluso la malla fina puede perder cruces.")}{""}</p>
    <LineChart series={series} x={{ domain: [0, 1], label: tr("tiempo t") }} y={{ domain: [plotMin, plotMax] }} height={250} hover={false} endDots={false} />
    <p style={paragraph}>{""}{tr("Simulamos")}{" "}{PATHS} {""}{tr("caminos con X₀ = 0 y Xₜ = μt + σBₜ en [0,1]. Equivale a log(Sₜ/S₀) para un GBM de parámetros constantes: si su deriva de precio es m, entonces μ = m − σ²/2. La barrera de precio correspondiente es S₀eᵇ. La malla fina tiene")}{" "}{FINE_STEPS} {""}{tr("intervalos y la gruesa toma")}{" "}{coarseSteps} {""}{tr("de sus mismos subintervalos agrupados.")}{""}</p>
    <p style={paragraph}>{""}{tr("Si ambos extremos x,y están por debajo de b, la probabilidad de que el puente cruce entre nodos es exp[−2(b−x)(b−y)/(σ²Δt)]; si algún extremo alcanza b, es 1. La deriva constante desaparece al condicionar en los extremos. Multiplicamos probabilidades de no cruce y promediamos la probabilidad condicional de cruce sobre las mismas trayectorias. El estimador con puentes elimina el sesgo de monitorización para este modelo y esta barrera, pero conserva error Monte Carlo.")}{""}</p>
    <p style={paragraph}>{""}{tr("La referencia continua es Φ((μ−b)/σ) + exp(2μb/σ²) Φ((−μ−b)/σ). Φ se calcula por integración numérica de la cola normal. Los errores estándar son muestrales; la diferencia entre puentes y nodos finos usa errores emparejados. Si no se observa ningún cruce, un error estándar estimado cero no demuestra que el evento sea imposible. El conteo fino no es menor que el grueso porque las mallas están anidadas; la cercanía de cada estimación a la teoría varía con la muestra.")}{""}</p>
  </Widget>;
}
