/*
  Utilidades de los interactivos de m12-l20 (representaciones y aprendizaje autosupervisado): decodificación de los datos
  precalculados, representaciones y sonda lineal de la figura de eficiencia en etiquetas, y piezas de presentación.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';
import { N_TRAIN, DIGIT_PIXELS, DIGIT_LABELS, PCA_MEAN, PCA_COMPONENTS, NMF_SCALE, NMF_CODES, KMEANS_CENTERS } from './digitsData';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Presentación                                                        */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return h(
    'text',
    {
      x,
      y,
      textAnchor: anchor,
      style: { fontFamily: 'var(--font-sans)', fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' },
    },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Imágenes                                                            */
/* ------------------------------------------------------------------ */

/** Decodifica una imagen 28x28 en hexadecimal (2 caracteres por píxel) a valores en [0, 1]. */
export function decodeHexImage(s: string): Float32Array {
  const out = new Float32Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16) / 255;
  return out;
}

/* ------------------------------------------------------------------ */
/* Dígitos y representaciones (figura de eficiencia en etiquetas)      */
/* ------------------------------------------------------------------ */

export const N_DIGITS = DIGIT_LABELS.length;

export function digitPixels(): Float64Array[] {
  const rows: Float64Array[] = [];
  for (let i = 0; i < N_DIGITS; i++) {
    const r = new Float64Array(64);
    for (let j = 0; j < 64; j++) r[j] = parseInt(DIGIT_PIXELS[i * 64 + j], 17);
    rows.push(r);
  }
  return rows;
}

export function digitLabels(): number[] {
  return Array.from(DIGIT_LABELS, (c) => Number(c));
}

export type RepKey = 'pix' | 'pca' | 'nmf' | 'rp' | 'km';
export const REP_LABEL: Record<RepKey, string> = {
  pix: 'Píxeles (64)',
  pca: 'PCA',
  nmf: 'NMF (16)',
  rp: 'Proyección aleatoria',
  km: 'k-means triangular (64)',
};

/** Matriz de representaciones (una fila por imagen) para cada tipo; `k` es la dimensión de PCA y de la proyección aleatoria. */
export function buildReps(k: number): Record<RepKey, Float64Array[]> {
  const pix = digitPixels();
  const pca = pix.map((x) => {
    const z = new Float64Array(k);
    for (let c = 0; c < k; c++) {
      let s = 0;
      for (let j = 0; j < 64; j++) s += (x[j] - PCA_MEAN[j]) * PCA_COMPONENTS[c * 64 + j];
      z[c] = s;
    }
    return z;
  });
  const nmf = pix.map((_, i) => {
    const z = new Float64Array(16);
    for (let c = 0; c < 16; c++) {
      const t = NMF_CODES.slice(2 * (i * 16 + c), 2 * (i * 16 + c) + 2);
      z[c] = ((parseInt(t[0], 36) * 36 + parseInt(t[1], 36)) / 1295) * NMF_SCALE;
    }
    return z;
  });
  const g = rng(7);
  const R: number[][] = Array.from({ length: 64 }, () => Array.from({ length: k }, () => g.normal() / Math.sqrt(k)));
  const rp = pix.map((x) => {
    const z = new Float64Array(k);
    for (let j = 0; j < 64; j++) if (x[j] !== 0) for (let c = 0; c < k; c++) z[c] += x[j] * R[j][c];
    return z;
  });
  const km = pix.map((x) => {
    const d = new Float64Array(64);
    let mean = 0;
    for (let a = 0; a < 64; a++) {
      let s = 0;
      for (let j = 0; j < 64; j++) {
        const t = x[j] - KMEANS_CENTERS[a * 64 + j];
        s += t * t;
      }
      d[a] = Math.sqrt(s);
      mean += d[a] / 64;
    }
    for (let a = 0; a < 64; a++) d[a] = Math.max(0, mean - d[a]);
    return d;
  });
  return { pix, pca, nmf, rp, km };
}

function solveSPD(A: Float64Array, d: number, B: Float64Array, m: number): Float64Array {
  // Cholesky A = L L^T (A simétrica definida positiva, d x d) y resolución de A X = B (B: d x m)
  const L = new Float64Array(d * d);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * d + j];
      for (let t = 0; t < j; t++) s -= L[i * d + t] * L[j * d + t];
      L[i * d + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * d + j];
    }
  }
  const X = new Float64Array(d * m);
  for (let c = 0; c < m; c++) {
    const y = new Float64Array(d);
    for (let i = 0; i < d; i++) {
      let s = B[i * m + c];
      for (let t = 0; t < i; t++) s -= L[i * d + t] * y[t];
      y[i] = s / L[i * d + i];
    }
    for (let i = d - 1; i >= 0; i--) {
      let s = y[i];
      for (let t = i + 1; t < d; t++) s -= L[t * d + i] * X[t * m + c];
      X[i * m + c] = s / L[i * d + i];
    }
  }
  return X;
}

/** Pesos de la sonda lineal de mínimos cuadrados regularizada (una columna por clase, con sesgo en la última fila). */
function ridgeFit(A: Float64Array[], y: number[], lam: number): Float64Array {
  const n = A.length;
  const d = A[0].length + 1;
  const G = new Float64Array(d * d);
  const B = new Float64Array(d * 10);
  for (let i = 0; i < n; i++) {
    const a = A[i];
    for (let p = 0; p < d; p++) {
      const ap = p < d - 1 ? a[p] : 1;
      B[p * 10 + y[i]] += ap;
      for (let q = 0; q <= p; q++) G[p * d + q] += ap * (q < d - 1 ? a[q] : 1);
    }
  }
  for (let p = 0; p < d; p++) {
    for (let q = p + 1; q < d; q++) G[p * d + q] = G[q * d + p];
    G[p * d + p] += lam;
  }
  return solveSPD(G, d, B, 10);
}

function ridgeAcc(W: Float64Array, A: Float64Array[], y: number[]): number {
  const d = A[0].length + 1;
  let ok = 0;
  for (let i = 0; i < A.length; i++) {
    let best = -1;
    let bs = -Infinity;
    for (let c = 0; c < 10; c++) {
      let s = W[(d - 1) * 10 + c];
      for (let p = 0; p < d - 1; p++) s += A[i][p] * W[p * 10 + c];
      if (s > bs) {
        bs = s;
        best = c;
      }
    }
    if (best === y[i]) ok++;
  }
  return ok / A.length;
}

const LAMBDAS = [0.01, 0.1, 1, 10, 100];

/**
 * Sonda lineal de la figura: estandariza con las filas etiquetadas, elige la regularización por validación cruzada de 3
 * pliegues solo con esas etiquetas y mide la exactitud en el test (que no interviene en ninguna decisión).
 */
export function probeAccuracy(rep: Float64Array[], labels: number[], sub: number[], seed: number): number {
  const test = Array.from({ length: N_DIGITS - N_TRAIN }, (_, i) => N_TRAIN + i);
  const d = rep[0].length;
  const mu = new Float64Array(d);
  const sd = new Float64Array(d);
  for (const i of sub) for (let j = 0; j < d; j++) mu[j] += rep[i][j] / sub.length;
  for (const i of sub) for (let j = 0; j < d; j++) sd[j] += (rep[i][j] - mu[j]) ** 2 / sub.length;
  for (let j = 0; j < d; j++) sd[j] = Math.sqrt(sd[j]) + 1e-6;
  const z = (i: number) => Float64Array.from(rep[i], (v, j) => (v - mu[j]) / sd[j]);
  const A = sub.map(z);
  const y = sub.map((i) => labels[i]);
  const g = rng(1000 + seed);
  const order = shuffled(sub.length, g.uniform);
  const folds = sub.length >= 30 ? 3 : 2;
  let bestLam = LAMBDAS[0];
  let bestScore = -1;
  for (const lam of LAMBDAS) {
    let s = 0;
    for (let f = 0; f < folds; f++) {
      const va = order.filter((_, t) => t % folds === f);
      const fi = order.filter((_, t) => t % folds !== f);
      const W = ridgeFit(fi.map((i) => A[i]), fi.map((i) => y[i]), lam);
      s += ridgeAcc(W, va.map((i) => A[i]), va.map((i) => y[i])) / folds;
    }
    if (s > bestScore) {
      bestScore = s;
      bestLam = lam;
    }
  }
  const W = ridgeFit(A, y, bestLam);
  return ridgeAcc(W, test.map(z), test.map((i) => labels[i]));
}

/** Permutación aleatoria de 0..n-1 (Fisher-Yates) con un generador uniforme. */
export function shuffled(n: number, uniform: () => number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(uniform() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

/** Subconjunto aleatorio de `m` filas de entrenamiento (reproducible por semilla). */
export function subsetOf(m: number, seed: number): number[] {
  return shuffled(N_TRAIN, rng(500 + seed).uniform).slice(0, m);
}
