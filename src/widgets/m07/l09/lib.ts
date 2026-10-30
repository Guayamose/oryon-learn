/*
  Utilidades compartidas por los interactivos de m07-l09 (canales discretos y capacidad).
  Todo en bits (logaritmo en base 2). Un canal es una matriz W de filas estocásticas: W[x][y] = W(y | x).
  Convenciones: 0 log 0 = 0 y p log(p/0) = +∞ si p > 0.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

export const log2 = (x: number) => Math.log(x) / Math.LN2;

/** −x log2 x con 0 log 0 = 0. */
export const xlog2x = (x: number) => (x > 0 ? -x * log2(x) : 0);

/** Entropía binaria en bits. */
export const h2 = (p: number) => xlog2x(p) + xlog2x(1 - p);

export type Mat = number[][];

/** Entropía de un vector de probabilidades, en bits. */
export function ent(p: number[]): number {
  let s = 0;
  for (const v of p) s += xlog2x(v);
  return s;
}

/** Distribución de salida q = p W. */
export function outDist(p: number[], W: Mat): number[] {
  const m = W[0].length;
  const q = new Array(m).fill(0);
  for (let x = 0; x < W.length; x++) for (let y = 0; y < m; y++) q[y] += p[x] * W[x][y];
  return q;
}

/** D(W(·|x) ‖ q) en bits para una fila; Infinity si q prohíbe algo que la fila produce. */
export function klRow(row: number[], q: number[]): number {
  let s = 0;
  for (let y = 0; y < row.length; y++) {
    if (row[y] > 0) {
      if (q[y] <= 0) return Infinity;
      s += row[y] * log2(row[y] / q[y]);
    }
  }
  return Math.max(0, s);
}

/** Vector (D(W(·|x) ‖ q))_x. */
export const rowKLs = (W: Mat, q: number[]): number[] => W.map((r) => klRow(r, q));

/** H(Y | X) = Σ p(x) H(W(·|x)). */
export function condEnt(p: number[], W: Mat): number {
  let s = 0;
  for (let x = 0; x < W.length; x++) s += p[x] * ent(W[x]);
  return s;
}

/** I(X;Y) = Σ p(x) D(W(·|x) ‖ q) = H(Y) − H(Y|X). */
export function mutualInfo(p: number[], W: Mat): number {
  const q = outDist(p, W);
  let s = 0;
  for (let x = 0; x < W.length; x++) if (p[x] > 0) s += p[x] * klRow(W[x], q);
  return Math.max(0, s);
}

export interface BAStep {
  p: number[];
  q: number[];
  /** D(W(·|x) ‖ q_k) para cada entrada */
  D: number[];
  /** I(p_k) */
  I: number;
  /** cota inferior L_k = log2 Σ p_k(x) 2^{D_x} (≥ I(p_k), ≤ C) */
  L: number;
  /** cota superior U_k = max_x D_x (≥ C) */
  U: number;
}

/** Un paso de Blahut-Arimoto desde p: devuelve las cantidades de p y la siguiente distribución. */
export function baStep(p: number[], W: Mat): { step: BAStep; next: number[] } {
  const q = outDist(p, W);
  const D = rowKLs(W, q);
  let I = 0;
  let sum = 0;
  const w = D.map((d, x) => {
    const v = p[x] > 0 ? p[x] * 2 ** d : 0;
    sum += v;
    return v;
  });
  for (let x = 0; x < W.length; x++) if (p[x] > 0) I += p[x] * D[x];
  const L = log2(sum);
  const U = Math.max(...D);
  return { step: { p, q, D, I, L, U }, next: w.map((v) => v / sum) };
}

/** Trayectoria de Blahut-Arimoto: n+1 estados (k = 0..n) desde p0. */
export function runBA(W: Mat, p0: number[], n: number): BAStep[] {
  const out: BAStep[] = [];
  let p = p0;
  for (let k = 0; k <= n; k++) {
    const { step, next } = baStep(p, W);
    out.push(step);
    p = next;
  }
  return out;
}

/** Capacidad por Blahut-Arimoto con parada por la brecha entre cotas. */
export function capacity(W: Mat, tol = 1e-10, maxIter = 4000): { C: number; p: number[]; q: number[]; iters: number } {
  let p = W.map(() => 1 / W.length);
  let last: BAStep = baStep(p, W).step;
  let k = 0;
  for (; k < maxIter; k++) {
    const { step, next } = baStep(p, W);
    last = step;
    if (step.U - step.L < tol) break;
    p = next;
  }
  return { C: 0.5 * (last.L + last.U), p, q: last.q, iters: k };
}

/* ------------------------------ canales clásicos ------------------------------ */

export const bsc = (e: number): Mat => [
  [1 - e, e],
  [e, 1 - e],
];
/** Canal de borrado: salidas {0, e, 1}. */
export const bec = (a: number): Mat => [
  [1 - a, a, 0],
  [0, a, 1 - a],
];
/** Canal Z: el 0 siempre llega bien; el 1 se recibe como 0 con probabilidad d. */
export const zch = (d: number): Mat => [
  [1, 0],
  [d, 1 - d],
];
/** Canal binario asimétrico: a = P(Y=1 | X=0), b = P(Y=0 | X=1). */
export const asym = (a: number, b: number): Mat => [
  [1 - a, a],
  [b, 1 - b],
];

export const capBSC = (e: number) => 1 - h2(e);
export const capBEC = (a: number) => 1 - a;
export const capZ = (d: number) => (d >= 1 ? 0 : log2(1 + 2 ** (-h2(d) / (1 - d))));

/* ------------------------------ símplex de 3 resultados ------------------------------ */

export const H3 = Math.sqrt(3) / 2;
/** Barícentricas de un punto (x, y) en el triángulo equilátero de vértices (0,0), (1,0), (1/2, √3/2). */
export function bary(x: number, y: number): [number, number, number] {
  const c = y / H3;
  const b = x - c / 2;
  return [1 - b - c, b, c];
}
export function fromBary(p: number[]): [number, number] {
  return [p[1] + p[2] / 2, p[2] * H3];
}
/** Recorta a la parte no negativa y renormaliza (proyección tosca al símplex). */
export function clampSimplex(b: number[]): number[] {
  const c = b.map((x) => Math.max(0, x));
  const s = c.reduce((a, x) => a + x, 0);
  return s > 0 ? c.map((x) => x / s) : [1 / 3, 1 / 3, 1 / 3];
}
/** Proyecta al triángulo y pega a los bordes si está a menos de 0.012. */
export function constrainSimplex(pt: [number, number]): [number, number] {
  const b = clampSimplex(bary(pt[0], pt[1]));
  const snapped = b.map((x) => (x < 0.012 ? 0 : x));
  const s = snapped.reduce((a, x) => a + x, 0);
  return fromBary(snapped.map((x) => x / s));
}
/** Punto del plano → distribución (ceros exactos en los bordes). */
export function toDist(pt: [number, number]): number[] {
  const b = bary(...constrainSimplex(pt)).map((x) => (x < 1e-9 ? 0 : x));
  const s = b.reduce((a, x) => a + x, 0);
  return b.map((x) => x / s);
}
/** Normaliza a suma 1 (si la suma es 0, uniforme). */
export function normalize(w: number[]): number[] {
  const s = w.reduce((a, b) => a + b, 0);
  return s > 0 ? w.map((x) => x / s) : w.map(() => 1 / w.length);
}
/** Fija la celda (i, j) de una matriz de filas estocásticas a v y reparte el resto de la fila en proporción. */
export function setCell(W: Mat, i: number, j: number, v: number): Mat {
  const x = Math.min(1, Math.max(0, Math.round(v * 100) / 100));
  const rest = W[i].reduce((s, a, k) => (k === j ? s : s + a), 0);
  const n = W[i].length;
  const row = W[i].map((a, k) => {
    if (k === j) return x;
    if (rest > 1e-12) return (a / rest) * (1 - x);
    return (1 - x) / (n - 1);
  });
  return W.map((r, k) => (k === i ? row : r));
}
