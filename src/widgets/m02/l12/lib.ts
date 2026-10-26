// Utilidades de los interactivos de m02-l12 (matrices simétricas, teorema espectral y formas cuadráticas).
// Autovalores de simétricas 2x2 y 3x3, rampas de color resueltas para canvas, ganchos de tamaño y formato.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Vec2, Vec3 } from '@/widgets/kit';
import { fmt } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

/** true tras el primer efecto (evita discrepancias de hidratación en widgets que miden su ancho). */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Ancho en píxeles de un elemento (ResizeObserver). */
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

/* ------------------------------------------------------------------ */
/* Simétricas 2x2                                                      */
/* ------------------------------------------------------------------ */

export interface Sym2Eig {
  /** autovalores con l1 >= l2 */
  l1: number;
  l2: number;
  /** autovectores unitarios (q2 es q1 girado 90° en sentido antihorario) */
  q1: Vec2;
  q2: Vec2;
  /** ángulo de q1 con el eje x, en (-π/2, π/2] */
  phi: number;
}

/** Autovalores y autovectores de [[a, b], [b, c]] con fórmulas cerradas estables. */
export function eigSym2(a: number, b: number, c: number): Sym2Eig {
  const m = (a + c) / 2;
  const r = Math.hypot((a - c) / 2, b);
  // 2φ es el ángulo del vector (a - c, 2b): q1 = (cos φ, sin φ)
  let phi = Math.abs(b) < 1e-14 && Math.abs(a - c) < 1e-14 ? 0 : 0.5 * Math.atan2(2 * b, a - c);
  if (phi <= -Math.PI / 2 + 1e-12) phi += Math.PI;
  const q1: Vec2 = [Math.cos(phi), Math.sin(phi)];
  const q2: Vec2 = [-q1[1], q1[0]];
  return { l1: m + r, l2: m - r, q1, q2, phi };
}

/** Forma cuadrática 2D q(x) = a x² + 2b xy + c y². */
export const quad2 = (a: number, b: number, c: number, x: number, y: number) => a * x * x + 2 * b * x * y + c * y * y;

/** Matriz simétrica Q Λ Qᵀ con Q la rotación de ángulo phi. */
export function symFromSpectral(l1: number, l2: number, phi: number): { a: number; b: number; c: number } {
  const co = Math.cos(phi);
  const si = Math.sin(phi);
  return { a: l1 * co * co + l2 * si * si, b: (l1 - l2) * co * si, c: l1 * si * si + l2 * co * co };
}

/* ------------------------------------------------------------------ */
/* Simétricas 3x3 (Jacobi cíclico: exacto a precisión de máquina)      */
/* ------------------------------------------------------------------ */

export type Mat3 = [Vec3, Vec3, Vec3];

/** Autovalores (descendentes) y autovectores (columnas de V, como filas aquí: vecs[i]) de una simétrica 3x3. */
export function eigSym3(M: Mat3): { values: Vec3; vecs: [Vec3, Vec3, Vec3] } {
  const A = M.map((r) => [...r]) as number[][];
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 30; sweep++) {
    const off = Math.hypot(A[0][1], A[0][2], A[1][2]);
    if (off < 1e-15 * (1 + Math.hypot(A[0][0], A[1][1], A[2][2]))) break;
    for (let p = 0; p < 2; p++)
      for (let q = p + 1; q < 3; q++) {
        if (A[p][q] === 0) continue;
        const tau = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 3; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const idx = [0, 1, 2].sort((i, j) => A[j][j] - A[i][i]);
  const values = idx.map((i) => A[i][i]) as Vec3;
  const vecs = idx.map((i) => [V[0][i], V[1][i], V[2][i]] as Vec3) as [Vec3, Vec3, Vec3];
  return { values, vecs };
}

export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const matVec3 = (M: Mat3, v: Vec3): Vec3 => [dot3(M[0], v), dot3(M[1], v), dot3(M[2], v)];
export const unit3 = (a: Vec3): Vec3 => scale3(a, 1 / (norm3(a) || 1));

/** Base ortonormal (u, v) del plano perpendicular a n (unitario). */
export function planeBasis(n: Vec3): [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = unit3(cross3(helper, n));
  const v = cross3(n, u);
  return [u, v];
}

/** Matriz Q diag(l) Qᵀ con Q dada por columnas (vecs[i] es la columna i). */
export function symFromEig3(l: Vec3, vecs: [Vec3, Vec3, Vec3]): Mat3 {
  const M: number[][] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += l[k] * vecs[k][i] * vecs[k][j];
  return M as Mat3;
}

/** Compresión 2x2 de A al plano de base ortonormal (u, v): devuelve sus autovalores μ1 >= μ2. */
export function compress(A: Mat3, u: Vec3, v: Vec3) {
  const Au = matVec3(A, u);
  const Av = matVec3(A, v);
  const a = dot3(u, Au);
  const b = dot3(u, Av);
  const c = dot3(v, Av);
  const e = eigSym2(a, b, c);
  return { mu1: e.l1, mu2: e.l2, a, b, c, e };
}

/* ------------------------------------------------------------------ */
/* Color: rampas resueltas para canvas                                 */
/* ------------------------------------------------------------------ */

function hexToRgb(h: string): [number, number, number] {
  const s = h.trim();
  if (s.startsWith('rgb')) {
    const m = s.match(/[\d.]+/g) ?? ['0', '0', '0'];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  let x = s.replace('#', '');
  if (x.length === 3) x = x.split('').map((ch) => ch + ch).join('');
  const n = parseInt(x.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mezcla lineal de dos colores (hex o rgb) en t ∈ [0, 1]. */
export function mix(c1: string, c2: string, t: number): string {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  const u = Math.min(1, Math.max(0, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}

/** Color de una rampa de varios tramos en t ∈ [0, 1]. */
export function ramp(colors: string[], t: number): string {
  const u = Math.min(1, Math.max(0, t)) * (colors.length - 1);
  const k = Math.min(colors.length - 2, Math.floor(u));
  return mix(colors[k], colors[k + 1], u - k);
}

/** Rampa divergente: v ∈ [-1, 1] → neg ... mid ... pos. */
export function diverging(neg: string, mid: string, pos: string, v: number): string {
  return v < 0 ? mix(mid, neg, Math.min(1, -v)) : mix(mid, pos, Math.min(1, v));
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número para LaTeX (signo menos de TeX). */
export const tx = (x: number, d = 2) => fmt(x, d).replace('−', '-');

/** Grados con el número de decimales adecuado. */
export function deg(rad: number, d = 1) {
  return `${fmt((rad * 180) / Math.PI, d)}°`;
}

/** Puntos de una circunferencia de radio r. */
export function circlePts(r = 1, n = 160, c: Vec2 = [0, 0]): Vec2[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)] as Vec2;
  });
}

/** Tipo de una forma cuadrática según los signos de sus autovalores (tolerancia tol). */
export function inertia(values: number[], tol = 1e-9) {
  let pos = 0;
  let neg = 0;
  let zero = 0;
  for (const v of values) {
    if (v > tol) pos++;
    else if (v < -tol) neg++;
    else zero++;
  }
  const n = values.length;
  let kind: string;
  if (pos === n) kind = 'definida positiva';
  else if (neg === n) kind = 'definida negativa';
  else if (zero === n) kind = 'nula';
  else if (neg === 0) kind = 'semidefinida positiva';
  else if (pos === 0) kind = 'semidefinida negativa';
  else kind = 'indefinida';
  return { pos, neg, zero, kind };
}
