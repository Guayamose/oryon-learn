import { createElement, type CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades de m09-l09: interpolación baricéntrica, función de Lebesgue, polinomio nodal, splines cúbicos
  (natural y not-a-knot) y PCHIP. Son los mismos algoritmos que las celdas de la lección, traducidos línea a línea;
  PCHIP sigue la regla de pendientes de scipy.interpolate.PchipInterpolator (media armónica ponderada de
  Fritsch-Butland en el interior y fórmula de tres puntos con corrección en los extremos).
*/

/* ------------------------------------------------------------------ */
/* Nodos                                                               */
/* ------------------------------------------------------------------ */

export type NodeKind = 'equi' | 'cheb' | 'rand';

/** n + 1 nodos equiespaciados en [−1, 1]. */
export const equiNodes = (n: number) => Array.from({ length: n + 1 }, (_, j) => -1 + (2 * j) / n);

/** n + 1 puntos de Chebyshev (extremos de T_n): x_j = cos(jπ/n), ordenados de −1 a 1. */
export const chebNodes = (n: number) => Array.from({ length: n + 1 }, (_, j) => -Math.cos((j * Math.PI) / n));

/** m raíces de T_m: cos((2k + 1)π / (2m)), ordenadas de −1 a 1. */
export const chebRoots = (m: number) => Array.from({ length: m }, (_, k) => -Math.cos(((2 * k + 1) * Math.PI) / (2 * m)));

/** Coeficiente binomial en coma flotante (exacto para n ≤ 50). */
export function binom(n: number, k: number): number {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
}

/* ------------------------------------------------------------------ */
/* Interpolación baricéntrica                                          */
/* ------------------------------------------------------------------ */

/**
 * Pesos baricéntricos w_j = 1 / ∏_{k≠j} (x_j − x_k). Para las dos familias clásicas se usan las fórmulas cerradas
 * (salvo un factor común, que se cancela en la segunda forma): equiespaciados (−1)^j C(n, j); Chebyshev (−1)^j δ_j.
 * Para nodos arbitrarios, el producto con las diferencias multiplicadas por 4 / (b − a) para no desbordar.
 */
export function baryWeights(x: number[], kind?: NodeKind): number[] {
  const n = x.length - 1;
  if (kind === 'equi') return x.map((_, j) => (j % 2 ? -1 : 1) * binom(n, j));
  if (kind === 'cheb') return x.map((_, j) => (j % 2 ? -1 : 1) * (j === 0 || j === n ? 0.5 : 1));
  const span = Math.max(...x) - Math.min(...x) || 1;
  const s = 4 / span;
  return x.map((xj, j) => {
    let p = 1;
    for (let k = 0; k <= n; k++) if (k !== j) p *= s * (xj - x[k]);
    return 1 / p;
  });
}

/** Segunda forma (verdadera) de la fórmula baricéntrica; en un nodo devuelve el dato. */
export function baryEval(x: number[], w: number[], f: number[], t: number): number {
  let num = 0;
  let den = 0;
  for (let j = 0; j < x.length; j++) {
    const d = t - x[j];
    if (d === 0) return f[j];
    const c = w[j] / d;
    num += c * f[j];
    den += c;
  }
  return num / den;
}

/**
 * Función de Lebesgue λ(t) = Σ |ℓ_j(t)| = |ω(t)| Σ |w_j| / |t − x_j| (primera forma: sin restas, sin cancelación).
 * Los pesos deben ser los verdaderos 1/∏(x_j − x_k), no los reescalados: por eso se calculan aquí.
 */
export function lebesgueAt(x: number[], wTrue: number[], t: number): number {
  let om = 1;
  let a = 0;
  for (let j = 0; j < x.length; j++) {
    const d = t - x[j];
    if (d === 0) return 1;
    om *= Math.abs(d);
    a += Math.abs(wTrue[j]) / Math.abs(d);
  }
  return om * a;
}

/** Pesos verdaderos w_j = 1 / ∏_{k≠j} (x_j − x_k), sin reescalar (para n ≤ 60 en [−1, 1] no desbordan). */
export function trueWeights(x: number[]): number[] {
  return x.map((xj, j) => {
    let p = 1;
    for (let k = 0; k < x.length; k++) if (k !== j) p *= xj - x[k];
    return 1 / p;
  });
}

/** |ω(t)| = ∏ |t − x_j|. */
export function nodalAbs(x: number[], t: number): number {
  let p = 1;
  for (const xj of x) p *= Math.abs(t - xj);
  return p;
}

/* ------------------------------------------------------------------ */
/* Splines cúbicos y PCHIP                                             */
/* ------------------------------------------------------------------ */

/** Eliminación gaussiana con pivoteo parcial (sistemas pequeños densos). */
export function solveDense(Ain: number[][], bin: number[]): number[] {
  const n = bin.length;
  const A = Ain.map((r) => r.slice());
  const b = bin.slice();
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    [A[k], A[p]] = [A[p], A[k]];
    [b[k], b[p]] = [b[p], b[k]];
    for (let i = k + 1; i < n; i++) {
      const m = A[i][k] / A[k][k];
      if (m === 0) continue;
      for (let j = k; j < n; j++) A[i][j] -= m * A[k][j];
      b[i] -= m * b[k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
    x[i] = s / A[i][i];
  }
  return x;
}

export type SplineBC = 'natural' | 'not-a-knot';

/**
 * Momentos M_i = s''(x_i) del spline cúbico interpolante. Ecuaciones interiores:
 * h_{i−1} M_{i−1} + 2 (h_{i−1} + h_i) M_i + h_i M_{i+1} = 6 (δ_i − δ_{i−1}).
 * Natural: M_0 = M_n = 0. Not-a-knot: s''' continua en x_1 y x_{n−1}, es decir
 * h_1 (M_1 − M_0) = h_0 (M_2 − M_1) y su simétrica (requiere al menos 4 puntos).
 */
export function splineMoments(x: number[], y: number[], bc: SplineBC): number[] {
  const n = x.length - 1;
  const h = Array.from({ length: n }, (_, i) => x[i + 1] - x[i]);
  const del = h.map((hi, i) => (y[i + 1] - y[i]) / hi);
  const A = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(0));
  const b = new Array(n + 1).fill(0);
  for (let i = 1; i < n; i++) {
    A[i][i - 1] = h[i - 1];
    A[i][i] = 2 * (h[i - 1] + h[i]);
    A[i][i + 1] = h[i];
    b[i] = 6 * (del[i] - del[i - 1]);
  }
  if (bc === 'natural' || n < 3) {
    A[0][0] = 1;
    A[n][n] = 1;
  } else {
    A[0][0] = -h[1];
    A[0][1] = h[0] + h[1];
    A[0][2] = -h[0];
    A[n][n - 2] = -h[n - 1];
    A[n][n - 1] = h[n - 2] + h[n - 1];
    A[n][n] = -h[n - 2];
  }
  return solveDense(A, b);
}

/** Índice del intervalo [x_i, x_{i+1}] que contiene t (los extremos se prolongan). */
function interval(x: number[], t: number): number {
  const n = x.length - 1;
  if (t <= x[0]) return 0;
  if (t >= x[n]) return n - 1;
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (x[mid] <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function splineEval(x: number[], y: number[], M: number[], t: number): number {
  const i = interval(x, t);
  const h = x[i + 1] - x[i];
  const a = x[i + 1] - t;
  const c = t - x[i];
  return (M[i] * a ** 3 + M[i + 1] * c ** 3) / (6 * h) + (y[i] / h - (M[i] * h) / 6) * a + (y[i + 1] / h - (M[i + 1] * h) / 6) * c;
}

/** Pendientes de PCHIP como en scipy: media armónica ponderada en el interior, tres puntos en los extremos. */
export function pchipSlopes(x: number[], y: number[]): number[] {
  const n = x.length - 1;
  const h = Array.from({ length: n }, (_, i) => x[i + 1] - x[i]);
  const del = h.map((hi, i) => (y[i + 1] - y[i]) / hi);
  const d = new Array(n + 1).fill(0);
  if (n === 1) return [del[0], del[0]];
  for (let k = 1; k < n; k++) {
    const a = del[k - 1];
    const b = del[k];
    if (a === 0 || b === 0 || Math.sign(a) !== Math.sign(b)) d[k] = 0;
    else {
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      d[k] = (w1 + w2) / (w1 / a + w2 / b);
    }
  }
  const edge = (h0: number, h1: number, m0: number, m1: number) => {
    let e = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
    if (Math.sign(e) !== Math.sign(m0)) e = 0;
    else if (Math.sign(m0) !== Math.sign(m1) && Math.abs(e) > 3 * Math.abs(m0)) e = 3 * m0;
    return e;
  };
  d[0] = edge(h[0], h[1], del[0], del[1]);
  d[n] = edge(h[n - 1], h[n - 2], del[n - 1], del[n - 2]);
  return d;
}

/** Hermite cúbica a trozos con valores y y pendientes d. */
export function hermiteEval(x: number[], y: number[], d: number[], t: number): number {
  const i = interval(x, t);
  const h = x[i + 1] - x[i];
  const s = (t - x[i]) / h;
  const h00 = (1 + 2 * s) * (1 - s) ** 2;
  const h10 = s * (1 - s) ** 2;
  const h01 = s * s * (3 - 2 * s);
  const h11 = s * s * (s - 1);
  return h00 * y[i] + h10 * h * d[i] + h01 * y[i + 1] + h11 * h * d[i + 1];
}

/* ------------------------------------------------------------------ */
/* Dibujo y formato                                                    */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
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

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export const sup = (n: number) =>
  String(n)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');

/** Número en notación científica para KaTeX: 4.7 \times 10^{9}. */
export function texSci(x: number, digitsN = 2): string {
  const a = Math.abs(x);
  if (!Number.isFinite(x)) return '\\infty';
  if (a !== 0 && (a < 1e-3 || a >= 1e4)) {
    const [m, e] = x.toExponential(digitsN - 1).split('e');
    return `${m} \\times 10^{${Number(e)}}`;
  }
  return Number(x.toPrecision(Math.max(digitsN, 3))).toString();
}

/** Notación científica corta con signo menos tipográfico. */
export function sci(x: number, digitsN = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  const a = Math.abs(x);
  let s: string;
  if (a !== 0 && (a < 1e-3 || a >= 1e4)) {
    // notación e: la fuente monoespaciada de las lecturas no tiene todos los superíndices Unicode
    const [m, e] = x.toExponential(digitsN - 1).split('e');
    s = `${m}e${Number(e)}`;
  } else s = Number(x.toPrecision(Math.max(digitsN, 3))).toString();
  return s.replace(/-/g, '−');
}
