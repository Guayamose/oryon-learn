/*
  Cuantización de color para m12-l02: codebooks k-means de varios tamaños y rejillas uniformes por canal, con su distorsión.
  El codebook se ajusta con k-means++ (3 siembras, la mejor) sobre un píxel de cada tres; la distorsión se mide sobre todos los píxeles
  con el codebook redondeado a bytes, que es exactamente lo que se dibuja.
*/
import { bestOf, type Rng } from './core';
import type { Img } from './scene';

export const KS = [2, 3, 4, 6, 8, 12, 16, 27, 32, 48, 64];
export const UNIFORM_L: Record<number, number> = { 8: 2, 27: 3, 64: 4 };

export interface Quantized {
  k: number;
  /** k x 3, bytes */
  codebook: Uint8Array;
  /** índice del codebook de cada píxel */
  labels: Uint16Array;
  /** error cuadrático medio por componente (0..255)^2 */
  mse: number;
  psnr: number;
  /** fracción de píxeles de cada entrada */
  share: Float64Array;
}

export function evaluate(img: Img, codebook: Uint8Array, k: number): Quantized {
  const n = img.w * img.h;
  const labels = new Uint16Array(n);
  const count = new Float64Array(k);
  let J = 0;
  for (let i = 0; i < n; i++) {
    let best = 0;
    let bd = Infinity;
    const r = img.rgb[3 * i];
    const g = img.rgb[3 * i + 1];
    const b = img.rgb[3 * i + 2];
    for (let c = 0; c < k; c++) {
      const d = (r - codebook[3 * c]) ** 2 + (g - codebook[3 * c + 1]) ** 2 + (b - codebook[3 * c + 2]) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    labels[i] = best;
    count[best]++;
    J += bd;
  }
  const mse = J / (3 * n);
  return { k, codebook, labels, mse, psnr: 10 * Math.log10((255 * 255) / Math.max(mse, 1e-9)), share: count.map((v) => v / n) as Float64Array };
}

export function kmeansCodebook(img: Img, k: number, rng: Rng): Quantized {
  const n = img.w * img.h;
  const m = Math.ceil(n / 3);
  const X = new Float64Array(m * 3);
  for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) X[3 * i + j] = img.rgb[3 * (3 * i) + j] ?? 0;
  const res = bestOf(X, m, 3, k, rng, 3, true, 60);
  const cb = new Uint8Array(3 * k);
  for (let i = 0; i < 3 * k; i++) cb[i] = Math.max(0, Math.min(255, Math.round(res.C[i])));
  return evaluate(img, cb, k);
}

export function uniformCodebook(img: Img, L: number): Quantized {
  const k = L ** 3;
  const cb = new Uint8Array(3 * k);
  let c = 0;
  for (let a = 0; a < L; a++) for (let b = 0; b < L; b++) for (let d = 0; d < L; d++) {
    cb[3 * c] = Math.round(((a + 0.5) * 256) / L);
    cb[3 * c + 1] = Math.round(((b + 0.5) * 256) / L);
    cb[3 * c + 2] = Math.round(((d + 0.5) * 256) / L);
    c++;
  }
  return evaluate(img, cb, k);
}
