/*
  Utilidades compartidas por los interactivos de m07-l14 (teoría de la tasa-distorsión).
  Todo en bits (logaritmo en base 2). Convención 0 log 0 = 0.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;
export const log2 = (x: number) => Math.log(x) / Math.LN2;
export const xlog2x = (x: number) => (x > 0 ? -x * log2(x) : 0);
/** Entropía binaria en bits. */
export const h2 = (p: number) => xlog2x(p) + xlog2x(1 - p);
export const ent = (p: number[]) => p.reduce((s, v) => s + xlog2x(v), 0);

/* ------------------------------------------------------------------ */
/* Fuente de Bernoulli con distorsión de Hamming                       */
/* ------------------------------------------------------------------ */

/** R(D) = h2(p) − h2(D) para D < min(p, 1 − p); 0 a partir de ahí. */
export function rdBinary(p: number, D: number): number {
  const m = Math.min(p, 1 - p);
  if (D >= m) return 0;
  return Math.max(0, h2(p) - h2(Math.max(0, D)));
}

/** Canal de prueba óptimo hacia delante: Q(x̂ = 1 | x) para x = 0, 1, y la marginal r = P(X̂ = 1). */
export function binaryTestChannel(p: number, D: number) {
  const m = Math.min(p, 1 - p);
  if (D >= m) {
    // tasa cero: reproducir siempre el símbolo más probable
    const r = p > 0.5 ? 1 : 0;
    return { r, q10: r, q11: r };
  }
  const r = (p - D) / (1 - 2 * D);
  // P(X̂ = 1 | X = 0) = r D / (1 − p) y P(X̂ = 1 | X = 1) = r (1 − D) / p
  return { r, q10: (r * D) / (1 - p), q11: (r * (1 - D)) / p };
}

const bitsOf = (w: number, n: number) => Array.from({ length: n }, (_, i) => (w >> (n - 1 - i)) & 1);
const popcount = (v: number) => {
  let c = 0;
  while (v) {
    c += v & 1;
    v >>>= 1;
  }
  return c;
};

/**
 * Cuantizador por bloques de n bits con el diccionario dado: cada bloque se sustituye por la palabra más
 * cercana en Hamming y el índice se comprime con codificación entrópica ideal.
 * Devuelve la distorsión por bit y la tasa en bits por símbolo de la fuente.
 */
export function blockQuantizer(codewords: number[], n: number, p: number) {
  const mass = new Array(codewords.length).fill(0);
  let D = 0;
  for (let w = 0; w < 1 << n; w++) {
    const k = popcount(w);
    const prob = p ** k * (1 - p) ** (n - k);
    let best = 0;
    let bd = Infinity;
    codewords.forEach((c, i) => {
      const dd = popcount(c ^ w);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    mass[best] += prob;
    D += prob * bd;
  }
  return { D: D / n, R: ent(mass) / n };
}

/** Las 16 palabras del código de Hamming (7, 4). */
export const HAMMING74: number[] = (() => {
  const G = [
    [1, 0, 0, 0, 1, 1, 0],
    [0, 1, 0, 0, 1, 0, 1],
    [0, 0, 1, 0, 0, 1, 1],
    [0, 0, 0, 1, 1, 1, 1],
  ];
  const out: number[] = [];
  for (let m = 0; m < 16; m++) {
    const msg = bitsOf(m, 4);
    let w = 0;
    for (let j = 0; j < 7; j++) {
      let b = 0;
      for (let i = 0; i < 4; i++) b ^= msg[i] & G[i][j];
      w = (w << 1) | b;
    }
    out.push(w);
  }
  return out;
})();

/* ------------------------------------------------------------------ */
/* Gaussianas y llenado de agua inverso                                */
/* ------------------------------------------------------------------ */

/** Reparto de distorsión para el nivel θ: D_i = min(θ, σ_i²), R_i = ½ log(σ_i² / D_i). */
export function waterFill(vars: number[], theta: number) {
  const Di = vars.map((v) => Math.min(theta, v));
  const Ri = vars.map((v, i) => (Di[i] > 0 ? 0.5 * log2(v / Di[i]) : Infinity));
  return { Di, Ri, D: Di.reduce((s, v) => s + v, 0), R: Ri.reduce((s, v) => s + v, 0) };
}

/** Nivel θ que da distorsión total D (bisección; 0 < D < Σ σ_i²). */
export function thetaForD(vars: number[], D: number): number {
  const tot = vars.reduce((s, v) => s + v, 0);
  if (D >= tot) return Math.max(...vars);
  let lo = 0;
  let hi = Math.max(...vars);
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2;
    if (waterFill(vars, mid).D < D) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ */
/* Blahut-Arimoto para R(D)                                            */
/* ------------------------------------------------------------------ */

export interface BaResult {
  R: number;
  D: number;
  /** cota inferior de R(D) en la distorsión D alcanzada */
  L: number;
  Q: number[][];
  q: number[];
  it: number;
}

/**
 * Blahut-Arimoto para el lagrangiano I(X; X̂) + β E[d]. p: fuente; d: matriz de distorsión (filas x, columnas x̂).
 * Parte de q uniforme y para cuando I − L < tol, con L = −βD − Σ_x p(x) log Z(x) − log max_x̂ c(x̂).
 */
export function baRD(p: number[], d: number[][], beta: number, tol = 1e-7, maxIter = 20000): BaResult {
  const n = p.length;
  const m = d[0].length;
  const A = d.map((row) => row.map((v) => 2 ** (-beta * v)));
  let q = new Array(m).fill(1 / m);
  let res: BaResult = { R: 0, D: 0, L: 0, Q: [], q, it: 0 };
  for (let k = 0; k < maxIter; k++) {
    const Z = A.map((row) => row.reduce((s, v, j) => s + v * q[j], 0));
    const Q = A.map((row, x) => row.map((v, j) => (v * q[j]) / Z[x]));
    const c = new Array(m).fill(0);
    for (let x = 0; x < n; x++) for (let j = 0; j < m; j++) c[j] += (p[x] * A[x][j]) / Z[x];
    const qn = q.map((v, j) => v * c[j]);
    let D = 0;
    let I = 0;
    let lz = 0;
    for (let x = 0; x < n; x++) {
      lz += p[x] > 0 ? p[x] * log2(Z[x]) : 0;
      for (let j = 0; j < m; j++) {
        const w = p[x] * Q[x][j];
        D += w * d[x][j];
        if (w > 0 && qn[j] > 0) I += w * log2(Q[x][j] / qn[j]);
      }
    }
    const L = -beta * D - lz - log2(Math.max(...c));
    res = { R: Math.max(0, I), D, L, Q, q: qn, it: k + 1 };
    if (I - L < tol) break;
    q = qn;
  }
  return res;
}

/** β espaciados logarítmicamente. */
export function logspace(a: number, b: number, n: number) {
  return Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1)));
}
