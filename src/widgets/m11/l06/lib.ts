// Utilidades numéricas compartidas por los interactivos de m11-l06 (regresión logística y softmax).
import { rng } from '@/widgets/kit';

export type Pt = [number, number];

/** σ(z) sin desbordes: para z < 0 se usa e^z / (1 + e^z). */
export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** log(1 + e^z) estable (softplus). */
export const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));

/** Pérdida logística de un ejemplo con y ∈ {0, 1} y logit z: log(1 + e^z) − y z. */
export const logLoss = (z: number, y: number) => softplus(z) - y * z;

/* ------------------------------------------------------------------ */
/* Modelo de dos gaussianas con covarianza identidad                   */
/* ------------------------------------------------------------------ */

/**
 * Datos del interactivo de la superficie: clases equiprobables y x | y = k ~ N(μ_k, I) con μ₁ = (1, 0.5),
 * μ₀ = (−1, −0.5). Con covarianzas iguales la posterior es exactamente logística:
 * P(Y = 1 | x) = σ((μ₁ − μ₀)ᵀx − (‖μ₁‖² − ‖μ₀‖²)/2) = σ(2x₁ + x₂).
 * La versión «separable» quita los puntos a menos de 0.35 de la frontera verdadera o en su lado equivocado.
 */
export function gaussianData(seed: number, n: number, separable: boolean) {
  const r = rng(seed);
  const X: Pt[] = [];
  const y: number[] = [];
  const s5 = Math.sqrt(5);
  let guard = 0;
  while (X.length < n && guard++ < 10000) {
    const k = X.length % 2 === 0 ? 1 : 0;
    const mu: Pt = k === 1 ? [1, 0.5] : [-1, -0.5];
    const p: Pt = [mu[0] + r.normal(), mu[1] + r.normal()];
    if (Math.abs(p[0]) > 2.9 || Math.abs(p[1]) > 2.9) continue;
    if (separable) {
      const d = (2 * p[0] + p[1]) / s5; // distancia con signo a la frontera verdadera 2x₁ + x₂ = 0
      if ((k === 1 ? d : -d) < 0.35) continue;
    }
    X.push([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
    y.push(k);
  }
  return { X, y };
}

/** Log-verosimilitud negativa media de (w₁, w₂, b) sobre puntos 2D con y ∈ {0, 1}. */
export function nll2(X: Pt[], y: number[], w: Pt, b: number) {
  let s = 0;
  for (let i = 0; i < X.length; i++) s += logLoss(w[0] * X[i][0] + w[1] * X[i][1] + b, y[i]);
  return s / X.length;
}

/** Resuelve un sistema 3×3 por eliminación con pivoteo parcial. */
function solve3(A: number[][], g: number[]): number[] | null {
  const M = A.map((row, i) => [...row, g[i]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-14) return null;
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
 * MLE de la regresión logística en 2D con término independiente por Newton con búsqueda lineal hacia atrás.
 * Devuelve null si no converge en 60 iteraciones (lo que ocurre con datos separables: el ínfimo es 0).
 */
export function fitLogistic2(X: Pt[], y: number[]): { w: Pt; b: number } | null {
  let th = [0, 0, 0];
  const n = X.length;
  const f = (t: number[]) => nll2(X, y, [t[0], t[1]], t[2]);
  for (let it = 0; it < 60; it++) {
    const g = [0, 0, 0];
    const H = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < n; i++) {
      const a = [X[i][0], X[i][1], 1];
      const p = sigmoid(th[0] * a[0] + th[1] * a[1] + th[2]);
      const wgt = p * (1 - p);
      for (let j = 0; j < 3; j++) {
        g[j] += ((p - y[i]) * a[j]) / n;
        for (let k = 0; k < 3; k++) H[j][k] += (wgt * a[j] * a[k]) / n;
      }
    }
    if (Math.hypot(...g) < 1e-11) {
      // Si el «óptimo» clasifica bien todos los puntos con margen positivo, los datos son separables y el MLE
      // no existe (el gradiente es pequeño solo porque la pérdida ya es casi 0 a lo largo de un rayo).
      const sep = X.every((p, i) => (2 * y[i] - 1) * (th[0] * p[0] + th[1] * p[1] + th[2]) > 0);
      return sep ? null : { w: [th[0], th[1]], b: th[2] };
    }
    const step = solve3(H, g);
    if (!step) return null;
    let t = 1;
    const f0 = f(th);
    let next = th.map((v, j) => v - t * step[j]);
    while (f(next) > f0 - 1e-4 * t * (g[0] * step[0] + g[1] * step[1] + g[2] * step[2]) && t > 1e-8) {
      t /= 2;
      next = th.map((v, j) => v - t * step[j]);
    }
    th = next;
    if (Math.hypot(th[0], th[1]) > 1e3) return null;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Datos separables homogéneos (los mismos que la celda de la lección) */
/* ------------------------------------------------------------------ */

/** 20 puntos de R² separables por una recta que pasa por el origen; etiquetas en {−1, +1}. */
export const SEP_X: Pt[] = [
  [2.09, 2.25], [-0.7, -0.07], [-2.58, -1.41], [-0.87, -0.84], [-0.5, 0.61], [1.5, 2.4], [-1.3, -1.92], [2.26, 2.22], [-1.6, -1.8], [0.89, 0.33],
  [-1.36, -1.03], [0.93, -0.54], [1.37, 1.52], [0.79, 1.18], [0.76, -0.74], [1.43, 2.71], [-2.31, 0.19], [-1.17, -0.52], [1.39, 2.05], [1.84, 1.65],
];
export const SEP_S = [1, -1, -1, -1, -1, 1, -1, 1, -1, 1, -1, 1, 1, 1, 1, 1, -1, -1, 1, 1];

/**
 * Vector de margen máximo homogéneo ŵ = argmin ‖w‖ s.a. sᵢ wᵀxᵢ ≥ 1, en 2D: se maximiza el margen
 * geométrico γ(θ) = minᵢ sᵢ uᵀxᵢ sobre direcciones unitarias u(θ) (rejilla fina más refinamiento) y ŵ = u/γ.
 */
export function maxMarginDir(X: Pt[], s: number[]) {
  const marg = (th: number) => {
    const c = Math.cos(th);
    const si = Math.sin(th);
    let m = Infinity;
    for (let i = 0; i < X.length; i++) m = Math.min(m, s[i] * (c * X[i][0] + si * X[i][1]));
    return m;
  };
  let best = 0;
  let bv = -Infinity;
  for (let k = 0; k < 7200; k++) {
    const th = (k / 7200) * 2 * Math.PI;
    const v = marg(th);
    if (v > bv) {
      bv = v;
      best = th;
    }
  }
  let lo = best - 0.002;
  let hi = best + 0.002;
  for (let it = 0; it < 80; it++) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (marg(a) < marg(b)) lo = a;
    else hi = b;
  }
  const th = (lo + hi) / 2;
  const gamma = marg(th);
  return { u: [Math.cos(th), Math.sin(th)] as Pt, gamma };
}

/** Mayor autovalor de la matriz simétrica 2×2 [[a, b], [b, c]]. */
export const lmax2 = (a: number, b: number, c: number) => (a + c) / 2 + Math.sqrt(((a - c) / 2) ** 2 + b * b);

/* ------------------------------------------------------------------ */
/* Colores                                                             */
/* ------------------------------------------------------------------ */

/** '#rrggbb' o 'rgb(r, g, b)' → [r, g, b] en 0..255. */
export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.length === 4 ? s.slice(1).split('').map((x) => x + x).join('') : s.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  return m && m.length >= 3 ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
}

/** Softmax estable de un vector de logits. */
export function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Formato compacto en notación científica con signo menos tipográfico: 3.2e−5. */
export function sci(x: number, digits = 1) {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  return x.toExponential(digits).replace('e+', 'e').replace(/-/g, '−');
}
