/*
  Utilidades compartidas por los interactivos de m05-l27 (inferencia tras la selección, knockoffs y PPI).
  Contiene: estilos y formato, un marco SVG con ejes, la normal estándar con colas en escala logarítmica
  (necesarias para la normal truncada lejos del centro), la normal truncada a una unión de intervalos y la
  inversión de su pivote (intervalos selectivos), el simulador del intervalo del ganador, el simulador de
  knockoffs model-X gaussianos equicorrelacionados con lasso por descenso por coordenadas, y el simulador de
  intervalos clásico, ingenuo, PPI y PPI++. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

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

export const minus = (s: string) => s.replace(/-/g, '−');
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');
export const ivl = (lo: number, hi: number, d = 2) => `[${f2(lo, d)}, ${f2(hi, d)}]`;

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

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

export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

export function logTicks(lo: number, hi: number, fmt: (v: number) => string = fmtTick): Tick[] {
  const out: Tick[] = [];
  const e0 = Math.floor(Math.log10(lo));
  const e1 = Math.ceil(Math.log10(hi));
  for (let e = e0; e <= e1; e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v < lo * 0.9999 || v > hi * 1.0001) continue;
      out.push({ v, label: fmt(v), minor: m !== 1 });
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
  overlay?: ReactNode;
  svgProps?: Record<string, unknown>;
  /** dibuja el eje vertical (por defecto sí) */
  yAxis?: boolean;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay, svgProps, yAxis = true }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', touchAction: svgProps ? 'none' : 'auto' }, ...(svgProps ?? {}) },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      yAxis ? h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }) : null,
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 - 6, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ?? null,
  );
}

/** Texto SVG con halo del color de fondo. */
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
const cyl = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${cyl(sx(xs[i]))},${cyl(sy(y))}`;
    pen = true;
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Normal estándar con colas en escala logarítmica                     */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/** log erfc(z) para z ≥ 0 (Numerical Recipes, erfcc: error relativo < 1.2e-7 en toda la semirrecta). */
function logErfcPos(z: number): number {
  const t = 1 / (1 + 0.5 * z);
  return (
    Math.log(t) -
    z * z -
    1.26551223 +
    t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
  );
}

/** log(1 − Φ(x)), exacto en escala relativa también en la cola derecha lejana. */
export function logQ(x: number): number {
  if (x === Infinity) return -Infinity;
  if (x === -Infinity) return 0;
  if (x >= 0) return Math.log(0.5) + logErfcPos(x / Math.SQRT2);
  return Math.log1p(-0.5 * Math.exp(logErfcPos(-x / Math.SQRT2)));
}

export const Phi = (x: number) => (x >= 0 ? -Math.expm1(logQ(x)) : Math.exp(logQ(-x)));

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

const logAddExp = (a: number, b: number) => {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
};

/** log P(lo ≤ Z ≤ hi) para Z ~ N(0, 1), estable en las colas. */
export function logMass(lo: number, hi: number): number {
  if (!(hi > lo)) return -Infinity;
  if (lo >= 0) {
    const a = logQ(lo);
    const b = logQ(hi);
    return a + Math.log1p(-Math.exp(b - a));
  }
  if (hi <= 0) {
    const a = logQ(-hi);
    const b = logQ(-lo);
    return a + Math.log1p(-Math.exp(b - a));
  }
  return Math.log1p(-(Math.exp(logQ(hi)) + Math.exp(logQ(-lo))));
}

/* ------------------------------------------------------------------ */
/* Normal truncada a una unión de intervalos e intervalo selectivo     */
/* ------------------------------------------------------------------ */

export type Interval = [number, number];

/** Une intervalos solapados y los ordena. */
export function normalizeUnion(set: Interval[]): Interval[] {
  const s = set.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  const out: Interval[] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** F(y) de N(mu, sd²) truncada a la unión `set` (intervalos disjuntos y ordenados). */
export function truncCdf(y: number, mu: number, sd: number, set: Interval[]): number {
  let num = -Infinity;
  let den = -Infinity;
  for (const [a, b] of set) {
    const lm = logMass((a - mu) / sd, (b - mu) / sd);
    den = logAddExp(den, lm);
    if (y > a) num = logAddExp(num, y >= b ? lm : logMass((a - mu) / sd, (y - mu) / sd));
  }
  if (den === -Infinity) return NaN;
  return Math.min(1, Math.max(0, Math.exp(num - den)));
}

/** Resuelve F_mu(y) = target en mu (F es decreciente en mu): bisección con búsqueda del corchete. */
function solveMu(y: number, sd: number, set: Interval[], target: number): number {
  let lo = y - 5 * sd;
  let hi = y + 5 * sd;
  let step = 5 * sd;
  for (let k = 0; k < 60 && truncCdf(y, lo, sd, set) < target; k++) {
    step *= 2;
    lo = y - step;
  }
  step = 5 * sd;
  for (let k = 0; k < 60 && truncCdf(y, hi, sd, set) > target; k++) {
    step *= 2;
    hi = y + step;
  }
  for (let it = 0; it < 70; it++) {
    const mid = 0.5 * (lo + hi);
    if (truncCdf(y, mid, sd, set) > target) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-7 * Math.max(1, Math.abs(mid))) break;
  }
  return 0.5 * (lo + hi);
}

/** Intervalo selectivo de nivel 1 − alpha: invierte el pivote de la normal truncada. */
export function selectiveCI(y: number, sd: number, set: Interval[], alpha = 0.05): Interval {
  return [solveMu(y, sd, set, 1 - alpha / 2), solveMu(y, sd, set, alpha / 2)];
}

/** Densidad de N(mu, sd²) truncada a `set`, evaluada en x. */
export function truncPdf(x: number, mu: number, sd: number, set: Interval[]): number {
  if (!set.some(([a, b]) => x >= a && x <= b)) return 0;
  let den = -Infinity;
  for (const [a, b] of set) den = logAddExp(den, logMass((a - mu) / sd, (b - mu) / sd));
  const z = (x - mu) / sd;
  return Math.exp(-0.5 * z * z - Math.log(SQ2PI * sd) - den);
}

/* ------------------------------------------------------------------ */
/* El intervalo del ganador                                            */
/* ------------------------------------------------------------------ */

export type EffectMode = 'null' | 'one' | 'spread';
export type WinMethod = 'naive' | 'sel' | 'split' | 'bonf';
export const WIN_METHODS: WinMethod[] = ['naive', 'sel', 'split', 'bonf'];

export interface WinRep {
  /** intervalos [lo, hi] y el parámetro al que apuntan, por método */
  lo: Record<WinMethod, number>;
  hi: Record<WinMethod, number>;
  target: Record<WinMethod, number>;
}

export interface WinSummary {
  reps: WinRep[];
  coverage: Record<WinMethod, number>;
  medianWidth: Record<WinMethod, number>;
  /** sesgo del ganador: media de X_{i*} − mu_{i*} */
  bias: number;
  /** proporción de veces que el ganador es el efecto verdaderamente mayor */
  rightWinner: number;
  R: number;
}

export function effects(mode: EffectMode, m: number, size: number): number[] {
  if (mode === 'null') return Array(m).fill(0);
  if (mode === 'one') return Array.from({ length: m }, (_, i) => (i === 0 ? size : 0));
  return Array.from({ length: m }, (_, i) => size * PhiInv((i + 0.5) / m));
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const k = s.length;
  return k % 2 ? s[(k - 1) / 2] : 0.5 * (s[k / 2 - 1] + s[k / 2]);
};

/**
 * R repeticiones: X_i ~ N(mu_i, 1) con todos los datos, que se reparten en una fracción p para seleccionar
 * (X¹_i ~ N(mu_i, 1/p)) y 1 − p para inferir (X²_i ~ N(mu_i, 1/(1 − p))), con X = p X¹ + (1 − p) X².
 */
export function simulateWinners(seed: number, mu: number[], p: number, R: number, alpha = 0.05): WinSummary {
  const g = rng(seed);
  const m = mu.length;
  const z = PhiInv(1 - alpha / 2);
  const zb = PhiInv(1 - alpha / (2 * m));
  const sd1 = 1 / Math.sqrt(p);
  const sd2 = 1 / Math.sqrt(1 - p);
  const muMax = Math.max(...mu);
  const reps: WinRep[] = [];
  const cov: Record<WinMethod, number> = { naive: 0, sel: 0, split: 0, bonf: 0 };
  const widths: Record<WinMethod, number[]> = { naive: [], sel: [], split: [], bonf: [] };
  let bias = 0;
  let right = 0;
  const X = new Float64Array(m);
  const X1 = new Float64Array(m);
  for (let r = 0; r < R; r++) {
    let iw = 0;
    let jw = 0;
    let x2j = 0;
    for (let i = 0; i < m; i++) {
      X1[i] = mu[i] + sd1 * g.normal();
      const x2 = mu[i] + sd2 * g.normal();
      X[i] = p * X1[i] + (1 - p) * x2;
      if (X[i] > X[iw]) iw = i;
      if (X1[i] > X1[jw]) {
        jw = i;
        x2j = x2;
      } else if (i === 0) x2j = x2;
    }
    let second = -Infinity;
    for (let i = 0; i < m; i++) if (i !== iw && X[i] > second) second = X[i];
    const y = X[iw];
    const [sl, sh] = m > 1 ? selectiveCI(y, 1, [[second, Infinity]], alpha) : [y - z, y + z];
    const rep: WinRep = {
      lo: { naive: y - z, sel: sl, split: x2j - z * sd2, bonf: y - zb },
      hi: { naive: y + z, sel: sh, split: x2j + z * sd2, bonf: y + zb },
      target: { naive: mu[iw], sel: mu[iw], split: mu[jw], bonf: mu[iw] },
    };
    for (const k of WIN_METHODS) {
      if (rep.lo[k] <= rep.target[k] && rep.target[k] <= rep.hi[k]) cov[k]++;
      widths[k].push(rep.hi[k] - rep.lo[k]);
    }
    bias += y - mu[iw];
    if (mu[iw] === muMax) right++;
    reps.push(rep);
  }
  const coverage = { naive: cov.naive / R, sel: cov.sel / R, split: cov.split / R, bonf: cov.bonf / R };
  const medianWidth = { naive: median(widths.naive), sel: median(widths.sel), split: median(widths.split), bonf: median(widths.bonf) };
  return { reps, coverage, medianWidth, bias: bias / R, rightWinner: right / R, R };
}

/* ------------------------------------------------------------------ */
/* Knockoffs model-X gaussianos equicorrelacionados                    */
/* ------------------------------------------------------------------ */

export interface KnockoffData {
  n: number;
  p: number;
  /** importancias |beta_j| del original y |beta_j~| del knockoff */
  Z: Float64Array;
  Zk: Float64Array;
  W: Float64Array;
  signal: boolean[];
}

/**
 * Diseño equicorrelacionado Sigma = (1 − rho) I + rho 11ᵀ, knockoffs con s = min(1, 2(1 − rho)),
 * respuesta y = X beta + eps con k señales de amplitud ±A, y lasso sobre [X, X~] con lambda fijo.
 * Las columnas se guardan por separado (array de Float64Array) para el descenso por coordenadas.
 */
export function simulateKnockoffs(seed: number, n: number, p: number, k: number, A: number, rho: number, lamFactor = 0.2): KnockoffData {
  const g = rng(seed);
  const s = Math.min(1, 2 * (1 - rho));
  const c = rho / ((1 - rho) * (1 + (p - 1) * rho));
  const a = Math.max(0, 2 * s - (s * s) / (1 - rho));
  const b = s * s * c;
  const cols: Float64Array[] = [];
  for (let j = 0; j < 2 * p; j++) cols.push(new Float64Array(n));
  const sq1 = Math.sqrt(1 - rho);
  const sqr = Math.sqrt(rho);
  const sa = Math.sqrt(a);
  const sb = Math.sqrt(b);
  const row = new Float64Array(p);
  for (let i = 0; i < n; i++) {
    const f = g.normal();
    let sum = 0;
    for (let j = 0; j < p; j++) {
      row[j] = sq1 * g.normal() + sqr * f;
      cols[j][i] = row[j];
      sum += row[j];
    }
    const fk = g.normal();
    for (let j = 0; j < p; j++) {
      const sinvx = row[j] / (1 - rho) - c * sum; // (Sigma^{-1} x)_j
      cols[p + j][i] = row[j] - s * sinvx + sa * g.normal() + sb * fk;
    }
  }
  // señales: k índices al azar con signos al azar
  const idx = Array.from({ length: p }, (_, j) => j);
  for (let j = p - 1; j > 0; j--) {
    const t = Math.floor(g.uniform() * (j + 1));
    [idx[j], idx[t]] = [idx[t], idx[j]];
  }
  const beta = new Float64Array(p);
  const signal = Array(p).fill(false);
  for (let t = 0; t < k; t++) {
    beta[idx[t]] = A * (g.uniform() < 0.5 ? -1 : 1);
    signal[idx[t]] = true;
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let v = g.normal();
    for (let j = 0; j < p; j++) if (beta[j] !== 0) v += cols[j][i] * beta[j];
    y[i] = v;
  }
  const lam = lamFactor * Math.sqrt((2 * Math.log(2 * p)) / n);
  const coef = lassoCD(cols, y, lam);
  const Z = new Float64Array(p);
  const Zk = new Float64Array(p);
  const W = new Float64Array(p);
  for (let j = 0; j < p; j++) {
    Z[j] = Math.abs(coef[j]);
    Zk[j] = Math.abs(coef[p + j]);
    W[j] = Z[j] - Zk[j];
  }
  return { n, p, Z, Zk, W, signal };
}

/** Lasso (1/2n)‖y − Xb‖² + lam‖b‖₁ por descenso por coordenadas cíclico, sin intercepto. */
export function lassoCD(cols: Float64Array[], y: Float64Array, lam: number, maxSweeps = 200, tol = 1e-6): Float64Array {
  const n = y.length;
  const d = cols.length;
  const beta = new Float64Array(d);
  const r = Float64Array.from(y);
  const nrm = cols.map((col) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += col[i] * col[i];
    return s / n;
  });
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxDelta = 0;
    for (let j = 0; j < d; j++) {
      const col = cols[j];
      let rho = 0;
      for (let i = 0; i < n; i++) rho += col[i] * r[i];
      rho = rho / n + nrm[j] * beta[j];
      const nb = Math.sign(rho) * Math.max(0, Math.abs(rho) - lam) / nrm[j];
      const delta = nb - beta[j];
      if (delta !== 0) {
        for (let i = 0; i < n; i++) r[i] -= delta * col[i];
        beta[j] = nb;
        maxDelta = Math.max(maxDelta, Math.abs(delta));
      }
    }
    if (maxDelta < tol) break;
  }
  return beta;
}

/** Proporción estimada de falsos descubrimientos en el umbral t: (offset + #{W ≤ −t}) / max(1, #{W ≥ t}). */
export function fdpHat(W: ArrayLike<number>, t: number, offset = 1): number {
  let neg = 0;
  let pos = 0;
  for (let j = 0; j < W.length; j++) {
    if (W[j] >= t) pos++;
    else if (W[j] <= -t) neg++;
  }
  return (offset + neg) / Math.max(1, pos);
}

/** Umbral de knockoff+ (offset 1) o knockoff (offset 0): el menor t entre los |W_j| no nulos con FDP estimado ≤ q. */
export function knockoffThreshold(W: ArrayLike<number>, q: number, offset = 1): number {
  const ts = Array.from(W)
    .map(Math.abs)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  for (const t of ts) if (fdpHat(W, t, offset) <= q) return t;
  return Infinity;
}

/* ------------------------------------------------------------------ */
/* Inferencia potenciada por predicciones                              */
/* ------------------------------------------------------------------ */

export type PpiMethod = 'classic' | 'naive' | 'ppi' | 'ppipp';
export const PPI_METHODS: PpiMethod[] = ['classic', 'naive', 'ppi', 'ppipp'];

export interface PpiParams {
  n: number;
  N: number;
  /** R² del predictor: fracción de Var(Y) que explica */
  q: number;
  /** sesgo del predictor, E[f(X) − Y], en desviaciones típicas de Y */
  bias: number;
  /** fuga: el predictor se ajustó sobre los propios datos etiquetados */
  leak: boolean;
}

export interface PpiRep {
  est: Record<PpiMethod, number>;
  se: Record<PpiMethod, number>;
}

/** Fracción del residuo que «se come» un predictor ajustado sobre los datos etiquetados. */
export const LEAK = 0.85;

/**
 * Modelo: Y = S√q + E√(1 − q), f(X) = b + S√q, con S, E ~ N(0, 1) independientes y theta = E[Y] = 0.
 * Así Var Y = 1, Var f = q, Var(Y − f) = 1 − q. La media de las N predicciones sin etiqueta se simula con su
 * distribución exacta, N(b, q/N), y su varianza muestral con la aproximación normal de la chi cuadrado.
 * Con fuga, en los etiquetados el residuo Y − f se reduce a (1 − LEAK)(Y − f).
 */
export function ppiReplicate(g: ReturnType<typeof rng>, P: PpiParams, alpha = 0.05): PpiRep {
  const { n, N, q, bias, leak } = P;
  const sq = Math.sqrt(q);
  const se1 = Math.sqrt(1 - q);
  let sy = 0;
  let sf = 0;
  let syy = 0;
  let sff = 0;
  let syf = 0;
  for (let i = 0; i < n; i++) {
    const S = g.normal();
    const E = g.normal();
    const y = sq * S + se1 * E;
    let f = bias + sq * S;
    if (leak) f = y - (1 - LEAK) * (y - f);
    sy += y;
    sf += f;
    syy += y * y;
    sff += f * f;
    syf += y * f;
  }
  const my = sy / n;
  const mf = sf / n;
  const vy = (syy - n * my * my) / (n - 1);
  const vf = (sff - n * mf * mf) / (n - 1);
  const cyf = (syf - n * my * mf) / (n - 1);
  const vr = Math.max(0, vy + vf - 2 * cyf); // Var(Y − f) muestral
  const mfu = bias + Math.sqrt(q / N) * g.normal();
  const vfu = Math.max(1e-12, q * (1 + Math.sqrt(2 / (N - 1)) * g.normal()));
  const lamHat = vf > 1e-12 ? cyf / ((1 + n / N) * vf) : 0;
  const vpp = Math.max(0, vy - 2 * lamHat * cyf + lamHat * lamHat * vf);
  void alpha;
  return {
    est: { classic: my, naive: mfu, ppi: mfu + (my - mf), ppipp: my + lamHat * (mfu - mf) },
    se: {
      classic: Math.sqrt(vy / n),
      naive: Math.sqrt(vfu / N),
      ppi: Math.sqrt(vfu / N + vr / n),
      ppipp: Math.sqrt(vpp / n + (lamHat * lamHat * vfu) / N),
    },
  };
}

export interface PpiSummary {
  reps: PpiRep[];
  coverage: Record<PpiMethod, number>;
  meanWidth: Record<PpiMethod, number>;
  R: number;
}

export function simulatePpi(seed: number, P: PpiParams, R: number, alpha = 0.05): PpiSummary {
  const g = rng(seed);
  const z = PhiInv(1 - alpha / 2);
  const reps: PpiRep[] = [];
  const cov: Record<PpiMethod, number> = { classic: 0, naive: 0, ppi: 0, ppipp: 0 };
  const wid: Record<PpiMethod, number> = { classic: 0, naive: 0, ppi: 0, ppipp: 0 };
  for (let r = 0; r < R; r++) {
    const rep = ppiReplicate(g, P, alpha);
    for (const k of PPI_METHODS) {
      if (Math.abs(rep.est[k]) <= z * rep.se[k]) cov[k]++;
      wid[k] += 2 * z * rep.se[k];
    }
    reps.push(rep);
  }
  const div = (o: Record<PpiMethod, number>) => ({ classic: o.classic / R, naive: o.naive / R, ppi: o.ppi / R, ppipp: o.ppipp / R });
  return { reps, coverage: div(cov), meanWidth: div(wid), R };
}

/** Anchuras teóricas (con varianzas conocidas) de los cuatro intervalos, sin fuga. */
export function ppiTheoryWidth(n: number, N: number, q: number, alpha = 0.05): Record<PpiMethod, number> {
  const z = PhiInv(1 - alpha / 2);
  const lam = 1 / (1 + n / N); // Cov(Y, f)/((1 + n/N) Var f) con Cov = Var f = q
  return {
    classic: (2 * z) / Math.sqrt(n),
    naive: 2 * z * Math.sqrt(q / N),
    ppi: 2 * z * Math.sqrt(q / N + (1 - q) / n),
    ppipp: 2 * z * Math.sqrt((1 - lam * q) / n),
  };
}
