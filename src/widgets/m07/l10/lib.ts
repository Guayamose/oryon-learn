/*
  Utilidades compartidas por los interactivos de m07-l10 (el teorema de codificación de canal).
  Todo en bits (logaritmo en base 2). Los vectores binarios de longitud n ≤ 20 se guardan como enteros:
  el bit i (desde 0) es la posición i + 1 del texto.
*/
import { createElement, type CSSProperties } from 'react';
import { r2, num as kitNum, usePlot, type Vec2 } from '@/widgets/kit';

export const px = r2;
export const num = kitNum;

export const log2 = (x: number) => Math.log(x) / Math.LN2;
const xlog2x = (x: number) => (x > 0 ? -x * log2(x) : 0);
/** Entropía binaria en bits. */
export const h2 = (p: number) => xlog2x(p) + xlog2x(1 - p);
/** Capacidad del canal binario simétrico. */
export const capBSC = (e: number) => 1 - h2(e);

/** Inversa de h2 en [0, 1/2] por bisección. */
export function h2inv(y: number): number {
  if (y <= 0) return 0;
  if (y >= 1) return 0.5;
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (h2(m) < y) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/* ------------------------------ combinatoria en escala logarítmica ------------------------------ */

const NMAX = 2100;
const LF = new Float64Array(NMAX + 1);
for (let i = 1; i <= NMAX; i++) LF[i] = LF[i - 1] + Math.log(i);

/** ln C(n, k). */
export const lnBinom = (n: number, k: number) => (k < 0 || k > n ? -Infinity : LF[n] - LF[k] - LF[n - k]);

/** ln Σ exp(a_i) sin desbordamiento. */
export function lse(a: number[]): number {
  let m = -Infinity;
  for (const v of a) if (v > m) m = v;
  if (m === -Infinity) return -Infinity;
  let s = 0;
  for (const v of a) s += Math.exp(v - m);
  return m + Math.log(s);
}

/** ln Pr(a ≤ Bin(n, p) ≤ b). */
export function lnBinomRange(n: number, a: number, b: number, p: number): number {
  const lo = Math.max(0, a);
  const hi = Math.min(n, b);
  if (lo > hi) return -Infinity;
  const lp = Math.log(p);
  const lq = Math.log1p(-p);
  const t: number[] = [];
  for (let k = lo; k <= hi; k++) t.push(lnBinom(n, k) + (k > 0 ? k * lp : 0) + (n - k > 0 ? (n - k) * lq : 0));
  return lse(t);
}

/** log2 del volumen de la bola de Hamming de radio r en {0,1}^n: Σ_{k ≤ r} C(n, k). */
export function log2Ball(n: number, r: number): number {
  const t: number[] = [];
  for (let k = 0; k <= Math.min(n, r); k++) t.push(lnBinom(n, k));
  return lse(t) / Math.LN2;
}

/* ------------------------------ codificación aleatoria con decodificador de bola ------------------------------ */

export interface BallStats {
  n: number;
  /** radio de decodificación ⌊n(ε + δ)⌋ */
  r: number;
  /** log2 V(n, r) */
  log2V: number;
  /** Pr(peso del ruido > r) */
  pOut: number;
  /** Pr(peso del ruido ≤ r) */
  pIn: number;
}

export function ballStats(n: number, eps: number, delta: number): BallStats {
  const r = Math.min(n, Math.floor(n * (eps + delta) + 1e-9));
  const lnOut = lnBinomRange(n, r + 1, n, eps);
  const pOut = Math.exp(lnOut);
  return { n, r, log2V: log2Ball(n, r), pOut, pIn: 1 - pOut };
}

/**
 * log2 de la cobertura media ρ = (M − 1) V(n, r) / 2^n con M = 2^{nR}: número esperado de palabras de código ajenas
 * dentro de la bola de radio r alrededor de lo recibido.
 */
export function log2Rho(b: BallStats, R: number): number {
  const nR = b.n * R;
  if (nR < 1e-9) return -Infinity;
  const log2M1 = nR + log2(-Math.expm1(-nR * Math.LN2));
  return log2M1 + b.log2V - b.n;
}

/**
 * Probabilidad de error exacta, promediada sobre el código aleatorio, del decodificador «la única palabra de código a
 * distancia ≤ r de y»: falla si el ruido pesa más de r o si alguna de las otras M − 1 palabras (uniformes e
 * independientes) cae en la bola de y. Pe = Pout + Pin (1 − (1 − V/2^n)^{M−1}).
 */
export function perrRandom(b: BallStats, R: number): number {
  const nR = b.n * R;
  if (nR < 1e-9) return b.pOut;
  const v = 2 ** (b.log2V - b.n);
  const lnM1 = (nR + log2(-Math.expm1(-nR * Math.LN2))) * Math.LN2;
  const lnNegLog = v < 1e-8 ? (b.log2V - b.n) * Math.LN2 : Math.log(-Math.log1p(-v));
  const L = lnM1 + lnNegLog;
  const miss = -Math.expm1(-Math.exp(L));
  return Math.min(1, b.pOut + b.pIn * miss);
}

/* ------------------------------ códigos lineales binarios ------------------------------ */

export const popcount = (x: number) => {
  let c = 0;
  let v = x >>> 0;
  while (v) {
    v &= v - 1;
    c++;
  }
  return c;
};

export interface LinCode {
  name: string;
  n: number;
  k: number;
  /** cols[i] = síndrome de un error en la posición i (columna i de H como entero de n − k bits) */
  cols: number[];
  /** máscara de las posiciones de datos */
  dataMask: number;
}

/** Hamming (2^m − 1, 2^m − 1 − m): la columna i de H es i + 1 en binario; los datos van en las posiciones que no son potencia de 2. */
export function hammingCode(m: number): LinCode {
  const n = 2 ** m - 1;
  const cols = Array.from({ length: n }, (_, i) => i + 1);
  let dataMask = 0;
  for (let i = 0; i < n; i++) if (((i + 1) & i) !== 0) dataMask |= 1 << i;
  return { name: `Hamming (${n}, ${n - m})`, n, k: n - m, cols, dataMask };
}

/** Código lineal sistemático aleatorio G = [I_k | P], H = [Pᵀ | I_{n−k}], con semilla. */
export function randomLinearCode(n: number, k: number, uniform: () => number): LinCode {
  const m = n - k;
  const cols: number[] = [];
  for (let i = 0; i < k; i++) cols.push(Math.floor(uniform() * 2 ** m));
  for (let j = 0; j < m; j++) cols.push(1 << j);
  return { name: `aleatorio (${n}, ${k})`, n, k, cols, dataMask: (1 << k) - 1 };
}

export interface DecodeProfile {
  /** bitW[w] = Σ sobre errores de peso w de (bits de datos erróneos tras decodificar) / k */
  bitW: Float64Array;
  /** blockW[w] = número de errores de peso w que el decodificador no corrige */
  blockW: Float64Array;
  /** distancia mínima del código */
  dmin: number;
}

/**
 * Decodificación por síndrome con líder de coclase de peso mínimo (máxima verosimilitud en el BSC con ε < 1/2),
 * enumerando los 2^n patrones de error. Para un código lineal el resultado no depende de la palabra enviada.
 */
export function decodeProfile(code: LinCode): DecodeProfile {
  const { n, k, cols, dataMask } = code;
  const N = 1 << n;
  const syn = new Int32Array(N);
  const S = 1 << (n - k);
  const leader = new Int32Array(S).fill(-1);
  const leaderW = new Int32Array(S).fill(99);
  let dmin = n + 1;
  for (let e = 1; e < N; e++) {
    const low = e & -e;
    const idx = 31 - Math.clz32(low);
    syn[e] = syn[e ^ low] ^ cols[idx];
    if (syn[e] === 0) dmin = Math.min(dmin, popcount(e));
  }
  leader[0] = 0;
  leaderW[0] = 0;
  for (let e = 1; e < N; e++) {
    const s = syn[e];
    const w = popcount(e);
    if (w < leaderW[s]) {
      leaderW[s] = w;
      leader[s] = e;
    }
  }
  const bitW = new Float64Array(n + 1);
  const blockW = new Float64Array(n + 1);
  for (let e = 0; e < N; e++) {
    const res = e ^ leader[syn[e]];
    const w = popcount(e);
    if (res) {
      blockW[w] += 1;
      bitW[w] += popcount(res & dataMask) / k;
    }
  }
  return { bitW, blockW, dmin: dmin > n ? n : dmin };
}

/** Σ_w A_w ε^w (1 − ε)^{n − w}. */
export function evalProfile(A: Float64Array, n: number, eps: number): number {
  let s = 0;
  for (let w = 0; w <= n; w++) if (A[w] > 0) s += A[w] * eps ** w * (1 - eps) ** (n - w);
  return s;
}

/** Error por bit (= por bloque) del código de repetición de longitud impar N con voto por mayoría. */
export function repetitionError(N: number, eps: number): number {
  return Math.exp(lnBinomRange(N, (N + 1) / 2, N, eps));
}

/* ------------------------------ Hamming (7,4) ------------------------------ */

/** Posiciones (desde 1) de los datos y de la paridad en Hamming (7,4) con H de columnas 1..7. */
export const H74_DATA = [3, 5, 6, 7];
export const H74_PARITY = [1, 2, 4];

/** Codifica 4 bits de datos (d1..d4) en una palabra de 7 bits (array de 0/1, índice 0 = posición 1). */
export function encode74(d: number[]): number[] {
  const c = new Array(7).fill(0);
  H74_DATA.forEach((pos, i) => (c[pos - 1] = d[i]));
  for (const p of H74_PARITY) {
    let s = 0;
    for (let pos = 1; pos <= 7; pos++) if (pos !== p && pos & p) s ^= c[pos - 1];
    c[p - 1] = s;
  }
  return c;
}

/** Síndrome (s1, s2, s3) de una palabra: s_j = paridad de las posiciones cuyo bit j vale 1. */
export function syndrome74(r: number[]): [number, number, number] {
  const s: number[] = [0, 0, 0];
  for (let pos = 1; pos <= 7; pos++) for (let j = 0; j < 3; j++) if (pos & (1 << j)) s[j] ^= r[pos - 1];
  return s as [number, number, number];
}

/* ------------------------------ dibujo ------------------------------ */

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
        fontSize: 11,
        fontWeight: 500,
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

/** Potencia de 2 legible: 2^x con x redondeado, o el número si es pequeño. */
export function pow2Text(x: number): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '0';
  if (x < 13) return String(Math.round(2 ** x));
  return `2^${Math.round(x)}`;
}
