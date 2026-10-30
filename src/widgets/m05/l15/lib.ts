/*
  Utilidades compartidas por los interactivos de m05-l15 (tests de rangos, bondad de ajuste y gráficos QQ).
  Primero, estadística pura (sin React): rangos medios, distribución nula exacta de Mann-Whitney por recursión,
  t de Student, Welch, Shapiro-Wilk (aproximación de Royston), Anderson-Darling para normalidad y muestreadores.
  Al final, lo que depende de React: estilos, un marco SVG con ejes (el kit solo dibuja ejes dentro del plano) y
  caminos SVG. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Normal, gamma, beta y t de Student                                  */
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

/** Función de distribución de la normal estándar. */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

/** Cuantil de la normal estándar (Acklam con un paso de Newton). */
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

/** Gamma(shape, 1) por Marsaglia y Tsang (con el truco de potenciar para shape < 1). */
export function gammaSample(shape: number, g: Gen): number {
  if (shape < 1) {
    const u = Math.max(1e-300, g.uniform());
    return gammaSample(shape + 1, g) * u ** (1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = g.normal();
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    const u = g.uniform();
    if (Math.log(Math.max(u, 1e-300)) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

/** Fracción continua de la beta incompleta (Numerical Recipes, betacf). */
function betacf(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let hh = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    hh *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    hh *= del;
    if (Math.abs(del - 1) < 3e-14) break;
  }
  return hh;
}

/** Beta incompleta regularizada I_x(a, b). */
export function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Función de distribución de la t de Student con ν grados de libertad (ν real positivo). */
export function tCdf(t: number, nu: number): number {
  const x = nu / (nu + t * t);
  const tail = 0.5 * ibeta(x, nu / 2, 0.5);
  return t > 0 ? 1 - tail : tail;
}

const qCache = new Map<string, number>();

/** Cuantil de la t de Student (bisección sobre la función de distribución). */
export function tQuantile(p: number, nu: number): number {
  if (p < 0.5) return -tQuantile(1 - p, nu);
  const key = `${nu}|${p}`;
  const hit = qCache.get(key);
  if (hit !== undefined) return hit;
  let lo = 0;
  let hi = 200;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (tCdf(mid, nu) < p) lo = mid;
    else hi = mid;
  }
  const q = (lo + hi) / 2;
  qCache.set(key, q);
  return q;
}

/* ------------------------------------------------------------------ */
/* Descriptivos                                                        */
/* ------------------------------------------------------------------ */

export const mean = (x: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  return s / x.length;
};

export const variance = (x: ArrayLike<number>) => {
  const m = mean(x);
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2;
  return s / (x.length - 1);
};

/** Mediana de un vector ya ordenado. */
export const medianSorted = (s: ArrayLike<number>) => {
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

export const median = (x: ArrayLike<number>) => medianSorted(Float64Array.from(x).sort());

/** Cuantil por interpolación lineal (tipo 7) de un vector ordenado. */
export function quantileSorted(s: ArrayLike<number>, q: number): number {
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.min(s.length - 1, lo + 1);
  return s[lo] + (pos - lo) * (s[hi] - s[lo]);
}

export function skewKurt(x: ArrayLike<number>): { skew: number; exKurt: number } {
  const n = x.length;
  const m = mean(x);
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = x[i] - m;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  m2 /= n;
  m3 /= n;
  m4 /= n;
  return { skew: m3 / m2 ** 1.5, exKurt: m4 / (m2 * m2) - 3 };
}

/* ------------------------------------------------------------------ */
/* Rangos y Mann-Whitney                                               */
/* ------------------------------------------------------------------ */

/** Rangos medios (los empates reciben el promedio de los rangos que ocuparían); rangos desde 1. */
export function midranks(x: ArrayLike<number>): Float64Array {
  const n = x.length;
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => x[a] - x[b]);
  const r = new Float64Array(n);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && x[idx[j + 1]] === x[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}

/** Suma Σ (t³ − t) sobre los grupos de empates. */
export function tieTerm(x: ArrayLike<number>): number {
  const s = Float64Array.from(x).sort();
  let tot = 0;
  let i = 0;
  while (i < s.length) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[i]) j++;
    const t = j - i + 1;
    tot += t * t * t - t;
    i = j + 1;
  }
  return tot;
}

const cntCache = new Map<string, number[]>();

/** Recuentos exactos de U = #{(i, j): x_i > y_j} bajo H0 sin empates: c[u] = nº de las C(m+n, m) configuraciones. */
export function mwCounts(m: number, n: number): number[] {
  const key = `${m}|${n}`;
  const hit = cntCache.get(key);
  if (hit) return hit;
  let res: number[];
  if (m === 0 || n === 0) res = [1];
  else {
    const a = mwCounts(m - 1, n); // la mayor observación es una x: gana a las n y
    const b = mwCounts(m, n - 1); // la mayor es una y: no suma
    res = new Array(m * n + 1).fill(0);
    for (let u = 0; u < a.length; u++) res[u + n] += a[u];
    for (let u = 0; u < b.length; u++) res[u] += b[u];
  }
  cntCache.set(key, res);
  return res;
}

export interface MWResult {
  m: number;
  n: number;
  /** U = #{x > y} + ½ #{x = y} */
  U: number;
  /** suma de rangos de la muestra x */
  W: number;
  auc: number;
  ties: boolean;
  /** valor p bilateral */
  p: number;
  method: 'exacto' | 'normal';
  z: number;
}

/** Mann-Whitney bilateral: exacto si no hay empates y m·n es pequeño; si no, aproximación normal con corrección por empates y por continuidad. */
export function mannWhitney(xs: ArrayLike<number>, ys: ArrayLike<number>): MWResult {
  const m = xs.length;
  const n = ys.length;
  const all = Float64Array.from([...Array.from(xs), ...Array.from(ys)]);
  const r = midranks(all);
  let W = 0;
  for (let i = 0; i < m; i++) W += r[i];
  const U = W - (m * (m + 1)) / 2;
  const tt = tieTerm(all);
  const N = m + n;
  const ties = tt > 0;
  const mu = (m * n) / 2;
  const varU = ((m * n) / 12) * (N + 1 - tt / (N * (N - 1)));
  let p: number;
  let method: 'exacto' | 'normal';
  let z = 0;
  if (!ties && m * n <= 400) {
    const c = mwCounts(m, n);
    const tot = c.reduce((a, b) => a + b, 0);
    let lo = 0;
    const u = Math.round(U);
    const uu = Math.min(u, m * n - u);
    for (let k = 0; k <= uu; k++) lo += c[k];
    p = Math.min(1, (2 * lo) / tot);
    method = 'exacto';
    z = varU > 0 ? (U - mu) / Math.sqrt(varU) : 0;
  } else {
    const dev = Math.abs(U - mu);
    z = varU > 0 ? Math.max(0, dev - 0.5) / Math.sqrt(varU) : 0;
    p = Math.min(1, 2 * (1 - Phi(z)));
    method = 'normal';
  }
  return { m, n, U, W, auc: U / (m * n), ties, p, method, z };
}

/** Valor p bilateral del t de Welch. */
export function welchP(xs: ArrayLike<number>, ys: ArrayLike<number>): { t: number; nu: number; p: number } {
  const m = xs.length;
  const n = ys.length;
  const vx = variance(xs) / m;
  const vy = variance(ys) / n;
  const se2 = vx + vy;
  if (!(se2 > 0)) return { t: 0, nu: m + n - 2, p: 1 };
  const t = (mean(xs) - mean(ys)) / Math.sqrt(se2);
  const nu = (se2 * se2) / ((vx * vx) / (m - 1) + (vy * vy) / (n - 1));
  return { t, nu, p: Math.min(1, 2 * (1 - tCdf(Math.abs(t), nu))) };
}

export interface RocPoint {
  fpr: number;
  tpr: number;
}

/** Curva ROC con la muestra x como positivos: de (0, 0) a (1, 1); los empates se recorren en diagonal. */
export function rocCurve(xs: ArrayLike<number>, ys: ArrayLike<number>): RocPoint[] {
  const m = xs.length;
  const n = ys.length;
  const vals = Array.from(new Set([...Array.from(xs), ...Array.from(ys)])).sort((a, b) => b - a);
  const pts: RocPoint[] = [{ fpr: 0, tpr: 0 }];
  for (const v of vals) {
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < m; i++) if (xs[i] >= v) cx++;
    for (let j = 0; j < n; j++) if (ys[j] >= v) cy++;
    pts.push({ fpr: cy / n, tpr: cx / m });
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Shapiro-Wilk (Royston 1992/1995) y Anderson-Darling para normalidad */
/* ------------------------------------------------------------------ */

const polyDesc = (c: number[], x: number) => c.reduce((acc, ci) => acc * x + ci, 0);

/** W de Shapiro-Wilk y su valor p con la aproximación de Royston (válida para 12 ≤ n ≤ 5000). */
export function shapiroWilk(sorted: ArrayLike<number>): { W: number; p: number } {
  const n = sorted.length;
  const m = new Float64Array(n);
  let mm = 0;
  for (let i = 0; i < n; i++) {
    m[i] = PhiInv((i + 1 - 0.375) / (n + 0.25));
    mm += m[i] * m[i];
  }
  const u = 1 / Math.sqrt(n);
  const sq = Math.sqrt(mm);
  const an = polyDesc([-2.706056, 4.434685, -2.07119, -0.147981, 0.221157, 0], u) + m[n - 1] / sq;
  const an1 = polyDesc([-3.582633, 5.682633, -1.752461, -0.293762, 0.042981, 0], u) + m[n - 2] / sq;
  const ph = (mm - 2 * m[n - 1] ** 2 - 2 * m[n - 2] ** 2) / (1 - 2 * an * an - 2 * an1 * an1);
  const a = new Float64Array(n);
  for (let i = 2; i < n - 2; i++) a[i] = m[i] / Math.sqrt(ph);
  a[0] = -an;
  a[1] = -an1;
  a[n - 2] = an1;
  a[n - 1] = an;
  let num = 0;
  for (let i = 0; i < n; i++) num += a[i] * sorted[i];
  const mu = mean(sorted);
  let ss = 0;
  for (let i = 0; i < n; i++) ss += (sorted[i] - mu) ** 2;
  const W = Math.min(1, (num * num) / ss);
  const x = Math.log(n);
  const y = Math.log(1 - W);
  const mY = 0.0038915 * x ** 3 - 0.083751 * x * x - 0.31082 * x - 1.5861;
  const sY = Math.exp(0.0030302 * x * x - 0.082676 * x - 0.4803);
  return { W, p: 1 - Phi((y - mY) / sY) };
}

/** A² de Anderson-Darling para normalidad con media y varianza estimadas (A*² corregido) y su valor p (D'Agostino y Stephens). */
export function andersonDarlingNormal(sorted: ArrayLike<number>): { A2: number; A2s: number; p: number } {
  const n = sorted.length;
  const mu = mean(sorted);
  const sd = Math.sqrt(variance(sorted));
  const F = new Float64Array(n);
  for (let i = 0; i < n; i++) F[i] = Math.min(1 - 1e-15, Math.max(1e-15, Phi((sorted[i] - mu) / sd)));
  let s = 0;
  for (let i = 0; i < n; i++) s += (2 * (i + 1) - 1) * (Math.log(F[i]) + Math.log(1 - F[n - 1 - i]));
  const A2 = -n - s / n;
  const A2s = A2 * (1 + 0.75 / n + 2.25 / (n * n));
  let p: number;
  if (A2s >= 0.6) p = Math.exp(1.2937 - 5.709 * A2s + 0.0186 * A2s * A2s);
  else if (A2s >= 0.34) p = Math.exp(0.9177 - 4.279 * A2s - 1.38 * A2s * A2s);
  else if (A2s >= 0.2) p = 1 - Math.exp(-8.318 + 42.796 * A2s - 59.938 * A2s * A2s);
  else p = 1 - Math.exp(-13.436 + 101.14 * A2s - 223.73 * A2s * A2s);
  return { A2, A2s, p: Math.min(1, Math.max(0, p)) };
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Texto con signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');

/** Porcentaje con decimales fijos. */
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');

/** Valor p legible: «< 0.001» si es muy pequeño. */
export const pfmt = (p: number) => (!Number.isFinite(p) ? 'no definido' : p < 0.001 ? '< 0.001' : p.toFixed(p < 0.1 ? 3 : 2));

/* @@REACT@@ */
/* ------------------------------------------------------------------ */
/* Estilos, escalas, marcas y marco SVG                                */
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
  const nn = raw / pow;
  const step = (nn < 1.5 ? 1 : nn < 3.5 ? 2 : nn < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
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

/** Escalera de una función de distribución empírica: puntos (x_(k), k/n) con saltos verticales, de xlo a xhi. */
export function stairPath(sorted: ArrayLike<number>, xlo: number, xhi: number, sx: Scale, sy: Scale): string {
  const n = sorted.length;
  let d = `M${sx(xlo)},${sy(0)}`;
  for (let k = 0; k < n; k++) {
    const x = Math.min(xhi, Math.max(xlo, sorted[k]));
    d += `L${sx(x)},${sy(k / n)}L${sx(x)},${sy((k + 1) / n)}`;
  }
  d += `L${sx(xhi)},${sy(1)}`;
  return d;
}
