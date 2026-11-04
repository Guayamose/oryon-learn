/*
  Utilidades compartidas de los interactivos de m12-l12 (PPCA y análisis factorial).
  Todo es determinista: las nubes salen de rng(seed) del kit y los dígitos, de m12/l10/digitsData (sklearn load_digits).
*/
import type { CSSProperties } from 'react';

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

export const zeros = (n: number, m: number): Mat => Array.from({ length: n }, () => new Array(m).fill(0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const dotv = (a: Vec, b: Vec) => a.reduce((s, v, i) => s + v * b[i], 0);
export const matVec = (A: Mat, x: Vec): Vec => A.map((row) => dotv(row, x));
export const transposeM = (A: Mat): Mat => A[0].map((_, j) => A.map((row) => row[j]));
export const matMulM = (A: Mat, B: Mat): Mat => {
  const m = B[0].length;
  const out = zeros(A.length, m);
  for (let i = 0; i < A.length; i++) for (let k = 0; k < B.length; k++) {
    const a = A[i][k];
    if (a === 0) continue;
    for (let j = 0; j < m; j++) out[i][j] += a * B[k][j];
  }
  return out;
};
export const addM = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((v, j) => v + B[i][j]));
export const subM = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((v, j) => v - B[i][j]));
export const scaleM = (A: Mat, s: number): Mat => A.map((r) => r.map((v) => v * s));

/** Inversa por Gauss-Jordan con pivote parcial (matrices pequeñas). */
export function invM(A: Mat): Mat {
  const n = A.length;
  const a = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
    [a[c], a[piv]] = [a[piv], a[c]];
    const d = a[c][c] || 1e-300;
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c];
      if (f === 0) continue;
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((r) => r.slice(n));
}

/** log det de una matriz simétrica definida positiva (Cholesky). */
export function logDetSPD(A: Mat): number {
  const n = A.length;
  const L = zeros(n, n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let v = A[i][j];
      for (let k = 0; k < j; k++) v -= L[i][k] * L[j][k];
      if (i === j) {
        L[i][i] = Math.sqrt(Math.max(v, 1e-300));
        s += 2 * Math.log(L[i][i]);
      } else L[i][j] = v / L[j][j];
    }
  }
  return s;
}

/**
 * Autovalores y autovectores de una matriz simétrica (Jacobi cíclico).
 * `values` en orden decreciente y `vectors[i]` el autovector i (fila), con la entrada de mayor valor absoluto positiva.
 */
export function eigSym(A: Mat): { values: number[]; vectors: Mat } {
  const n = A.length;
  const a = A.map((r) => r.slice());
  const V = eye(n);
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

/** Covarianza empírica con divisor n de una nube (filas = puntos) tras restar su media. */
export function sampleCov(X: Mat): { mean: Vec; S: Mat } {
  const n = X.length;
  const p = X[0].length;
  const mean = new Array(p).fill(0);
  for (const x of X) for (let j = 0; j < p; j++) mean[j] += x[j] / n;
  const S = zeros(p, p);
  for (const x of X) for (let i = 0; i < p; i++) for (let j = i; j < p; j++) S[i][j] += ((x[i] - mean[i]) * (x[j] - mean[j])) / n;
  for (let i = 0; i < p; i++) for (let j = 0; j < i; j++) S[i][j] = S[j][i];
  return { mean, S };
}

/**
 * EM para análisis factorial sobre una matriz de covarianza muestral S (p x p), con k factores.
 * Paso E: G = (I + Wᵀ Ψ⁻¹ W)⁻¹, B = G Wᵀ Ψ⁻¹, E[zzᵀ] = G + B S Bᵀ. Paso M: W = S Bᵀ E[zzᵀ]⁻¹, Ψ = diag(S - W B S).
 * Devuelve W (p x k), Ψ (vector) y la log-verosimilitud media por observación (sin la constante).
 */
export function emFactorAnalysis(S: Mat, k: number, W0: Mat, psi0: Vec, iters = 300, floor = 1e-6): { W: Mat; psi: Vec; ll: number; its: number } {
  const p = S.length;
  let W = W0.map((r) => r.slice());
  let psi = psi0.slice();
  let ll = -Infinity;
  let its = 0;
  for (let it = 0; it < iters; it++) {
    const Wt = transposeM(W);
    const WtPinv = Wt.map((r) => r.map((v, j) => v / psi[j]));
    const G = invM(addM(eye(k), matMulM(WtPinv, W)));
    const B = matMulM(G, WtPinv);
    const Bt = transposeM(B);
    const Ezz = addM(G, matMulM(matMulM(B, S), Bt));
    const Wn = matMulM(matMulM(S, Bt), invM(Ezz));
    const WBS = matMulM(matMulM(Wn, B), S);
    psi = Array.from({ length: p }, (_, j) => Math.max(S[j][j] - WBS[j][j], floor));
    W = Wn;
    const C = addM(matMulM(W, transposeM(W)), diagM(psi));
    const lln = -0.5 * (logDetSPD(C) + traceOfProduct(invM(C), S));
    its = it + 1;
    if (Math.abs(lln - ll) < 1e-10) {
      ll = lln;
      break;
    }
    ll = lln;
  }
  return { W, psi, ll, its };
}

export const diagM = (d: Vec): Mat => d.map((v, i) => d.map((_, j) => (i === j ? v : 0)));
/** tr(A B) para A, B cuadradas. */
export function traceOfProduct(A: Mat, B: Mat): number {
  let s = 0;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < A.length; j++) s += A[i][j] * B[j][i];
  return s;
}

/** Log-verosimilitud gaussiana media por observación (sin la constante p/2 log 2π) para covarianza C y covarianza muestral S. */
export const gaussLL = (C: Mat, S: Mat) => -0.5 * (logDetSPD(C) + traceOfProduct(invM(C), S));
