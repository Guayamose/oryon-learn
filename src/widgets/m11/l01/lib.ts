import { createElement, type CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades de m11-l01 (el problema supervisado: pérdidas y qué estima cada una).
  Todo sale de modelos explícitos que la lección describe y se calcula en forma cerrada:
  - distribuciones condicionales lognormal y mezcla de normales, con sus esperanzas parciales;
  - pérdida esperada de cada pérdida de regresión y su minimizador (bisección sobre la derivada, que es monótona);
  - pérdidas de margen y sus minimizadores poblacionales;
  - dos clases gaussianas en 1D, la regla de Bayes con costes y su riesgo exacto.
*/

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (aproximación de Chebyshev de Numerical Recipes). */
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
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const logit = (p: number) => Math.log(p / (1 - p));

/* ------------------------------------------------------------------ */
/* Distribuciones de Y con esperanzas parciales en forma cerrada       */
/* ------------------------------------------------------------------ */

export interface Dist {
  mean: number;
  variance: number;
  pdf: (y: number) => number;
  cdf: (y: number) => number;
  /** C(k) = E[(Y − k)₊] */
  C: (k: number) => number;
  /** S(k) = E[(Y − k)₊²] */
  S: (k: number) => number;
}

/** Y ~ LogNormal(0, σ²): log Y ~ N(0, σ²). */
export function lognormal(s: number): Dist {
  const mean = Math.exp((s * s) / 2);
  const m2 = Math.exp(2 * s * s);
  // E[Y^n 1{Y > k}] = e^{n² σ² / 2} Φ((n σ² − ln k) / σ) para k > 0
  const tail = (n: number, k: number) => (k <= 0 ? Math.exp((n * n * s * s) / 2) : Math.exp((n * n * s * s) / 2) * Phi((n * s * s - Math.log(k)) / s));
  return {
    mean,
    variance: m2 - mean * mean,
    pdf: (y) => (y <= 0 ? 0 : Math.exp(-0.5 * (Math.log(y) / s) ** 2) / (y * s * Math.sqrt(2 * Math.PI))),
    cdf: (y) => (y <= 0 ? 0 : Phi(Math.log(y) / s)),
    C: (k) => tail(1, k) - k * tail(0, k),
    S: (k) => tail(2, k) - 2 * k * tail(1, k) + k * k * tail(0, k),
  };
}

export interface Comp {
  w: number;
  mu: number;
  sd: number;
}

/** Mezcla de normales Σ w_j N(μ_j, σ_j²). */
export function mixture(comps: Comp[]): Dist {
  const mean = comps.reduce((a, c) => a + c.w * c.mu, 0);
  const m2 = comps.reduce((a, c) => a + c.w * (c.sd * c.sd + c.mu * c.mu), 0);
  return {
    mean,
    variance: m2 - mean * mean,
    pdf: (y) => comps.reduce((a, c) => a + (c.w * phi((y - c.mu) / c.sd)) / c.sd, 0),
    cdf: (y) => comps.reduce((a, c) => a + c.w * Phi((y - c.mu) / c.sd), 0),
    // con u = μ − k: E[(u + σZ)₊] = u Φ(u/σ) + σ φ(u/σ)
    C: (k) => comps.reduce((a, c) => a + c.w * ((c.mu - k) * Phi((c.mu - k) / c.sd) + c.sd * phi((c.mu - k) / c.sd)), 0),
    // E[(u + σZ)₊²] = (u² + σ²) Φ(u/σ) + u σ φ(u/σ)
    S: (k) =>
      comps.reduce((a, c) => {
        const u = c.mu - k;
        return a + c.w * ((u * u + c.sd * c.sd) * Phi(u / c.sd) + u * c.sd * phi(u / c.sd));
      }, 0),
  };
}

/** E[(k − Y)₊] = k − E Y + C(k) */
export const putP = (d: Dist, k: number) => k - d.mean + d.C(k);
/** E[(k − Y)₊²] = E[(Y − k)²] − S(k) */
export const putS = (d: Dist, k: number) => Math.max(0, d.variance + (d.mean - k) ** 2 - d.S(k));

export type RegLoss = 'sq' | 'abs' | 'huber' | 'pinball' | 'expectile';

/** Pérdida esperada E[L(Y, c)] en forma cerrada. */
export function expectedLoss(d: Dist, loss: RegLoss, c: number, delta: number, tau: number): number {
  switch (loss) {
    case 'sq':
      return d.variance + (d.mean - c) ** 2;
    case 'abs':
      return d.C(c) + putP(d, c);
    case 'pinball':
      return tau * d.C(c) + (1 - tau) * putP(d, c);
    case 'expectile':
      return tau * d.S(c) + (1 - tau) * putS(d, c);
    case 'huber':
      // h_δ(u) = u²/2 − ((|u| − δ)₊)²/2
      return 0.5 * (d.variance + (d.mean - c) ** 2) - 0.5 * (d.S(c + delta) + putS(d, c - delta));
  }
}

/** Derivada de E[L(Y, c)] respecto a c (creciente en c para las cinco pérdidas). */
export function dExpectedLoss(d: Dist, loss: RegLoss, c: number, delta: number, tau: number): number {
  switch (loss) {
    case 'sq':
      return 2 * (c - d.mean);
    case 'abs':
      return 2 * d.cdf(c) - 1;
    case 'pinball':
      return d.cdf(c) - tau;
    case 'expectile':
      return -2 * tau * d.C(c) + 2 * (1 - tau) * putP(d, c);
    case 'huber':
      // −E[clip(Y − c, −δ, δ)], con clip(u) = u − (u − δ)₊ + (−δ − u)₊
      return -(d.mean - c - d.C(c + delta) + putP(d, c - delta));
  }
}

/** Minimizador por bisección sobre la derivada (raíz de una función creciente). */
export function minimizer(d: Dist, loss: RegLoss, delta: number, tau: number, lo: number, hi: number): number {
  let a = lo;
  let b = hi;
  // amplía el intervalo si hace falta
  for (let k = 0; k < 40 && dExpectedLoss(d, loss, a, delta, tau) > 0; k++) a -= (hi - lo) * 0.5;
  for (let k = 0; k < 40 && dExpectedLoss(d, loss, b, delta, tau) < 0; k++) b += (hi - lo) * 0.5;
  for (let k = 0; k < 80; k++) {
    const m = 0.5 * (a + b);
    if (dExpectedLoss(d, loss, m, delta, tau) < 0) a = m;
    else b = m;
  }
  return 0.5 * (a + b);
}

/** Cuantil por bisección sobre la cdf. */
export function quantile(d: Dist, p: number, lo: number, hi: number): number {
  return minimizer(d, 'pinball', 1, p, lo, hi);
}

/* ------------------------------------------------------------------ */
/* Pérdidas de margen φ(m), m = y f(x)                                  */
/* ------------------------------------------------------------------ */

export type MarginLoss = 'zeroone' | 'hinge' | 'logistic' | 'exponential' | 'square';

export const MARGIN: Record<MarginLoss, { label: string; color: string; f: (m: number) => number; d: (m: number) => number }> = {
  zeroone: { label: '0-1', color: 'var(--ink-2)', f: (m) => (m < 0 ? 1 : 0), d: () => 0 },
  hinge: { label: 'bisagra', color: 'var(--viz-3)', f: (m) => Math.max(0, 1 - m), d: (m) => (m < 1 ? -1 : 0) },
  // logística en base 2: log₂(1 + e^{−m}), para que pase por (0, 1) como las demás
  logistic: { label: 'logística', color: 'var(--viz-1)', f: (m) => (m > -30 ? Math.log1p(Math.exp(-m)) : -m) / Math.LN2, d: (m) => -sigmoid(-m) / Math.LN2 },
  exponential: { label: 'exponencial', color: 'var(--viz-8)', f: (m) => Math.exp(-m), d: (m) => -Math.exp(-m) },
  square: { label: 'cuadrática', color: 'var(--viz-7)', f: (m) => (1 - m) ** 2, d: (m) => -2 * (1 - m) },
};

/** Minimizador poblacional f*(p) de p φ(f) + (1 − p) φ(−f). */
export function marginMinimizer(loss: Exclude<MarginLoss, 'zeroone'>, p: number): number {
  switch (loss) {
    case 'logistic':
      return logit(p);
    case 'exponential':
      return 0.5 * logit(p);
    case 'hinge':
      return p > 0.5 ? 1 : p < 0.5 ? -1 : 0;
    case 'square':
      return 2 * p - 1;
  }
}

/* ------------------------------------------------------------------ */
/* Spline de Catmull-Rom (para editar log-odds con puntos de control)   */
/* ------------------------------------------------------------------ */

export function catmullRom(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 0;
  while (i < n - 2 && x > xs[i + 1]) i++;
  const h = xs[i + 1] - xs[i];
  const t = (x - xs[i]) / h;
  const y0 = ys[i];
  const y1 = ys[i + 1];
  const m0 = i > 0 ? (ys[i + 1] - ys[i - 1]) / 2 : y1 - y0;
  const m1 = i < n - 2 ? (ys[i + 2] - ys[i]) / 2 : y1 - y0;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
}

/* ------------------------------------------------------------------ */
/* Dos clases gaussianas en 1D                                          */
/* ------------------------------------------------------------------ */

export interface TwoClass {
  mu0: number;
  s0: number;
  mu1: number;
  s1: number;
  pi1: number;
  /** coste de un falso negativo (decir 0 cuando es 1) relativo al de un falso positivo, que vale 1 */
  cfn: number;
}

/** P(Y = 1 | x) */
export function posterior(m: TwoClass, x: number): number {
  const a = Math.log(m.pi1) - Math.log(m.s1) - 0.5 * ((x - m.mu1) / m.s1) ** 2;
  const b = Math.log(1 - m.pi1) - Math.log(m.s0) - 0.5 * ((x - m.mu0) / m.s0) ** 2;
  return sigmoid(a - b);
}

/**
 * Fronteras de la regla de Bayes con costes: decide 1 donde c_FN π₁ f₁(x) > π₀ f₀(x).
 * g(x) = log(c_FN π₁ f₁) − log(π₀ f₀) es cuadrática en x; devuelve sus raíces ordenadas y el signo de g en −∞.
 */
export function bayesBoundaries(m: TwoClass): { roots: number[]; leftIsOne: boolean } {
  const A = 0.5 / (m.s0 * m.s0) - 0.5 / (m.s1 * m.s1);
  const B = m.mu1 / (m.s1 * m.s1) - m.mu0 / (m.s0 * m.s0);
  const C0 = Math.log(m.cfn * m.pi1) - Math.log(1 - m.pi1) - Math.log(m.s1) + Math.log(m.s0) - (0.5 * m.mu1 * m.mu1) / (m.s1 * m.s1) + (0.5 * m.mu0 * m.mu0) / (m.s0 * m.s0);
  const g = (x: number) => A * x * x + B * x + C0;
  let roots: number[] = [];
  if (Math.abs(A) < 1e-10) {
    if (Math.abs(B) > 1e-12) roots = [-C0 / B];
  } else {
    const disc = B * B - 4 * A * C0;
    if (disc > 0) {
      const q = -0.5 * (B + Math.sign(B || 1) * Math.sqrt(disc));
      roots = [q / A, C0 / q].sort((u, v) => u - v);
    }
  }
  const left = roots.length ? roots[0] - 1 : 0;
  return { roots, leftIsOne: g(left) > 0 };
}

/** Riesgo (coste esperado) de una regla dada por intervalos alternos a partir de unas fronteras. */
export function riskOfRule(m: TwoClass, cuts: number[], leftIsOne: boolean): number {
  // Φ(±∞) = 1, 0 con la aproximación de erfc, así que los intervalos no acotados no necesitan casos aparte
  const P0 = (a: number, b: number) => Phi((b - m.mu0) / m.s0) - Phi((a - m.mu0) / m.s0);
  const P1 = (a: number, b: number) => Phi((b - m.mu1) / m.s1) - Phi((a - m.mu1) / m.s1);
  const pts = [-Infinity, ...cuts, Infinity];
  let r = 0;
  let one = leftIsOne;
  for (let k = 0; k < pts.length - 1; k++) {
    // decir 1 en un intervalo cuesta los negativos que caen en él; decir 0, los positivos (con coste c_FN)
    r += one ? (1 - m.pi1) * P0(pts[k], pts[k + 1]) : m.cfn * m.pi1 * P1(pts[k], pts[k + 1]);
    one = !one;
  }
  return r;
}

/* ------------------------------------------------------------------ */
/* Texto en coordenadas del plano                                       */
/* ------------------------------------------------------------------ */

export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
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
        fontSize: 11.5,
        fontWeight: 600,
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

export const panelTitle: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.1rem 0.2rem' };
