// Utilidades numéricas de m11-l03: bases (Legendre, monomios, locales), SVD de Jacobi y mínimos cuadrados de norma mínima.
import { rng } from '@/widgets/kit';

/** Función verdadera de los experimentos de la lección: f(x) = sin(2πx) en [0, 1]. */
export const fTrue = (x: number) => Math.sin(2 * Math.PI * x);

/** Malla de punto medio en [0, 1] para integrar ∫₀¹ g(x) dx (error ~1e−6 para las funciones de la lección). */
export const QUAD_N = 400;
export const QX = Array.from({ length: QUAD_N }, (_, i) => (i + 0.5) / QUAD_N);

/** P_0(t), ..., P_M(t) por la recurrencia de Bonnet: (k + 1) P_{k+1} = (2k + 1) t P_k − k P_{k−1}. */
export function legendreRow(t: number, M: number): number[] {
  const p = new Array(M + 1).fill(0);
  p[0] = 1;
  if (M >= 1) p[1] = t;
  for (let k = 1; k < M; k++) p[k + 1] = ((2 * k + 1) * t * p[k] - k * p[k - 1]) / (k + 1);
  return p;
}

/** Fila de la base de Legendre sobre x ∈ [0, 1] reescalado a t = 2x − 1. */
export const legRowX = (x: number, M: number) => legendreRow(2 * x - 1, M);

/** Fila de monomios 1, x, ..., x^M. */
export function monoRow(x: number, M: number): number[] {
  const r = new Array(M + 1);
  let v = 1;
  for (let j = 0; j <= M; j++) {
    r[j] = v;
    v *= x;
  }
  return r;
}

export interface SVD {
  U: number[][]; // n × r, columnas
  s: number[]; // r valores singulares, sin ordenar
  V: number[][]; // p × r, columnas
}

/** Jacobi unilateral (Hestenes) sobre las columnas de A (n × p, n ≥ p). Devuelve columnas de U, s y columnas de V. */
function jacobiTall(A: number[][]): SVD {
  const n = A.length;
  const p = A[0].length;
  // columnas como arrays
  const U: number[][] = Array.from({ length: p }, (_, j) => A.map((row) => row[j]));
  const V: number[][] = Array.from({ length: p }, (_, j) => Array.from({ length: p }, (_, i) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let rotated = false;
    for (let i = 0; i < p - 1; i++) {
      for (let j = i + 1; j < p; j++) {
        const ui = U[i];
        const uj = U[j];
        let a = 0;
        let b = 0;
        let g = 0;
        for (let k = 0; k < n; k++) {
          a += ui[k] * ui[k];
          b += uj[k] * uj[k];
          g += ui[k] * uj[k];
        }
        if (a === 0 || b === 0 || Math.abs(g) <= 1e-15 * Math.sqrt(a * b)) continue;
        rotated = true;
        const zeta = (b - a) / (2 * g);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let k = 0; k < n; k++) {
          const x = ui[k];
          const y = uj[k];
          ui[k] = c * x - s * y;
          uj[k] = s * x + c * y;
        }
        const vi = V[i];
        const vj = V[j];
        for (let k = 0; k < p; k++) {
          const x = vi[k];
          const y = vj[k];
          vi[k] = c * x - s * y;
          vj[k] = s * x + c * y;
        }
      }
    }
    if (!rotated) break;
  }
  const s = U.map((col) => Math.hypot(...col));
  const Un = U.map((col, j) => (s[j] > 0 ? col.map((v) => v / s[j]) : col));
  return { U: Un, s, V };
}

/** SVD reducida de A (n × p) por Jacobi unilateral; si n < p se trabaja con Aᵀ. */
export function svd(A: number[][]): SVD {
  const n = A.length;
  const p = A[0].length;
  if (n >= p) return jacobiTall(A);
  const At = Array.from({ length: p }, (_, j) => A.map((row) => row[j]));
  const r = jacobiTall(At); // Aᵀ = U' S V'ᵀ  ⇒  A = V' S U'ᵀ
  return { U: r.V, s: r.s, V: r.U };
}

/** Número de condición σ_max / σ_min (sobre los min(n, p) valores singulares). */
export function cond(A: number[][]): number {
  const { s } = svd(A);
  const mx = Math.max(...s);
  const mn = Math.min(...s);
  return mn > 0 ? mx / mn : Infinity;
}

/** Mínimos cuadrados de norma mínima w = A⁺ y, descartando valores singulares < rcond · σ_max. */
export function lstsq(A: number[][], y: number[], rcond = 1e-13): number[] {
  const { U, s, V } = svd(A);
  const p = A[0].length;
  const smax = Math.max(...s);
  const w = new Array(p).fill(0);
  for (let k = 0; k < s.length; k++) {
    if (s[k] <= rcond * smax) continue;
    let c = 0;
    const u = U[k];
    for (let i = 0; i < y.length; i++) c += u[i] * y[i];
    c /= s[k];
    const v = V[k];
    for (let j = 0; j < p; j++) w[j] += c * v[j];
  }
  return w;
}

/**
 * Mínimos cuadrados por ecuaciones normales y Cholesky, para bases bien condicionadas (Legendre en [−1, 1])
 * cuando hay que hacer cientos de ajustes por fotograma. Si n < p, o la matriz sale singular, recurre a lstsq.
 */
export function lstsqFast(A: number[][], y: number[]): number[] {
  const n = A.length;
  const p = A[0].length;
  if (n < p) return lstsq(A, y);
  const G = Array.from({ length: p }, () => new Array(p).fill(0));
  const b = new Array(p).fill(0);
  for (let i = 0; i < n; i++) {
    const r = A[i];
    for (let j = 0; j < p; j++) {
      b[j] += r[j] * y[i];
      for (let k = 0; k <= j; k++) G[j][k] += r[j] * r[k];
    }
  }
  const Lc = Array.from({ length: p }, () => new Array(p).fill(0));
  for (let j = 0; j < p; j++) {
    let d = G[j][j];
    for (let k = 0; k < j; k++) d -= Lc[j][k] * Lc[j][k];
    if (!(d > 1e-10 * G[j][j])) return lstsq(A, y);
    Lc[j][j] = Math.sqrt(d);
    for (let i = j + 1; i < p; i++) {
      let s = G[i][j];
      for (let k = 0; k < j; k++) s -= Lc[i][k] * Lc[j][k];
      Lc[i][j] = s / Lc[j][j];
    }
  }
  const z = new Array(p).fill(0);
  for (let i = 0; i < p; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= Lc[i][k] * z[k];
    z[i] = s / Lc[i][i];
  }
  const w = new Array(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < p; k++) s -= Lc[k][i] * w[k];
    w[i] = s / Lc[i][i];
  }
  return w;
}

export const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export const mse = (pred: number[], y: number[]) => {
  let s = 0;
  for (let i = 0; i < y.length; i++) s += (pred[i] - y[i]) ** 2;
  return s / y.length;
};

/** Coeficientes de Legendre (en t = 2x − 1) → coeficientes de monomios en x. */
export function legToMonoX(w: number[]): number[] {
  const M = w.length - 1;
  // polinomios de Legendre en t como arrays de coeficientes de monomios
  const P: number[][] = [[1]];
  if (M >= 1) P.push([0, 1]);
  for (let k = 1; k < M; k++) {
    const next = new Array(k + 2).fill(0);
    for (let j = 0; j < P[k].length; j++) next[j + 1] += ((2 * k + 1) * P[k][j]) / (k + 1);
    for (let j = 0; j < P[k - 1].length; j++) next[j] -= (k * P[k - 1][j]) / (k + 1);
    P.push(next);
  }
  const ct = new Array(M + 1).fill(0);
  for (let k = 0; k <= M; k++) for (let j = 0; j < P[k].length; j++) ct[j] += w[k] * P[k][j];
  // sustituye t = 2x − 1: t^j = Σ_i C(j, i) (2x)^i (−1)^(j−i)
  const cx = new Array(M + 1).fill(0);
  for (let j = 0; j <= M; j++) {
    if (ct[j] === 0) continue;
    let binom = 1;
    for (let i = 0; i <= j; i++) {
      cx[i] += ct[j] * binom * 2 ** i * (-1) ** (j - i);
      binom = (binom * (j - i)) / (i + 1);
    }
  }
  return cx;
}

/** Muestra (x, y) con y = f(x) + σ ε. `equispaced` coloca x en una rejilla regular de [0, 1]. */
export function sample(seed: number, n: number, sigma: number, equispaced = false, f = fTrue) {
  const g = rng(seed);
  const x = Array.from({ length: n }, (_, i) => (equispaced ? (n === 1 ? 0.5 : i / (n - 1)) : g.uniform()));
  const y = x.map((v) => f(v) + sigma * g.normal());
  return { x, y };
}

/** Ajuste polinómico de grado M en la base de Legendre; devuelve coeficientes y predictor. */
export function polyFit(x: number[], y: number[], M: number, fast = false) {
  const A = x.map((v) => legRowX(v, M));
  const w = fast ? lstsqFast(A, y) : lstsq(A, y);
  const predict = (z: number) => dot(legRowX(z, M), w);
  return { w, predict };
}

/** Riesgo verdadero E[(y − g(x))²] = σ² + ∫₀¹ (g − f)² dx con x ~ U(0, 1). */
export function trueRisk(g: (x: number) => number, sigma: number, f = fTrue) {
  let s = 0;
  for (const x of QX) s += (g(x) - f(x)) ** 2;
  return sigma * sigma + s / QUAD_N;
}

/** Error de aproximación del mejor polinomio de grado M: ∫₀¹ (f − Π_M f)² dx (proyección L² por mínimos cuadrados en la malla). */
export function bestApproxError(M: number, f = fTrue) {
  const A = QX.map((x) => legRowX(x, M));
  const yq = QX.map(f);
  const w = lstsq(A, yq);
  let s = 0;
  for (let i = 0; i < QX.length; i++) s += (dot(A[i], w) - yq[i]) ** 2;
  return s / QX.length;
}

/** Permutación de 0..n−1 con semilla (Fisher-Yates). */
export function permutation(n: number, seed: number) {
  const g = rng(seed);
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/** Cuantil q de una lista (interpolación lineal, como np.quantile por defecto). */
export function quantile(v: number[], q: number) {
  const s = [...v].sort((a, b) => a - b);
  const h = (s.length - 1) * q;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return s[lo] + (s[hi] - s[lo]) * (h - lo);
}

/** Exponente en notación científica legible: 3.2e7 → «3.2 · 10⁷». */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 0.01 && a < 1000) return (x < 0 ? '−' : '') + String(Number(a.toPrecision(3)));
  const e = Math.floor(Math.log10(a));
  const m = a / 10 ** e;
  const exp = String(e)
    .split('')
    .map((c) => SUP[c])
    .join('');
  return `${x < 0 ? '−' : ''}${m.toFixed(digits)} · 10${exp}`;
}
