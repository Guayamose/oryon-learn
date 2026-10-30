/*
  Utilidades de m07-l18 (longitud mínima de descripción).
  Todo en bits salvo que se diga otra cosa.
*/
import { rng } from '@/widgets/kit';

/** Coordenada SVG redondeada a centésimas. */
export const px = (v: number) => Math.round(v * 100) / 100;

export const LOG2E = 1 / Math.LN2;
export const log2 = (x: number) => Math.log(x) * LOG2E;

/** Marcas «bonitas» de un eje lineal. */
export function niceTicks(a: number, b: number, count = 5): number[] {
  const span = b - a;
  if (!(span > 0)) return [a];
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 0.5) ?? 10 * mag;
  const out: number[] = [];
  for (let t = Math.ceil(a / step - 1e-9) * step; t <= b + 1e-9; t += step) out.push(Math.round(t / step) * step);
  return out;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** log Γ(x) para x > 0 (Lanczos, g = 7). Error relativo ~1e-15. */
export function lgamma(x: number): number {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** log de la suma de exponenciales, estable. */
export function logSumExp(v: number[]): number {
  let m = -Infinity;
  for (const x of v) if (x > m) m = x;
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (const x of v) s += Math.exp(x - m);
  return m + Math.log(s);
}

/* ------------------------------------------------------------------ */
/* Bernoulli: máxima verosimilitud, Laplace, KT y NML (todo en nats)   */
/* ------------------------------------------------------------------ */

const xlogx = (k: number, n: number) => (k === 0 ? 0 : k * Math.log(k / n));

/** log p_θ̂(x^n) de una secuencia con k unos (en nats). */
export const bernMaxLogLik = (n: number, k: number) => xlogx(k, n) + xlogx(n - k, n);

/** log q(x^n) de la mezcla Beta(a, a): Laplace es a = 1 y KT es a = 1/2. */
export function betaMixLogProb(n: number, k: number, a: number): number {
  return lgamma(k + a) + lgamma(n - k + a) - lgamma(n + 2 * a) + lgamma(2 * a) - 2 * lgamma(a);
}

/** log C_n de Shtarkov para Bernoulli (en nats). */
export function bernLogShtarkov(n: number): number {
  if (n === 0) return 0;
  const terms: number[] = [];
  for (let k = 0; k <= n; k++) terms.push(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + bernMaxLogLik(n, k));
  return logSumExp(terms);
}

/* ------------------------------------------------------------------ */
/* Álgebra lineal pequeña                                              */
/* ------------------------------------------------------------------ */

/** Resuelve A x = b (A simétrica definida positiva) por Cholesky; devuelve null si falla. */
export function cholSolve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const Lm = A.map((r) => r.slice());
  for (let j = 0; j < n; j++) {
    let s = Lm[j][j];
    for (let k = 0; k < j; k++) s -= Lm[j][k] * Lm[j][k];
    if (!(s > 0)) return null;
    const d = Math.sqrt(s);
    Lm[j][j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = Lm[i][j];
      for (let k = 0; k < j; k++) t -= Lm[i][k] * Lm[j][k];
      Lm[i][j] = t / d;
    }
  }
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let t = b[i];
    for (let k = 0; k < i; k++) t -= Lm[i][k] * y[k];
    y[i] = t / Lm[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let t = y[i];
    for (let k = i + 1; k < n; k++) t -= Lm[k][i] * x[k];
    x[i] = t / Lm[i][i];
  }
  return x;
}

/** Polinomios de Legendre P_0..P_d en x (base bien condicionada en [−1, 1]). */
export function legendre(x: number, d: number): number[] {
  const p = [1];
  if (d >= 1) p.push(x);
  for (let k = 2; k <= d; k++) p.push(((2 * k - 1) * x * p[k - 1] - (k - 1) * p[k - 2]) / k);
  return p;
}

export const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/**
 * Mínimos cuadrados en la base de Legendre con una cresta relativa minúscula (estabilidad) y, si se pide,
 * una cresta absoluta `lam` (la media posterior con prior gaussiano de precisión lam).
 */
export function polyFit(xs: ArrayLike<number>, ys: ArrayLike<number>, d: number, ridge = 1e-9, lam = 0): number[] {
  const k = d + 1;
  const G = Array.from({ length: k }, () => new Array(k).fill(0));
  const h = new Array(k).fill(0);
  for (let i = 0; i < xs.length; i++) {
    const p = legendre(xs[i], d);
    for (let a = 0; a < k; a++) {
      h[a] += p[a] * ys[i];
      for (let b = 0; b <= a; b++) G[a][b] += p[a] * p[b];
    }
  }
  for (let a = 0; a < k; a++) {
    for (let b = a + 1; b < k; b++) G[a][b] = G[b][a];
    G[a][a] += ridge * (1 + G[a][a]) + lam;
  }
  return cholSolve(G, h) ?? new Array(k).fill(0);
}

export const polyEval = (c: number[], x: number) => dot(c, legendre(x, c.length - 1));

/* ------------------------------------------------------------------ */
/* Datos sintéticos                                                    */
/* ------------------------------------------------------------------ */

/** Función verdadera de los dos ejemplos de regresión. */
export const truth = (x: number) => Math.sin(Math.PI * x) + 0.4 * x;

/** Precisión con la que están anotados los datos: L(D | M) lleva n log₂(1/δ) bits. */
export const DY = 0.01;

export function makeData(n: number, sigma: number, seed: number) {
  const g = rng(seed);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = 2 * g.uniform() - 1;
    y[i] = truth(x[i]) + sigma * g.normal();
  }
  return { x, y };
}

/** Permutación aleatoria de 0..n−1 (Fisher-Yates con rng(seed).uniform). */
export function permutation(n: number, seed: number): number[] {
  const g = rng(seed);
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* MDL en dos partes para regresión polinómica                         */
/* ------------------------------------------------------------------ */

export type Precision = 'none' | 'opt' | 'f32';

export interface TwoPartRow {
  d: number;
  k: number;
  coef: number[];
  s2: number;
  /** L(M) en bits */
  lm: number;
  /** L(D | M) en bits */
  ld: number;
  /** n log₂(1/δ): parte común de L(D | M) */
  common: number;
  /** bits que costaría codificar n datos nuevos con el modelo ajustado (esperanza exacta) */
  fresh: number;
}

export const MAX_DEG = 12;

/** Grado máximo razonable con n datos: deja al menos la mitad de grados de libertad. */
export const maxDegree = (n: number) => Math.max(1, Math.min(MAX_DEG, Math.floor(n / 2) - 1));

/** Error cuadrático medio del ajuste frente a la verdad sobre x ~ U(−1, 1) (cuadratura en 400 puntos). */
function biasMse(c: number[]): number {
  const M = 400;
  let s = 0;
  for (let i = 0; i < M; i++) {
    const x = -1 + (2 * (i + 0.5)) / M;
    const r = truth(x) - polyEval(c, x);
    s += r * r;
  }
  return s / M;
}

export function twoPartTable(x: Float64Array, y: Float64Array, sigma: number, prec: Precision): TwoPartRow[] {
  const n = x.length;
  const out: TwoPartRow[] = [];
  const common = n * log2(1 / DY);
  for (let d = 0; d <= maxDegree(n); d++) {
    const coef = polyFit(x, y, d);
    let rss = 0;
    for (let i = 0; i < n; i++) rss += (y[i] - polyEval(coef, x[i])) ** 2;
    const s2 = Math.max(rss / n, 1e-8);
    const k = d + 2; // d + 1 coeficientes y la varianza
    const perParam = prec === 'none' ? 0 : prec === 'opt' ? 0.5 * log2(n) : 32;
    const lm = log2(MAX_DEG + 1) + k * perParam;
    const ld = 0.5 * n * log2(2 * Math.PI * Math.E * s2) + common;
    // datos nuevos: E[(y − ŷ)²] = σ² + sesgo²; código gaussiano con la varianza ajustada s2
    const mse = sigma * sigma + biasMse(coef);
    const fresh = n * (0.5 * log2(2 * Math.PI * s2) + (mse / (2 * s2)) * LOG2E) + common;
    out.push({ d, k, coef, s2, lm, ld, common, fresh });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Longitud precuencial de una regresión polinómica                    */
/* ------------------------------------------------------------------ */

/** Rango del código uniforme del primer bloque: y ∈ [−3, 3] con precisión DY. */
export const UNIFORM_BITS = log2(6 / DY);

export type PreqMode = 'blocks' | 'bayes';

/** Cresta (weight decay) del ajuste por bloques. */
export const BLOCK_RIDGE = 0.01;

/** Densidad t de Student con ν grados de libertad, posición μ y escala s (en log natural). */
function logStudent(y: number, nu: number, mu: number, s: number): number {
  const z = (y - mu) / s;
  return lgamma((nu + 1) / 2) - lgamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - Math.log(s) - ((nu + 1) / 2) * Math.log1p((z * z) / nu);
}

/** Bloques de Blier y Ollivier: el primero de `first` puntos y luego tamaños que se duplican. */
export function blockEnds(N: number, first = 4): number[] {
  const b = [Math.min(first, N)];
  while (b[b.length - 1] < N) b.push(Math.min(N, b[b.length - 1] * 2));
  return b;
}

/**
 * Bits por punto de la codificación precuencial de (x, y) en el orden dado.
 * - 'blocks': el primer bloque con el código uniforme; cada bloque siguiente, con el ajuste (cresta mínima)
 *   sobre todos los anteriores y una gaussiana de varianza (RSS + ν₀s₀²)/(n + ν₀).
 * - 'bayes': mezcla bayesiana normal-gamma inversa actualizada punto a punto (predictiva t de Student);
 *   su suma es exactamente −log₂ de la verosimilitud marginal discretizada.
 */
export function prequentialBits(x: ArrayLike<number>, y: ArrayLike<number>, order: number[], d: number, mode: PreqMode, ends: number[]): Float64Array {
  const N = order.length;
  const k = d + 1;
  const bits = new Float64Array(N);
  const G = Array.from({ length: k }, () => new Array(k).fill(0));
  const h = new Array(k).fill(0);
  let yy = 0;
  let seen = 0;
  const addPoint = (i: number) => {
    const p = legendre(x[i], d);
    for (let a = 0; a < k; a++) {
      h[a] += p[a] * y[i];
      for (let b = 0; b < k; b++) G[a][b] += p[a] * p[b];
    }
    yy += y[i] * y[i];
    seen++;
  };
  const ldy = -log2(DY);

  if (mode === 'bayes') {
    // w | s² ~ N(0, s² τ² I), s² ~ GammaInv(a0, b0)
    const tau2 = 4;
    const a0 = 1;
    const b0 = 0.1;
    for (let t = 0; t < N; t++) {
      const i = order[t];
      const P = G.map((r, a) => r.map((v, b) => v + (a === b ? 1 / tau2 : 0)));
      const m = cholSolve(P, h) ?? new Array(k).fill(0);
      const a = a0 + seen / 2;
      const b = b0 + 0.5 * Math.max(1e-12, yy - dot(m, h));
      const p = legendre(x[i], d);
      const Vp = cholSolve(P, p) ?? p;
      const scale = Math.sqrt((b / a) * (1 + dot(p, Vp)));
      bits[t] = -logStudent(y[i], 2 * a, dot(p, m), scale) * LOG2E + ldy;
      addPoint(i);
    }
    return bits;
  }

  const nu0 = 2;
  const s0 = 0.5;
  let start = 0;
  for (const end of ends) {
    if (start === 0) {
      for (let t = 0; t < end; t++) bits[t] = UNIFORM_BITS;
    } else {
      const Gr = G.map((r, a) => r.map((v, b) => v + (a === b ? BLOCK_RIDGE : 0)));
      const c = cholSolve(Gr, h) ?? new Array(k).fill(0);
      // RSS = yᵀy − 2cᵀh + cᵀGc
      let cGc = 0;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) cGc += c[a] * G[a][b] * c[b];
      const rss = Math.max(0, yy - 2 * dot(c, h) + cGc);
      const s2 = (rss + nu0 * s0 * s0) / (seen + nu0);
      for (let t = start; t < end; t++) {
        const i = order[t];
        const r = y[i] - polyEval(c, x[i]);
        bits[t] = (0.5 * Math.log(2 * Math.PI * s2) + (r * r) / (2 * s2)) * LOG2E + ldy;
      }
    }
    for (let t = start; t < end; t++) addPoint(order[t]);
    start = end;
  }
  return bits;
}

export function meanSd(v: ArrayLike<number>): { mean: number; sd: number } {
  const n = v.length;
  if (!n) return { mean: NaN, sd: NaN };
  let m = 0;
  for (let i = 0; i < n; i++) m += v[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) s += (v[i] - m) ** 2;
  return { mean: m, sd: Math.sqrt(s / Math.max(1, n - 1)) };
}
