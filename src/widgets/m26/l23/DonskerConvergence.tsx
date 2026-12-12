import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Plot, Curve, Segment, usePlot, rng, num, r2 } from '@/widgets/kit';

type Law = 'signs' | 'uniform' | 'skewed';
type Statistic = 'maximum' | 'positive';
type WalkResult = { path: [number, number][]; maxima: number[]; positives: number[] };
const REPLICAS = 400;

/** Fracción positiva de un tramo lineal. Un tramo idénticamente nulo no cuenta. */
function positiveFraction(x: number, y: number): number {
  if (x >= 0 && y >= 0 && (x > 0 || y > 0)) return 1;
  if (x <= 0 && y <= 0) return 0;
  return x > 0 ? x / (x - y) : y / (y - x);
}

function simulate(law: Law, steps: number, seed: number): WalkResult {
  const maxima: number[] = [], positives: number[] = [];
  let example: [number, number][] = [];
  const factor = 1 / Math.sqrt(steps);
  for (let i = 0; i < REPLICAS; i++) {
    const random = rng(2623000 + seed * 1000 + i);
    let rawPosition = 0, position = 0, maximum = 0, positive = 0;
    const path: [number, number][] = [[0, 0]];
    for (let k = 1; k <= steps; k++) {
      const u = random.uniform();
      // Las tres leyes tienen media 0 y varianza 1.
      const increment = law === 'signs' ? (u < 0.5 ? -1 : 1)
        : law === 'uniform' ? Math.sqrt(3) * (2 * u - 1) : (u < 0.2 ? 2 : -0.5);
      const previous = position;
      rawPosition += increment;
      position = rawPosition * factor;
      maximum = Math.max(maximum, position);
      positive += positiveFraction(previous, position) / steps;
      if (i === 0) path.push([k / steps, position]);
    }
    if (i === 0) example = path;
    maxima.push(maximum);
    positives.push(Math.max(0, Math.min(1, positive)));
  }
  return { path: example, maxima, positives };
}

/** 2Φ(x)−1 mediante cuadratura de Simpson, x no negativo. */
function brownianMaximumCdf(x: number): number {
  if (x <= 0) return 0;
  const n = 64, h = x / n;
  let sum = 1 + Math.exp(-x * x / 2);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * Math.exp(-0.5 * (i * h) ** 2);
  return Math.sqrt(2 / Math.PI) * h * sum / 3;
}

function empiricalCdf(values: number[], x: number): number {
  return values.reduce((count, value) => count + Number(value <= x), 0) / values.length;
}

function ChartLabels({ xEnd, yMin, yMax, time, showBottom = true }: { xEnd: number; yMin: number; yMax: number; time: boolean; showBottom?: boolean }) {
  const { sx, sy } = usePlot();
  const xs = time ? [0, 0.5, 1] : [0, xEnd / 2, xEnd];
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(0))} x2={r2(sx(xEnd))} y1={r2(sy(yMin))} y2={r2(sy(yMin))} stroke="var(--viz-axis)" />
    {xs.map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(yMin - 0.055 * (yMax - yMin)))} textAnchor={x === 0 ? 'start' : x === xEnd ? 'end' : 'middle'}>{num(x, 1)}</text>)}
    <text x={r2(sx(0) + 3)} y={r2(sy(yMax) + 10)}>{num(yMax, 1)}</text>
    {showBottom && <text x={r2(sx(0) + 3)} y={r2(sy(yMin) - 4)}>{num(yMin, 1)}</text>}
  </g>;
}

/** Compara las leyes de paseos centrados con las leyes límite brownianas. */
export default function DonskerConvergence({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [law, setLaw] = useState<Law>('signs');
  const [power, setPower] = useState(6);
  const [seed, setSeed] = useState(1);
  const [statistic, setStatistic] = useState<Statistic>('maximum');
  const n = 2 ** power;
  const result = useMemo(() => simulate(law, n, seed), [law, n, seed]);
  const values = statistic === 'maximum' ? result.maxima : result.positives;
  const end = statistic === 'maximum' ? 3 : 1;
  const empirical: [number, number][] = Array.from({ length: 101 }, (_, i) => {
    const x = end * i / 100;
    return [x, empiricalCdf(values, x)];
  });
  const theoretical: [number, number][] = Array.from({ length: 101 }, (_, i) => {
    const x = end * i / 100;
    return [x, statistic === 'maximum' ? brownianMaximumCdf(x) : 2 / Math.PI * Math.asin(Math.sqrt(x))];
  });
  const pathMin = Math.min(-0.5, ...result.path.map((p) => p[1]));
  const pathMax = Math.max(0.5, ...result.path.map((p) => p[1]));
  const padding = (pathMax - pathMin) * 0.1;
  const lower = pathMin - padding, upper = pathMax + padding;
  const mean = values.reduce((sum, value) => sum + value, 0) / REPLICAS;
  const atOne = empiricalCdf(result.maxima, 1);
  const belowHalf = empiricalCdf(result.positives, 0.5);

  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la ley y el número de pasos. Compara la función de distribución del máximo o del tiempo positivo con su límite browniano.")}
    onReset={() => { setLaw('signs'); setPower(6); setSeed(1); setStatistic('maximum'); }}
    controls={<>
      <Segmented label={tr("Ley de cada incremento")} value={law} onChange={setLaw} options={[{ value: 'signs', label: '±1' }, { value: 'uniform', label: tr("Uniforme") }, { value: 'skewed', label: tr("Asimétrica") }]} />
      <Slider label={tr("Exponente k: n = 2ᵏ")} value={power} min={4} max={9} step={1} onChange={setPower} />
      <Segmented label={tr("Distribución")} value={statistic} onChange={setStatistic} options={[{ value: 'maximum', label: tr("Máximo") }, { value: 'positive', label: tr("Tiempo positivo") }]} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Pasos por trayectoria")} value={String(n)} />
      <Readout label={tr("Trayectorias simuladas")} value={String(REPLICAS)} />
      <Readout label={tr("Media del estadístico")} value={num(mean, 3)} emphasis />
      <Readout label={tr("Máximo ≤ 1: proporción")} value={num(atOne, 3)} />
      <Readout label={tr("Tiempo positivo ≤ 0,5: proporción")} value={num(belowHalf, 3)} />
    </>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Primera de")}{" "}{REPLICAS} {""}{tr("trayectorias: suma de n incrementos dividida por √n e interpolada linealmente en el intervalo [0, 1].")}{""}</p>
    <Legend items={[{ label: tr("Paseo interpolado"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Nivel cero"), color: 'var(--viz-2)', kind: 'dash' }]} />
    <Plot x={[0, 1]} y={[lower - 0.14 * (upper - lower), upper]} height={190} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Una trayectoria del paseo reescalado")}>
      <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-2)" width={1} dashed />
      <Curve points={result.path} color="var(--viz-1)" width={1.8} />
      <ChartLabels xEnd={1} yMin={lower} yMax={upper} time />
    </Plot>
    <p style={{ margin: '0.5rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Funciones de distribución acumulada evaluadas en una rejilla y unidas por segmentos: para cada x, proporción de trayectorias cuyo")}{" "}{statistic === 'maximum' ? tr("máximo es menor o igual que x") : tr("tiempo positivo es menor o igual que x")}.</p>
    <Legend items={[{ label: tr("Paseos simulados"), color: 'var(--viz-1)', kind: 'line' }, { label: statistic === 'maximum' ? tr("Máximo browniano") : tr("Ley del arcoseno"), color: 'var(--viz-2)', kind: 'dash' }]} />
    <Plot x={[0, end]} y={[-0.14, 1.05]} height={205} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Distribución empírica y referencia browniana")}>
      <Curve points={empirical} color="var(--viz-1)" width={2} />
      <Curve points={theoretical} color="var(--viz-2)" width={2} dashed />
      <ChartLabels xEnd={end} yMin={0} yMax={1} time={false} showBottom={false} />
    </Plot>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Los incrementos son independientes: ±1 con probabilidad 1/2; uniforme en [−√3, √3]; o 2 con probabilidad 1/5 y −1/2 con probabilidad 4/5. En los tres casos la media es 0 y la varianza 1. La semilla fija reproduce la muestra; aumentar n no hace que cada trayectoria individual sea un browniano.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El máximo de la interpolación lineal se alcanza en un nodo. El tiempo positivo suma la fracción de cada tramo situada estrictamente por encima de cero; los cruces se interpolan y un tramo idénticamente cero no cuenta. En mallas finitas hay discrepancias y variación Monte Carlo.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Para el límite browniano estándar en [0, 1], P(máximo≤x)=2Φ(x)−1 si x≥0; la calculamos por cuadratura numérica. El tiempo positivo tiene CDF 2 arcsen(√x)/π para 0≤x≤1. El teorema asegura convergencia en distribución, no igualdad exacta en n finito.")}{""}</p>
  </Widget>;
}
