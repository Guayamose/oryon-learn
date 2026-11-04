/*
  Modelo y cálculos de «Caminos de estabilidad» (m11-l23).
  Modelo explícito: n = 100 ejemplos y p = 60 variables N(0, 1) con correlación AR(1) entre vecinas (ρ), y = Xβ + σε con
  cinco variables reales en las posiciones 4, 16, 28, 40 y 52 (β = 2, −1.5, 1.2, −1, 0.8) y las otras 55 de ruido. Cada
  variable de ruido vecina de una real tiene correlación ρ con ella.
  Lasso: min (1/2m)‖y − Xβ‖² + λ‖β‖₁ con las columnas estandarizadas dentro de cada submuestra, por descenso por coordenadas
  con arranque en caliente a lo largo de una rejilla común de λ (relativa al λ máximo de los datos completos).
  Stability selection (Meinshausen y Bühlmann, 2010): B submuestras de tamaño ⌊n/2⌋ sin reposición.
*/
import { makeRng } from './lib';

export const N = 100;
export const P = 60;
export const TRUE_IDX = [4, 16, 28, 40, 52];
export const BETA = [2, -1.5, 1.2, -1, 0.8];
export const L = 24;
export const LAMBDA_MIN_RATIO = 0.04;
export const B = 80;

export interface StabResult {
  ratios: number[]; // λ/λ_max de la rejilla, decreciente
  pi: Float64Array[]; // pi[l][j]: frecuencia de selección de la variable j con λ_l
  union: Uint8Array[]; // union[l][b]: tamaño de la unión de conjuntos con λ_0..λ_l en la submuestra b
  sizeMean: number[]; // tamaño medio del conjunto seleccionado con cada λ
  full: Uint8Array[]; // full[l][j]: lasso sobre todos los datos
}

export function genData(rho: number, sigma: number, seed: number) {
  const g = makeRng(seed);
  const X = new Float64Array(N * P); // por columnas
  const E = new Float64Array(N * P);
  for (let i = 0; i < N * P; i++) E[i] = g.normal();
  const a = Math.sqrt(1 - rho * rho);
  for (let j = 0; j < P; j++) for (let i = 0; i < N; i++) X[j * N + i] = j === 0 ? E[i] : rho * X[(j - 1) * N + i] + a * E[j * N + i];
  const y = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let s = 0;
    TRUE_IDX.forEach((j, t) => (s += BETA[t] * X[j * N + i]));
    y[i] = s + sigma * g.normal();
  }
  return { X, y };
}

/** Extrae las filas `rows`, estandariza columnas y centra y. Devuelve columnas contiguas de longitud m. */
function prepare(X: Float64Array, y: Float64Array, rows: Int32Array) {
  const m = rows.length;
  const Xs = new Float64Array(m * P);
  const ys = new Float64Array(m);
  let my = 0;
  for (let r = 0; r < m; r++) my += y[rows[r]];
  my /= m;
  for (let r = 0; r < m; r++) ys[r] = y[rows[r]] - my;
  for (let j = 0; j < P; j++) {
    let mu = 0;
    for (let r = 0; r < m; r++) mu += X[j * N + rows[r]];
    mu /= m;
    let v = 0;
    for (let r = 0; r < m; r++) {
      const d = X[j * N + rows[r]] - mu;
      Xs[j * m + r] = d;
      v += d * d;
    }
    const s = Math.sqrt(v / m) || 1;
    for (let r = 0; r < m; r++) Xs[j * m + r] /= s;
  }
  return { Xs, ys, m };
}

/** Camino de lasso por descenso por coordenadas; devuelve para cada λ el soporte. */
function lassoPath(Xs: Float64Array, ys: Float64Array, m: number, lams: number[]): Uint8Array[] {
  const beta = new Float64Array(P);
  const r = Float64Array.from(ys);
  const out: Uint8Array[] = [];
  for (const lam of lams) {
    for (let sweep = 0; sweep < 200; sweep++) {
      let change = 0;
      for (let j = 0; j < P; j++) {
        const off = j * m;
        let dot = 0;
        for (let i = 0; i < m; i++) dot += Xs[off + i] * r[i];
        const rho = dot / m + beta[j];
        const nb = rho > lam ? rho - lam : rho < -lam ? rho + lam : 0;
        const d = nb - beta[j];
        if (d !== 0) {
          for (let i = 0; i < m; i++) r[i] -= Xs[off + i] * d;
          beta[j] = nb;
          if (Math.abs(d) > change) change = Math.abs(d);
        }
      }
      if (change < 1e-5) break;
    }
    const s = new Uint8Array(P);
    for (let j = 0; j < P; j++) s[j] = beta[j] !== 0 ? 1 : 0;
    out.push(s);
  }
  return out;
}

export function stabilityPaths(rho: number, sigma: number, seed: number): StabResult {
  const { X, y } = genData(rho, sigma, seed);
  const all = Int32Array.from({ length: N }, (_, i) => i);
  const full = prepare(X, y, all);
  let lmax = 0;
  for (let j = 0; j < P; j++) {
    let d = 0;
    for (let i = 0; i < N; i++) d += full.Xs[j * N + i] * full.ys[i];
    lmax = Math.max(lmax, Math.abs(d) / N);
  }
  const ratios = Array.from({ length: L }, (_, l) => LAMBDA_MIN_RATIO ** (l / (L - 1)));
  const lams = ratios.map((q) => q * lmax);
  const g = makeRng(seed * 104729 + 17);
  const counts = Array.from({ length: L }, () => new Float64Array(P));
  const sizes = new Float64Array(L);
  const union = Array.from({ length: L }, () => new Uint8Array(B));
  for (let b = 0; b < B; b++) {
    const perm = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(g.uniform() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const rows = Int32Array.from(perm.slice(0, N / 2));
    const sub = prepare(X, y, rows);
    const path = lassoPath(sub.Xs, sub.ys, sub.m, lams);
    const seen = new Uint8Array(P);
    let un = 0;
    for (let l = 0; l < L; l++) {
      let sz = 0;
      for (let j = 0; j < P; j++)
        if (path[l][j]) {
          counts[l][j]++;
          sz++;
          if (!seen[j]) {
            seen[j] = 1;
            un++;
          }
        }
      sizes[l] += sz;
      union[l][b] = un;
    }
  }
  const pi = counts.map((c) => c.map((v) => v / B));
  return { ratios, pi, union, sizeMean: Array.from(sizes, (s) => s / B), full: lassoPath(full.Xs, full.ys, N, lams) };
}
