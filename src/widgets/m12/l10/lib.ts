/*
  Utilidades compartidas de los interactivos de m12-l10 (PCA).
  Todo es determinista: las nubes salen de rng(seed) del kit; los dígitos, de digitsData.ts (sklearn load_digits).
*/
import type { CSSProperties } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/** Signo menos tipográfico en lecturas. */
export const minus = (s: string) => s.replace(/^-/, '−');
export const fx = (v: number, d = 2) => minus(v.toFixed(d));

export type Mat = number[][];
export type Vec = number[];

export const dotv = (a: Vec, b: Vec) => a.reduce((s, v, i) => s + v * b[i], 0);
export const normv = (a: Vec) => Math.sqrt(dotv(a, a));
export const matVec = (A: Mat, x: Vec): Vec => A.map((row) => dotv(row, x));
export const transposeM = (A: Mat): Mat => A[0].map((_, j) => A.map((row) => row[j]));
export const matMulM = (A: Mat, B: Mat): Mat => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));

/** Media de cada columna de una nube (filas = puntos). */
export const meanOf = (P: Mat): Vec => {
  const d = P[0].length;
  const m = new Array(d).fill(0);
  for (const p of P) for (let j = 0; j < d; j++) m[j] += p[j] / P.length;
  return m;
};

/** Centra una nube restando su media. */
export const centerM = (P: Mat): Mat => {
  const m = meanOf(P);
  return P.map((p) => p.map((v, j) => v - m[j]));
};

/** Covarianza empírica con divisor n de una nube ya centrada. */
export const covOfCentered = (P: Mat): Mat => {
  const d = P[0].length;
  const C: Mat = Array.from({ length: d }, () => new Array(d).fill(0));
  for (const p of P) for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) C[i][j] += (p[i] * p[j]) / P.length;
  return C;
};

/**
 * Autovalores y autovectores de una matriz simétrica por el método de Jacobi cíclico.
 * Devuelve los autovalores en orden decreciente y, en `vectors[i]`, el autovector i (fila) con la convención de signo
 * "la entrada de mayor valor absoluto es positiva".
 */
export function eigSym(A: Mat): { values: number[]; vectors: Mat } {
  const n = A.length;
  const a = A.map((r) => r.slice());
  const V: Mat = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off < 1e-26) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[j][j] - a[i][i]);
  const values = order.map((i) => a[i][i]);
  const vectors = order.map((i) => {
    const v = V.map((row) => row[i]);
    let big = 0;
    for (let k = 1; k < n; k++) if (Math.abs(v[k]) > Math.abs(v[big])) big = k;
    return v[big] < 0 ? v.map((x) => -x) : v;
  });
  return { values, vectors };
}

/** Nube gaussiana 2D centrada exactamente: desviaciones s1 y s2 a lo largo de dos ejes girados `angleDeg` grados. */
export function cloud2(seed: number, n: number, s1: number, s2: number, angleDeg: number): Mat {
  const g = rng(seed);
  const a = (angleDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const P: Mat = [];
  for (let i = 0; i < n; i++) {
    const u = g.normal(0, s1);
    const v = g.normal(0, s2);
    P.push([c * u - s * v, s * u + c * v]);
  }
  return centerM(P);
}

/** Matriz de rotación 3D a partir de guiñada, cabeceo y alabeo (en grados): R = Rz(yaw) Ry(pitch) Rx(roll). */
export function rot3(yaw: number, pitch: number, roll: number): Mat {
  const [a, b, c] = [yaw, pitch, roll].map((d) => (d * Math.PI) / 180);
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [
    [ca * cb, ca * sb * sc - sa * cc, ca * sb * cc + sa * sc],
    [sa * cb, sa * sb * sc + ca * cc, sa * sb * cc - ca * sc],
    [-sb, cb * sc, cb * cc],
  ];
}
