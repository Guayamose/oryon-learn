/*
  Utilidades de los interactivos de m14-l01 (repaso gaussiano, conjugación multivariante y proyección de momentos).
  Álgebra de matrices simétricas 2×2, elipses, funciones especiales (erfc, lgamma), muestreo de la Wishart por Bartlett
  y cuadratura en rejilla. Todo en JS ligero: solo alimenta las visualizaciones.
*/
import type { Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Matrices simétricas 2×2: [a, b, c] = [[a, b], [b, c]]               */
/* ------------------------------------------------------------------ */

export type Sym2 = [number, number, number];

export const det2s = (S: Sym2) => S[0] * S[2] - S[1] * S[1];
export const inv2s = (S: Sym2): Sym2 => {
  const d = det2s(S);
  return [S[2] / d, -S[1] / d, S[0] / d];
};
export const add2s = (A: Sym2, B: Sym2): Sym2 => [A[0] + B[0], A[1] + B[1], A[2] + B[2]];
export const scale2s = (A: Sym2, k: number): Sym2 => [A[0] * k, A[1] * k, A[2] * k];
export const mulSV = (S: Sym2, v: Vec2): Vec2 => [S[0] * v[0] + S[1] * v[1], S[1] * v[0] + S[2] * v[1]];
export const quadS = (S: Sym2, v: Vec2) => S[0] * v[0] * v[0] + 2 * S[1] * v[0] * v[1] + S[2] * v[1] * v[1];
export const outer2 = (v: Vec2): Sym2 => [v[0] * v[0], v[0] * v[1], v[1] * v[1]];

/** Autovalores (l1 ≥ l2) y ángulo del autovector de l1. */
export function eigSym2(S: Sym2): { l1: number; l2: number; angle: number } {
  const m = (S[0] + S[2]) / 2;
  const h = Math.hypot((S[0] - S[2]) / 2, S[1]);
  return { l1: m + h, l2: Math.max(m - h, 0), angle: 0.5 * Math.atan2(2 * S[1], S[0] - S[2]) };
}

/** Matriz simétrica con autovalores v1 (dirección theta) y v2 (la ortogonal). */
export function fromAxes(theta: number, v1: number, v2: number): Sym2 {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [v1 * c * c + v2 * s * s, (v1 - v2) * c * s, v1 * s * s + v2 * c * c];
}

/** Puntos de la elipse {x : (x − mu)ᵀ S⁻¹ (x − mu) = r²}. */
export function ellipsePoints(mu: Vec2, S: Sym2, r = 1, n = 96): Vec2[] {
  const { l1, l2, angle } = eigSym2(S);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const a = r * Math.sqrt(l1);
  const b = r * Math.sqrt(l2);
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    const u = a * Math.cos(t);
    const v = b * Math.sin(t);
    pts.push([mu[0] + u * c - v * s, mu[1] + u * s + v * c]);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (Chebyshev, Numerical Recipes). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? r : 2 - r;
}

export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
/** log Φ(x), estable en la cola izquierda (serie asintótica para x < −8). */
export function logPhi(x: number): number {
  if (x > -8) return Math.log(Phi(x));
  const x2 = x * x;
  return -0.5 * x2 - Math.log(-x) - 0.5 * Math.log(2 * Math.PI) + Math.log(1 - 1 / x2 + 3 / (x2 * x2));
}
/** Cociente de Mills inverso φ(x)/Φ(x), estable. */
export const millsRatio = (x: number) => Math.exp(-0.5 * x * x - 0.5 * Math.log(2 * Math.PI) - logPhi(x));

export function lgamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  const xm = x - 1;
  let a = c[0];
  const t = xm + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (xm + i);
  return 0.5 * Math.log(2 * Math.PI) + (xm + 0.5) * Math.log(t) - t + Math.log(a);
}

/* ------------------------------------------------------------------ */
/* Densidades 1D                                                       */
/* ------------------------------------------------------------------ */

export const logNpdf = (x: number, m: number, v: number) => -0.5 * Math.log(2 * Math.PI * v) - ((x - m) * (x - m)) / (2 * v);
export const npdf = (x: number, m: number, v: number) => Math.exp(logNpdf(x, m, v));
/** log de la densidad t de Student (posición m, escala s, grados nu). */
export const logTpdf = (x: number, m: number, s: number, nu: number) =>
  lgamma((nu + 1) / 2) - lgamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - Math.log(s) - ((nu + 1) / 2) * Math.log(1 + ((x - m) * (x - m)) / (nu * s * s));

/** Rejilla uniforme y trapecio. */
export function grid(lo: number, hi: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
}
export function trapz(y: number[], dx: number): number {
  let s = 0;
  for (let i = 1; i < y.length; i++) s += 0.5 * (y[i - 1] + y[i]) * dx;
  return s;
}

/* ------------------------------------------------------------------ */
/* Wishart por Bartlett (d = 2) con números aleatorios comunes         */
/* ------------------------------------------------------------------ */

/**
 * Λ ~ Wishart(W, ν) con E[Λ] = νW (convención de Bishop), ν entero ≥ 2. Se factoriza W = L Lᵀ y se toma
 * Λ = L A Aᵀ Lᵀ con A triangular inferior, A11² ~ χ²_ν, A22² ~ χ²_{ν−1} y A21 ~ N(0, 1).
 * `z1`, `z2` son reservas fijas de normales (mismas para todo valor de ν: al mover ν las muestras cambian con continuidad).
 */
export function wishartSample2(W: Sym2, nu: number, z1: number[], z2: number[], a21: number): Sym2 {
  // Cholesky de W
  const l11 = Math.sqrt(W[0]);
  const l21 = W[1] / l11;
  const l22 = Math.sqrt(Math.max(W[2] - l21 * l21, 1e-12));
  let c1 = 0;
  for (let i = 0; i < nu; i++) c1 += z1[i] * z1[i];
  let c2 = 0;
  for (let i = 0; i < nu - 1; i++) c2 += z2[i] * z2[i];
  const A11 = Math.sqrt(c1);
  const A22 = Math.sqrt(c2);
  // B = L A (triangular inferior)
  const b11 = l11 * A11;
  const b21 = l21 * A11 + l22 * a21;
  const b22 = l22 * A22;
  // Λ = B Bᵀ
  return [b11 * b11, b11 * b21, b21 * b21 + b22 * b22];
}

/** Cuantil de la región de masa p de la t bivariante con nu grados: Pr(δ² > r) = (1 + r/nu)^(−nu/2). */
export const t2Radius2 = (nu: number, p: number) => nu * (Math.pow(1 - p, -2 / nu) - 1);
