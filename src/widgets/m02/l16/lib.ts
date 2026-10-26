/*
  Utilidades de los interactivos de m02-l16 (normas matriciales y número de condición).
  - Normas de matrices 2x2 (ℓ1, ℓ∞, espectral, Frobenius, nuclear, máximo de las entradas) y su argumento máximo.
  - SVD cerrada de una 2x2 (precisa también cuando σ₂ es muy pequeño).
  - Álgebra densa pequeña: producto, traspuesta, SVD de Jacobi de un lado, matrices ortogonales aleatorias.
  - Eliminación gaussiana con pivoteo parcial con una función de redondeo inyectable (Math.fround emula float32).
  - Hooks de montaje, ancho y animación (evitan diferencias entre el render del servidor y el del cliente).
*/
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Mat2, Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* 2x2                                                                 */
/* ------------------------------------------------------------------ */

export const rot = (t: number): Mat2 => [
  [Math.cos(t), -Math.sin(t)],
  [Math.sin(t), Math.cos(t)],
];
export const mul2 = (A: Mat2, B: Mat2): Mat2 => [
  [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
  [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
];
export const tr2 = (A: Mat2): Mat2 => [
  [A[0][0], A[1][0]],
  [A[0][1], A[1][1]],
];
export const apply2 = (A: Mat2, v: Vec2): Vec2 => [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
export const fromCols2 = (a: Vec2, b: Vec2): Mat2 => [
  [a[0], b[0]],
  [a[1], b[1]],
];
export const diag2 = (a: number, b: number): Mat2 => [
  [a, 0],
  [0, b],
];

/**
 * SVD de una 2x2: A = Rot(φ) diag(s₁, s₂) Rot(θ) con s₁ ≥ |s₂|. Devuelve σ₁ ≥ σ₂ ≥ 0,
 * los vectores singulares derechos v₁, v₂ y los izquierdos u₁, u₂ (A vᵢ = σᵢ uᵢ).
 * Las fórmulas Q ± R evitan restar números parecidos: σ₂ sale con precisión relativa aunque sea diminuto.
 */
export function svd2x2(A: Mat2) {
  const [[a, b], [c, d]] = A;
  const E = (a + d) / 2;
  const F = (a - d) / 2;
  const G = (c + b) / 2;
  const H = (c - b) / 2;
  const Q = Math.hypot(E, H);
  const R = Math.hypot(F, G);
  const a1 = Math.atan2(G, F);
  const a2 = Math.atan2(H, E);
  const theta = (a2 - a1) / 2;
  const phi = (a2 + a1) / 2;
  const s1 = Q + R;
  const det = a * d - b * c;
  const s2 = s1 > 0 ? Math.abs(det) / s1 : 0;
  const sg = det < 0 ? -1 : 1;
  const v1: Vec2 = [Math.cos(theta), -Math.sin(theta)];
  const v2: Vec2 = [Math.sin(theta), Math.cos(theta)];
  const u1: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const u2: Vec2 = [-sg * Math.sin(phi), sg * Math.cos(phi)];
  return { s1, s2, v1, v2, u1, u2 };
}

export type NormKind = '1' | '2' | 'inf';

/** Norma vectorial ℓp en el plano. */
export function vnorm(v: Vec2, p: NormKind) {
  if (p === '1') return Math.abs(v[0]) + Math.abs(v[1]);
  if (p === 'inf') return Math.max(Math.abs(v[0]), Math.abs(v[1]));
  return Math.hypot(v[0], v[1]);
}

/** Norma de operador ℓp de una 2x2 y un vector unitario (en ℓp) donde se alcanza. */
export function opNorm2(A: Mat2, p: NormKind): { value: number; argmax: Vec2; which: number } {
  if (p === '1') {
    const c0 = Math.abs(A[0][0]) + Math.abs(A[1][0]);
    const c1 = Math.abs(A[0][1]) + Math.abs(A[1][1]);
    return c0 >= c1 ? { value: c0, argmax: [1, 0], which: 0 } : { value: c1, argmax: [0, 1], which: 1 };
  }
  if (p === 'inf') {
    const r0 = Math.abs(A[0][0]) + Math.abs(A[0][1]);
    const r1 = Math.abs(A[1][0]) + Math.abs(A[1][1]);
    const i = r0 >= r1 ? 0 : 1;
    const sgn = (x: number) => (x < 0 ? -1 : 1);
    return { value: Math.max(r0, r1), argmax: [sgn(A[i][0]), sgn(A[i][1])], which: i };
  }
  const S = svd2x2(A);
  return { value: S.s1, argmax: S.v1, which: 0 };
}

/** Todas las normas de la lección para una 2x2. */
export function allNorms2(A: Mat2) {
  const S = svd2x2(A);
  return {
    one: opNorm2(A, '1').value,
    inf: opNorm2(A, 'inf').value,
    maxEntry: Math.max(...A.flat().map(Math.abs)),
    spec: S.s1,
    frob: Math.hypot(S.s1, S.s2),
    nuc: S.s1 + S.s2,
    s1: S.s1,
    s2: S.s2,
  };
}

/** Frontera de la bola unidad ℓp del plano, recorrida en sentido antihorario desde (1, 0). */
export function unitBall(p: NormKind, n = 240): Vec2[] {
  if (p === '1') return [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]];
  if (p === 'inf') return [[1, 0], [1, 1], [-1, 1], [-1, -1], [1, -1], [1, 0]];
  return Array.from({ length: n + 1 }, (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)] as Vec2);
}

/** Punto de la frontera de la bola ℓp en la dirección del ángulo α (rayo desde el origen). */
export function ballPoint(p: NormKind, alpha: number): Vec2 {
  const d: Vec2 = [Math.cos(alpha), Math.sin(alpha)];
  const n = vnorm(d, p);
  return [d[0] / n, d[1] / n];
}

/* ------------------------------------------------------------------ */
/* Matrices densas pequeñas                                            */
/* ------------------------------------------------------------------ */

export type Mat = number[][];
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export function matmul(A: Mat, B: Mat): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C: Mat = Array.from({ length: m }, () => new Array(n).fill(0));
  for (let i = 0; i < m; i++)
    for (let l = 0; l < k; l++) {
      const a = A[i][l];
      if (a === 0) continue;
      const Bl = B[l];
      const Ci = C[i];
      for (let j = 0; j < n; j++) Ci[j] += a * Bl[j];
    }
  return C;
}
export const matvec = (A: Mat, x: number[]) => A.map((r) => r.reduce((s, a, j) => s + a * x[j], 0));
export const vnorm2 = (x: number[]) => Math.sqrt(x.reduce((s, v) => s + v * v, 0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

/** Valores singulares (decrecientes) por Jacobi de un lado; V opcional. */
export function singularValues(A: Mat, wantV = false): { s: number[]; V: Mat | null } {
  const m = A.length;
  const n = A[0].length;
  const W = A.map((r) => r.slice());
  const V = wantV ? eye(n) : null;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        let al = 0;
        let be = 0;
        let ga = 0;
        for (let i = 0; i < m; i++) {
          al += W[i][p] * W[i][p];
          be += W[i][q] * W[i][q];
          ga += W[i][p] * W[i][q];
        }
        const den = Math.sqrt(al * be);
        if (den === 0 || Math.abs(ga) <= 1e-15 * den) continue;
        off = Math.max(off, Math.abs(ga) / den);
        const zeta = (be - al) / (2 * ga);
        const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const wp = W[i][p];
          const wq = W[i][q];
          W[i][p] = c * wp - s * wq;
          W[i][q] = s * wp + c * wq;
        }
        if (V)
          for (let i = 0; i < n; i++) {
            const vp = V[i][p];
            const vq = V[i][q];
            V[i][p] = c * vp - s * vq;
            V[i][q] = s * vp + c * vq;
          }
      }
    if (off < 1e-13) break;
  }
  const norms = Array.from({ length: n }, (_, j) => Math.sqrt(W.reduce((a, r) => a + r[j] * r[j], 0)));
  const order = norms.map((_, j) => j).sort((a, b) => norms[b] - norms[a]);
  return { s: order.map((j) => norms[j]), V: V ? V.map((r) => order.map((j) => r[j])) : null };
}

/** Matriz ortogonal aleatoria n×n (QR de una gaussiana por Gram-Schmidt modificado, dos pasadas). */
export function randomOrthogonal(n: number, normal: () => number): Mat {
  const cols: number[][] = [];
  while (cols.length < n) {
    let v = Array.from({ length: n }, () => normal());
    for (let pass = 0; pass < 2; pass++)
      for (const q of cols) {
        const d = q.reduce((s, qi, i) => s + qi * v[i], 0);
        v = v.map((x, i) => x - d * q[i]);
      }
    const nv = vnorm2(v);
    if (nv > 1e-8) cols.push(v.map((x) => x / nv));
  }
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
}

/**
 * Resuelve A x = b por eliminación gaussiana con pivoteo parcial. Cada operación se redondea con `r`
 * (identidad: float64; Math.fround: float32 con las entradas también redondeadas a float32).
 */
export function solveGauss(Ain: Mat, bin: number[], r: (x: number) => number = (x) => x): number[] {
  const n = Ain.length;
  const A = Ain.map((row) => row.map(r));
  const b = bin.map(r);
  for (let k = 0; k < n; k++) {
    let piv = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[piv][k])) piv = i;
    if (piv !== k) {
      [A[k], A[piv]] = [A[piv], A[k]];
      [b[k], b[piv]] = [b[piv], b[k]];
    }
    const akk = A[k][k];
    if (akk === 0) continue;
    for (let i = k + 1; i < n; i++) {
      const l = r(A[i][k] / akk);
      if (l === 0) continue;
      for (let j = k + 1; j < n; j++) A[i][j] = r(A[i][j] - r(l * A[k][j]));
      A[i][k] = 0;
      b[i] = r(b[i] - r(l * b[k]));
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s = r(s - r(A[i][j] * x[j]));
    x[i] = A[i][i] === 0 ? NaN : r(s / A[i][i]);
  }
  return x;
}

/** Producto A·B redondeando cada operación con r (para formar AᵀA en la precisión de trabajo). */
export function matmulR(A: Mat, B: Mat, r: (x: number) => number): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C: Mat = Array.from({ length: m }, () => new Array(n).fill(0));
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let l = 0; l < k; l++) s = r(s + r(r(A[i][l]) * r(B[l][j])));
      C[i][j] = s;
    }
  return C;
}

/* Números de condición κ₂ de la matriz de Hilbert H_n (n = 1..16), calculados como
   λ_max(H_n) · λ_max(H_n⁻¹) con la inversa exacta en enteros (scipy.linalg.invhilbert(n, exact=True)). */
export const HILBERT_KAPPA = [
  1.0, 1.9281e1, 5.2406e2, 1.5514e4, 4.7661e5, 1.4951e7, 4.7537e8, 1.5258e10, 4.9315e11, 1.6026e13, 5.2307e14, 1.7132e16, 5.6279e17, 1.8534e19, 6.1166e20, 2.0223e22,
];

export const hilbert = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => 1 / (i + j + 1)));

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número para LaTeX. */
export function tx(x: number, d = 2) {
  const v = Math.abs(x) < 0.5 * 10 ** -d ? 0 : x;
  return v.toFixed(d);
}
/** Número para lecturas en texto plano, con el signo menos tipográfico (−). */
export function nf(x: number, d = 2) {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : 'n/d';
  return tx(x, d).replace('-', '−');
}
/** Potencia de diez legible: 1.5 × 10⁴. */
export function sci(x: number, d = 1) {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e <= 3) return nf(x, Math.max(0, d + 1 - Math.max(0, e)));
  const m = x / 10 ** e;
  const sup = String(e)
    .split('')
    .map((ch) => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' })[ch] ?? ch)
    .join('');
  return `${nf(m, d)} × 10${sup}`;
}
/** Potencia de diez en LaTeX. */
export function sciTex(x: number, d = 1) {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e <= 3) return tx(x, Math.max(0, d + 1 - Math.max(0, e)));
  return `${tx(x / 10 ** e, d)} \\times 10^{${e}}`;
}
export const deg = (r: number) => (r * 180) / Math.PI;
export const r2 = (x: number) => Math.round(x * 100) / 100;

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

/** Valor numérico que se puede animar hacia un objetivo (para botones como «Girar»). */
export function useAnimatedValue(initial: number) {
  const [value, setValue] = useState(initial);
  const raf = useRef(0);
  const cur = useRef(initial);
  cur.current = value;
  const animateTo = (target: number, ms = 600, onDone?: () => void) => {
    cancelAnimationFrame(raf.current);
    const v0 = cur.current;
    const t0 = performance.now();
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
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
