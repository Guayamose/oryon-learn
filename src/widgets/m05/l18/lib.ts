/*
  Utilidades compartidas por los interactivos de m05-l18 (comparaciones múltiples).
  Contiene: estilos y formato, un marco SVG con ejes (el kit solo dibuja ejes dentro del plano), la normal estándar,
  el FWER exacto de m tests z equicorrelacionados (cuadratura sobre el factor común), los procedimientos de Bonferroni,
  Holm, Benjamini-Hochberg y Benjamini-Yekutieli sobre valores p ordenados, la mezcla de valores p nulos y alternativos
  (densidad, función de distribución, FDR local y FDR de cola), y el simulador del jardín de los senderos que se bifurcan
  (320 caminos de análisis sobre datos puramente aleatorios, con regresión por mínimos cuadrados y la t de Student).
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos y formato                                                   */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

export const twoCols = (narrow: boolean, left = 1.25): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

/** Texto con signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');

/** Porcentaje con decimales fijos. */
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');

/** Valor p con tres cifras significativas, en notación científica si es muy pequeño. */
export const pfmt = (p: number) => {
  if (!Number.isFinite(p)) return 'no definido';
  if (p >= 0.001) return p.toFixed(p >= 0.1 ? 2 : 3);
  if (p === 0) return '0';
  const e = Math.floor(Math.log10(p));
  return `${(p / 10 ** e).toFixed(1)}·10${String(e).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])}`;
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

/** Escala afín de [d0, d1] a [p0, p1], redondeada a centésimas. */
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

/** Inversa de scaleOf (de píxeles a datos). */
export const invScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (p) =>
    d0 + ((p - p0) / (p1 - p0)) * (d1 - d0);

export interface Tick {
  v: number;
  label?: string;
  minor?: boolean;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

/** Marcas lineales «bonitas» entre lo y hi (unas `target`). */
export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

/** Marcas de una escala logarítmica (1, 2, 5 por década); `labelAll` etiqueta también el 2 y el 5. */
export function logTicks(lo: number, hi: number, fmt: (v: number) => string = fmtTick, labelAll = false): Tick[] {
  const out: Tick[] = [];
  const e0 = Math.floor(Math.log10(lo));
  const e1 = Math.ceil(Math.log10(hi));
  for (let e = e0; e <= e1; e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v < lo * 0.9999 || v > hi * 1.0001) continue;
      out.push({ v, label: m === 1 || labelAll ? fmt(v) : undefined, minor: m !== 1 });
    }
  }
  return out;
}

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface FrameProps {
  width: number;
  height: number;
  m: Margin;
  sx: Scale;
  sy: Scale;
  xTicks: Tick[];
  yTicks: Tick[];
  xLabel?: string;
  yLabel?: string;
  ariaLabel: string;
  children?: ReactNode;
  /** Hijos que no se recortan al área interior (rótulos, asas). */
  overlay?: ReactNode;
  svgProps?: Record<string, unknown>;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay, svgProps }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', touchAction: svgProps ? 'pan-y' : 'auto' }, ...(svgProps ?? {}) },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 - 6, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ?? null,
  );
}

/** Texto SVG con halo del color de fondo, para rótulos sobre curvas. */
export function SvgText({ x, y, children, anchor = 'start', color = 'var(--ink-2)', size = 11, weight = 600 }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; size?: number; weight?: number }) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

const PX_LIM = 5000;
const cy = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea; salta los puntos no finitos. */
export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${cy(sx(xs[i]))},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/** erfc con error relativo inferior a 1.2e-7 (Numerical Recipes, erfcc). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}
/** Función de distribución de la normal estándar (con error relativo pequeño también en la cola). */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

/** Cuantil de la normal estándar (Acklam, refinado con un paso de Newton). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x: number;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = Phi(x) - p;
  return x - e / Math.max(phi(x), 1e-300);
}

/** log Γ(x) por Lanczos (x > 0). */
export function lgam(x: number): number {
  const co = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += co[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/** Función beta incompleta regularizada I_x(a, b) (fracción continua de Lentz). */
function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lb = lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x);
  const cf = (aa: number, bb: number, xx: number) => {
    const FPMIN = 1e-300;
    const qab = aa + bb;
    const qap = aa + 1;
    const qam = aa - 1;
    let c = 1;
    let d = 1 - (qab * xx) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let hh = d;
    for (let m = 1; m <= 200; m++) {
      const m2 = 2 * m;
      let aaa = (m * (bb - m) * xx) / ((qam + m2) * (aa + m2));
      d = 1 + aaa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aaa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      hh *= d * c;
      aaa = (-(aa + m) * (qab + m) * xx) / ((aa + m2) * (qap + m2));
      d = 1 + aaa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aaa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      hh *= del;
      if (Math.abs(del - 1) < 3e-12) break;
    }
    return hh;
  };
  if (x < (a + 1) / (a + b + 2)) return (Math.exp(lb) * cf(a, b, x)) / a;
  return 1 - (Math.exp(lb) * cf(b, a, 1 - x)) / b;
}

/** Valor p bilateral de un estadístico t de Student con ν grados de libertad. */
export function tTwoSidedP(t: number, nu: number): number {
  if (!Number.isFinite(t)) return 1;
  return betaInc(nu / 2, 0.5, nu / (nu + t * t));
}

/* ------------------------------------------------------------------ */
/* FWER de m tests z bilaterales equicorrelacionados                   */
/* ------------------------------------------------------------------ */

const W_NODES = 801;
const W_LO = -8;
const W_HI = 8;
const W_GRID: { w: Float64Array; wt: Float64Array } = (() => {
  const w = new Float64Array(W_NODES);
  const wt = new Float64Array(W_NODES);
  const dw = (W_HI - W_LO) / (W_NODES - 1);
  for (let i = 0; i < W_NODES; i++) {
    w[i] = W_LO + i * dw;
    wt[i] = phi(w[i]) * dw * (i === 0 || i === W_NODES - 1 ? 0.5 : 1);
  }
  return { w, wt };
})();

/**
  Probabilidad de que al menos uno de m tests z bilaterales con todas las nulas ciertas supere el nivel `thr` por test,
  cuando los estadísticos tienen correlación común ρ: Z_i = √ρ·W + √(1−ρ)·E_i. Condicionado a W los tests son
  independientes, y se integra sobre W con la regla del trapecio. Con ρ = 0 es 1 − (1 − thr)^m.
*/
export function logNoneEquicorr(m: number, thr: number, rho: number): number {
  if (m <= 0) return 0;
  if (rho <= 1e-9) return m * Math.log1p(-thr);
  const c = PhiInv(1 - thr / 2);
  const s = Math.sqrt(rho);
  const t = Math.sqrt(1 - rho);
  const logs = new Float64Array(W_NODES);
  let mx = -Infinity;
  for (let i = 0; i < W_NODES; i++) {
    const w = W_GRID.w[i];
    const q = Phi(-(c - s * w) / t) + Phi((-c - s * w) / t); // probabilidad de rechazar un test dado W = w
    logs[i] = Math.log(W_GRID.wt[i]) + m * Math.log1p(-Math.min(q, 1 - 1e-15));
    if (logs[i] > mx) mx = logs[i];
  }
  let acc = 0;
  for (let i = 0; i < W_NODES; i++) acc += Math.exp(logs[i] - mx);
  return mx + Math.log(acc);
}

/** FWER (probabilidad de al menos un rechazo) a partir del logaritmo de la probabilidad de ningún rechazo. */
export function fwerEquicorr(m: number, thr: number, rho: number): number {
  return Math.min(1, Math.max(0, -Math.expm1(logNoneEquicorr(m, thr, rho))));
}

/** Número efectivo de tests independientes que daría el mismo FWER: (1 − α)^m_ef = P(ningún rechazo). */
export function effectiveTestsLog(logNone: number, alpha: number): number {
  return logNone / Math.log1p(-alpha);
}

/* ------------------------------------------------------------------ */
/* Procedimientos sobre valores p ordenados                            */
/* ------------------------------------------------------------------ */

export const harmonic = (m: number) => {
  let s = 0;
  for (let i = 1; i <= m; i++) s += 1 / i;
  return s;
};

export interface MTSim {
  p: Float64Array;
  alt: Uint8Array;
}

/** m valores p de tests z bilaterales: los m1 primeros con efecto mu (en errores estándar) y correlación común rho. */
export function simulateP(g: Gen, m: number, m1: number, mu: number, rho: number): MTSim {
  const p = new Float64Array(m);
  const alt = new Uint8Array(m);
  const w = g.normal();
  const s = Math.sqrt(rho);
  const t = Math.sqrt(1 - rho);
  for (let i = 0; i < m; i++) {
    const isAlt = i < m1;
    const z = (isAlt ? mu : 0) + s * w + t * g.normal();
    p[i] = 2 * Phi(-Math.abs(z));
    alt[i] = isAlt ? 1 : 0;
  }
  return { p, alt };
}

export type Method = 'bonf' | 'holm' | 'bh' | 'by';
export const METHODS: Method[] = ['bonf', 'holm', 'bh', 'by'];

export interface Analysis {
  m: number;
  order: Int32Array;
  sorted: Float64Array;
  /** altPrefix[k] = número de alternativas entre los k menores valores p */
  altPrefix: Int32Array;
  /** número de rechazos de cada método */
  k: Record<Method, number>;
}

/** Ordena los valores p y calcula los rechazos de Bonferroni, Holm, BH y BY al nivel alpha. */
export function analyze(sim: MTSim, alpha: number): Analysis {
  const m = sim.p.length;
  const order = Int32Array.from({ length: m }, (_, i) => i).sort((a, b) => sim.p[a] - sim.p[b]);
  const sorted = new Float64Array(m);
  const altPrefix = new Int32Array(m + 1);
  for (let i = 0; i < m; i++) {
    sorted[i] = sim.p[order[i]];
    altPrefix[i + 1] = altPrefix[i] + sim.alt[order[i]];
  }
  const cm = harmonic(m);
  let kb = 0;
  let kh = m; // Holm: primer índice (desde 0) cuyo valor p supera α/(m − i)
  let kbh = 0;
  let kby = 0;
  for (let i = 0; i < m; i++) {
    const r = i + 1;
    if (sorted[i] <= alpha / m) kb = r;
    if (kh === m && sorted[i] > alpha / (m - i)) kh = i;
    if (sorted[i] <= (r * alpha) / m) kbh = r;
    if (sorted[i] <= (r * alpha) / (m * cm)) kby = r;
  }
  return { m, order, sorted, altPrefix, k: { bonf: kb, holm: kh, bh: kbh, by: kby } };
}

export interface Outcome {
  R: number;
  V: number;
  S: number;
  fdp: number;
}

export function outcome(a: Analysis, method: Method): Outcome {
  const R = a.k[method];
  const S = a.altPrefix[R];
  const V = R - S;
  return { R, V, S, fdp: R > 0 ? V / R : 0 };
}

/* ------------------------------------------------------------------ */
/* Mezcla de valores p: nulos uniformes y alternativos de tests z      */
/* ------------------------------------------------------------------ */

/** Efecto μ (en errores estándar) con el que el test z bilateral de nivel α tiene la potencia dada. */
export function muForPower(power: number, alpha = 0.05): number {
  const z = PhiInv(1 - alpha / 2);
  let lo = 0;
  let hi = 9;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const pw = Phi(mid - z) + Phi(-mid - z);
    if (pw < power) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** F1(t) = Pr(P ≤ t) bajo la alternativa con efecto μ. */
export function altCdf(t: number, mu: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const z = PhiInv(1 - t / 2);
  return Phi(mu - z) + Phi(-mu - z);
}

/** f1(p): densidad de los valores p alternativos, (φ(z − μ) + φ(z + μ)) / (2 φ(z)) con z = Φ⁻¹(1 − p/2). */
export function altPdf(p: number, mu: number): number {
  const z = PhiInv(1 - Math.min(p, 1 - 1e-12) / 2);
  return (phi(z - mu) + phi(z + mu)) / (2 * phi(z));
}

/** FDR local teórico: Pr(nula | P = p) = π0 / (π0 + (1 − π0) f1(p)). */
export function lfdrTheory(p: number, pi0: number, mu: number): number {
  return pi0 / (pi0 + (1 - pi0) * altPdf(p, mu));
}

/** FDR de cola teórico de rechazar todo p ≤ t: Pr(nula | P ≤ t) = π0 t / (π0 t + (1 − π0) F1(t)). */
export function tailFdrTheory(t: number, pi0: number, mu: number): number {
  const a = pi0 * t;
  return a / (a + (1 - pi0) * altCdf(t, mu));
}

/** m valores p de la mezcla: round((1 − π0) m) alternativos y el resto uniformes. */
export function simulateMixture(g: Gen, m: number, pi0: number, mu: number): MTSim {
  const m1 = Math.round((1 - pi0) * m);
  const p = new Float64Array(m);
  const alt = new Uint8Array(m);
  for (let i = 0; i < m; i++) {
    if (i < m1) {
      p[i] = 2 * Phi(-Math.abs(mu + g.normal()));
      alt[i] = 1;
    } else p[i] = g.uniform();
  }
  return { p, alt };
}

/* ------------------------------------------------------------------ */
/* El jardín de los senderos que se bifurcan                           */
/* ------------------------------------------------------------------ */

export const FORK_METRICS = ['Y₁', 'Y₂', 'Y₃', 'media(Y₁, Y₂, Y₃)'];
export const FORK_OUTLIERS = ['sin excluir', 'excluir |z| > 3', 'excluir |z| > 2.5', 'excluir |z| > 2'];
export const FORK_OUTLIER_CUT = [Infinity, 3, 2.5, 2];
export const FORK_SUBGROUPS = ['todos', 'solo mujeres', 'solo hombres', 'los más jóvenes', 'los más mayores'];
export const FORK_COVS = ['sin covariables', '+ C₁', '+ C₂', '+ C₁ y C₂'];
export const FORK_SIZES = [FORK_METRICS.length, FORK_OUTLIERS.length, FORK_SUBGROUPS.length, FORK_COVS.length];
export const FORK_TOTAL = FORK_SIZES[0] * FORK_SIZES[1] * FORK_SIZES[2] * FORK_SIZES[3];

export interface ForkData {
  n: number;
  treat: Float64Array;
  y: Float64Array[];
  sex: Uint8Array;
  age: Float64Array;
  c1: Float64Array;
  c2: Float64Array;
}

/** Un estudio de n personas con asignación al tratamiento aleatoria y NINGÚN efecto en nada. */
export function genForkData(g: Gen, n = 60): ForkData {
  const treat = new Float64Array(n);
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < n / 2; i++) treat[perm[i]] = 1;
  const y1 = new Float64Array(n);
  const y2 = new Float64Array(n);
  const y3 = new Float64Array(n);
  const y4 = new Float64Array(n);
  const sex = new Uint8Array(n);
  const age = new Float64Array(n);
  const c1 = new Float64Array(n);
  const c2 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    y1[i] = g.normal();
    y2[i] = g.normal();
    y3[i] = g.normal();
    y4[i] = (y1[i] + y2[i] + y3[i]) / 3;
    sex[i] = g.uniform() < 0.5 ? 0 : 1;
    age[i] = g.normal();
    c1[i] = g.normal();
    c2[i] = g.normal();
  }
  return { n, treat, y: [y1, y2, y3, y4], sex, age, c1, c2 };
}

/** Índice plano de un camino: ((métrica · 4 + atípicos) · 5 + subgrupo) · 4 + covariables. */
export const pathIndex = (mi: number, oi: number, si: number, ci: number) => ((mi * FORK_SIZES[1] + oi) * FORK_SIZES[2] + si) * FORK_SIZES[3] + ci;

export function pathDecode(idx: number): [number, number, number, number] {
  const ci = idx % FORK_SIZES[3];
  let r = (idx - ci) / FORK_SIZES[3];
  const si = r % FORK_SIZES[2];
  r = (r - si) / FORK_SIZES[2];
  const oi = r % FORK_SIZES[1];
  const mi = (r - oi) / FORK_SIZES[1];
  return [mi, oi, si, ci];
}

export function pathLabel(idx: number): string {
  const [mi, oi, si, ci] = pathDecode(idx);
  return `${FORK_METRICS[mi]} · ${FORK_OUTLIERS[oi]} · ${FORK_SUBGROUPS[si]} · ${FORK_COVS[ci]}`;
}

/* Mínimos cuadrados con intercepto: valor p bilateral del coeficiente del tratamiento (columna 0 de `cols`). */
function olsTreatP(ids: ArrayLike<number>, ne: number, y: Float64Array, cols: Float64Array[]): number {
  const k = cols.length;
  if (ne < k + 4) return 1;
  const mean = new Float64Array(k);
  let my = 0;
  for (let t = 0; t < ne; t++) {
    const i = ids[t];
    my += y[i];
    for (let c = 0; c < k; c++) mean[c] += cols[c][i];
  }
  my /= ne;
  for (let c = 0; c < k; c++) mean[c] /= ne;
  const S: number[][] = Array.from({ length: k }, () => new Array<number>(2 * k).fill(0));
  const r = new Float64Array(k);
  let syy = 0;
  for (let t = 0; t < ne; t++) {
    const i = ids[t];
    const yc = y[i] - my;
    syy += yc * yc;
    for (let a = 0; a < k; a++) {
      const xa = cols[a][i] - mean[a];
      r[a] += xa * yc;
      for (let b = a; b < k; b++) S[a][b] += xa * (cols[b][i] - mean[b]);
    }
  }
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < a; b++) S[a][b] = S[b][a];
    S[a][k + a] = 1;
  }
  // Gauss-Jordan sobre [S | I]
  for (let col = 0; col < k; col++) {
    let piv = col;
    for (let rr = col + 1; rr < k; rr++) if (Math.abs(S[rr][col]) > Math.abs(S[piv][col])) piv = rr;
    if (Math.abs(S[piv][col]) < 1e-12) return 1;
    [S[col], S[piv]] = [S[piv], S[col]];
    const d = S[col][col];
    for (let j = 0; j < 2 * k; j++) S[col][j] /= d;
    for (let rr = 0; rr < k; rr++) {
      if (rr === col) continue;
      const f = S[rr][col];
      if (f !== 0) for (let j = 0; j < 2 * k; j++) S[rr][j] -= f * S[col][j];
    }
  }
  let bt = 0;
  let expl = 0;
  const beta = new Float64Array(k);
  for (let a = 0; a < k; a++) {
    for (let b = 0; b < k; b++) beta[a] += S[a][k + b] * r[b];
    expl += beta[a] * r[a];
  }
  bt = beta[0];
  const dfree = ne - 1 - k;
  const rss = Math.max(syy - expl, 1e-12);
  const se = Math.sqrt((rss / dfree) * S[0][k]);
  return tTwoSidedP(bt / se, dfree);
}

/** Valores p del efecto del tratamiento en los 320 caminos de análisis posibles, en el orden de `pathIndex`. */
export function allPathP(d: ForkData): Float64Array {
  const n = d.n;
  const out = new Float64Array(FORK_TOTAL);
  const sortedAge = Array.from(d.age).sort((a, b) => a - b);
  const med = (sortedAge[n / 2 - 1] + sortedAge[n / 2]) / 2;
  const masks: ((i: number) => boolean)[] = [() => true, (i) => d.sex[i] === 0, (i) => d.sex[i] === 1, (i) => d.age[i] < med, (i) => d.age[i] >= med];
  const covSets: Float64Array[][] = [[], [d.c1], [d.c2], [d.c1, d.c2]];
  const ids = new Int32Array(n);
  for (let mi = 0; mi < FORK_SIZES[0]; mi++) {
    const y = d.y[mi];
    let my = 0;
    for (let i = 0; i < n; i++) my += y[i];
    my /= n;
    let vy = 0;
    for (let i = 0; i < n; i++) vy += (y[i] - my) * (y[i] - my);
    const sdy = Math.sqrt(vy / (n - 1));
    for (let oi = 0; oi < FORK_SIZES[1]; oi++) {
      const cut = FORK_OUTLIER_CUT[oi];
      for (let si = 0; si < FORK_SIZES[2]; si++) {
        let ne = 0;
        for (let i = 0; i < n; i++) if (masks[si](i) && Math.abs((y[i] - my) / sdy) <= cut) ids[ne++] = i;
        let n1 = 0;
        for (let t = 0; t < ne; t++) n1 += d.treat[ids[t]];
        for (let ci = 0; ci < FORK_SIZES[3]; ci++) {
          const idx = pathIndex(mi, oi, si, ci);
          out[idx] = n1 < 3 || ne - n1 < 3 ? 1 : olsTreatP(ids, ne, y, [d.treat, ...covSets[ci]]);
        }
      }
    }
  }
  return out;
}

/** Índices planos de los caminos que forman parte de la configuración (primeras k opciones de cada dimensión). */
export function configPaths(cfg: [number, number, number, number]): number[] {
  const out: number[] = [];
  for (let mi = 0; mi < cfg[0]; mi++) for (let oi = 0; oi < cfg[1]; oi++) for (let si = 0; si < cfg[2]; si++) for (let ci = 0; ci < cfg[3]; ci++) out.push(pathIndex(mi, oi, si, ci));
  return out;
}
