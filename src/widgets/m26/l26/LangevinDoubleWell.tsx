import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, usePlot, rng, num, pct, r2 } from '@/widgets/kit';

const PARTICLES = 200;
const STEP = 0.02;
const END = 80;
const N_STEPS = END / STEP;
const BINS = 40;
const MIN_X = -2.5;
const MAX_X = 2.5;
const BIN_WIDTH = (MAX_X - MIN_X) / BINS;
type Simulation = { snapshots: number[][]; arrivals: number[] };

function potential(x: number): number { return (x * x - 1) ** 2 / 4; }

/** Euler domesticado; cada réplica conserva posición y primer cruce observado. */
function simulate(temperature: number, seed: number): Simulation {
  const snapshots = Array.from({ length: END / 10 + 1 }, () => [] as number[]);
  const arrivals: number[] = [];
  const random = rng(262600 + seed);
  const noise = Math.sqrt(2 * temperature * STEP);
  for (let i = 0; i < PARTICLES; i++) {
    let x = -1, arrival = Infinity;
    snapshots[0].push(x);
    for (let j = 1; j <= N_STEPS; j++) {
      const drift = x - x ** 3;
      x += STEP * drift / (1 + STEP * Math.abs(drift)) + noise * random.normal();
      if (x >= 1 && !Number.isFinite(arrival)) arrival = j * STEP;
      if (j % (10 / STEP) === 0) snapshots[j / (10 / STEP)].push(x);
    }
    arrivals.push(arrival);
  }
  return { snapshots, arrivals };
}

/** Integral de Gibbs en [-4,4], donde la cola es despreciable en el rango mostrado. */
function gibbsNormalizer(temperature: number): number {
  const parts = 512, lo = -4, h = 8 / parts;
  let sum = Math.exp(-potential(lo) / temperature) + Math.exp(-potential(-lo) / temperature);
  for (let i = 1; i < parts; i++) sum += (i % 2 ? 4 : 2) * Math.exp(-potential(lo + i * h) / temperature);
  return sum * h / 3;
}

function Bars({ heights }: { heights: number[] }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true">{heights.map((height, i) => {
    const x0 = MIN_X + i * BIN_WIDTH, x1 = x0 + BIN_WIDTH;
    return <rect key={i} x={r2(sx(x0))} y={r2(sy(height))} width={r2(Math.max(0, sx(x1) - sx(x0) - 0.3))} height={r2(sy(0) - sy(height))} fill="var(--viz-1)" fillOpacity={0.75} />;
  })}</g>;
}

function ChartAxes({ minX, maxX, bottom, top, ticks }: { minX: number; maxX: number; bottom: number; top: number; ticks: number[] }) {
  const { sx, sy } = usePlot();
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(minX))} x2={r2(sx(maxX))} y1={r2(sy(bottom))} y2={r2(sy(bottom))} stroke="var(--viz-axis)" />
    {ticks.map((x, i) => <text key={x} x={r2(sx(x))} y={r2(sy(bottom - 0.07 * (top - bottom)))} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{num(x, x % 1 ? 1 : 0)}</text>)}
    <text x={r2(sx(maxX) - 3)} y={r2(sy(top) + 10)} textAnchor="end">{num(top, 2)}</text>
  </g>;
}

/** Enseña la distribución de Gibbs y el tiempo de transición censurado en un doble pozo. */
export default function LangevinDoubleWell({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [temperature, setTemperature] = useState(0.18);
  const [horizon, setHorizon] = useState(40);
  const [seed, setSeed] = useState(1);
  const simulation = useMemo(() => simulate(temperature, seed), [temperature, seed]);
  const values = simulation.snapshots[horizon / 10];
  const histogram = Array(BINS).fill(0) as number[];
  for (const x of values) {
    const bin = Math.floor((x - MIN_X) / BIN_WIDTH);
    if (bin >= 0 && bin < BINS) histogram[bin]++;
  }
  const outside = values.length - histogram.reduce((a, b) => a + b, 0);
  const heights = histogram.map((count) => count / (PARTICLES * BIN_WIDTH));
  const normalizer = gibbsNormalizer(temperature);
  const gibbs: [number, number][] = Array.from({ length: 201 }, (_, i) => {
    const x = MIN_X + (MAX_X - MIN_X) * i / 200;
    return [x, Math.exp(-potential(x) / temperature) / normalizer];
  });
  const ymax = Math.max(0.1, ...heights, ...gibbs.map((p) => p[1])) * 1.1;
  const arrived = simulation.arrivals.filter((time) => time <= horizon).length;
  const restricted = simulation.arrivals.reduce((sum, time) => sum + Math.min(time, horizon), 0) / PARTICLES;
  const survival: [number, number][] = Array.from({ length: 81 }, (_, i) => {
    const time = horizon * i / 80;
    return [time, simulation.arrivals.filter((arrival) => arrival > time).length / PARTICLES];
  });
  const kramers = Math.PI * Math.sqrt(2) * Math.exp(0.25 / temperature);

  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la temperatura y el horizonte. Compara la densidad observada con Gibbs y las llegadas registradas con las censuradas.")}
    onReset={() => { setTemperature(0.18); setHorizon(40); setSeed(1); }}
    controls={<>
      <Slider label={tr("Temperatura T")} value={temperature} min={0.08} max={0.35} step={0.01} onChange={setTemperature} format={(x) => num(x, 2)} />
      <Slider label={tr("Horizonte de observación")} value={horizon} min={10} max={END} step={10} onChange={setHorizon} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} />
    </>}
    readouts={<>
      <Readout label={tr("Llegadas observadas a +1")} value={`${arrived} / ${PARTICLES}`} emphasis />
      <Readout label={tr("Censuradas al horizonte")} value={`${PARTICLES - arrived} / ${PARTICLES}`} />
      <Readout label={tr("Media restringida al horizonte")} value={num(restricted, 2)} />
      <Readout label={tr("Escala de Kramers, asintótica")} value={num(kramers, 2)} />
      <Readout label={tr("Fuera del histograma")} value={String(outside)} />
      <Readout label={tr("Sin llegada observada")} value={pct((PARTICLES - arrived) / PARTICLES, 1)} />
    </>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{PARTICLES} {""}{tr("partículas parten de x=−1. Las barras muestran sus posiciones al horizonte; la curva es la densidad estacionaria de la difusión continua, no la distribución inicial.")}{""}</p>
    <Legend items={[{ label: tr("Posiciones simuladas"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Referencia de Gibbs"), color: 'var(--viz-2)', kind: 'line' }]} />
    <Plot x={[MIN_X, MAX_X]} y={[-0.14 * ymax, ymax]} height={220} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Histograma de posiciones y densidad de Gibbs")}>
      <Bars heights={heights} /><Curve points={gibbs} color="var(--viz-2)" width={2} />
      <ChartAxes minX={MIN_X} maxX={MAX_X} bottom={0} top={ymax} ticks={[-2, -1, 0, 1, 2]} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Proporción que aún no ha alcanzado x=+1 en los nodos observados. La curva termina en el horizonte elegido; no asigna tiempos de llegada a quienes siguen censurados.")}{""}</p>
    <Legend items={[{ label: tr("Sin llegada observada"), color: 'var(--viz-3)', kind: 'line' }]} />
    <Plot x={[0, horizon]} y={[-0.14, 1.05]} height={180} equal={false} axes={false} grid={false} ticks={false} ariaLabel={tr("Proporción de partículas sin llegada observada")}>
      <Curve points={survival} color="var(--viz-3)" width={2} />
      <ChartAxes minX={0} maxX={horizon} bottom={0} top={1} ticks={[0, horizon / 2, horizon]} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Modelo continuo: dX=−U′(X)dt+√(2T)dB, U(x)=(x²−1)²/4. La referencia de Gibbs es proporcional a exp(−U/T), normalizada numéricamente en [−4,4]. Las barras dividen por")}{" "}{PARTICLES} {""}{tr("y por el ancho de cada intervalo, también cuando hay partículas fuera de la gráfica.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La simulación usa Euler domesticado con Δt=")}{""}{num(STEP, 2)}{""}{tr(": la deriva b se sustituye en cada paso por b/(1+Δt|b|). Es una aproximación, con sesgo de discretización y distribución estacionaria diferente de Gibbs. Los cruces entre nodos pueden retrasar o escapar a la detección.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("La media restringida promedia min(τ observada, horizonte); para las trayectorias sin llegada usa el horizonte como tiempo censurado, no como una llegada real. La escala de Kramers 2π exp[1/(4T)]/√2 aproxima la esperanza de transición entre los pozos cuando T tiende a cero; no es la media restringida ni una igualdad exacta a temperatura finita.")}{""}</p>
  </Widget>;
}
