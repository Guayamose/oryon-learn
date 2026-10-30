/*
  Utilidades compartidas por los interactivos de m07-l04 (AEP, conjuntos típicos y tasa de entropía).
  Todo en bits (logaritmo en base 2). Fuente binaria: p = P(1), q = 1 − p.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;
export const LN2 = Math.LN2;
export const log2 = (x: number) => Math.log(x) / LN2;

/** Número con signo menos tipográfico, sin «−0» y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Probabilidad legible: 0.0123, 1.2·10⁻⁵, ... (sin depender de toExponential para el signo). */
export function probText(x: number): string {
  if (!(x > 0)) return '0';
  if (x >= 0.001) return num(x, x >= 0.1 ? 3 : 4);
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${m.toFixed(1)}·10⁻${sup}`;
}

export const xlog2x = (x: number) => (x > 0 ? -x * Math.log2(x) : 0);
/** Entropía binaria en bits. */
export const h2 = (p: number) => xlog2x(p) + xlog2x(1 - p);
/** Entropía de una distribución en bits. */
export function entBits(p: number[]): number {
  let s = 0;
  for (const x of p) if (x > 0) s -= x * Math.log2(x);
  return s;
}
/** Varentropía de una Bernoulli: Var[−log2 p(X)] = p q (log2(q/p))². */
export const varentropy = (p: number) => (p > 0 && p < 1 ? p * (1 - p) * log2((1 - p) / p) ** 2 : 0);

/** Divergencia binaria D(Bern(a)‖Bern(b)) en bits. */
export function klBern(a: number, b: number): number {
  let s = 0;
  if (a > 0) s += a * log2(a / b);
  if (a < 1) s += (1 - a) * log2((1 - a) / (1 - b));
  return Math.max(0, s);
}

/* ---------------- logaritmo de la función gamma (Lanczos, g = 7) ---------------- */
const LG = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
export function lgamma(z: number): number {
  if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lgamma(1 - z);
  const x = z - 1;
  let a = LG[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LG[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
/** log2 C(n, k). */
export function log2Binom(n: number, k: number): number {
  if (k < 0 || k > n) return -Infinity;
  if (k === 0 || k === n) return 0;
  return (lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1)) / LN2;
}

/** log2 de la probabilidad de UNA secuencia concreta con k unos entre n. */
export const seqLog2 = (n: number, k: number, p: number) => (k === 0 ? 0 : k * log2(p)) + (k === n ? 0 : (n - k) * log2(1 - p));
/** log2 de P(K = k) (probabilidad de toda la clase). */
export const classLog2 = (n: number, k: number, p: number) => log2Binom(n, k) + seqLog2(n, k, p);
/** Coste por símbolo −(1/n) log2 p(x) de una secuencia con fracción κ de unos: recta en κ. */
export const costLine = (kappa: number, p: number) => -(kappa * log2(p) + (1 - kappa) * log2(1 - p));

/** Ventana de conjunto típico: valores de k (número de unos) cuyas secuencias son ε-típicas. */
export function typicalWindow(n: number, p: number, eps: number): { kLo: number; kHi: number; empty: boolean } {
  const H = h2(p);
  let kLo = Infinity;
  let kHi = -Infinity;
  for (let k = 0; k <= n; k++) {
    if (Math.abs(costLine(k / n, p) - H) <= eps + 1e-12) {
      if (k < kLo) kLo = k;
      if (k > kHi) kHi = k;
    }
  }
  return kHi < kLo ? { kLo: 0, kHi: -1, empty: true } : { kLo, kHi, empty: false };
}

/** log2 de una suma de potencias de 2, estable. */
export function logSum2(xs: number[]): number {
  let m = -Infinity;
  for (const x of xs) if (x > m) m = x;
  if (!Number.isFinite(m)) return -Infinity;
  let s = 0;
  for (const x of xs) s += 2 ** (x - m);
  return m + log2(s);
}

/** Probabilidad y log2-tamaño del conjunto típico A_ε^(n) de una Bernoulli(p). */
export function typicalStats(n: number, p: number, eps: number) {
  const { kLo, kHi, empty } = typicalWindow(n, p, eps);
  if (empty) return { prob: 0, log2Size: -Infinity, kLo, kHi, empty };
  const lp: number[] = [];
  const lc: number[] = [];
  for (let k = kLo; k <= kHi; k++) {
    lp.push(classLog2(n, k, p));
    lc.push(log2Binom(n, k));
  }
  return { prob: Math.min(1, 2 ** logSum2(lp)), log2Size: logSum2(lc), kLo, kHi, empty };
}

/**
 * Clases ordenadas de la más a la menos probable POR SECUENCIA (así se construye el conjunto de tamaño dado y
 * probabilidad máxima: el óptimo de la compresión sin pérdida de longitud fija).
 * Guarda log2 de los tamaños acumulados (sirve para n grande) y la masa acumulada.
 */
export function optimalSets(n: number, p: number) {
  const ks = Array.from({ length: n + 1 }, (_, k) => k);
  const lw = ks.map((k) => seqLog2(n, k, p));
  ks.sort((a, b) => lw[b] - lw[a]);
  const cumLC: number[] = []; // log2 del número de secuencias acumuladas
  const cumM: number[] = [];
  const lseq: number[] = []; // log2 de la probabilidad de una secuencia de la clase
  let lc = -Infinity;
  let m = 0;
  for (const k of ks) {
    const l = log2Binom(n, k);
    lc = logSum2([lc, l]);
    m += 2 ** (l + seqLog2(n, k, p));
    cumLC.push(lc);
    cumM.push(m);
    lseq.push(seqLog2(n, k, p));
  }
  return { n, p, cumLC, cumM, lseq };
}
export type Optimal = ReturnType<typeof optimalSets>;

/** Probabilidad de error del mejor código de longitud fija con M = 2^(nR) palabras: 1 − masa del mejor conjunto de tamaño M. */
export function optimalError(o: Optimal, R: number): number {
  const lM = o.n * R;
  const last = o.cumLC.length - 1;
  if (lM >= o.cumLC[last] - 1e-9) return 0;
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (o.cumLC[mid] >= lM) hi = mid;
    else lo = mid + 1;
  }
  const lc0 = lo === 0 ? -Infinity : o.cumLC[lo - 1];
  const m0 = lo === 0 ? 0 : o.cumM[lo - 1];
  // (M − c0) · prob_secuencia, en escala logarítmica para no desbordar
  const rest = 1 - 2 ** (lc0 - lM);
  const mass = m0 + (rest > 0 ? 2 ** (lM + log2(rest) + o.lseq[lo]) : 0);
  return Math.min(1, Math.max(0, 1 - mass));
}

/** log2 del tamaño mínimo de un conjunto de probabilidad ≥ 1 − δ. */
export function minSetLog2(o: Optimal, delta: number): number {
  const target = 1 - delta;
  let lo = 0;
  let hi = o.cumM.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (o.cumM[mid] >= target) hi = mid;
    else lo = mid + 1;
  }
  const lc0 = lo === 0 ? -Infinity : o.cumLC[lo - 1];
  const m0 = lo === 0 ? 0 : o.cumM[lo - 1];
  const needLog = log2(Math.max(1e-300, target - m0)) - o.lseq[lo]; // log2 del nº de secuencias que faltan
  return logSum2([lc0, needLog]);
}

/* ---------------- cadenas de Markov ---------------- */

/** Distribución estacionaria de una matriz de transición por filas (resuelve μ(P − I) = 0, Σμ = 1). */
export function stationary(P: number[][]): number[] {
  const k = P.length;
  // sistema A μ = b con A = (Pᵀ − I) y la última ecuación sustituida por Σ μ = 1
  const A: number[][] = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => P[j][i] - (i === j ? 1 : 0)));
  const b = new Array(k).fill(0);
  for (let j = 0; j < k; j++) A[k - 1][j] = 1;
  b[k - 1] = 1;
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    [b[c], b[piv]] = [b[piv], b[c]];
    const d = A[c][c] || 1e-12;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = A[r][c] / d;
      for (let j = c; j < k; j++) A[r][j] -= f * A[c][j];
      b[r] -= f * b[c];
    }
  }
  const mu = b.map((v, i) => v / (A[i][i] || 1e-12));
  const s = mu.reduce((a, x) => a + Math.max(0, x), 0);
  return mu.map((x) => Math.max(0, x) / s);
}

/** Tasa de entropía de una cadena de Markov estacionaria: Σ_i μ_i H(P_i·), en bits. */
export function markovRate(P: number[][], mu: number[]): number {
  return P.reduce((s, row, i) => s + mu[i] * entBits(row), 0);
}

/** Matriz 2×2 desde a = P(1|0), b = P(0|1). */
export const chain2 = (a: number, b: number): number[][] => [
  [1 - a, a],
  [b, 1 - b],
];

/** Matriz k×k cíclica: se queda con prob. s_i y reparte el resto entre «siguiente» (fracción r_i) y «anterior». */
export function chainRing(s: number[], r: number[]): number[][] {
  const k = s.length;
  return s.map((si, i) => {
    const row = new Array(k).fill(0);
    row[i] += si;
    row[(i + 1) % k] += (1 - si) * r[i];
    row[(i + k - 1) % k] += (1 - si) * (1 - r[i]);
    return row;
  });
}
