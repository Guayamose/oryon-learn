/*
  Utilidades compartidas por los interactivos de m07-l12 (divergencias f, Jensen-Shannon y
  representaciones variacionales): generadores f, divergencias entre gaussianas (fórmulas cerradas y
  cuadratura estable en el dominio logarítmico), ajuste de críticos por Adam y por Newton, geometría del
  símplex y pequeños componentes de dibujo.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

export const LN2 = Math.LN2;
export const px = r2;

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Número legible: decimales fijos en el rango habitual y notación científica (3.2·10⁻⁶) fuera de él. */
export function fmt(x: number, digits = 3): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const a = Math.abs(x);
  if (a === 0) return (0).toFixed(digits);
  if (a >= 1e-3 && a < 1e5) {
    const s = Number(x.toFixed(digits));
    const v = Object.is(s, -0) || Math.abs(s) < 0.5 * 10 ** -digits ? 0 : s;
    return v.toFixed(digits).replace('-', '−');
  }
  const e = Math.floor(Math.log10(a));
  const m = x / 10 ** e;
  const ms = m.toFixed(1).replace('-', '−');
  return `${ms}·10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`;
}

/* ------------------------------------------------------------------ */
/* Funciones numéricas                                                 */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
/** log de la densidad normal N(m, s²) */
export const nlogpdf = (x: number, m: number, s: number) => -0.5 * ((x - m) / s) ** 2 - Math.log(s * SQ2PI);
export const npdf = (x: number, m: number, s: number) => Math.exp(nlogpdf(x, m, s));

/** log(1 + e^z) sin desbordamiento */
export function softplus(z: number): number {
  if (z === -Infinity) return 0;
  if (z === Infinity) return Infinity;
  return z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z));
}

/** función de error (Abramowitz y Stegun 7.1.26, error < 1.5e-7) */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
export const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

/** Regla de Simpson compuesta sobre una malla uniforme (n par). */
export function simpson(f: (x: number) => number, a: number, b: number, n = 1200): number {
  const N = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / N;
  let s = f(a) + f(b);
  for (let i = 1; i < N; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return (s * h) / 3;
}

/* ------------------------------------------------------------------ */
/* Generadores de las divergencias f                                   */
/* ------------------------------------------------------------------ */

export type GenId = 'kl' | 'rkl' | 'tv' | 'h2' | 'chi2' | 'js';

export interface Gen {
  id: GenId;
  /** nombre corto para selectores y leyendas */
  name: string;
  /** símbolo de la divergencia en TeX (sin argumentos) */
  sym: string;
  /** f(t) en TeX */
  tex: string;
  f: (t: number) => number;
  /** f'(1) (subgradiente 0 para la variación total) */
  d1: number;
  /** f''(1) (NaN si f no es derivable dos veces en 1) */
  d2: number;
  color: string;
  /** cota superior (si está acotada) */
  bound: number;
}

const xlogx = (t: number) => (t > 0 ? t * Math.log(t) : 0);

export const GENS: Record<GenId, Gen> = {
  kl: { id: 'kl', name: 'KL', sym: '\\KL', tex: 't\\log t', f: xlogx, d1: 1, d2: 1, color: 'var(--viz-8)', bound: Infinity },
  rkl: { id: 'rkl', name: 'KL inversa', sym: '\\KL_{\\text{inv}}', tex: '-\\log t', f: (t) => (t > 0 ? -Math.log(t) : Infinity), d1: -1, d2: 1, color: 'var(--viz-6)', bound: Infinity },
  tv: { id: 'tv', name: 'Variación total', sym: '\\mathrm{TV}', tex: '\\tfrac12\\abs{t - 1}', f: (t) => 0.5 * Math.abs(t - 1), d1: 0, d2: NaN, color: 'var(--viz-3)', bound: 1 },
  h2: { id: 'h2', name: 'Hellinger²', sym: 'H^2', tex: '(\\sqrt{t} - 1)^2', f: (t) => (Math.sqrt(Math.max(t, 0)) - 1) ** 2, d1: 0, d2: 0.5, color: 'var(--viz-4)', bound: 2 },
  chi2: { id: 'chi2', name: 'χ² de Pearson', sym: '\\chi^2', tex: '(t - 1)^2', f: (t) => (t - 1) ** 2, d1: 0, d2: 2, color: 'var(--viz-5)', bound: Infinity },
  js: {
    id: 'js',
    name: 'Jensen-Shannon',
    sym: '\\mathrm{JS}',
    tex: '\\tfrac12\\big[t\\log t - (1 + t)\\log\\tfrac{1 + t}{2}\\big]',
    f: (t) => 0.5 * (xlogx(t) - (1 + t) * Math.log((1 + t) / 2)),
    d1: 0,
    d2: 0.25,
    color: 'var(--viz-7)',
    bound: LN2,
  },
};
export const GEN_IDS: GenId[] = ['kl', 'rkl', 'tv', 'h2', 'chi2', 'js'];

/**
 * Integrando q·f(p/q) en x a partir de los logaritmos de las densidades (estable en las colas).
 * Con `shift`, usa el generador f(t) − f'(1)(t − 1), que integra lo mismo y es no negativo.
 */
export function integrand(id: GenId, lp: number, lq: number, shift = false): number {
  const p = Math.exp(lp);
  const q = Math.exp(lq);
  let v: number;
  switch (id) {
    case 'kl':
      v = p * (lp - lq);
      break;
    case 'rkl':
      v = q * (lq - lp);
      break;
    case 'tv':
      v = 0.5 * Math.abs(p - q);
      break;
    case 'h2':
      v = (Math.sqrt(p) - Math.sqrt(q)) ** 2;
      break;
    case 'chi2':
      v = Math.exp(2 * lp - lq) - 2 * p + q;
      break;
    case 'js':
      v = 0.5 * (p * (LN2 - softplus(lq - lp)) + q * (LN2 - softplus(lp - lq)));
      break;
  }
  if (shift) v -= GENS[id].d1 * (p - q);
  return v;
}

/* ------------------------------------------------------------------ */
/* Divergencias entre P = N(0, 1) y Q = N(Δ, s²)                        */
/* ------------------------------------------------------------------ */

export type DivSet = Record<GenId, number>;

/** χ²(N(m1, s1²) ‖ N(m2, s2²)): finita solo si 2 s2² > s1². */
export function chi2Gauss(m1: number, s1: number, m2: number, s2: number): number {
  const den = 2 * s2 * s2 - s1 * s1;
  if (den <= 0) return Infinity;
  return ((s2 * s2) / (s1 * Math.sqrt(den))) * Math.exp(((m1 - m2) ** 2) / den) - 1;
}

/** Las seis divergencias D(P‖Q) y D(Q‖P) entre P = N(0, 1) y Q = N(Δ, s²). */
export function gaussDivs(delta: number, s: number): { pq: DivSet; qp: DivSet } {
  const kl = Math.log(s) + (1 + delta * delta) / (2 * s * s) - 0.5;
  const rkl = -Math.log(s) + (s * s + delta * delta) / 2 - 0.5;
  const bc = Math.sqrt((2 * s) / (1 + s * s)) * Math.exp((-delta * delta) / (4 * (1 + s * s)));
  const h2 = 2 * (1 - bc);
  const lo = Math.min(-9, delta - 9 * s);
  const hi = Math.max(9, delta + 9 * s);
  const lp = (x: number) => nlogpdf(x, 0, 1);
  const lq = (x: number) => nlogpdf(x, delta, s);
  const tv = simpson((x) => integrand('tv', lp(x), lq(x)), lo, hi, 1600);
  const js = Math.max(0, simpson((x) => integrand('js', lp(x), lq(x)), lo, hi, 1600));
  const pq: DivSet = { kl, rkl, tv: Math.min(1, tv), h2, chi2: chi2Gauss(0, 1, delta, s), js: Math.min(LN2, js) };
  const qp: DivSet = { kl: rkl, rkl: kl, tv: pq.tv, h2, chi2: chi2Gauss(delta, s, 0, 1), js: pq.js };
  return { pq, qp };
}

/* ------------------------------------------------------------------ */
/* Distribuciones discretas                                            */
/* ------------------------------------------------------------------ */

export function klD(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] <= 0) continue;
    if (q[i] <= 0) return Infinity;
    s += p[i] * Math.log(p[i] / q[i]);
  }
  return s;
}
export const tvD = (p: number[], q: number[]) => 0.5 * p.reduce((s, pi, i) => s + Math.abs(pi - q[i]), 0);

/* ------------------------------------------------------------------ */
/* Geometría del símplex de 3 resultados                               */
/* ------------------------------------------------------------------ */

const H3 = Math.sqrt(3) / 2;
export const SIMPLEX_V: Vec2[] = [
  [0, 0],
  [1, 0],
  [0.5, H3],
];
export const toXY = (p: number[]): Vec2 => [p[1] + 0.5 * p[2], H3 * p[2]];
export function fromXY([x, y]: Vec2): number[] {
  const p2 = y / H3;
  const p1 = x - 0.5 * p2;
  const raw = [1 - p1 - p2, p1, p2].map((v) => Math.max(0, v));
  const s = raw[0] + raw[1] + raw[2];
  return raw.map((v) => Math.round((v / s) * 1000) / 1000);
}

/* ------------------------------------------------------------------ */
/* Críticos para las cotas variacionales                               */
/* ------------------------------------------------------------------ */

export type CriticKind = 'lin' | 'quad' | 'rbf';
export const RBF_C = Array.from({ length: 10 }, (_, i) => -3.5 + i);
export const RBF_H = 0.85;

export function features(kind: CriticKind, x: number): number[] {
  if (kind === 'lin') return [1, x];
  if (kind === 'quad') return [1, x, x * x];
  return [1, ...RBF_C.map((c) => Math.exp(-((x - c) ** 2) / (2 * RBF_H * RBF_H)))];
}
export const dot = (a: number[], b: number[]) => a.reduce((s, ai, i) => s + ai * b[i], 0);

export type Bound = 'nwj' | 'dv';
export const RIDGE = 1e-3;

export interface Batch {
  Fp: number[][];
  Fq: number[][];
}
export const makeBatch = (kind: CriticKind, xp: number[], xq: number[]): Batch => ({ Fp: xp.map((x) => features(kind, x)), Fq: xq.map((x) => features(kind, x)) });

/** Valor empírico de la cota (sin el término de regularización). */
export function boundValue(bound: Bound, th: number[], b: Batch): number {
  const mp = b.Fp.reduce((s, f) => s + dot(th, f), 0) / b.Fp.length;
  const tq = b.Fq.map((f) => dot(th, f));
  if (bound === 'nwj') return mp - tq.reduce((s, t) => s + Math.exp(Math.min(t - 1, 60)), 0) / tq.length;
  const m = Math.max(...tq);
  return mp - (m + Math.log(tq.reduce((s, t) => s + Math.exp(t - m), 0) / tq.length));
}

/** Gradiente y hessiana del objetivo regularizado (cóncavo): cota − λ‖θ₁:‖². */
export function gradHess(bound: Bound, th: number[], b: Batch, wantHess: boolean): { val: number; g: number[]; H: number[][] | null } {
  const d = th.length;
  const g = new Array(d).fill(0);
  for (const f of b.Fp) for (let j = 0; j < d; j++) g[j] += f[j] / b.Fp.length;
  const tq = b.Fq.map((f) => dot(th, f));
  let w: number[];
  let val: number;
  const mp = b.Fp.reduce((s, f) => s + dot(th, f), 0) / b.Fp.length;
  if (bound === 'nwj') {
    w = tq.map((t) => Math.exp(Math.min(t - 1, 60)) / tq.length);
    val = mp - w.reduce((s, v) => s + v, 0);
  } else {
    const m = Math.max(...tq);
    const e = tq.map((t) => Math.exp(t - m));
    const z = e.reduce((s, v) => s + v, 0);
    w = e.map((v) => v / z);
    val = mp - (m + Math.log(z / tq.length));
  }
  const wf = new Array(d).fill(0);
  for (let i = 0; i < b.Fq.length; i++) for (let j = 0; j < d; j++) wf[j] += w[i] * b.Fq[i][j];
  for (let j = 0; j < d; j++) g[j] -= wf[j];
  for (let j = 1; j < d; j++) {
    g[j] -= 2 * RIDGE * th[j];
    val -= RIDGE * th[j] * th[j];
  }
  let H: number[][] | null = null;
  if (wantHess) {
    H = Array.from({ length: d }, () => new Array(d).fill(0));
    for (let i = 0; i < b.Fq.length; i++) {
      const f = b.Fq[i];
      for (let j = 0; j < d; j++) for (let k = j; k < d; k++) H[j][k] -= w[i] * f[j] * f[k];
    }
    for (let j = 0; j < d; j++) for (let k = 0; k < j; k++) H[j][k] = H[k][j];
    if (bound === 'dv') for (let j = 0; j < d; j++) for (let k = 0; k < d; k++) H[j][k] += wf[j] * wf[k];
    for (let j = 0; j < d; j++) H[j][j] -= j === 0 ? (bound === 'dv' ? 1e-6 : 0) : 2 * RIDGE;
  }
  return { val, g, H };
}

/** Resuelve A x = b (A pequeña) por eliminación con pivoteo parcial. */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const k = M[r][c] / d;
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j];
    x[r] = s / (M[r][r] || 1e-12);
  }
  return x;
}

/** Maximiza la cota empírica regularizada por Newton con búsqueda lineal (el problema es cóncavo). */
export function newtonFit(bound: Bound, b: Batch, d: number): number[] {
  let th = new Array(d).fill(0);
  const obj = (t: number[]) => {
    let v = boundValue(bound, t, b);
    for (let j = 1; j < d; j++) v -= RIDGE * t[j] * t[j];
    return v;
  };
  let cur = obj(th);
  for (let it = 0; it < 60; it++) {
    const { g, H } = gradHess(bound, th, b, true);
    const step = solve(H!.map((r) => r.map((v) => -v)), g);
    let t = 1;
    let next = th.map((v, j) => v + step[j]);
    let nv = obj(next);
    while (!(nv >= cur - 1e-12) && t > 1e-6) {
      t /= 2;
      next = th.map((v, j) => v + t * step[j]);
      nv = obj(next);
    }
    if (!(nv >= cur - 1e-12)) break;
    const gain = nv - cur;
    th = next;
    cur = nv;
    if (gain < 1e-10 && t === 1) break;
  }
  return th;
}

/**
 * Valor exacto (con las esperanzas verdaderas) de la cota para un crítico dado, con P = N(μ, σ²) y Q = N(0, 1).
 * Lineal y cuadrático: fórmulas cerradas (E_Q e^T es infinita si el coeficiente de x² es ≥ 1/2). RBF: cuadratura.
 */
export function exactBound(bound: Bound, kind: CriticKind, th: number[], mu: number, sigma: number): number {
  let ep: number;
  let logEq: number;
  if (kind === 'rbf') {
    const T = (x: number) => dot(th, features('rbf', x));
    ep = simpson((x) => npdf(x, mu, sigma) * T(x), mu - 9 * sigma, mu + 9 * sigma, 900);
    logEq = Math.log(simpson((x) => npdf(x, 0, 1) * Math.exp(T(x)), -10, 10, 900));
  } else {
    const [a, bb, c0] = th;
    const c = kind === 'quad' ? c0 : 0;
    ep = a + bb * mu + c * (mu * mu + sigma * sigma);
    if (c >= 0.5) return -Infinity;
    logEq = a + (bb * bb) / (2 * (1 - 2 * c)) - 0.5 * Math.log(1 - 2 * c);
  }
  return bound === 'nwj' ? ep - Math.exp(logEq - 1) : ep - logEq;
}

export const klGauss = (mu: number, sigma: number) => -Math.log(sigma) + (sigma * sigma + mu * mu) / 2 - 0.5;

/* ------------------------------------------------------------------ */
/* React                                                               */
/* ------------------------------------------------------------------ */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
      style: { fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums', ...style },
    },
    children,
  );
}

/** Título pequeño encima de un panel. */
export const panelTitle: CSSProperties = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.15rem 0 0.15rem 0.25rem' };
