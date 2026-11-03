// Utilidades numéricas compartidas por los interactivos de m11-l12 (SVM: margen, dualidad, SMO y Pegasos).
// Todo es determinista: los datos están escritos aquí (los mismos que usan las celdas de la lección) y la única
// aleatoriedad (pares al azar en SMO, muestreo de Pegasos) sale de rng(seed) del kit.
import { rng } from '@/widgets/kit';

export type Pt = [number, number];

/* ------------------------------------------------------------------ */
/* Datos                                                               */
/* ------------------------------------------------------------------ */

/**
 * Puntos iniciales de «El pasillo más ancho» (separables). Son los de la celda «Margen duro como programa
 * cuadrático»: clase +1 los cinco primeros, clase −1 los cinco últimos.
 */
export const DRAG_X: Pt[] = [
  [1.4, 1.2],
  [2.2, 0.6],
  [2.6, 2.4],
  [1.6, 3.0],
  [3.2, 1.2],
  [-0.6, 0.6],
  [0.6, -0.8],
  [-1.4, -0.4],
  [-0.4, -2.2],
  [-2.0, 1.2],
];
export const DRAG_Y: number[] = [1, 1, 1, 1, 1, -1, -1, -1, -1, -1];

/**
 * 40 puntos no separables de «El papel de C» y «Pegasos»: x | y = +1 ~ N((0.9, 0.7), 0.81 I) y
 * x | y = −1 ~ N((−0.9, −0.5), 0.81 I), 20 de cada clase, generados con numpy (default_rng(4)) y redondeados a
 * centésimas. La celda «El camino de C» los reproduce.
 */
export const SOFT_X: Pt[] = [
  [0.31, 0.54], [2.4, 1.29], [-0.58, 0.7], [0.34, 0.83], [-0.55, 0.92], [1.11, 2.12], [1.18, 1.16], [-0.44, 2.73],
  [-0.82, 1.69], [0.6, -0.09], [0.31, 0.1], [1.24, 0.6], [2.23, -0.95], [0.9, -0.1], [1.6, -1.21], [0.59, 0.89],
  [-0.44, 1.59], [1.06, 1.61], [1.76, -0.18], [0.18, 0.52], [-0.23, 0.27], [-1.54, -1.05], [-1.62, -1.03],
  [-1.11, -0.62], [0.95, -0.96], [-1.16, -0.09], [-1.76, -0.83], [-0.89, 0.2], [-2.08, 0.73], [-1.22, -0.35],
  [-0.14, 0.09], [0.05, -0.34], [-0.92, -0.22], [-1.8, 0.59], [-1.6, -1.63], [0.95, -0.62], [-1.96, 1.17],
  [-1.2, 0.46], [-1.65, -0.72], [-2.42, -2.22],
];
export const SOFT_Y: number[] = Array.from({ length: 40 }, (_, i) => (i < 20 ? 1 : -1));

/** 20 puntos de «SMO paso a paso» y «Bisagra frente a logística»: mismo modelo, default_rng(0), 10 por clase. */
export const SMO_X: Pt[] = [
  [1.01, 0.58], [1.48, 0.79], [0.42, 1.03], [2.07, 1.55], [0.27, -0.44], [0.34, 0.74], [-1.19, 0.5], [-0.22, 0.04],
  [0.41, 0.42], [1.27, 1.64], [-1.02, 0.73], [-1.5, -0.18], [-0.09, -0.42], [-1.57, -1.33], [-1.31, -0.3],
  [-1.81, -0.69], [-1.04, -0.01], [-0.71, -0.18], [-1.49, -0.62], [-0.19, 0.84],
];
export const SMO_Y: number[] = Array.from({ length: 20 }, (_, i) => (i < 10 ? 1 : -1));

/* ------------------------------------------------------------------ */
/* Geometría                                                           */
/* ------------------------------------------------------------------ */

export const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
export const norm = (a: Pt) => Math.hypot(a[0], a[1]);

/** Punto y dirección de la recta wᵀx + b = level (para InfiniteLine). */
export function levelLine(w: Pt, b: number, level: number): { point: Pt; direction: Pt } {
  const n2 = w[0] * w[0] + w[1] * w[1] || 1e-12;
  const s = (level - b) / n2;
  return { point: [w[0] * s, w[1] * s], direction: [-w[1], w[0]] };
}

/** Recorta un polígono convexo con el semiplano a·x ≤ c (Sutherland-Hodgman). */
function clipHalf(poly: Pt[], a: Pt, c: number): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < poly.length; k++) {
    const P = poly[k];
    const Q = poly[(k + 1) % poly.length];
    const fp = dot(a, P) - c;
    const fq = dot(a, Q) - c;
    if (fp <= 0) out.push(P);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq);
      out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
    }
  }
  return out;
}

/** Polígono de la franja lo ≤ wᵀx + b ≤ hi dentro del rectángulo [x0, x1] × [y0, y1]. */
export function stripPolygon(w: Pt, b: number, lo: number, hi: number, xr: [number, number], yr: [number, number]): Pt[] {
  let poly: Pt[] = [
    [xr[0], yr[0]],
    [xr[1], yr[0]],
    [xr[1], yr[1]],
    [xr[0], yr[1]],
  ];
  poly = clipHalf(poly, w, hi - b);
  if (poly.length) poly = clipHalf(poly, [-w[0], -w[1]], b - lo);
  return poly;
}

/** Ángulo de la normal w en grados, en (−180, 180]. */
export const angleDeg = (w: Pt) => (Math.atan2(w[1], w[0]) * 180) / Math.PI;

/* ------------------------------------------------------------------ */
/* SMO para el SVM lineal (dual con término independiente)              */
/* ------------------------------------------------------------------ */

export type PairRule = 'mvp' | 'random';

export interface SmoStep {
  /** iteración (desde 0) */
  it: number;
  i: number;
  j: number;
  /** extremos del segmento para α_j */
  L: number;
  H: number;
  Ei: number;
  Ej: number;
  eta: number;
  aiOld: number;
  ajOld: number;
  /** óptimo de α_j sin la caja */
  ajUnc: number;
  ai: number;
  aj: number;
  /** objetivo dual antes y después del paso */
  dBefore: number;
  dAfter: number;
  /** máxima violación m(α) − M(α) antes del paso */
  gap: number;
  /** estado después del paso */
  alpha: number[];
  w: Pt;
  b: number;
}

export interface SmoResult {
  alpha: number[];
  w: Pt;
  b: number;
  iters: number;
  /** máxima violación final */
  gap: number;
  /** máxima violación antes de cada paso (y la final al terminar) */
  gaps: number[];
  /** objetivo dual antes de cada paso (y el final) */
  duals: number[];
  steps: SmoStep[];
  converged: boolean;
}

const gram = (X: Pt[]) => X.map((a) => X.map((c) => dot(a, c)));

/** Objetivo dual D(α) = Σα − ½ Σ_ij α_i α_j y_i y_j x_iᵀx_j. */
export function dualObjective(alpha: number[], X: Pt[], y: number[]) {
  const w = weights(alpha, X, y);
  let s = 0;
  for (const a of alpha) s += a;
  return s - 0.5 * dot(w, w);
}

/** Objetivo primal P(w, b) = ½‖w‖² + C Σ max(0, 1 − y_i(wᵀx_i + b)). */
export function primalObjective(w: Pt, b: number, X: Pt[], y: number[], C: number) {
  let h = 0;
  for (let k = 0; k < X.length; k++) h += Math.max(0, 1 - y[k] * (dot(w, X[k]) + b));
  return 0.5 * dot(w, w) + C * h;
}

export function weights(alpha: number[], X: Pt[], y: number[]): Pt {
  let w0 = 0;
  let w1 = 0;
  for (let k = 0; k < X.length; k++) {
    w0 += alpha[k] * y[k] * X[k][0];
    w1 += alpha[k] * y[k] * X[k][1];
  }
  return [w0, w1];
}

/** Conjuntos I_up e I_low de Keerthi et al. (2001): hacia dónde puede moverse y_t α_t. */
const inUp = (a: number, yy: number, C: number) => (yy > 0 && a < C) || (yy < 0 && a > 0);
const inLow = (a: number, yy: number, C: number) => (yy > 0 && a > 0) || (yy < 0 && a < C);

/** b a partir de s_t = y_t − f₀(x_t): media sobre los libres o, si no hay, punto medio del intervalo KKT. */
function biasFrom(alpha: number[], s: number[], y: number[], C: number) {
  let sum = 0;
  let cnt = 0;
  let mUp = -Infinity;
  let mLow = Infinity;
  for (let t = 0; t < alpha.length; t++) {
    if (alpha[t] > 1e-9 * C && alpha[t] < C * (1 - 1e-9)) {
      sum += s[t];
      cnt++;
    }
    if (inUp(alpha[t], y[t], C)) mUp = Math.max(mUp, s[t]);
    if (inLow(alpha[t], y[t], C)) mLow = Math.min(mLow, s[t]);
  }
  if (cnt) return sum / cnt;
  if (Number.isFinite(mUp) && Number.isFinite(mLow)) return (mUp + mLow) / 2;
  return Number.isFinite(mUp) ? mUp : mLow;
}

/**
 * SMO para el SVM lineal de margen blando: max Σα − ½αᵀQα con 0 ≤ α ≤ C y Σ α_i y_i = 0.
 * Pares por máxima violación (i = argmax_{I_up} s, j = argmin_{I_low} s, con s_t = −y_t ∇_t f) o al azar.
 * Paso analítico de Platt (1998): α_j ← clip(α_j + y_j (E_i − E_j)/η, L, H), α_i ← α_i + y_i y_j (α_j^old − α_j).
 * Los α a menos de 1e−12·C de una cota se llevan a la cota exacta: sin ello un residuo de 1e−18 puede dejar
 * a SMO eligiendo para siempre un par que no se puede mover (lo muestra la celda de breast_cancer).
 */
export function smoLinear(
  X: Pt[],
  y: number[],
  C: number,
  { tol = 1e-3, maxIter = 20000, record = false, pairs = 'mvp' as PairRule, seed = 1 } = {},
): SmoResult {
  const n = X.length;
  const K = gram(X);
  const alpha = new Array(n).fill(0);
  const G = new Array(n).fill(-1); // ∇f(α) = Qα − 1
  const r = rng(seed);
  const steps: SmoStep[] = [];
  const gaps: number[] = [];
  const duals: number[] = [];
  let dual = 0;
  let it = 0;
  let gap = Infinity;
  const sArr = () => G.map((g, t) => -y[t] * g);
  while (true) {
    // máxima violación (criterio de parada común a las dos reglas)
    let iMax = -1;
    let jMin = -1;
    let vUp = -Infinity;
    let vLow = Infinity;
    for (let t = 0; t < n; t++) {
      const s = -y[t] * G[t];
      if (inUp(alpha[t], y[t], C) && s > vUp) {
        vUp = s;
        iMax = t;
      }
      if (inLow(alpha[t], y[t], C) && s < vLow) {
        vLow = s;
        jMin = t;
      }
    }
    gap = vUp - vLow;
    gaps.push(gap);
    duals.push(dual);
    if (gap < tol || it >= maxIter) break;
    let i = iMax;
    let j = jMin;
    if (pairs === 'random') {
      i = Math.floor(r.uniform() * n);
      j = Math.floor(r.uniform() * (n - 1));
      if (j >= i) j++;
    }
    const Ei = y[i] * G[i]; // E_t − b = f₀(x_t) − y_t
    const Ej = y[j] * G[j];
    const eta = K[i][i] + K[j][j] - 2 * K[i][j];
    let L: number;
    let H: number;
    if (y[i] !== y[j]) {
      L = Math.max(0, alpha[j] - alpha[i]);
      H = Math.min(C, C + alpha[j] - alpha[i]);
    } else {
      L = Math.max(0, alpha[i] + alpha[j] - C);
      H = Math.min(C, alpha[i] + alpha[j]);
    }
    const aiOld = alpha[i];
    const ajOld = alpha[j];
    const ajUnc = ajOld + (y[j] * (Ei - Ej)) / Math.max(eta, 1e-12);
    let aj = Math.min(Math.max(ajUnc, L), H);
    let ai = aiOld + y[i] * y[j] * (ajOld - aj);
    const snap = (v: number) => (v < 1e-12 * C ? 0 : v > C * (1 - 1e-12) ? C : v);
    ai = snap(ai);
    aj = snap(aj);
    const dai = ai - aiOld;
    const daj = aj - ajOld;
    for (let t = 0; t < n; t++) G[t] += y[t] * (y[i] * K[t][i] * dai + y[j] * K[t][j] * daj);
    alpha[i] = ai;
    alpha[j] = aj;
    const tStep = y[j] * daj; // paso a lo largo de la recta: ΔD = (E_i − E_j) t − ½ η t²
    const dBefore = dual;
    dual = dual + (Ei - Ej) * tStep - 0.5 * eta * tStep * tStep;
    if (record) {
      const w = weights(alpha, X, y);
      steps.push({ it, i, j, L, H, Ei, Ej, eta, aiOld, ajOld, ajUnc, ai, aj, dBefore, dAfter: dual, gap, alpha: alpha.slice(), w, b: biasFrom(alpha, sArr(), y, C) });
    }
    it++;
  }
  const w = weights(alpha, X, y);
  return { alpha, w, b: biasFrom(alpha, sArr(), y, C), iters: it, gap, gaps, duals, steps, converged: gap < tol };
}

/** Tipo de cada ejemplo según su α: 0 (no soporte), 1 (soporte libre), 2 (soporte acotado, α = C). */
export function alphaKind(a: number, C: number): 0 | 1 | 2 {
  if (a <= 1e-7 * C) return 0;
  if (a >= C * (1 - 1e-7)) return 2;
  return 1;
}

/* ------------------------------------------------------------------ */
/* Regresión logística con la misma penalización                        */
/* ------------------------------------------------------------------ */

const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));
const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

function solve3(A: number[][], g: number[]): number[] {
  const M = A.map((row, i) => [...row, g[i]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < 3; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let s = M[r][3];
    for (let k = r + 1; k < 3; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

/**
 * Regresión logística con y ∈ {−1, +1}: min ½‖w‖² + C Σ log(1 + e^{−y_i(wᵀx_i + b)}), b sin penalizar
 * (el objetivo de LogisticRegression(C) de scikit-learn). Newton con búsqueda lineal hacia atrás.
 */
export function logisticFit(X: Pt[], y: number[], C: number) {
  let v = [0, 0, 0];
  const F = (u: number[]) => {
    let s = 0;
    for (let k = 0; k < X.length; k++) s += softplus(-y[k] * (u[0] * X[k][0] + u[1] * X[k][1] + u[2]));
    return 0.5 * (u[0] * u[0] + u[1] * u[1]) + C * s;
  };
  for (let iter = 0; iter < 60; iter++) {
    const g = [v[0], v[1], 0];
    const H = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1e-9],
    ];
    for (let k = 0; k < X.length; k++) {
      const z = [X[k][0], X[k][1], 1];
      const m = y[k] * (v[0] * z[0] + v[1] * z[1] + v[2]);
      const q = sigmoid(-m);
      const h = q * (1 - q);
      for (let a = 0; a < 3; a++) {
        g[a] -= C * q * y[k] * z[a];
        for (let c = 0; c < 3; c++) H[a][c] += C * h * z[a] * z[c];
      }
    }
    const d = solve3(H, g);
    let step = 1;
    const f0 = F(v);
    const slope = -(g[0] * d[0] + g[1] * d[1] + g[2] * d[2]);
    let cand = v.map((x, a) => x - step * d[a]);
    while (F(cand) > f0 + 1e-4 * step * slope && step > 1e-8) {
      step /= 2;
      cand = v.map((x, a) => x - step * d[a]);
    }
    v = cand;
    if (Math.hypot(d[0], d[1], d[2]) * step < 1e-11) break;
  }
  return { w: [v[0], v[1]] as Pt, b: v[2] };
}

/** Peso de un ejemplo en el gradiente de la logística: σ(−m), con m = y (wᵀx + b). */
export const logisticPull = (w: Pt, b: number, x: Pt, yy: number) => sigmoid(-yy * (dot(w, x) + b));

/* ------------------------------------------------------------------ */
/* Pegasos y su referencia exacta (b como característica constante)     */
/* ------------------------------------------------------------------ */

export type V3 = [number, number, number];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const aug = (p: Pt): V3 => [p[0], p[1], 1];

/** f(v) = λ/2 ‖v‖² + (1/n) Σ max(0, 1 − y_i vᵀz_i), con z_i = (x_i, 1): el objetivo de Pegasos con sesgo regularizado. */
export function pegasosObjective(v: V3, X: Pt[], y: number[], lam: number) {
  let h = 0;
  for (let k = 0; k < X.length; k++) h += Math.max(0, 1 - y[k] * dot3(v, aug(X[k])));
  return 0.5 * lam * dot3(v, v) + h / X.length;
}

/**
 * Óptimo exacto del objetivo anterior por descenso por coordenadas en el dual (Hsieh et al., 2008; el método de
 * LIBLINEAR): sin término independiente libre no hay restricción de igualdad y basta mover un α cada vez.
 */
export function dualCoordinateSvm(X: Pt[], y: number[], lam: number, { tol = 1e-12, maxEpochs = 5000 } = {}) {
  const n = X.length;
  const C = 1 / (n * lam);
  const Z = X.map(aug);
  const alpha = new Array(n).fill(0);
  let v: V3 = [0, 0, 0];
  for (let ep = 0; ep < maxEpochs; ep++) {
    let maxPg = 0;
    for (let i = 0; i < n; i++) {
      const G = y[i] * dot3(v, Z[i]) - 1;
      const pg = alpha[i] === 0 ? Math.min(G, 0) : alpha[i] === C ? Math.max(G, 0) : G;
      maxPg = Math.max(maxPg, Math.abs(pg));
      if (pg !== 0) {
        const Qii = dot3(Z[i], Z[i]);
        const old = alpha[i];
        alpha[i] = Math.min(Math.max(old - G / Qii, 0), C);
        const d = (alpha[i] - old) * y[i];
        v = [v[0] + d * Z[i][0], v[1] + d * Z[i][1], v[2] + d * Z[i][2]];
      }
    }
    if (maxPg < tol) break;
  }
  return { v, f: pegasosObjective(v, X, y, lam) };
}

export interface PegasosSnap {
  t: number;
  last: V3;
  avg: V3;
  fLast: number;
  fAvg: number;
}

/**
 * Pegasos (Shalev-Shwartz et al., 2011, figura 1): en el paso t elige i al azar, η_t = 1/(λt),
 * v ← (1 − η_t λ) v + η_t 1[y_i vᵀz_i < 1] y_i z_i y, opcionalmente, proyecta sobre la bola de radio 1/√λ.
 * Guarda el último iterado y la media de los iterados en los instantes de `ckpts`.
 */
export function pegasosRun(X: Pt[], y: number[], lam: number, T: number, ckpts: number[], { seed = 1, project = false } = {}): PegasosSnap[] {
  const r = rng(seed);
  const n = X.length;
  const Z = X.map(aug);
  let v: V3 = [0, 0, 0];
  let sum: V3 = [0, 0, 0];
  const out: PegasosSnap[] = [];
  let k = 0;
  const rad = 1 / Math.sqrt(lam);
  for (let t = 1; t <= T; t++) {
    const i = Math.floor(r.uniform() * n);
    const eta = 1 / (lam * t);
    const viol = y[i] * dot3(v, Z[i]) < 1;
    const sh = 1 - eta * lam;
    v = [v[0] * sh, v[1] * sh, v[2] * sh];
    if (viol) v = [v[0] + eta * y[i] * Z[i][0], v[1] + eta * y[i] * Z[i][1], v[2] + eta * y[i] * Z[i][2]];
    if (project) {
      const nv = Math.sqrt(dot3(v, v));
      if (nv > rad) v = [(v[0] * rad) / nv, (v[1] * rad) / nv, (v[2] * rad) / nv];
    }
    sum = [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]];
    if (k < ckpts.length && t === ckpts[k]) {
      const avg: V3 = [sum[0] / t, sum[1] / t, sum[2] / t];
      out.push({ t, last: v, avg, fLast: pegasosObjective(v, X, y, lam), fAvg: pegasosObjective(avg, X, y, lam) });
      k++;
    }
  }
  return out;
}
