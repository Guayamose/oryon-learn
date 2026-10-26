/*
  Utilidades de los interactivos de m02-l15 (la SVD).
  - svd2Signed: SVD cerrada de una 2x2 como rotación · escalado (con signo) · rotación, ideal para animar.
  - svd2: SVD estándar de una 2x2 (σ₁ ≥ σ₂ ≥ 0, V rotación), robusta también si σ₁ = σ₂.
  - svdJacobi: SVD de matrices pequeñas m×n por el método de Jacobi de un lado.
  - hooks de tamaño y montaje (evitan diferencias entre el render del servidor y el del cliente).
*/
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Mat2, Vec2, Vec3 } from '@/widgets/kit';

export const rot = (t: number): Mat2 => [
  [Math.cos(t), -Math.sin(t)],
  [Math.sin(t), Math.cos(t)],
];
export const diag2 = (a: number, b: number): Mat2 => [
  [a, 0],
  [0, b],
];
export const mul2 = (A: Mat2, B: Mat2): Mat2 => [
  [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
  [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
];
export const apply2 = (A: Mat2, v: Vec2): Vec2 => [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
export const fromCols2 = (a: Vec2, b: Vec2): Mat2 => [
  [a[0], b[0]],
  [a[1], b[1]],
];

/** Lleva un ángulo a (−π, π]. */
export function wrapPi(a: number) {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x <= -Math.PI) x += 2 * Math.PI;
  return x;
}

/**
 * A = Rot(φ) · diag(s₁, s₂) · Rot(θ), con s₁ ≥ |s₂| ≥ 0 y s₂ del signo de det A.
 * Las dos rotaciones son propias (det = 1), así que el recorrido se puede animar sin saltos:
 * si det A < 0, la inversión de orientación ocurre en el paso de escalado (s₂ < 0).
 * Se elige θ ∈ (−π/2, π/2] (desplazar θ y φ a la vez en π no cambia el producto).
 */
export function svd2Signed(A: Mat2) {
  const [[a, b], [c, d]] = A;
  const E = (a + d) / 2;
  const F = (a - d) / 2;
  const G = (c + b) / 2;
  const H = (c - b) / 2;
  const Q = Math.hypot(E, H);
  const R = Math.hypot(F, G);
  const a1 = Math.atan2(G, F);
  const a2 = Math.atan2(H, E);
  let theta = (a2 - a1) / 2;
  let phi = (a2 + a1) / 2;
  while (theta > Math.PI / 2 + 1e-12) {
    theta -= Math.PI;
    phi -= Math.PI;
  }
  while (theta <= -Math.PI / 2 + 1e-12) {
    theta += Math.PI;
    phi += Math.PI;
  }
  return { theta, phi: wrapPi(phi), s1: Q + R, s2: Q - R };
}

export interface Svd2 {
  /** valores singulares σ₁ ≥ σ₂ ≥ 0 */
  s: [number, number];
  u: [Vec2, Vec2];
  v: [Vec2, Vec2];
  /** ángulos de las rotaciones de la forma con signo */
  theta: number;
  phi: number;
  /** σ₂ con el signo de det A */
  s2signed: number;
}

/** SVD estándar de una 2x2: A vᵢ = σᵢ uᵢ, V rotación propia y det U = signo de det A. */
export function svd2(A: Mat2): Svd2 {
  const { theta, phi, s1, s2 } = svd2Signed(A);
  const sg = s2 < 0 ? -1 : 1;
  const v1: Vec2 = [Math.cos(theta), -Math.sin(theta)];
  const v2: Vec2 = [Math.sin(theta), Math.cos(theta)];
  const u1: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const u2: Vec2 = [-sg * Math.sin(phi), sg * Math.cos(phi)];
  return { s: [s1, Math.abs(s2)], u: [u1, u2], v: [v1, v2], theta, phi, s2signed: s2 };
}

/* ------------------------------------------------------------------ */
/* Matrices pequeñas                                                   */
/* ------------------------------------------------------------------ */

export type Mat = number[][];
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export const matmul = (A: Mat, B: Mat): Mat => A.map((r) => B[0].map((_, j) => r.reduce((acc, x, k) => acc + x * B[k][j], 0)));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const frob = (A: Mat) => Math.sqrt(A.reduce((acc, r) => acc + r.reduce((a2, x) => a2 + x * x, 0), 0));

/**
 * SVD de una matriz pequeña por Jacobi de un lado (Hestenes): rota pares de columnas hasta que son ortogonales.
 * Devuelve U (m×k), s (k) y V (n×k) con k = min(m, n), s en orden decreciente.
 * Convención de signo: la entrada de mayor módulo de cada uᵢ es positiva (vᵢ se cambia a la vez).
 */
export function svdJacobi(A: Mat): { U: Mat; s: number[]; V: Mat } {
  const m = A.length;
  const n = A[0].length;
  if (m < n) {
    const r = svdJacobi(transpose(A));
    return { U: r.V, s: r.s, V: r.U };
  }
  const W = A.map((r) => r.slice());
  const V = eye(n);
  for (let sweep = 0; sweep < 80; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        let alpha = 0;
        let beta = 0;
        let gamma = 0;
        for (let i = 0; i < m; i++) {
          alpha += W[i][p] * W[i][p];
          beta += W[i][q] * W[i][q];
          gamma += W[i][p] * W[i][q];
        }
        const den = Math.sqrt(alpha * beta);
        if (den === 0 || Math.abs(gamma) <= 1e-15 * den) continue;
        off = Math.max(off, Math.abs(gamma) / den);
        const zeta = (beta - alpha) / (2 * gamma);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const wp = W[i][p];
          const wq = W[i][q];
          W[i][p] = c * wp - s * wq;
          W[i][q] = s * wp + c * wq;
        }
        for (let i = 0; i < n; i++) {
          const vp = V[i][p];
          const vq = V[i][q];
          V[i][p] = c * vp - s * vq;
          V[i][q] = s * vp + c * vq;
        }
      }
    }
    if (off < 1e-14) break;
  }
  const norms = Array.from({ length: n }, (_, j) => Math.sqrt(W.reduce((acc, r) => acc + r[j] * r[j], 0)));
  const order = norms.map((_, j) => j).sort((a, b) => norms[b] - norms[a]);
  const s = order.map((j) => norms[j]);
  const U: Mat = Array.from({ length: m }, () => new Array(n).fill(0));
  const Vs: Mat = Array.from({ length: n }, () => new Array(n).fill(0));
  order.forEach((j, k) => {
    const sj = norms[j];
    let col = W.map((r) => (sj > 1e-13 ? r[j] / sj : 0));
    let vcol = V.map((r) => r[j]);
    let big = 0;
    for (const x of col) if (Math.abs(x) > Math.abs(big)) big = x;
    if (big < 0) {
      col = col.map((x) => -x);
      vcol = vcol.map((x) => -x);
    }
    for (let i = 0; i < m; i++) U[i][k] = col[i];
    for (let i = 0; i < n; i++) Vs[i][k] = vcol[i];
  });
  return { U, s, V: Vs };
}

/* ------------------------------------------------------------------ */
/* 3D                                                                  */
/* ------------------------------------------------------------------ */

export type Mat3 = [Vec3, Vec3, Vec3];
export const mat3Vec = (A: number[][], v: number[]): Vec3 => [
  A[0][0] * v[0] + A[0][1] * v[1] + (A[0][2] ?? 0) * (v[2] ?? 0),
  A[1][0] * v[0] + A[1][1] * v[1] + (A[1][2] ?? 0) * (v[2] ?? 0),
  A[2][0] * v[0] + A[2][1] * v[1] + (A[2][2] ?? 0) * (v[2] ?? 0),
];
export const scale3 = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
export const col3 = (A: number[][], j: number): Vec3 => [A[0][j], A[1][j], A[2][j]];

/** Matriz ortogonal 3x3 aleatoria con det = +1 (Gram-Schmidt de tres vectores gaussianos). */
export function randomRotation3(normal: () => number): Mat {
  const vs: number[][] = [];
  while (vs.length < 3) {
    let v = [normal(), normal(), normal()];
    for (const q of vs) {
      const d = q[0] * v[0] + q[1] * v[1] + q[2] * v[2];
      v = v.map((x, i) => x - d * q[i]);
    }
    const nv = Math.hypot(v[0], v[1], v[2]);
    if (nv > 1e-3) vs.push(v.map((x) => x / nv));
  }
  const [a, b] = vs;
  // tercer vector = a × b garantiza det = +1
  vs[2] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return [0, 1, 2].map((i) => [vs[0][i], vs[1][i], vs[2][i]]); // columnas = vs
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número para LaTeX con signo menos tipográfico. */
export function tx(x: number, d = 2) {
  const v = Math.abs(x) < 0.5 * 10 ** -d ? 0 : x;
  return v.toFixed(d);
}
/** Número para lecturas en texto plano, con el signo menos tipográfico (−). */
export function nf(x: number, d = 2) {
  return tx(x, d).replace('-', '−');
}
export const deg = (r: number) => (r * 180) / Math.PI;

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function useElementWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Interpola un valor numérico hacia un objetivo durante `ms` (para animaciones disparadas por botones). */
export function useAnimatedValue(initial: number) {
  const [value, setValue] = useState(initial);
  const raf = useRef(0);
  const cur = useRef(initial);
  cur.current = value;
  const animateTo = (target: number, ms = 600, onDone?: () => void) => {
    cancelAnimationFrame(raf.current);
    const v0 = cur.current;
    const t0 = performance.now();
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      setValue(v0 + (target - v0) * ease(t));
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else onDone?.();
    };
    raf.current = requestAnimationFrame(tick);
  };
  const set = (v: number) => {
    cancelAnimationFrame(raf.current);
    setValue(v);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return [value, set, animateTo] as const;
}
