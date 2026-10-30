/*
  Utilidades compartidas por los interactivos de m05-l08 (teoría asintótica: normalidad del EMV, método delta,
  M-estimadores, varianza sándwich y Huber).
  Contiene: un marco SVG con ejes (el kit solo dibuja ejes dentro del plano), caminos SVG, la normal estándar y su
  inversa, log Γ, digamma y trigamma, muestreadores (gamma, Poisson por inversión y por PTRS), el EMV de la forma de
  una gamma y las fórmulas de la eficiencia y el sesgo asintótico del estimador de Huber.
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

/** Porcentaje con decimales fijos (espacio sin salto antes de %, para que el signo no quede solo en otra línea). */
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');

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

/** Área entre dos curvas y = lo(x) e y = hi(x). */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${cy(sy(hi[0]))}`;
  for (let i = 1; i < n; i++) d += `L${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return d + 'Z';
}

/** Histograma en escalera cerrado sobre la base y = 0 (densidad por bin). */
export function histPath(dens: ArrayLike<number>, lo: number, bw: number, sx: Scale, sy: Scale): string {
  if (!dens.length) return '';
  let d = `M${sx(lo)},${sy(0)}`;
  for (let i = 0; i < dens.length; i++) {
    const y = cy(sy(dens[i]));
    d += `L${sx(lo + i * bw)},${y}L${sx(lo + (i + 1) * bw)},${y}`;
  }
  return d + `L${sx(lo + dens.length * bw)},${sy(0)}Z`;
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
/** Función de distribución de la normal estándar. */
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

/** Digamma ψ(x), x > 0: recurrencia hasta x ≥ 6 y serie asintótica. */
export function digamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r -= 1 / x;
    x += 1;
  }
  const f = 1 / (x * x);
  return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f * (1 / 240 - f / 132))));
}

/** Trigamma ψ′(x), x > 0. */
export function trigamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r += 1 / (x * x);
    x += 1;
  }
  const f = 1 / (x * x);
  return r + 1 / x + f / 2 + (f / x) * (1 / 6 - f * (1 / 30 - f * (1 / 42 - f / 30)));
}

/* ------------------------------------------------------------------ */
/* Muestreadores                                                       */
/* ------------------------------------------------------------------ */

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

/** Poisson(lam): inversión si lam < 30; PTRS de Hörmann (1993), como NumPy, si no. */
export function poissonSample(lam: number, g: Gen): number {
  if (lam <= 0) return 0;
  if (lam < 30) {
    let p = Math.exp(-lam);
    let F = p;
    let k = 0;
    const u = g.uniform();
    while (u > F && k < 1000) {
      k++;
      p *= lam / k;
      F += p;
    }
    return k;
  }
  const slam = Math.sqrt(lam);
  const loglam = Math.log(lam);
  const b = 0.931 + 2.53 * slam;
  const a = -0.059 + 0.02483 * b;
  const invalpha = 1.1239 + 1.1328 / (b - 3.4);
  const vr = 0.9277 - 3.6224 / (b - 2);
  for (;;) {
    const U = g.uniform() - 0.5;
    const V = g.uniform();
    const us = 0.5 - Math.abs(U);
    const k = Math.floor(((2 * a) / us + b) * U + lam + 0.43);
    if (us >= 0.07 && V <= vr) return k;
    if (k < 0 || (us < 0.013 && V > us)) continue;
    if (Math.log(V) + Math.log(invalpha) - Math.log(a / (us * us) + b) <= -lam + k * loglam - lgam(k + 1)) return k;
  }
}

/* ------------------------------------------------------------------ */
/* EMV de la forma de una gamma                                        */
/* ------------------------------------------------------------------ */

/**
 * EMV de la forma α de una gamma con escala desconocida: resuelve log α − ψ(α) = c, con
 * c = log(media) − media(log x) > 0. Arranque de Minka y Newton.
 */
export function gammaShapeMLE(c: number): number {
  if (!(c > 0)) return Infinity;
  let a = (3 - c + Math.sqrt((c - 3) ** 2 + 24 * c)) / (12 * c);
  for (let it = 0; it < 30; it++) {
    const f = Math.log(a) - digamma(a) - c;
    const fp = 1 / a - trigamma(a);
    let next = a - f / fp;
    if (!(next > 0)) next = a / 2;
    if (Math.abs(next - a) < 1e-12 * a) return next;
    a = next;
  }
  return a;
}

/** Varianza asintótica de √n(α̂ − α) en la gamma con escala desconocida: α/(αψ′(α) − 1). */
export const gammaShapeAvar = (a: number) => a / (a * trigamma(a) - 1);

/* ------------------------------------------------------------------ */
/* Huber                                                               */
/* ------------------------------------------------------------------ */

export const huberPsi = (u: number, k: number) => (u > k ? k : u < -k ? -k : u);

/** E[ψ_k(Z − b)] con Z ~ N(0, 1), en forma cerrada. */
export function huberMeanPsi(b: number, k: number): number {
  return -k * Phi(-k + b) + k * (1 - Phi(k + b)) - (phi(k + b) - phi(-k + b)) - b * (Phi(k + b) - Phi(-k + b));
}

/** Eficiencia asintótica del estimador de Huber (escala conocida) frente a la media bajo N(0, 1). */
export function huberEff(k: number): number {
  if (k <= 0) return 2 / Math.PI;
  const a = 2 * Phi(k) - 1;
  const b = a - 2 * k * phi(k) + 2 * k * k * (1 - Phi(k));
  return (a * a) / b;
}

/** Sensibilidad a errores groseros γ* = sup |IF| = k/(2Φ(k) − 1) (con k → 0 tiende a la de la mediana, √(π/2)). */
export const huberGES = (k: number) => (k <= 1e-6 ? Math.sqrt(Math.PI / 2) : k / (2 * Phi(k) - 1));

/** Bisección genérica para f creciente o decreciente con cambio de signo en [lo, hi]. */
export function bisect(f: (x: number) => number, lo: number, hi: number, it = 80): number {
  let flo = f(lo);
  for (let i = 0; i < it; i++) {
    const mid = 0.5 * (lo + hi);
    const fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(flo)) {
      lo = mid;
      flo = fm;
    } else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Sesgo asintótico del estimador de Huber (escala 1 conocida) bajo (1 − ε) N(0, 1) + ε δ_{x0}:
 * la raíz b de (1 − ε) E ψ(Z − b) + ε ψ(x0 − b) = 0.
 */
export function huberBias(k: number, eps: number, x0: number): number {
  if (eps <= 0) return 0;
  if (k <= 1e-6) return medianBias(eps, x0);
  return bisect((b) => (1 - eps) * huberMeanPsi(b, k) + eps * huberPsi(x0 - b, k), -1, x0 + 1);
}

/** Sesgo asintótico de la mediana bajo la misma contaminación (x0 > 0). */
export function medianBias(eps: number, x0: number): number {
  if (eps <= 0) return 0;
  // (1 − ε) Φ(m) + ε 1[x0 ≤ m] = 1/2
  const m = PhiInv(0.5 / (1 - eps));
  return Math.min(m, x0);
}

/** ε para el que k es la constante minimax de Huber: 2φ(k)/k − 2Φ(−k) = ε/(1 − ε). */
export function huberMinimaxEps(k: number): number {
  const r = (2 * phi(k)) / k - 2 * Phi(-k);
  return r / (1 + r);
}

/** Estimador de Huber de posición con escala s fija, por reponderación iterativa. */
export function huberLocation(x: ArrayLike<number>, k: number, s: number, start: number): number {
  let mu = start;
  for (let it = 0; it < 200; it++) {
    let num = 0;
    let den = 0;
    for (let i = 0; i < x.length; i++) {
      const r = (x[i] - mu) / s;
      const w = Math.abs(r) <= k ? 1 : k / Math.abs(r);
      num += w * x[i];
      den += w;
    }
    const next = num / den;
    if (Math.abs(next - mu) < 1e-10 * (1 + Math.abs(mu))) return next;
    mu = next;
  }
  return mu;
}

export const medianOf = (a: ArrayLike<number>) => {
  const s = Float64Array.from(a).sort();
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]);
};
