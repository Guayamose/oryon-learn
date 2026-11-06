/*
  Utilidades de m13-l19 (cambio de distribución). Todo es explícito y determinista:
  densidades gaussianas, regresión logística poblacional sobre una rejilla y muestreo con rng(seed) del kit.
*/
import { rng } from '@/widgets/kit';

export const sigmoid = (t: number) => (t >= 0 ? 1 / (1 + Math.exp(-t)) : Math.exp(t) / (1 + Math.exp(t)));

/** Función de error: serie de Taylor para |x| < 0.5 y la aproximación de Chebyshev de erfc (Numerical Recipes, error relativo < 1.2e-7) fuera. */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  if (a < 0.5) {
    // serie de Taylor: precisa en el centro
    let term = a;
    let sum = a;
    for (let n = 1; n < 12; n++) {
      term *= (-a * a) / n;
      sum += term / (2 * n + 1);
    }
    return (s * 2 * sum) / Math.sqrt(Math.PI);
  }
  // aproximación de Chebyshev de erfc, precisa en las colas
  const z = a;
  const t = 1 / (1 + 0.5 * z);
  const y =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return s * (1 - y);
}
export const normCdf = (x: number, mu = 0, s = 1) => 0.5 * (1 + erf((x - mu) / (s * Math.SQRT2)));
export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

/** Inversa de una cdf monótona por bisección. */
export function invert(F: (x: number) => number, p: number, lo = -20, hi = 20): number {
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (lo + hi);
    if (F(m) < p) lo = m;
    else hi = m;
  }
  return 0.5 * (lo + hi);
}

/** Muestras normales estándar reproducibles. */
export function normals(seed: number, n: number): Float64Array {
  const r = rng(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = r.normal();
  return out;
}
export function uniforms(seed: number, n: number): Float64Array {
  const r = rng(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = r.uniform();
  return out;
}

/** Rejilla regular del cuadrado [-L, L]^2. */
export interface Grid {
  x1: Float64Array;
  x2: Float64Array;
  n: number;
}
export function makeGrid(L: number, step: number): Grid {
  const k = Math.round((2 * L) / step) + 1;
  const n = k * k;
  const x1 = new Float64Array(n);
  const x2 = new Float64Array(n);
  let i = 0;
  for (let a = 0; a < k; a++)
    for (let b = 0; b < k; b++) {
      x1[i] = -L + a * step;
      x2[i] = -L + b * step;
      i++;
    }
  return { x1, x2, n };
}

/**
 * Regresión logística poblacional con rasgos (1, x1, x2): minimiza
 *   sum_g mass[g] * CE(sigmoid(theta . phi(g)), soft[g])
 * por Newton con una pizca de ridge. Con mass = densidad de origen es el ERM poblacional en origen;
 * con mass = p_S * w = p_T es el ERM ponderado por importancia.
 */
export function popLogistic(g: Grid, mass: Float64Array, soft: Float64Array, iters = 25): [number, number, number] {
  let th: [number, number, number] = [0, 0, 0];
  let tot = 0;
  for (let i = 0; i < g.n; i++) tot += mass[i];
  for (let it = 0; it < iters; it++) {
    const gr = [0, 0, 0];
    const H = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < g.n; i++) {
      const m = mass[i] / tot;
      if (m < 1e-12) continue;
      const f = [1, g.x1[i], g.x2[i]];
      const p = sigmoid(th[0] + th[1] * f[1] + th[2] * f[2]);
      const r = p - soft[i];
      const v = p * (1 - p);
      for (let a = 0; a < 3; a++) {
        gr[a] += m * r * f[a];
        for (let b = 0; b < 3; b++) H[a][b] += m * v * f[a] * f[b];
      }
    }
    for (let a = 0; a < 3; a++) {
      gr[a] += 1e-6 * th[a];
      H[a][a] += 1e-6;
    }
    const d = solve3(H, gr);
    th = [th[0] - d[0], th[1] - d[1], th[2] - d[2]];
    if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) < 1e-9) break;
  }
  return th;
}

export function solve3(A: number[][], b: number[]): number[] {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c] || 1e-300;
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / piv;
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}

/** Resuelve A x = b (n pequeño) por eliminación con pivoteo; devuelve null si es singular. */
export function solveN(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** Recta theta0 + theta1 x1 + theta2 x2 = 0 como punto y dirección (para InfiniteLine). */
export function lineOf(th: [number, number, number]): { point: [number, number]; direction: [number, number] } | null {
  const nn = th[1] * th[1] + th[2] * th[2];
  if (nn < 1e-12) return null;
  return { point: [(-th[0] * th[1]) / nn, (-th[0] * th[2]) / nn], direction: [-th[2], th[1]] };
}
