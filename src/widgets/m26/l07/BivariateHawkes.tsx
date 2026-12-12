import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, Plot, Curve, PointMark, rng, num, r2, type Vec2 } from '@/widgets/kit';

const MU = 0.25;
const BETA = 1;
const BIN = 2;
const MAX_EVENTS = 1000;
const MAX_LAG = 6;
type Matrix = [[number, number], [number, number]];
type Event = { time: number; type: 0 | 1 };
type Point = [number, number];
const DEFAULT: Matrix = [[0.25, 0.15], [0.2, 0.25]];

/** Ogata: la intensidad total justo después del último candidato domina la intensidad hasta el siguiente. */
function simulate(A: Matrix, T: number, seed: number) {
  const random = rng(260700 + seed);
  const events: Event[] = [];
  let t = 0;
  let excitation: [number, number] = [0, 0];
  let censored = false;
  while (t < T) {
    const upper = 2 * MU + excitation[0] + excitation[1];
    let u = 0;
    while (u === 0) u = random.uniform();
    const dt = -Math.log(u) / upper;
    if (t + dt > T) { t = T; break; }
    t += dt;
    const decay = Math.exp(-BETA * dt);
    excitation = [excitation[0] * decay, excitation[1] * decay];
    const lambda0 = MU + excitation[0];
    const lambda1 = MU + excitation[1];
    const mark = random.uniform() * upper;
    if (mark >= lambda0 + lambda1) continue;
    const type: 0 | 1 = mark < lambda0 ? 0 : 1;
    events.push({ time: t, type });
    excitation = [excitation[0] + BETA * A[0][type], excitation[1] + BETA * A[1][type]];
    if (events.length >= MAX_EVENTS) { censored = true; break; }
  }
  return { events, end: t, censored };
}

/** Correlación de Pearson de conteos solapados: tipo 1 en b, tipo 2 en b+lag. */
function lagCorrelation(x: number[], y: number[], lag: number): number | null {
  const start = Math.max(0, -lag);
  const end = Math.min(x.length, y.length - lag);
  const n = end - start;
  if (n < 2) return null;
  let sx = 0, sy = 0;
  for (let i = start; i < end; i++) { sx += x[i]; sy += y[i + lag]; }
  const mx = sx / n, my = sy / n;
  let xx = 0, yy = 0, xy = 0;
  for (let i = start; i < end; i++) {
    const dx = x[i] - mx, dy = y[i + lag] - my;
    xx += dx * dx; yy += dy * dy; xy += dx * dy;
  }
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null;
}

export default function BivariateHawkes({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [A, setA] = useState<Matrix>(DEFAULT);
  const [horizon, setHorizon] = useState(80);
  const [seed, setSeed] = useState(1);
  const sample = useMemo(() => simulate(A, horizon, seed), [A, horizon, seed]);
  const rho = (A[0][0] + A[1][1] + Math.sqrt((A[0][0] - A[1][1]) ** 2 + 4 * A[0][1] * A[1][0])) / 2;
  const bins = Math.floor(sample.end / BIN);
  const counts = [Array<number>(bins).fill(0), Array<number>(bins).fill(0)];
  const cumulative: [Point[], Point[]] = [[[0, 0]], [[0, 0]]];
  const total = [0, 0];
  for (const e of sample.events) {
    const bin = Math.floor(e.time / BIN);
    if (bin < bins) counts[e.type][bin]++;
    const at = r2(e.time);
    cumulative[e.type].push([at, total[e.type]]);
    total[e.type]++;
    cumulative[e.type].push([at, total[e.type]]);
  }
  for (let i = 0; i < 2; i++) cumulative[i].push([r2(sample.end), total[i]]);
  const lags = Array.from({ length: 2 * MAX_LAG + 1 }, (_, i) => i - MAX_LAG);
  const correlations = lags.map((lag) => lagCorrelation(counts[0], counts[1], lag));
  const corrPoints: Vec2[] = lags.map((lag, i) => [lag, correlations[i] ?? NaN]);
  const zeroLag = correlations[MAX_LAG];
  const setEntry = (row: 0 | 1, col: 0 | 1, v: number) => setA((old) => {
    const next: Matrix = [[...old[0]], [...old[1]]];
    next[row][col] = v;
    return next;
  });

  return (
    <Widget locale={locale}
      hint={tr("Cambia los términos cruzados: la columna indica el tipo que llega y la fila el tipo cuya intensidad aumenta.")}
      onReset={() => { setA(DEFAULT); setHorizon(80); setSeed(1); }}
      controls={
        <>
          <Slider label={tr("1 excita a 1: a₁₁")} value={A[0][0]} min={0} max={1.2} step={0.05} onChange={(v) => setEntry(0, 0, v)} color="var(--viz-1)" />
          <Slider label={tr("2 excita a 1: a₁₂")} value={A[0][1]} min={0} max={1.2} step={0.05} onChange={(v) => setEntry(0, 1, v)} color="var(--viz-1)" />
          <Slider label={tr("1 excita a 2: a₂₁")} value={A[1][0]} min={0} max={1.2} step={0.05} onChange={(v) => setEntry(1, 0, v)} color="var(--viz-5)" />
          <Slider label={tr("2 excita a 2: a₂₂")} value={A[1][1]} min={0} max={1.2} step={0.05} onChange={(v) => setEntry(1, 1, v)} color="var(--viz-5)" />
          <Slider label={tr("Horizonte solicitado")} value={horizon} min={20} max={100} step={10} onChange={setHorizon} />
          <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={10} step={1} onChange={setSeed} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Radio espectral ρ(A)")} value={num(rho, 3)} emphasis />
          <Readout label={tr("Estado de la simulación")} value={sample.censored ? `${en ? "Censored at t = " : "Censurada en t = "}${num(sample.end, 2)}` : tr("Horizonte completo")} />
          <Readout label={tr("Sucesos de tipo 1")} value={String(total[0])} color="var(--viz-1)" />
          <Readout label={tr("Sucesos de tipo 2")} value={String(total[1])} color="var(--viz-5)" />
          <Readout label={tr("Ventanas completas")} value={String(bins)} />
          <Readout label={tr("Correlación en desfase cero")} value={zeroLag === null ? tr("No definida") : num(zeroLag, 3)} />
        </>
      }
    >
      <div style={{ minWidth: 0, padding: '0.25rem' }}>
        <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Dos conteos acumulados, desde historia vacía. Cada salto es un suceso.")}{" "}{sample.censored ? `${en ? "The limit of " : "Se alcanzó el límite de "}${MAX_EVENTS}${en ? " events was reached; no data follow t = " : " sucesos; no hay datos posteriores a t = "}${num(sample.end, 2)}.` : tr("La trayectoria cubre todo el horizonte solicitado.")}
        </p>
        <LineChart series={[
          { name: tr("Tipo 1"), color: 'var(--viz-1)', points: cumulative[0] },
          { name: tr("Tipo 2"), color: 'var(--viz-5)', dashed: true, points: cumulative[1] },
        ]} x={{ label: tr("tiempo"), domain: [0, sample.censored ? Math.max(0.01, r2(sample.end)) : horizon] }} y={{ label: tr("sucesos") }} height={220} endDots={false} hover={false} />
        <p style={{ margin: '0.75rem 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Correlación entre conteos por ventanas de")}{" "}{BIN} {" "}{tr("unidades: un desfase positivo compara el tipo 1 con el tipo 2 en una ventana posterior.")}{"\n        "}</p>
        <Plot x={[-6.7, 6.7]} y={[-1.2, 1.2]} equal={false} height={210} xStep={2} yStep={0.5} xLabel={tr("desfase")} ariaLabel={tr("Correlación cruzada empírica por desfase de ventanas")}>
          <Curve points={corrPoints} color="var(--viz-1)" width={2} />
          {corrPoints.map((point, i) => Number.isFinite(point[1]) ? <PointMark key={i} at={point} color="var(--viz-1)" r={3.5} /> : null)}
        </Plot>
        <p style={{ margin: '0.6rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Para cada desfase se calcula Pearson sobre las parejas de ventanas completas que se solapan, centrando cada serie por su media en esas parejas. Se omite el punto si hay menos de dos parejas o alguna varianza es cero. Las ventanas incompletas y lo que ocurre después de la censura no se usan. Esta correlación de una sola trayectoria fluctúa y no demuestra causalidad.")}{"\n        "}</p>
        <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
          {"\n          "}{tr("Modelo: intensidad base")}{" "}{MU} {" "}{tr("para cada tipo y núcleo aᵢⱼ exp(−t), para t positivo. Cada suceso de tipo j aumenta la intensidad i en aᵢⱼ; la integral del núcleo también es aᵢⱼ. La simulación usa adelgazamiento de Ogata y una historia anterior vacía, por lo que no empieza en estacionariedad.")}{" "}{rho >= 1 ? tr("Con ρ ≥ 1 y bases positivas no existe régimen estacionario de intensidad media finita; el límite de sucesos solo censura la simulación y no implica explosión en tiempo finito.") : tr("Con ρ < 1 existe un régimen estacionario, aunque esta trayectoria parte de historia vacía.")}
        </p>
      </div>
    </Widget>
  );
}
