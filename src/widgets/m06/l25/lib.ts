/*
  Utilidades compartidas por los interactivos de m06-l25 (problemas min-max y binivel).
  Aritmética compleja mínima, autovalores de 2×2 reales, los cinco métodos para juegos lineales en el plano
  (GDA simultáneo y alternado, extragradiente, gradiente optimista y punto proximal) con sus radios espectrales,
  y el problema de ridge con λ como hiperparámetro (hipergradiente exacto, desenrollado e implícito).
  Sin dependencias de valor: se puede importar desde Node para verificar las cifras del texto.
*/
import { createElement, Fragment, useEffect, useState, type ReactNode } from 'react';
import type { Mat2, Vec2 } from '@/widgets/kit';

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (gráficas con logaritmos: evita discrepancias de hidratación). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin "−0". */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (n: number) => String(n).split('').map((c) => SUP[c] ?? c).join('');

/** Notación científica compacta para errores relativos: 3.4·10⁻⁵. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a < 1e-2 || a >= 1e4) {
    const [m, e] = x.toExponential(Math.max(0, digits - 1)).split('e');
    return `${m}·10${sup(Number(e))}`.replace(/^-/, '−');
  }
  return String(Number(x.toPrecision(digits + 1))).replace('-', '−');
}

/** Coordenada redondeada a centésimas (evita avisos de hidratación en atributos SVG). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Complejos y autovalores 2×2                                         */
/* ------------------------------------------------------------------ */

export type Cx = [number, number];
export const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cscale = (a: Cx, s: number): Cx => [a[0] * s, a[1] * s];
export const cabs = (a: Cx) => Math.hypot(a[0], a[1]);
export function csqrt(a: Cx): Cx {
  const r = cabs(a);
  const re = Math.sqrt(Math.max(0, (r + a[0]) / 2));
  const im = Math.sqrt(Math.max(0, (r - a[0]) / 2));
  return [re, a[1] < 0 ? -im : im];
}

/** Autovalores de una 2×2 real (pueden ser un par complejo conjugado). */
export function eigC(m: Mat2): [Cx, Cx] {
  const t = m[0][0] + m[1][1];
  const d = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const disc = t * t - 4 * d;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return [
      [(t + s) / 2, 0],
      [(t - s) / 2, 0],
    ];
  }
  const s = Math.sqrt(-disc) / 2;
  return [
    [t / 2, s],
    [t / 2, -s],
  ];
}

/** Texto de un complejo: 0.38 ± 0.92i, o un real. */
export function cfmt(z: Cx, digits = 2): string {
  if (Math.abs(z[1]) < 0.5 * 10 ** -digits) return num(z[0], digits);
  return `${num(z[0], digits)} ${z[1] < 0 ? '−' : '+'} ${num(Math.abs(z[1]), digits)}i`;
}

/* ------------------------------------------------------------------ */
/* Juegos lineales en el plano: F(z) = M z                             */
/* ------------------------------------------------------------------ */

export type Method = 'sim' | 'alt' | 'eg' | 'og' | 'pp';

export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const nrm = (v: Vec2) => Math.hypot(v[0], v[1]);

/**
 * Trayectoria de K pasos de un método sobre el campo lineal F(z) = M z (z = (x, y); x minimiza, y maximiza).
 * sim: z − ηF(z).  alt: primero x, luego y con el x nuevo.  eg: z − ηF(z − ηF(z)).
 * og: z − 2ηF(z_k) + ηF(z_{k−1}) con z_{−1} = z_0.  pp: punto proximal, (I + ηM) z⁺ = z.
 */
export function trajectory(M: Mat2, eta: number, z0: Vec2, K: number, method: Method): Vec2[] {
  const out: Vec2[] = [z0];
  let z: Vec2 = z0;
  let Fprev = mv(M, z0);
  const a = 1 + eta * M[0][0];
  const b = eta * M[0][1];
  const c = eta * M[1][0];
  const d = 1 + eta * M[1][1];
  const det = a * d - b * c;
  for (let k = 0; k < K; k++) {
    if (method === 'sim') {
      const F = mv(M, z);
      z = [z[0] - eta * F[0], z[1] - eta * F[1]];
    } else if (method === 'alt') {
      const x = z[0] - eta * (M[0][0] * z[0] + M[0][1] * z[1]);
      const y = z[1] - eta * (M[1][0] * x + M[1][1] * z[1]);
      z = [x, y];
    } else if (method === 'eg') {
      const F = mv(M, z);
      const h: Vec2 = [z[0] - eta * F[0], z[1] - eta * F[1]];
      const Fh = mv(M, h);
      z = [z[0] - eta * Fh[0], z[1] - eta * Fh[1]];
    } else if (method === 'og') {
      const F = mv(M, z);
      z = [z[0] - 2 * eta * F[0] + eta * Fprev[0], z[1] - 2 * eta * F[1] + eta * Fprev[1]];
      Fprev = F;
    } else {
      z = [(d * z[0] - b * z[1]) / det, (-c * z[0] + a * z[1]) / det];
    }
    out.push(z);
  }
  return out;
}

/** Factor de contracción asintótico por paso (radio espectral de la iteración) para F(z) = M z. */
export function rate(M: Mat2, eta: number, method: Method): number {
  const lams = eigC(M);
  if (method === 'alt') {
    // matriz de la iteración alternada
    const T: Mat2 = [
      [1 - eta * M[0][0], -eta * M[0][1]],
      [-eta * M[1][0] * (1 - eta * M[0][0]), 1 - eta * M[1][1] + eta * eta * M[1][0] * M[0][1]],
    ];
    return Math.max(...eigC(T).map(cabs));
  }
  let r = 0;
  for (const l of lams) {
    const w = cscale(l, eta);
    if (method === 'sim') r = Math.max(r, cabs(csub([1, 0], w)));
    else if (method === 'eg') r = Math.max(r, cabs(cadd(csub([1, 0], w), cmul(w, w))));
    else if (method === 'pp') r = Math.max(r, 1 / cabs(cadd([1, 0], w)));
    else {
      // raíces de ρ² − (1 − 2w)ρ − w = 0
      const B = csub([1, 0], cscale(w, 2));
      const disc = csqrt(cadd(cmul(B, B), cscale(w, 4)));
      r = Math.max(r, cabs(cscale(cadd(B, disc), 0.5)), cabs(cscale(csub(B, disc), 0.5)));
    }
  }
  return r;
}

/* ------------------------------------------------------------------ */
/* Ridge con λ como hiperparámetro                                     */
/* ------------------------------------------------------------------ */

/** Generador pseudoaleatorio reproducible (mulberry32) con normales por Box-Muller. */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  return { next, normal };
}

type M = number[][];
const zeros = (n: number) => new Array<number>(n).fill(0);
const dotv = (a: number[], b: number[]) => a.reduce((s, ai, i) => s + ai * b[i], 0);
const matv = (A: M, v: number[]) => A.map((row) => dotv(row, v));

/** Factorización de Cholesky de A + λI (SPD). */
function cholesky(A: M, lam: number): M {
  const n = A.length;
  const L: M = A.map(() => zeros(n));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j] + (i === j ? lam : 0);
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
    }
  return L;
}
function cholSolve(L: M, b: number[]): number[] {
  const n = L.length;
  const y = zeros(n);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = zeros(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

export interface Ridge {
  d: number;
  n: number;
  A: M; // XᵀX/n
  b: number[]; // Xᵀy/n
  Av: M;
  bv: number[];
  cv: number;
  lmaxA: number;
  lminA: number;
}

/** Regresión lineal sintética: n = 30, d = 12, validación de 200 ejemplos, ruido 1.5. */
export function makeRidge(seed = 7, n = 30, d = 12, nv = 200, noise = 1.5): Ridge {
  const r = makeRng(seed);
  const wt = Array.from({ length: d }, (_, j) => r.normal() * (1.5 - (1.4 * j) / (d - 1)));
  const gen = (m: number) => {
    const X = Array.from({ length: m }, () => Array.from({ length: d }, () => r.normal()));
    const y = X.map((row) => dotv(row, wt) + noise * r.normal());
    return { X, y };
  };
  const tr = gen(n);
  const va = gen(nv);
  const gram = (X: M, m: number): M => Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => X.reduce((s, row) => s + row[i] * row[j], 0) / m));
  const cross = (X: M, y: number[], m: number) => Array.from({ length: d }, (_, i) => X.reduce((s, row, k) => s + row[i] * y[k], 0) / m);
  const A = gram(tr.X, n);
  // extremos del espectro de A por iteración de la potencia (sobre A y sobre lmax·I − A)
  const power = (B: M) => {
    let v = Array.from({ length: d }, (_, i) => 1 + 0.1 * i);
    let l = 0;
    for (let it = 0; it < 500; it++) {
      const w = matv(B, v);
      l = Math.sqrt(dotv(w, w));
      v = w.map((x) => x / l);
    }
    return l;
  };
  const lmaxA = power(A);
  const lminA = lmaxA - power(A.map((row, i) => row.map((x, j) => (i === j ? lmaxA : 0) - x)));
  return { d, n, A, b: cross(tr.X, tr.y, n), Av: gram(va.X, nv), bv: cross(va.X, va.y, nv), cv: va.y.reduce((s, v) => s + v * v, 0) / nv, lmaxA, lminA };
}

/** Pérdida de validación F(w) = ½·media((X_v w − y_v)²) y su gradiente. */
export const valLoss = (R: Ridge, w: number[]) => 0.5 * dotv(w, matv(R.Av, w)) - dotv(R.bv, w) + 0.5 * R.cv;
export const valGrad = (R: Ridge, w: number[]) => matv(R.Av, w).map((x, i) => x - R.bv[i]);

/** Óptimo interior w*(λ) = (A + λI)⁻¹ b. */
export const wStar = (R: Ridge, lam: number) => cholSolve(cholesky(R.A, lam), R.b);

/** Hipergradiente exacto dF/dλ = −∇F(w*)ᵀ (A + λI)⁻¹ w*. */
export function trueHypergrad(R: Ridge, lam: number) {
  const L = cholesky(R.A, lam);
  const w = cholSolve(L, R.b);
  return { w, F: valLoss(R, w), hg: -dotv(valGrad(R, w), cholSolve(L, w)) };
}

/**
 * K pasos de descenso por gradiente desde w = 0 con paso α fijo, registrando en cada k:
 * F(w_k), el hipergradiente desenrollado d F(w_k)/dλ (exacto para el objetivo truncado; aquí en modo directo,
 * que da el mismo número que la retropropagación a través de los K pasos), el implícito evaluado en w_k
 * (con resolución exacta del sistema lineal) y el error relativo del problema interior.
 */
export function unrollTrace(R: Ridge, lam: number, Kmax: number, alpha: number) {
  const { d } = R;
  const L = cholesky(R.A, lam);
  const ws = cholSolve(L, R.b);
  const nws = Math.sqrt(dotv(ws, ws));
  let w = zeros(d);
  let wd = zeros(d);
  const F: number[] = [];
  const unrolled: number[] = [];
  const implicit: number[] = [];
  const inner: number[] = [];
  for (let k = 0; k <= Kmax; k++) {
    const g = valGrad(R, w);
    F.push(valLoss(R, w));
    unrolled.push(dotv(g, wd));
    implicit.push(-dotv(g, cholSolve(L, w)));
    inner.push(Math.sqrt(w.reduce((s, wi, i) => s + (wi - ws[i]) ** 2, 0)) / nws);
    if (k === Kmax) break;
    const Aw = matv(R.A, w);
    const Awd = matv(R.A, wd);
    const wn = w.map((wi, i) => wi - alpha * (Aw[i] + lam * wi - R.b[i]));
    wd = wd.map((wdi, i) => wdi - alpha * (Awd[i] + lam * wdi + w[i]));
    w = wn;
  }
  return { F, unrolled, implicit, inner };
}

/** F(w_K(λ)): el objetivo truncado cuya derivada exacta calcula el desenrollado. */
export function truncatedLoss(R: Ridge, lam: number, K: number, alpha: number) {
  let w = zeros(R.d);
  for (let k = 0; k < K; k++) {
    const Aw = matv(R.A, w);
    w = w.map((wi, i) => wi - alpha * (Aw[i] + lam * wi - R.b[i]));
  }
  return valLoss(R, w);
}
