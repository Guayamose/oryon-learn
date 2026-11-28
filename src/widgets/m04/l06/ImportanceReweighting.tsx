import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, Slider, Segmented, Button, Readout, Legend, Callout, RichText, LineChart, usePlot, rng, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText, panelTitle, useNarrow, fx, sci, normPdf, mixPdf, mixTruncMoment, type Comp } from './lib';

/**
 * Interactivo 2 de m04-l06: reponderar muestras de Q para estimar bajo P.
 * Las muestras salen de Q (gaussiana o uniforme) y cada una pesa w = p/q. El tamaño de cada punto es proporcional a
 * √w. Con una gaussiana ancha todo funciona; con una gaussiana estrecha la varianza se dispara; con una uniforme que
 * no cubre parte del soporte de P (P no es ≪ Q) el estimador converge a otro valor, sin avisar, y solo la media de
 * los pesos (que debería ser 1) delata el problema.
 */

const P_COMPS: Comp[] = [
  { w: 0.7, m: 0, s: 1 },
  { w: 0.3, m: 4, s: 0.5 },
];
const NMAX = 3000;
const P_COL = 'var(--viz-1)';
const Q_COL = 'var(--viz-8)';
const IS_COL = 'var(--viz-7)';
const MISS_COL = 'var(--viz-5)';
const SN_COL = 'var(--viz-3)';

type Family = 'gauss' | 'unif';
type FKey = 'x' | 'x2' | 'ind';

const F_INFO: Record<FKey, { label: string; f: (x: number) => number; dom: [number, number]; name: string }> = {
  x: { label: '$f(x) = x$', f: (x) => x, dom: [-1, 4], name: 'x' },
  x2: { label: '$f(x) = x^2$', f: (x) => x * x, dom: [0, 14], name: 'x²' },
  ind: { label: '$f = \\ind[x > 2]$', f: (x) => (x > 2 ? 1 : 0), dom: [0, 1], name: '1[x>2]' },
};

/** ∫_lo^hi f p dx exacta (lo = −∞, hi = ∞ para la esperanza completa). */
function truth(f: FKey, lo: number, hi: number): number {
  if (f === 'x') return mixTruncMoment(P_COMPS, lo, hi, 1);
  if (f === 'x2') return mixTruncMoment(P_COMPS, lo, hi, 2);
  return hi > 2 ? mixTruncMoment(P_COMPS, Math.max(lo, 2), hi, 0) : 0;
}

/** Puntos de la muestra en una banda bajo el eje; el radio crece con √w. */
function Rug({ xs, ws, color, band }: { xs: number[]; ws: number[]; color: string; band: [number, number] }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {xs.map((x, i) => {
        const frac = (i * 0.6180339887) % 1;
        const y = band[0] + (band[1] - band[0]) * frac;
        const r = clamp(3.4 * Math.sqrt(ws[i]), 1.3, 13);
        return <circle key={i} cx={Math.round(sx(x) * 100) / 100} cy={Math.round(sy(y) * 100) / 100} r={Math.round(r * 100) / 100} fill={color} fillOpacity={0.4} stroke={color} strokeOpacity={0.8} strokeWidth={0.6} />;
      })}
    </g>
  );
}

export default function ImportanceReweighting({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [family, setFamily] = useState<Family>('gauss');
  const [m, setM] = useState(1);
  const [s, setS] = useState(2);
  const [logN, setLogN] = useState(2.7);
  const [fk, setFk] = useState<FKey>('x');
  const [seed, setSeed] = useState(7);
  const narrow = useNarrow();

  const n = Math.round(10 ** logN);

  // aleatoriedad fija por semilla: z ~ N(0,1) y u ~ U(0,1), reutilizadas al mover Q
  const base = useMemo(() => {
    const r = rng(seed);
    return { z: Array.from({ length: NMAX }, () => r.normal()), u: Array.from({ length: NMAX }, () => r.uniform()) };
  }, [seed]);

  const sim = useMemo(() => {
    const xs = new Array<number>(NMAX);
    const ws = new Array<number>(NMAX);
    for (let i = 0; i < NMAX; i++) {
      if (family === 'gauss') {
        xs[i] = m + s * base.z[i];
        ws[i] = mixPdf(P_COMPS, xs[i]) / normPdf(xs[i], m, s);
      } else {
        xs[i] = m - s + 2 * s * base.u[i];
        ws[i] = mixPdf(P_COMPS, xs[i]) * 2 * s;
      }
    }
    const f = F_INFO[fk].f;
    const fw = xs.map((x, i) => f(x) * ws[i]);
    // checkpoints geométricos de las sumas acumuladas
    const cps: number[] = [];
    for (let j = 0; j <= 40; j++) cps.push(Math.round(5 * (NMAX / 5) ** (j / 40)));
    const uniq = cps.filter((v, i) => i === 0 || v !== cps[i - 1]);
    const isPts: [number, number][] = [];
    const snPts: [number, number][] = [];
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    let idx = 0;
    const dom = F_INFO[fk].dom;
    for (const cp of uniq) {
      while (idx < cp) {
        s1 += fw[idx];
        s2 += ws[idx];
        s3 += ws[idx] * ws[idx];
        idx++;
      }
      isPts.push([cp, clamp(s1 / cp, dom[0], dom[1])]);
      snPts.push([cp, clamp(s1 / s2, dom[0], dom[1])]);
    }
    return { xs, ws, fw, isPts, snPts };
  }, [base, family, m, s, fk]);

  // lecturas con las n primeras muestras
  const stats = useMemo(() => {
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    for (let i = 0; i < n; i++) {
      s1 += sim.fw[i];
      s2 += sim.ws[i];
      s3 += sim.ws[i] * sim.ws[i];
    }
    return { est: s1 / n, meanW: s2 / n, ess: (s2 * s2) / s3 };
  }, [sim, n]);

  const lo = family === 'unif' ? m - s : -Infinity;
  const hi = family === 'unif' ? m + s : Infinity;
  const full = truth(fk, -Infinity, Infinity);
  const limit = truth(fk, lo, hi);
  const covered = mixTruncMoment(P_COMPS, lo, hi, 0);
  const missing = 1 - covered;
  const biased = family === 'unif' && missing > 0.002;
  const infVar = family === 'gauss' && s * s <= 0.5;

  // gráfica de densidades
  const qDens = (x: number) => (family === 'gauss' ? normPdf(x, m, s) : x >= m - s && x <= m + s ? 1 / (2 * s) : 0);
  const qPeak = family === 'gauss' ? 1 / (s * Math.sqrt(2 * Math.PI)) : 1 / (2 * s);
  const top = Math.max(0.34, Math.min(0.9, qPeak * 1.12));
  const bot = -0.26 * top - 0.03;
  const X0 = -5;
  const X1 = 9;
  const pCurve = useMemo(() => Array.from({ length: 181 }, (_, i) => [X0 + ((X1 - X0) * i) / 180, mixPdf(P_COMPS, X0 + ((X1 - X0) * i) / 180)] as Vec2), []);
  const qCurve = useMemo(() => {
    if (family === 'gauss') return [Array.from({ length: 181 }, (_, i) => [X0 + ((X1 - X0) * i) / 180, Math.min(top * 1.02, normPdf(X0 + ((X1 - X0) * i) / 180, m, s))] as Vec2)];
    const a = Math.max(X0, m - s);
    const b = Math.min(X1, m + s);
    const h = Math.min(top * 1.02, 1 / (2 * s));
    return b > a ? [[[a, 0], [a, h], [b, h], [b, 0]] as Vec2[]] : [];
  }, [family, m, s, top]);
  // masa de P fuera del soporte de Q (solo uniforme): se sombrea bajo p
  const missShade = useMemo(() => {
    if (family !== 'unif') return [] as Vec2[][];
    const out: Vec2[][] = [];
    const seg = (a: number, b: number) => {
      if (b - a < 0.02) return;
      const pts: Vec2[] = [[a, 0]];
      const N = 50;
      for (let i = 0; i <= N; i++) {
        const x = a + ((b - a) * i) / N;
        pts.push([x, mixPdf(P_COMPS, x)]);
      }
      pts.push([b, 0]);
      out.push(pts);
    };
    seg(X0, Math.min(X1, Math.max(X0, m - s)));
    seg(Math.max(X0, Math.min(X1, m + s)), X1);
    return out;
  }, [family, m, s]);

  const shown = Math.min(n, narrow ? 120 : 220);
  const xsShown = sim.xs.slice(0, shown).filter((x) => x > X0 && x < X1);
  const wsShown = sim.xs.slice(0, shown).map((x, i) => [x, sim.ws[i]] as const).filter(([x]) => x > X0 && x < X1).map(([, w]) => w);

  const reset = () => {
    setFamily('gauss');
    setM(1);
    setS(2);
    setLogN(2.7);
    setFk('x');
    setSeed(7);
  };

  const dom = F_INFO[fk].dom;
  const series = [
    { name: 'IS: $\\frac{1}{n}\\sum f w$', points: sim.isPts, color: IS_COL },
    { name: en ? 'self-normalized' : 'autonormalizado', points: sim.snPts, color: SN_COL },
    { name: en ? '$\\E_P[f]$ (truth)' : '$\\E_P[f]$ (verdad)', points: [[5, clamp(full, dom[0], dom[1])], [NMAX, clamp(full, dom[0], dom[1])]] as [number, number][], color: 'var(--ink-2)', dashed: true },
    ...(biased ? [{ name: en ? '$\\E_P[f\\,\\ind_{S_Q}]$ (limit)' : '$\\E_P[f\\,\\ind_{S_Q}]$ (a lo que converge)', points: [[5, clamp(limit, dom[0], dom[1])], [NMAX, clamp(limit, dom[0], dom[1])]] as [number, number][], color: Q_COL, dashed: true }] : []),
  ];

  const verdict = biased ? (
    <Callout tone="warn">
      <RichText
        text={(en ? `$P \\not\\ll Q$: the support of $Q$ leaves out mass ${fx(missing, 3)} of $P$. The estimator converges and stabilizes at $${fx(limit, 3)}$, not $${fx(full, 3)}$, **without warning**. The only clue is the mean weight: it tends to $P(S_Q) = ${fx(covered, 3)}$ instead of $1$.` : `$P \\not\\ll Q$: el soporte de $Q$ deja fuera masa ${fx(missing, 3)} de $P$. El estimador converge y se estabiliza en $${fx(limit, 3)}$, no en $${fx(full, 3)}$, **sin ningún aviso**. La única pista es la media de los pesos: tiende a $P(S_Q) = ${fx(covered, 3)}$ en lugar de $1$.`)}
      />
    </Callout>
  ) : infVar ? (
    <Callout tone="warn">
      <RichText text={(en ? `$P \\ll Q$ and the estimator is unbiased, but the tails of $Q$ are too light relative to those of $P$ ($\\sigma_Q^2 \\le 1/2$, half the variance of the wide bell of $P$): $\\int p^2/q = \\E_Q[w^2] = \\infty$. Variance is infinite and estimates make jumps that do not diminish with $n$ (mean weight stays at ${fx(stats.meanW, 3)}$ and $\\mathrm{ESS}$ at ${fx(stats.ess, 1)} of $${n}$).` : `$P \\ll Q$ y el estimador es insesgado, pero las colas de $Q$ son demasiado ligeras frente a las de $P$ ($\\sigma_Q^2 \\le 1/2$, la mitad de la varianza de la campana ancha de $P$): $\\int p^2/q = \\E_Q[w^2] = \\infty$. La varianza es infinita y las estimaciones dan saltos que no se amortiguan con $n$ (la media de los pesos se queda en ${fx(stats.meanW, 3)}$ y la $\\mathrm{ESS}$ en ${fx(stats.ess, 1)} de $${n}$).`)} />
    </Callout>
  ) : stats.ess / n < 0.05 ? (
    <Callout tone="warn">
      <RichText text={(en ? `Unbiased but almost useless: effective sample size is $\\mathrm{ESS} = ${fx(stats.ess, 1)}$ of $n = ${n}$ points. A few enormous weights (the large circles) dominate the sum.` : `Insesgado pero casi inútil: la muestra efectiva es $\\mathrm{ESS} = ${fx(stats.ess, 1)}$ de $n = ${n}$ puntos. Unos pocos pesos gigantes (los círculos grandes) dominan la suma.`)} />
    </Callout>
  ) : (
    <Callout tone="good">
      <RichText text={(en ? `$Q$ covers $P$ and $\\E_Q[w^2]$ is finite: weights are spread (ESS = ${fx(stats.ess, 0)} of ${n}) and the estimator converges to $\\E_P[f]$.` : `$Q$ cubre a $P$ y $\\E_Q[w^2]$ es finita: los pesos están repartidos (ESS = ${fx(stats.ess, 0)} de ${n}) y el estimador converge a $\\E_P[f]$.`)} />
    </Callout>
  );

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Move and widen $Q$. Each red point is a sample from $Q$; its radius is proportional to $\\sqrt{w}$ and its area to weight $w$. With the uniform proposal, leave out the right-hand mode of $P$ and see what happens to mean weight." : "Mueve y ensancha $Q$. Cada punto rojo es una muestra de $Q$; su radio es proporcional a $\\sqrt{w}$ y su área, al peso $w$. Con la uniforme, deja fuera el modo de la derecha de $P$ y mira qué ocurre con la media de los pesos."}
      controls={
        <>
          <Segmented<Family> label={en ? "Family of $Q$" : "Familia de $Q$"} value={family} onChange={setFamily} options={[{ value: 'gauss', label: en ? 'Gaussian' : 'Gaussiana' }, { value: 'unif', label: en ? 'Uniform' : 'Uniforme' }]} />
          <Slider label={en ? "Center of $Q$" : "Centro de $Q$"} value={m} min={-3} max={7} step={0.05} onChange={setM} color={Q_COL} />
          <Slider label={family === 'gauss' ? (en ? "Standard deviation $\\sigma_Q$" : 'Desviación $\\sigma_Q$') : (en ? "Half-width of $Q$" : 'Semiancho de $Q$')} value={s} min={0.3} max={4} step={0.05} onChange={setS} color={Q_COL} />
          <Slider label={en ? "Samples $n$" : "Muestras $n$"} value={logN} min={1} max={Math.log10(NMAX)} step={0.02} onChange={setLogN} format={() => `${n}`} />
          <Segmented<FKey> label={en ? "Function $f$" : "Función $f$"} value={fk} onChange={setFk} options={[{ value: 'x', label: 'x' }, { value: 'x2', label: 'x²' }, { value: 'ind', label: '1[x > 2]' }]} />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\E_P[f]$ exact" : "$\\E_P[f]$ exacta"} value={fx(full, 4)} />
          <Readout label={en ? `Estimate with $n = ${n}$` : `Estimación con $n = ${n}$`} value={fx(stats.est, 4)} emphasis color={IS_COL} />
          <Readout label={en ? "Mean weight (should be 1)" : "Media de los pesos (debería ser 1)"} value={fx(stats.meanW, 3)} color={Math.abs(stats.meanW - 1) > 0.1 ? Q_COL : undefined} />
          <Readout label={en ? "Effective sample size $\\mathrm{ESS}$" : "Muestra efectiva $\\mathrm{ESS}$"} value={`${fx(stats.ess, 0)}  (${fx((100 * stats.ess) / n, 1)} %)`} />
          <Readout label="$\E_Q[w^2]$" value={family === 'unif' ? (en ? 'finite (bounded support)' : 'finita (soporte acotado)') : infVar ? '∞' : sci(Math.max(1, gaussSecondMoment(m, s)))} />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Target $p$ (blue), proposal $q$ (red), and $n$ samples from $q$ with area proportional to $w = p/q$" : "Objetivo $p$ (azul), propuesta $q$ (rojo) y las $n$ muestras de $q$ con área proporcional a $w = p/q$"} />
        </div>
        <Plot x={[X0, X1]} y={[bot, top]} equal={false} height={narrow ? 250 : 270} grid={false} ticks={false} margin={{ left: 10, right: 10, top: 10, bottom: 8 }} ariaLabel={en ? "Target density, proposal and weighted samples" : "Densidad objetivo, propuesta y muestras ponderadas"}>
          {[-4, -2, 0, 2, 4, 6, 8].map((t) => (
            <PlotText key={t} at={[t, 0]} offset={[0, 12]} style={{ fontWeight: 400, fontSize: 11 }}>{fx(t, 0)}</PlotText>
          ))}
          {[0.1, 0.2, 0.3].filter((t) => t < top * 0.95).map((t) => (
            <PlotText key={t} at={[X0, t]} anchor="start" offset={[4, -8]} style={{ fontWeight: 400, fontSize: 11 }}>{fx(t, 1)}</PlotText>
          ))}
          {missShade.map((pts, i) => (
            <Polygon key={i} points={pts} fill={MISS_COL} fillOpacity={0.35} width={0} />
          ))}
          <Curve points={pCurve} color={P_COL} width={3} />
          {qCurve.map((pts, i) => (
            <Curve key={i} points={pts} color={Q_COL} width={2.5} />
          ))}
          <Segment from={[X0, bot * 0.1]} to={[X1, bot * 0.1]} color="var(--viz-grid)" width={1} />
          <Rug xs={xsShown} ws={wsShown} color={Q_COL} band={[bot * 0.97, bot * 0.42]} />
          {biased && <PlotText at={[X1 - 0.2, top * 0.55]} anchor="end" style={{ fill: 'var(--ink)' }}>{(en ? "mass of P unseen by Q (magenta)" : 'masa de P que Q no ve (magenta)')}</PlotText>}
        </Plot>
      </div>
      <div style={{ minWidth: 0, marginTop: '0.5rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Cumulative estimates as $n$ grows (same samples)" : "Estimaciones acumuladas según crece $n$ (mismas muestras)"} />
        </div>
        <LineChart series={series} x={{ label: 'n', domain: [5, NMAX], log: true }} y={{ domain: dom, label: F_INFO[fk].name }} height={narrow ? 210 : 230} hover={false} />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? '$p$: target' : '$p$: objetivo', color: P_COL, kind: 'line' },
            { label: (en ? "$q$: proposal and samples" : '$q$: propuesta y muestras'), color: Q_COL, kind: 'dot' },
            ...(biased ? [{ label: (en ? "mass outside $S_Q$" : 'masa fuera de $S_Q$'), color: MISS_COL, kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>{verdict}</div>
    </Widget>
  );
}

/**
 * E_Q[w²] = ∫ p²/q para P mezcla gaussiana y Q = N(m, s²), en forma cerrada: cada término N_k·N_l/N_Q es
 * C·exp(−A x² + B x + D), cuya integral es C·√(π/A)·exp(B²/(4A) + D) si A > 0 (e ∞ si A ≤ 0).
 */
function gaussSecondMoment(m: number, s: number): number {
  let tot = 0;
  for (const ck of P_COMPS) {
    for (const cl of P_COMPS) {
      const A = 1 / (2 * ck.s ** 2) + 1 / (2 * cl.s ** 2) - 1 / (2 * s * s);
      if (A <= 0) return Infinity;
      const B = ck.m / ck.s ** 2 + cl.m / cl.s ** 2 - m / (s * s);
      const D = -(ck.m ** 2) / (2 * ck.s ** 2) - cl.m ** 2 / (2 * cl.s ** 2) + (m * m) / (2 * s * s);
      const C = (ck.w * cl.w * s) / (ck.s * cl.s * Math.sqrt(2 * Math.PI));
      tot += C * Math.sqrt(Math.PI / A) * Math.exp((B * B) / (4 * A) + D);
    }
  }
  return tot;
}
