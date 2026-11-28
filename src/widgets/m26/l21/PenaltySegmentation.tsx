import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, Plot, Curve, Segment, PointMark, rng, num, usePlot, r2 } from '@/widgets/kit';

const N = 96;
const MIN_LENGTH = 8;
const VAR_FLOOR = 0.16;
const MAX_CHANGES = Math.floor(N / MIN_LENGTH) - 1;

type SegmentFit = { start: number; end: number; mean: number; variance: number };
type Analysis = { cost: number[][]; curve: number[]; paths: number[][]; samples: number[] };

function ChartLabels({ ticks, bottom, top }: { ticks: number[]; bottom: number; top: number }) {
  const { sx, sy } = usePlot();
  const offset = (top - bottom) * 0.045;
  return <g fill="var(--ink-2)" fontSize="10" aria-hidden="true">
    <line x1={r2(sx(ticks[0]))} x2={r2(sx(ticks[ticks.length - 1]))} y1={r2(sy(bottom))} y2={r2(sy(bottom))} stroke="var(--viz-axis)" />
    {ticks.map((v) => <text key={v} x={r2(sx(v))} y={r2(sy(bottom - offset))} textAnchor={v === ticks[0] ? 'start' : v === ticks[ticks.length - 1] ? 'end' : 'middle'}>{v}</text>)}
    <text x={r2(sx(ticks[0]) + 12)} y={r2(sy(top) + 10)}>{num(top, 0)}</text>
    <text x={r2(sx(ticks[0]))} y={r2(sy(bottom) - 4)}>{num(bottom, 0)}</text>
  </g>;
}

function sample(seed: number): number[] {
  const random = rng(262100 + seed);
  return Array.from({ length: N }, (_, i) => {
    const regime = i < 24 ? 0 : i < 48 ? 1 : i < 72 ? 2 : 3;
    return [0, 1.7, -1.2, 0.6][regime] + [0.45, 1.05, 0.65, 0.9][regime] * random.normal();
  });
}

/** Coste -2 log L gaussiano, con media libre y varianza restringida. */
function analyse(samples: number[]): Analysis {
  const sums = [0], squares = [0];
  for (const y of samples) {
    sums.push(sums[sums.length - 1] + y);
    squares.push(squares[squares.length - 1] + y * y);
  }
  const cost = Array.from({ length: N + 1 }, () => Array(N + 1).fill(Infinity) as number[]);
  for (let start = 0; start <= N - MIN_LENGTH; start++) {
    for (let end = start + MIN_LENGTH; end <= N; end++) {
      const n = end - start;
      const sum = sums[end] - sums[start];
      const sse = Math.max(0, squares[end] - squares[start] - sum * sum / n);
      const variance = Math.max(VAR_FLOOR, sse / n);
      cost[start][end] = n * (Math.log(2 * Math.PI * variance)) + sse / variance;
    }
  }
  // DP exacta con número fijo de segmentos, para dibujar la curva sin penalizar.
  const dp = Array.from({ length: MAX_CHANGES + 2 }, () => Array(N + 1).fill(Infinity) as number[]);
  const back = Array.from({ length: MAX_CHANGES + 2 }, () => Array(N + 1).fill(-1) as number[]);
  dp[0][0] = 0;
  for (let m = 1; m <= MAX_CHANGES + 1; m++) {
    for (let end = m * MIN_LENGTH; end <= N; end++) {
      for (let start = (m - 1) * MIN_LENGTH; start <= end - MIN_LENGTH; start++) {
        const candidate = dp[m - 1][start] + cost[start][end];
        if (candidate < dp[m][end]) { dp[m][end] = candidate; back[m][end] = start; }
      }
    }
  }
  const curve = Array.from({ length: MAX_CHANGES + 1 }, (_, k) => dp[k + 1][N]);
  const paths = curve.map((_, k) => {
    let end = N;
    const changes: number[] = [];
    for (let m = k + 1; m > 1; m--) { end = back[m][end]; changes.push(end); }
    return changes.reverse();
  });
  return { cost, curve, paths, samples };
}

/** PELT exacto; la poda espera MIN_LENGTH antes de descartar un candidato. */
function pelt(cost: number[][], beta: number): { changes: number[]; objective: number } {
  const F = Array(N + 1).fill(Infinity) as number[];
  const last = Array(N + 1).fill(-1) as number[];
  const pruneAt = Array(N + 1).fill(Infinity) as number[];
  F[0] = -beta;
  for (let end = MIN_LENGTH; end <= N; end++) {
    for (let start = 0; start <= end - MIN_LENGTH; start++) {
      if (!Number.isFinite(F[start]) || end >= pruneAt[start]) continue;
      const candidate = F[start] + cost[start][end] + beta;
      if (candidate < F[end]) { F[end] = candidate; last[end] = start; }
    }
    for (let start = 0; start <= end - MIN_LENGTH; start++) {
      if (!Number.isFinite(F[start]) || end >= pruneAt[start]) continue;
      if (F[start] + cost[start][end] > F[end] + 1e-9) {
        pruneAt[start] = Math.min(pruneAt[start], end + MIN_LENGTH);
      }
    }
  }
  const changes: number[] = [];
  let end = N;
  while (last[end] > 0) { end = last[end]; changes.push(end); }
  return { changes: changes.reverse(), objective: F[N] };
}

/** Compara el compromiso entre ajuste y número de cambios de una serie reproducible. */
export default function PenaltySegmentation({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [beta, setBeta] = useState(14);
  const [seed, setSeed] = useState(1);
  const model = useMemo(() => analyse(sample(seed)), [seed]);
  const selected = useMemo(() => pelt(model.cost, beta), [model, beta]);
  const bicPenalty = 3 * Math.log(N);
  const bic = model.curve.reduce((best, value, k) => value + bicPenalty * k < model.curve[best] + bicPenalty * best ? k : best, 0);
  const boundaries = [0, ...selected.changes, N];
  const segments: SegmentFit[] = boundaries.slice(0, -1).map((start, i) => {
    const end = boundaries[i + 1];
    const values = model.samples.slice(start, end);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = Math.max(VAR_FLOOR, values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    return { start, end, mean, variance };
  });
  const low = Math.min(-3.5, ...model.samples) - 0.3;
  const high = Math.max(3.5, ...model.samples) + 0.3;
  const cLow = Math.min(...model.curve) - 8, cHigh = Math.max(...model.curve) + 8;
  return <Widget locale={locale} layout="bottom" hint={tr("Mueve la penalización y compara el ajuste con el número de cambios. Cambia la semilla para comprobar la variabilidad de la muestra.")}
    onReset={() => { setBeta(14); setSeed(1); }}
    controls={<><Slider label={tr("Penalización por cambio β")} value={beta} min={2} max={45} step={1} onChange={setBeta} />
      <Slider label={tr("Semilla reproducible")} value={seed} min={1} max={5} step={1} onChange={setSeed} /></>}
    readouts={<><Readout label={tr("Cambios seleccionados")} value={String(selected.changes.length)} emphasis />
      <Readout label={tr("Posiciones de corte")} value={selected.changes.length ? selected.changes.join(', ') : tr("Ninguna")} />
      <Readout label={tr("Coste + β × cambios")} value={num(selected.objective, 1)} />
      <Readout label={tr("BIC: cambios")} value={String(bic)} />
      <Readout label={tr("Penalización BIC por cambio")} value={num(bicPenalty, 2)} /></>}>
    <p style={{ margin: '0 0 0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Muestra gaussiana de")}{" "}{N} {""}{tr("observaciones: se generó con cambios reales tras las observaciones 24, 48 y 72.")}{""}</p>
    <Legend items={[{ label: tr("Observaciones"), color: 'var(--viz-1)', kind: 'line' }, { label: tr("Media ajustada"), color: 'var(--viz-2)', kind: 'line' }, { label: tr("Corte seleccionado"), color: 'var(--viz-3)', kind: 'line' }]} />
    <Plot x={[0, N]} y={[low - 0.12 * (high - low), high]} height={210} equal={false} axes={false} ticks={false} grid={false} ariaLabel={tr("Serie observada y segmentación seleccionada")}>
      <Curve points={model.samples.map((y, i) => [i + 1, y])} color="var(--viz-1)" width={1.4} />
      {segments.map((s) => <Segment key={`m${s.start}`} from={[s.start, s.mean]} to={[s.end, s.mean]} color="var(--viz-2)" width={3} />)}
      {selected.changes.map((x) => <Segment key={`c${x}`} from={[x, low]} to={[x, high]} color="var(--viz-3)" width={1.5} dashed />)}
      <ChartLabels ticks={[0, 24, 48, 72, 96]} bottom={low} top={high} />
    </Plot>
    <p style={{ margin: '0.55rem 0 0.3rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Coste mínimo sin penalización para cada número de cambios. El punto destacado minimiza BIC.")}{""}</p>
    <Legend items={[{ label: tr("Coste óptimo"), color: 'var(--viz-1)', kind: 'line' }, { label: 'BIC', color: 'var(--viz-2)', kind: 'dot' }, { label: tr("Selección actual"), color: 'var(--viz-3)', kind: 'dot' }]} />
    <Plot x={[0, MAX_CHANGES]} y={[cLow - 0.12 * (cHigh - cLow), cHigh]} height={190} equal={false} axes={false} ticks={false} grid={false} ariaLabel={tr("Coste óptimo frente al número de cambios")}>
      <Curve points={model.curve.map((y, k) => [k, y])} color="var(--viz-1)" width={2} />
      {model.curve.map((y, k) => <PointMark key={k} at={[k, y]} color="var(--viz-1)" r={2.5} />)}
      <PointMark at={[bic, model.curve[bic]]} color="var(--viz-2)" r={6} hollow />
      <PointMark at={[selected.changes.length, model.curve[selected.changes.length]]} color="var(--viz-3)" r={4} />
      <ChartLabels ticks={[0, 3, 6, 9, 11]} bottom={cLow} top={cHigh} />
    </Plot>
    <p style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("En cada segmento, C=n log(2πv)+SSE/v, con v=max(SSE/n,")}{" "}{num(VAR_FLOOR, 2)}{""}{tr("). Se ajustan media y varianza y se exigen al menos")}{" "}{MIN_LENGTH} {""}{tr("observaciones. PELT minimiza ΣC+βK; la curva inferior se calcula mediante programación dinámica exacta para cada K.")}{""}</p>
    <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Aquí BIC significa ΣC+(2(K+1)+K) log N: dos parámetros por segmento y un parámetro discreto por cambio. Es un criterio aproximado de selección, no una garantía de recuperar los cambios reales. Con esta definición equivale a usar β=3 log N, salvo una constante.")}{""}</p>
  </Widget>;
}
