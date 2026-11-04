/*
  Aprendizaje online de diccionarios (Mairal, Bach, Ponce y Sapiro, 2010) sobre parches 8x8 de una imagen natural.
  Es el mismo algoritmo que la celda «Diccionario por bloques sobre parches» de la lección:
  - parches 8x8 tomados al azar (rng del kit) de la imagen de imageData.ts, con su media restada y divididos por
    la desviación típica s de 2000 parches de referencia;
  - códigos por FISTA (30 iteraciones, paso 1/L con L = ‖D‖₂²) para ½‖x − Dz‖² + λ‖z‖₁;
  - estadísticos acumulados A = Σ z zᵀ y B = Σ x zᵀ y una pasada de descenso por bloques sobre las columnas de D,
    cada una proyectada sobre la bola unidad.
*/
import { rng } from '@/widgets/kit';
import { IMG_B64, IMG_H, IMG_W } from './imageData';

export const P = 8;
export const DIM = P * P;

let IMG: Float64Array | null = null;
export function image(): Float64Array {
  if (IMG) return IMG;
  const bin = atob(IMG_B64);
  const out = new Float64Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) / 255;
  IMG = out;
  return out;
}

/** n parches centrados (filas de longitud 64), posiciones al azar con la semilla dada. */
export function samplePatches(n: number, g: ReturnType<typeof rng>): Float64Array {
  const im = image();
  const X = new Float64Array(n * DIM);
  for (let t = 0; t < n; t++) {
    const i = g.int(0, IMG_H - P);
    const j = g.int(0, IMG_W - P);
    let m = 0;
    for (let a = 0; a < P; a++) for (let b = 0; b < P; b++) m += im[(i + a) * IMG_W + j + b];
    m /= DIM;
    for (let a = 0; a < P; a++) for (let b = 0; b < P; b++) X[t * DIM + a * P + b] = im[(i + a) * IMG_W + j + b] - m;
  }
  return X;
}

const softT = (x: number, t: number) => (x > t ? x - t : x < -t ? x + t : 0);

/** Mayor autovalor de G (K×K, simétrica semidefinida) por iteración de potencias. */
function lmax(G: Float64Array, K: number): number {
  let v = new Float64Array(K).fill(1 / Math.sqrt(K));
  let lam = 0;
  for (let it = 0; it < 60; it++) {
    const w = new Float64Array(K);
    for (let i = 0; i < K; i++) {
      let s = 0;
      for (let j = 0; j < K; j++) s += G[i * K + j] * v[j];
      w[i] = s;
    }
    let n = 0;
    for (let i = 0; i < K; i++) n += w[i] * w[i];
    n = Math.sqrt(n) || 1;
    lam = n;
    for (let i = 0; i < K; i++) w[i] /= n;
    v = w;
  }
  return lam;
}

/** Códigos FISTA de las n filas de X con el diccionario D (64×K, por filas). Devuelve Z (n×K). */
export function fista(D: Float64Array, K: number, X: Float64Array, n: number, lam: number, iters: number): Float64Array {
  const G = new Float64Array(K * K);
  for (let p = 0; p < DIM; p++) for (let i = 0; i < K; i++) {
    const v = D[p * K + i];
    for (let j = 0; j < K; j++) G[i * K + j] += v * D[p * K + j];
  }
  const L = lmax(G, K) * 1.0001;
  const DX = new Float64Array(n * K);
  for (let t = 0; t < n; t++) for (let p = 0; p < DIM; p++) {
    const x = X[t * DIM + p];
    for (let j = 0; j < K; j++) DX[t * K + j] += x * D[p * K + j];
  }
  let Z = new Float64Array(n * K);
  let Y = new Float64Array(n * K);
  let tk = 1;
  for (let it = 0; it < iters; it++) {
    const Zn = new Float64Array(n * K);
    for (let t = 0; t < n; t++)
      for (let j = 0; j < K; j++) {
        let g = -DX[t * K + j];
        for (let l = 0; l < K; l++) g += Y[t * K + l] * G[l * K + j];
        Zn[t * K + j] = softT(Y[t * K + j] - g / L, lam / L);
      }
    const tn = (1 + Math.sqrt(1 + 4 * tk * tk)) / 2;
    const beta = (tk - 1) / tn;
    const Yn = new Float64Array(n * K);
    for (let i = 0; i < n * K; i++) Yn[i] = Zn[i] + beta * (Zn[i] - Z[i]);
    Z = Zn;
    Y = Yn;
    tk = tn;
  }
  return Z;
}

/** Coste medio ½‖x − Dz‖² + λ‖z‖₁ y fracción de coeficientes no nulos. */
export function objective(D: Float64Array, K: number, X: Float64Array, n: number, lam: number) {
  const Z = fista(D, K, X, n, lam, 30);
  let f = 0;
  let nz = 0;
  for (let t = 0; t < n; t++) {
    for (let p = 0; p < DIM; p++) {
      let y = 0;
      for (let j = 0; j < K; j++) y += D[p * K + j] * Z[t * K + j];
      f += 0.5 * (X[t * DIM + p] - y) ** 2;
    }
    for (let j = 0; j < K; j++) {
      f += lam * Math.abs(Z[t * K + j]);
      if (Z[t * K + j] !== 0) nz++;
    }
  }
  return { f: f / n, nnz: nz / n };
}

export interface Learner {
  K: number;
  lam: number;
  D: Float64Array;
  A: Float64Array;
  B: Float64Array;
  g: ReturnType<typeof rng>;
  s: number;
  seen: number;
}

export function makeLearner(K: number, lam: number, s: number): Learner {
  const g0 = rng(2010);
  const D = new Float64Array(DIM * K);
  for (let i = 0; i < D.length; i++) D[i] = g0.normal();
  for (let j = 0; j < K; j++) {
    let n = 0;
    for (let p = 0; p < DIM; p++) n += D[p * K + j] ** 2;
    n = Math.sqrt(n);
    for (let p = 0; p < DIM; p++) D[p * K + j] /= n;
  }
  return { K, lam, D, A: new Float64Array(K * K), B: new Float64Array(DIM * K), g: rng(7), s, seen: 0 };
}

/** Un minilote: códigos, estadísticos y una pasada por bloques sobre las columnas del diccionario. */
export function stepBatch(S: Learner, batch: number) {
  const { K, D, A, B } = S;
  const X = samplePatches(batch, S.g);
  for (let i = 0; i < X.length; i++) X[i] /= S.s;
  const Z = fista(D, K, X, batch, S.lam, 30);
  for (let t = 0; t < batch; t++)
    for (let i = 0; i < K; i++) {
      const zi = Z[t * K + i];
      if (zi === 0) continue;
      for (let j = 0; j < K; j++) A[i * K + j] += zi * Z[t * K + j];
      for (let p = 0; p < DIM; p++) B[p * K + i] += X[t * DIM + p] * zi;
    }
  for (let j = 0; j < K; j++) {
    const ajj = A[j * K + j];
    if (ajj < 1e-10) continue;
    const u = new Float64Array(DIM);
    let nrm = 0;
    for (let p = 0; p < DIM; p++) {
      let da = 0;
      for (let l = 0; l < K; l++) da += D[p * K + l] * A[l * K + j];
      u[p] = D[p * K + j] + (B[p * K + j] - da) / ajj;
      nrm += u[p] * u[p];
    }
    const sc = Math.max(1, Math.sqrt(nrm));
    for (let p = 0; p < DIM; p++) D[p * K + j] = u[p] / sc;
  }
  S.seen += batch;
}

/** Desviación típica de referencia de 2000 parches centrados (semilla 1). */
export function refScale(): number {
  const X = samplePatches(2000, rng(1));
  let s = 0;
  for (const v of X) s += v * v;
  return Math.sqrt(s / X.length);
}
