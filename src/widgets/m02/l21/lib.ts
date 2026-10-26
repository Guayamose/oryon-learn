/* Utilidades de los interactivos de m02-l21 (cálculo matricial con diferenciales). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type Mat = number[][];

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => Array(n).fill(0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const shape = (A: Mat): [number, number] => [A.length, A[0]?.length ?? 0];
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export const matmul = (A: Mat, B: Mat): Mat => A.map((r) => B[0].map((_, j) => r.reduce((acc, x, k) => acc + x * B[k][j], 0)));
export const add = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((x, j) => x + B[i][j]));
export const sub = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((x, j) => x - B[i][j]));
export const scale = (A: Mat, s: number): Mat => A.map((r) => r.map((x) => x * s));
export const hadamard = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((x, j) => x * B[i][j]));
export const mapM = (A: Mat, f: (x: number) => number): Mat => A.map((r) => r.map(f));
export const inner = (A: Mat, B: Mat) => A.reduce((acc, r, i) => acc + r.reduce((a2, x, j) => a2 + x * B[i][j], 0), 0);
export const frob = (A: Mat) => Math.sqrt(inner(A, A));
export const colVec = (v: number[]): Mat => v.map((x) => [x]);
export const diagM = (v: number[]): Mat => v.map((x, i) => v.map((_, j) => (i === j ? x : 0)));

/** Inversa por Gauss-Jordan con pivoteo parcial (null si es singular). */
export function inv(A: Mat): Mat | null {
  const n = A.length;
  const M = A.map((r, i) => [...r, ...eye(n)[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c];
    for (let j = 0; j < 2 * n; j++) M[c][j] /= piv;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      if (f !== 0) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map((r) => r.slice(n));
}

/** Matrices aleatorias con semilla (normal estándar). */
export function randn(normal: () => number, m: number, n: number, s = 1): Mat {
  return Array.from({ length: m }, () => Array.from({ length: n }, () => s * normal()));
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const MINUS = '−';

/** Número con signo menos tipográfico. */
export function nf(x: number, d = 2) {
  if (!Number.isFinite(x)) return '∞';
  const s = (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
  return s.startsWith('-') ? MINUS + s.slice(1) : s;
}

/** Notación científica compacta: 3.2·10⁻⁸. */
export function sci(x: number, d = 1) {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e <= 3) return nf(x, Math.max(0, d + 1 - e));
  const m = x / 10 ** e;
  return `${nf(m, d)}·10${sup(e)}`;
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (k: number) => String(k).split('').map((c) => SUP[c] ?? c).join('');

/** Matriz en LaTeX con signo menos limpio. */
export function texM(A: Mat, d = 2) {
  const cell = (x: number) => {
    const s = (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
    return s;
  };
  return `\\begin{bmatrix}${A.map((r) => r.map(cell).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
}

/** Redondeo a centésimas para coordenadas SVG calculadas a mano. */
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
