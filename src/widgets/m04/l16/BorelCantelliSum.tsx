import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { createElement, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Toggle, Button, Readout, Callout, Legend, RichText, usePlot, type Vec2 } from '@/widgets/kit';
import { PlotRect, AxisTicks, panelTitle, num, rng, range, useNarrow } from './lib';

/*
  Interactivo 2 de m04-l16: ¿finitas o infinitas veces?
  Sucesos A_n = {U_n < n^(-p)} para n = 1..10^4 en 48 realizaciones (filas). Con U_n independientes (Borel-Cantelli II vale) o con un
  único U por fila (sucesos anidados: Borel-Cantelli II falla). El mismo ruido se reutiliza al mover p, así que los sucesos aparecen y
  desaparecen de forma coherente. Paneles: trama de ocurrencias en escala log, fracción de filas con algún suceso en cada década y
  número medio acumulado frente a la suma parcial de P(A_n).
*/

const R = 48;
const N = 10000;
const DECADES = 4;
const COL_OLD = 'var(--viz-1)';
const COL_LATE = 'var(--viz-2)';
const COL_TH = 'var(--ink-2)';

const px = (x: number) => Math.round(x * 100) / 100;

/** Todos los sucesos de la trama como un único trazo con puntas redondas (miles de puntos en un solo nodo SVG). */
function EventDots({ events, color, late, lateColor }: { events: number[][]; color: string; late: number; lateColor: string }) {
  const { sx, sy } = usePlot();
  const a: string[] = [];
  const b: string[] = [];
  for (const [row, n] of events) {
    const seg = `M${px(sx(Math.log10(n)))},${px(sy(row + 0.5))}h0`;
    (n >= late ? b : a).push(seg);
  }
  return createElement(
    'g',
    { style: { pointerEvents: 'none' } },
    createElement('path', { d: a.join(''), stroke: color, strokeWidth: 3.2, strokeLinecap: 'round', fill: 'none', opacity: 0.85 }),
    createElement('path', { d: b.join(''), stroke: lateColor, strokeWidth: 4.2, strokeLinecap: 'round', fill: 'none' }),
  );
}

export default function BorelCantelliSum({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [p, setP] = useState(1);
  const [indep, setIndep] = useState(true);
  const [seed, setSeed] = useState(7);

  const noise = useMemo(() => {
    const r = rng(1000 + seed);
    const U = new Float32Array(R * N);
    for (let i = 0; i < R * N; i++) U[i] = r.uniform();
    const Ush = new Float32Array(R);
    for (let i = 0; i < R; i++) Ush[i] = r.uniform();
    return { U, Ush };
  }, [seed]);

  const sim = useMemo(() => {
    const prob = new Float64Array(N + 1);
    for (let n = 1; n <= N; n++) prob[n] = n ** -p;
    const events: number[][] = [];
    const perDecade = new Array(DECADES).fill(0); // filas con algún suceso en la década
    const counts = new Int32Array(N + 1); // sucesos totales en n (suma sobre filas)
    for (let r = 0; r < R; r++) {
      const hit = new Array(DECADES).fill(false);
      for (let n = 1; n <= N; n++) {
        const u = indep ? noise.U[r * N + n - 1] : noise.Ush[r];
        if (u < prob[n]) {
          events.push([r, n]);
          counts[n]++;
          hit[Math.min(DECADES - 1, Math.floor(Math.log10(n)))] = true;
        }
      }
      hit.forEach((h, j) => {
        if (h) perDecade[j]++;
      });
    }
    // media acumulada observada y suma parcial teórica
    const cumObs: number[] = new Array(N + 1).fill(0);
    const cumTh: number[] = new Array(N + 1).fill(0);
    for (let n = 1; n <= N; n++) {
      cumObs[n] = cumObs[n - 1] + counts[n] / R;
      cumTh[n] = cumTh[n - 1] + prob[n];
    }
    // teoría por década: P(algún suceso)
    const thDecade = range(DECADES).map((j) => {
      const lo = 10 ** j;
      const hi = 10 ** (j + 1) - 1;
      if (indep) {
        let logNo = 0;
        for (let n = lo; n <= hi; n++) logNo += Math.log1p(-Math.min(prob[n], 1 - 1e-12));
        return prob[lo] >= 1 ? 1 : 1 - Math.exp(logNo);
      }
      return Math.min(1, prob[lo]); // P(U < lo^{-p}) porque los sucesos están anidados
    });
    return { events, perDecade: perDecade.map((c) => c / R), thDecade, cumObs, cumTh, total: cumObs[N], late: events.filter((e) => e[1] >= 1000).length, lateRows: new Set(events.filter((e) => e[1] >= 1000).map((e) => e[0])).size };
  }, [noise, p, indep]);

  const sumN = sim.cumTh[N];
  const zeta = p > 1 ? sumN + N ** (1 - p) / (p - 1) - 0.5 * N ** -p : Infinity;
  const nSamples = useMemo(() => Array.from(new Set(range(160).map((i) => Math.max(1, Math.round(10 ** ((4 * i) / 159)))))), []);
  const curveObs = nSamples.map((n) => [Math.log10(n), sim.cumObs[n]] as Vec2);
  const curveTh = nSamples.map((n) => [Math.log10(n), sim.cumTh[n]] as Vec2);
  const ymaxC = Math.max(1.5, sim.cumTh[N] * 1.1, sim.cumObs[N] * 1.1);

  const xt: [number, string][] = [[0, '1'], [1, '10'], [2, '100'], [3, '10³'], [4, '10⁴']];
  const mg = { bottom: 26, left: 36, right: 10, top: 8 };
  const reset = () => {
    setP(1);
    setIndep(true);
    setSeed(7);
  };

  const verdict = !indep
    ? p > 1
      ? `Sucesos anidados: con un único $U$ ocurren exactamente los $n < U^{-1/p}$, un número finito. Aquí $\\sum_n \\Pr(A_n) < \\infty$ y Borel-Cantelli I ya lo garantizaba sin pedir independencia.`
      : `Sucesos anidados, **no independientes**: $\\sum_n \\Pr(A_n) = \\infty$ (y, de hecho, $\\E[N] = \\infty$), pero con un único $U$ ocurren solo los $n < U^{-1/p}$, un número finito. Sin independencia, Borel-Cantelli II no se aplica.`
    : p > 1
      ? `$\\sum_n n^{-p} < \\infty$: por Borel-Cantelli I, casi seguro ocurren **solo finitos** sucesos (en media, $\\zeta(${num(p, 2)}) \\approx ${num(zeta, 3)}$).`
      : `$\\sum_n n^{-p} = \\infty$ con sucesos independientes: por Borel-Cantelli II, casi seguro ocurren **infinitos**${p === 1 ? ' (en media, unos $\\ln 10 \\approx 2.3$ por década)' : ''}.`;

  const verdictEn = !indep
    ? p > 1
      ? `Nested events: with one $U$, exactly those $n < U^{-1/p}$ occur, a finite number. Here $\\sum_n \\Pr(A_n) < \\infty$ and Borel–Cantelli I already guaranteed this without independence.`
      : `Nested events, **not independent**: $\\sum_n \\Pr(A_n) = \\infty$ (indeed $\\E[N] = \\infty$), but with one $U$ only $n < U^{-1/p}$ occur, finitely many. Without independence Borel–Cantelli II does not apply.`
    : p > 1
      ? `$\\sum_n n^{-p} < \\infty$: by Borel–Cantelli I, almost surely **only finitely many** events occur (on average $\\zeta(${num(p, 2)}) \\approx ${num(zeta, 3)}$).`
      : `$\\sum_n n^{-p} = \\infty$ with independent events: by Borel–Cantelli II, almost surely **infinitely many** occur${p === 1 ? ' (on average about $\\ln 10 \\approx 2.3$ per decade)' : ''}.`;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Each row is a realization of events $A_n$ with $\\Pr(A_n) = n^{-p}$. Move $p$ below and above $1$ and see whether points keep appearing in later decades; then turn off independence." : "Cada fila es una realización de la sucesión de sucesos $A_n$ con $\\Pr(A_n) = n^{-p}$. Mueve $p$ por debajo y por encima de $1$ y mira si siguen apareciendo puntos en las décadas de la derecha; luego desactiva la independencia."}
      controls={
        <>
          <Slider label={en ? "Exponent $p$ in $\\Pr(A_n) = n^{-p}$" : "Exponente $p$ en $\\Pr(A_n) = n^{-p}$"} value={p} min={0.5} max={2.5} step={0.05} onChange={setP} color="var(--viz-1)" />
          <Toggle label={en ? "independent (otherwise nested)" : "independientes (si no, anidados)"} checked={indep} onChange={setIndep} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another sample" : "Otra muestra"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\sum_{n \le 10^4} \Pr(A_n)$" value={num(sumN, 3)} color={COL_TH} emphasis />
          <Readout label="$\zeta(p) = \sum_{n \ge 1} n^{-p}$" value={p > 1 ? num(zeta, 3) : '∞'} />
          <Readout label={en ? "mean events per row (observed)" : "sucesos medios por fila (observado)"} value={num(sim.total, 2)} color={COL_OLD} emphasis />
          <Readout label={en ? "rows with at least one event at $n \\ge 1000$" : "filas con algún suceso en $n \\ge 1000$"} value={`${sim.lateRows} ${en ? "of" : "de"} ${R}`} color={COL_LATE} />
          <Callout tone={!indep ? 'warn' : p > 1 ? 'good' : 'info'}>
            <RichText text={en ? verdictEn : verdict} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Where $A_n$ occurs in each realization (logarithmic $n$ axis; orange: $n \\ge 1000$)" : "Dónde ocurre $A_n$ en cada realización (eje $n$ logarítmico; naranja: $n \\ge 1000$)"} />
        </div>
        <Plot x={[-0.05, DECADES + 0.05]} y={[0, R]} equal={false} height={narrow ? 210 : 250} grid={false} axes={false} margin={mg} ariaLabel={en ? "Event occurrences in each realization" : "Ocurrencias de los sucesos en cada realización"}>
          <AxisTicks xs={xt} xAt={0} />
          {[1, 2, 3].map((d) => (
            <Segment key={d} from={[d, 0]} to={[d, R]} color="var(--viz-grid)" width={1} />
          ))}
          <Segment from={[3, 0]} to={[3, R]} color={COL_LATE} width={1.4} dashed opacity={0.8} />
          <EventDots events={sim.events} color={COL_OLD} late={1000} lateColor={COL_LATE} />
        </Plot>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.7rem', marginTop: '0.6rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Fraction of rows with an event in each decade" : "Fracción de filas con algún suceso en cada década"} />
          </div>
          <Plot x={[-0.1, DECADES + 0.1]} y={[-0.04, 1.08]} equal={false} height={narrow ? 160 : 180} grid={false} axes={false} margin={mg} ariaLabel={en ? "Fraction of rows with an event per decade" : "Fracción de filas con algún suceso por década"}>
            <AxisTicks xs={[[0.5, '1-10'], [1.5, '10-10²'], [2.5, '10²-10³'], [3.5, '10³-10⁴']]} ys={[[0, '0'], [0.5, '0.5'], [1, '1']]} xAt={-0.04} />
            <Segment from={[0, 0]} to={[DECADES, 0]} color="var(--ink-3)" width={1} />
            {sim.perDecade.map((f, j) => (
              <PlotRect key={j} x0={j + 0.15} x1={j + 0.85} y0={0} y1={f} fill={j === 3 ? COL_LATE : COL_OLD} opacity={0.75} />
            ))}
            {sim.thDecade.map((t, j) => (
              <g key={j}>
                <Segment from={[j + 0.08, t]} to={[j + 0.92, t]} color="var(--ink)" width={2} />
              </g>
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Mean number of events up to $n$ versus $\\sum_{k \\le n} \\Pr(A_k)$" : "Número medio de sucesos hasta $n$ frente a $\\sum_{k \\le n} \\Pr(A_k)$"} />
          </div>
          <Plot x={[-0.05, DECADES + 0.05]} y={[-0.04 * ymaxC, ymaxC]} equal={false} height={narrow ? 160 : 180} grid={false} axes={false} margin={mg} ariaLabel={en ? "Cumulative mean event count" : "Número medio acumulado de sucesos"}>
            <AxisTicks xs={xt} ys={[[0, '0'], [ymaxC / 2, num(ymaxC / 2, 1)], [ymaxC, num(ymaxC, 1)]].map(([v, l]) => [v as number, l as string])} xAt={-0.04 * ymaxC} />
            <Segment from={[0, 0]} to={[DECADES, 0]} color="var(--ink-3)" width={1} />
            <Curve points={curveTh} color={COL_TH} width={1.6} dashed />
            <Curve points={curveObs} color={COL_OLD} width={2} />
          </Plot>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "occurrence of $A_n$ ($n < 1000$)" : 'ocurrencia de $A_n$ ($n < 1000$)'), color: COL_OLD, kind: 'dot' },
          { label: (en ? "occurrence with $n \\ge 1000$" : 'ocurrencia con $n \\ge 1000$'), color: COL_LATE, kind: 'dot' },
          { label: (en ? "observed mean" : 'media observada'), color: COL_OLD, kind: 'line' },
          { label: (en ? "theoretical value per decade" : 'valor teórico por década'), color: 'var(--ink)', kind: 'line' },
          { label: (en ? "sum of probabilities" : 'suma de probabilidades'), color: COL_TH, kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
