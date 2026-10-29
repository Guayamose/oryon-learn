/*
  Utilidades compartidas por los interactivos de m04-l11 (condicionales, mezclas y cópulas).
  Funciones especiales (Φ, Φ⁻¹, lgamma, beta incompleta, t de Student), muestreadores de cópulas con números
  aleatorios comunes (CRN), medidas de dependencia muestrales y teóricas, probabilidades conjuntas de cola exactas
  y un puñado de primitivas de dibujo que el kit no trae (nube de puntos, texto SVG en coordenadas matemáticas,
  mezcla de colores para mapas de calor).
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2, num, rng, clamp, range } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;
const TWO_PI = 2 * Math.PI;

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (Numerical Recipes). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? r : 2 - r;
}

/** Función de distribución y densidad de la normal estándar. */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(TWO_PI);

/** Cuantil de la normal estándar (algoritmo de Acklam, error relativo ~1e-9). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - plow) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

/** log Γ(x) (Lanczos). */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const y = x - 1;
  let a = LG[0];
  const t = y + 7.5;
  for (let i = 1; i < 9; i++) a += LG[i] / (y + i);
  return 0.5 * Math.log(TWO_PI) + (y + 0.5) * Math.log(t) - t + Math.log(a);
}

function betacf(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return h;
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Densidad y función de distribución de la t de Student con ν grados de libertad. */
export const tPdf = (x: number, nu: number) => Math.exp(lgamma((nu + 1) / 2) - lgamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log(1 + (x * x) / nu));
export function tCdf(t: number, nu: number): number {
  if (t === 0) return 0.5;
  const p = 0.5 * betaInc(nu / (nu + t * t), nu / 2, 0.5);
  return t > 0 ? 1 - p : p;
}
/** Cuantil de la t de Student por bisección (se usa solo para umbrales sueltos). */
export function tPpf(p: number, nu: number): number {
  if (p === 0.5) return 0;
  if (p > 0.5) return -tPpf(1 - p, nu);
  let lo = -1;
  while (tCdf(lo, nu) > p && lo > -1e12) lo *= 2;
  let hi = 0;
  for (let i = 0; i < 70; i++) {
    const mid = 0.5 * (lo + hi);
    if (tCdf(mid, nu) > p) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

/** t con 3 grados de libertad: cdf y cuantil en forma cerrada (Newton), baratos para miles de puntos. */
const t3cdf = (t: number) => 0.5 + (1 / Math.PI) * (t / Math.sqrt(3) / (1 + (t * t) / 3) + Math.atan(t / Math.sqrt(3)));
const t3pdf = (t: number) => 2 / (Math.PI * Math.sqrt(3)) / Math.pow(1 + (t * t) / 3, 2);
export function t3ppf(p: number): number {
  if (p === 0.5) return 0;
  if (p > 0.5) return -t3ppf(1 - p);
  let t = Math.tan(Math.PI * (p - 0.5)); // cuantil de la Cauchy: arranque en la cola pesada
  for (let i = 0; i < 40; i++) {
    const f = t3cdf(t) - p;
    const step = f / Math.max(t3pdf(t), 1e-300);
    let nt = t - step;
    if (nt > 0) nt = t / 2;
    t = nt;
    if (Math.abs(step) < 1e-12 * Math.max(1, Math.abs(t))) break;
  }
  return t;
}

/** Muestra de una Gamma(forma, tasa 1) (Marsaglia y Tsang). */
export function gammaSample(shape: number, g: { uniform: () => number; normal: () => number }): number {
  if (shape < 1) {
    const u = Math.max(g.uniform(), 1e-300);
    return gammaSample(shape + 1, g) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = g.normal();
    let v = 1 + c * x;
    if (v <= 0) continue;
    v = v * v * v;
    const u = g.uniform();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(Math.max(u, 1e-300)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/* ------------------------------------------------------------------ */
/* Marginales                                                          */
/* ------------------------------------------------------------------ */

export type MargKey = 'normal' | 'lognormal' | 'exp' | 't3' | 'unif';
export interface Marginal {
  key: MargKey;
  label: string;
  ppf: (u: number) => number;
}
const cl = (u: number) => Math.min(1 - 1e-12, Math.max(1e-12, u));
export const MARGINALS: Marginal[] = [
  { key: 'normal', label: 'Normal', ppf: (u) => PhiInv(cl(u)) },
  { key: 'lognormal', label: 'Lognormal (σ = 1)', ppf: (u) => Math.exp(PhiInv(cl(u))) },
  { key: 'exp', label: 'Exponencial', ppf: (u) => -Math.log(1 - cl(u)) },
  { key: 't3', label: 't de Student (3 gl)', ppf: (u) => t3ppf(cl(u)) },
  { key: 'unif', label: 'Uniforme', ppf: (u) => u },
];
export const marginalOf = (k: MargKey) => MARGINALS.find((m) => m.key === k)!;

/* ------------------------------------------------------------------ */
/* Cópulas: muestreo con números aleatorios comunes                    */
/* ------------------------------------------------------------------ */

export type CopKey = 'indep' | 'gauss' | 't' | 'clayton' | 'gumbel';
export const COPULAS: { key: CopKey; label: string; short: string }[] = [
  { key: 'gauss', label: 'Gaussiana', short: 'Gaussiana' },
  { key: 't', label: 't de Student', short: 't' },
  { key: 'clayton', label: 'Clayton', short: 'Clayton' },
  { key: 'gumbel', label: 'Gumbel', short: 'Gumbel' },
  { key: 'indep', label: 'Independencia', short: 'Indep.' },
];

export interface CopBase {
  seed: number;
  n: number;
  z1: Float64Array;
  z2: Float64Array;
  u1: Float64Array;
  u2: Float64Array;
  th: Float64Array;
  e0: Float64Array;
  e1: Float64Array;
  e2: Float64Array;
  chi: Map<number, Float64Array>;
}

/** Fuente de aleatoriedad común: la misma base sirve para todos los parámetros, así los cambios de parámetro deforman la nube de forma continua. */
export function makeCopBase(seed: number, n: number): CopBase {
  const g = rng(seed);
  const arr = (f: () => number) => {
    const a = new Float64Array(n);
    for (let i = 0; i < n; i++) a[i] = f();
    return a;
  };
  const eps = () => -Math.log(Math.max(g.uniform(), 1e-300));
  return {
    seed,
    n,
    z1: arr(() => g.normal()),
    z2: arr(() => g.normal()),
    u1: arr(() => Math.min(1 - 1e-9, Math.max(1e-9, g.uniform()))),
    u2: arr(() => Math.min(1 - 1e-9, Math.max(1e-9, g.uniform()))),
    th: arr(() => Math.PI * Math.min(1 - 1e-9, Math.max(1e-9, g.uniform()))),
    e0: arr(eps),
    e1: arr(eps),
    e2: arr(eps),
    chi: new Map(),
  };
}

function chiFor(base: CopBase, nu: number): Float64Array {
  const key = Math.round(nu * 100);
  let c = base.chi.get(key);
  if (!c) {
    const g = rng(base.seed + 9001 + key);
    c = new Float64Array(base.n);
    for (let i = 0; i < base.n; i++) c[i] = 2 * gammaSample(nu / 2, g);
    if (base.chi.size > 6) base.chi.clear();
    base.chi.set(key, c);
  }
  return c;
}

/** Parámetro nativo de la cópula a partir de la τ de Kendall. */
export function paramFromTau(kind: CopKey, tau: number): number {
  const t = Math.min(0.97, Math.max(0, tau));
  switch (kind) {
    case 'gauss':
    case 't':
      return Math.sin((Math.PI * t) / 2);
    case 'clayton':
      return Math.max(1e-3, (2 * t) / (1 - t));
    case 'gumbel':
      return 1 / (1 - t);
    default:
      return 0;
  }
}

export function sampleCopula(kind: CopKey, tau: number, nu: number, base: CopBase): { u: Float64Array; v: Float64Array } {
  const n = base.n;
  const u = new Float64Array(n);
  const v = new Float64Array(n);
  const par = paramFromTau(kind, tau);
  if (kind === 'indep' || tau <= 1e-9) {
    u.set(base.u1);
    v.set(base.u2);
  } else if (kind === 'gauss') {
    const s = Math.sqrt(1 - par * par);
    for (let i = 0; i < n; i++) {
      u[i] = Phi(base.z1[i]);
      v[i] = Phi(par * base.z1[i] + s * base.z2[i]);
    }
  } else if (kind === 't') {
    const s = Math.sqrt(1 - par * par);
    const chi = chiFor(base, nu);
    for (let i = 0; i < n; i++) {
      const k = Math.sqrt(nu / chi[i]);
      u[i] = tCdf(base.z1[i] * k, nu);
      v[i] = tCdf((par * base.z1[i] + s * base.z2[i]) * k, nu);
    }
  } else if (kind === 'clayton') {
    // inversión de la condicional C_{2|1}(v | u) = w
    const th = par;
    for (let i = 0; i < n; i++) {
      const a = base.u1[i];
      const w = base.u2[i];
      u[i] = a;
      v[i] = Math.pow(1 + Math.pow(a, -th) * (Math.pow(w, -th / (1 + th)) - 1), -1 / th);
    }
  } else {
    // Gumbel como mezcla: frailty estable positiva V (Kanter) y U_j = exp(−(E_j/V)^{1/θ})
    const alpha = 1 / par;
    for (let i = 0; i < n; i++) {
      const t = base.th[i];
      let V = (Math.sin(alpha * t) / Math.pow(Math.sin(t), 1 / alpha)) * Math.pow(Math.sin((1 - alpha) * t) / base.e0[i], (1 - alpha) / alpha);
      if (!(V > 1e-300)) V = 1e-300;
      if (V > 1e300) V = 1e300;
      u[i] = Math.exp(-Math.pow(base.e1[i] / V, alpha));
      v[i] = Math.exp(-Math.pow(base.e2[i] / V, alpha));
    }
  }
  return { u, v };
}

/** Aplica las marginales: (U, V) → (F⁻¹(U), G⁻¹(V)). */
export function applyMarginals(u: Float64Array, v: Float64Array, mx: Marginal, my: Marginal): { x: Float64Array; y: Float64Array } {
  const x = new Float64Array(u.length);
  const y = new Float64Array(u.length);
  for (let i = 0; i < u.length; i++) {
    x[i] = mx.ppf(u[i]);
    y[i] = my.ppf(v[i]);
  }
  return { x, y };
}

/* ------------------------------------------------------------------ */
/* Medidas de dependencia                                              */
/* ------------------------------------------------------------------ */

export function pearson(xs: ArrayLike<number>, ys: ArrayLike<number>): number {
  const n = xs.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    sxx += a * a;
    syy += b * b;
    sxy += a * b;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

export function ranks(a: ArrayLike<number>): Float64Array {
  const n = a.length;
  const idx = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Float64Array(n);
  for (let k = 0; k < n; k++) r[idx[k]] = k + 1;
  return r;
}

export const spearman = (xs: ArrayLike<number>, ys: ArrayLike<number>) => pearson(ranks(xs), ranks(ys));

/** τ de Kendall muestral, O(n²). */
export function kendall(xs: ArrayLike<number>, ys: ArrayLike<number>): number {
  const n = xs.length;
  let s = 0;
  for (let i = 0; i < n - 1; i++) {
    const xi = xs[i];
    const yi = ys[i];
    for (let j = i + 1; j < n; j++) s += Math.sign((xs[j] - xi) * (ys[j] - yi));
  }
  return (2 * s) / (n * (n - 1));
}

/** Cuantil muestral (para elegir ventanas de dibujo robustas). */
export function quantile(a: ArrayLike<number>, p: number): number {
  const s = Float64Array.from(a as ArrayLike<number> as number[]).sort();
  const k = Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))));
  return s[k];
}

/** τ de Kendall teórica de cada familia en función de su parámetro nativo. */
export function tauOf(kind: CopKey, par: number): number {
  switch (kind) {
    case 'gauss':
    case 't':
      return (2 / Math.PI) * Math.asin(par);
    case 'clayton':
      return par / (par + 2);
    case 'gumbel':
      return 1 - 1 / par;
    default:
      return 0;
  }
}

/** Coeficientes de dependencia en las colas (inferior, superior) de cada familia. */
export function tailCoef(kind: CopKey, par: number, nu: number): { lower: number; upper: number } {
  switch (kind) {
    case 't': {
      const l = 2 * tCdf(-Math.sqrt(((nu + 1) * (1 - par)) / (1 + par)), nu + 1);
      return { lower: l, upper: l };
    }
    case 'clayton':
      return { lower: Math.pow(2, -1 / par), upper: 0 };
    case 'gumbel':
      return { lower: 0, upper: 2 - Math.pow(2, 1 / par) };
    default:
      return { lower: 0, upper: 0 };
  }
}

/* ------------------------------------------------------------------ */
/* Probabilidades conjuntas de cola exactas C(q, q)                    */
/* ------------------------------------------------------------------ */

/** C(q, q) de la cópula gaussiana con correlación ρ: ∫_{−∞}^{z} φ(x) Φ((z − ρx)/√(1−ρ²)) dx, con z = Φ⁻¹(q). */
export function jointTailGauss(q: number, rho: number): number {
  const z = PhiInv(q);
  const s = Math.sqrt(1 - rho * rho);
  const a = z - 9;
  const N = 400;
  const h = (z - a) / N;
  let sum = 0;
  for (let i = 0; i <= N; i++) {
    const x = a + i * h;
    const f = phi(x) * Phi((z - rho * x) / s);
    sum += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * f;
  }
  return (sum * h) / 3;
}

/** C(q, q) de la cópula t: integra la densidad t_ν de Y₁ por la condicional t_{ν+1} de Y₂ dado Y₁ (cambio y = z/s para la cola pesada). */
export function jointTailT(q: number, rho: number, nu: number): number {
  const z = tPpf(q, nu);
  const sc = Math.sqrt(1 - rho * rho);
  const N = 300;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) / N;
    const y = z / s;
    const scale = Math.sqrt(((nu + y * y) * (1 - rho * rho)) / (nu + 1));
    const cond = tCdf((z - rho * y) / scale, nu + 1);
    sum += tPdf(y, nu) * cond * (-z / (s * s));
  }
  void sc;
  return sum / N;
}

/* ------------------------------------------------------------------ */
/* Color                                                               */
/* ------------------------------------------------------------------ */

export function parseColor(c: string): [number, number, number] {
  const m = c.trim();
  if (m.startsWith('#')) {
    const h = m.length === 4 ? m.slice(1).replace(/./g, (d) => d + d) : m.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const r = m.match(/[\d.]+/g);
  return r && r.length >= 3 ? [Number(r[0]), Number(r[1]), Number(r[2])] : [128, 128, 128];
}
export function mixColors(a: string, b: string, t: number): string {
  const A = parseColor(a);
  const B = parseColor(b);
  const k = Math.min(1, Math.max(0, t));
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)})`;
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

/** Nube de puntos dentro de un <Plot>; cada punto puede llevar su color. */
export function PointCloud({ points, r = 3, color = 'var(--viz-1)', colors, opacity = 0.6, stroke = 'var(--viz-surface)' }: { points: Vec2[]; r?: number; color?: string; colors?: string[]; opacity?: number; stroke?: string }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    null,
    ...points.map((p, i) =>
      createElement('circle', { key: i, cx: px(sx(p[0])), cy: px(sy(p[1])), r, fill: colors ? colors[i] : color, fillOpacity: opacity, stroke, strokeWidth: 0.5, style: { pointerEvents: 'none' } }),
    ),
  );
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** Rectángulo en coordenadas matemáticas dentro de un <Plot>. */
export function PlotRect({ x0, x1, y0, y1, fill = 'none', fillOpacity = 0.15, stroke = 'var(--ink-2)', width = 1.5, dashed = false }: { x0: number; x1: number; y0: number; y1: number; fill?: string; fillOpacity?: number; stroke?: string; width?: number; dashed?: boolean }) {
  const { sx, sy } = usePlot();
  const xa = px(Math.min(sx(x0), sx(x1)));
  const ya = px(Math.min(sy(y0), sy(y1)));
  return createElement('rect', {
    x: xa,
    y: ya,
    width: px(Math.abs(sx(x1) - sx(x0))),
    height: px(Math.abs(sy(y1) - sy(y0))),
    fill,
    fillOpacity,
    stroke,
    strokeWidth: width,
    strokeDasharray: dashed ? '5 4' : undefined,
    style: { pointerEvents: 'none' },
  });
}

/** Rótulo de panel encima de un <Plot>. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.1rem 0.25rem',
};

export const cols = (narrow: boolean, template = 'repeat(2, minmax(0, 1fr))'): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : template,
  gap: '0.5rem 1rem',
});

/** Marcas numéricas pegadas al borde inferior e izquierdo de un <Plot> (para figuras cuyo contenido tapa los ejes por el origen). */
export function EdgeTicks({ xTicks = [], yTicks = [], fmt = (v: number) => String(v) }: { xTicks?: number[]; yTicks?: number[]; fmt?: (v: number) => string }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  const style: CSSProperties = {
    fill: 'var(--ink-3)',
    fontFamily: 'var(--font-sans)',
    fontSize: 11,
    fontVariantNumeric: 'tabular-nums',
    paintOrder: 'stroke',
    stroke: 'var(--viz-surface)',
    strokeWidth: 3,
    strokeLinejoin: 'round',
    pointerEvents: 'none',
  };
  return createElement(
    'g',
    null,
    ...xTicks.map((t) => createElement('text', { key: `x${t}`, x: px(sx(t)), y: px(sy(yDomain[0]) - 5), textAnchor: 'middle', style }, fmt(t))),
    ...yTicks.map((t) => createElement('text', { key: `y${t}`, x: px(sx(xDomain[0]) + 4), y: px(sy(t) - 4), textAnchor: 'start', style }, fmt(t))),
  );
}

/** Marcas «redondas» (1, 2, 5 por una potencia de 10) dentro de un dominio, unas cinco. */
export function niceTicks(dom: [number, number], count = 5): number[] {
  const span = dom[1] - dom[0];
  if (!(span > 0)) return [];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10;
  const out: number[] = [];
  for (let t = Math.ceil((dom[0] + 0.06 * span) / step) * step; t <= dom[1] - 0.06 * span; t += step) out.push(Math.round(t / step) * step);
  return out;
}
