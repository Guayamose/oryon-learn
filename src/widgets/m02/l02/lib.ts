// Utilidades de los interactivos de m02-l02 (espacios vectoriales, independencia, bases y dimensión).
// Álgebra en R³, SVD por Jacobi de un solo lado, aritmética racional exacta para el lema de intercambio
// y las bases de polinomios de grado ≤ 3 en [0, 1].

import { useLayoutEffect, useRef, useState } from 'react';
import type { Vec3 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Vectores en R³                                                      */
/* ------------------------------------------------------------------ */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const det3 = (a: Vec3, b: Vec3, c: Vec3) => dot3(a, cross3(b, c));

/* ------------------------------------------------------------------ */
/* SVD de una matriz pequeña dada por columnas (Jacobi de un solo lado) */
/* ------------------------------------------------------------------ */

/**
 * Valores singulares (descendentes) y vectores singulares izquierdos de la matriz cuyas columnas son `cols`.
 * Jacobi de un solo lado (Hestenes): ortogonaliza las columnas por pares con rotaciones. Tiene alta precisión
 * relativa incluso para valores singulares diminutos, que es justo lo que queremos mostrar.
 */
export function svdCols(cols: number[][]): { s: number[]; u: number[][] } {
  const k = cols.length;
  if (k === 0) return { s: [], u: [] };
  const m = cols[0].length;
  const U = cols.map((c) => [...c]);
  for (let sweep = 0; sweep < 40; sweep++) {
    let rotated = false;
    for (let p = 0; p < k - 1; p++)
      for (let q = p + 1; q < k; q++) {
        let alpha = 0;
        let beta = 0;
        let gamma = 0;
        for (let i = 0; i < m; i++) {
          alpha += U[p][i] * U[p][i];
          beta += U[q][i] * U[q][i];
          gamma += U[p][i] * U[q][i];
        }
        if (gamma === 0 || Math.abs(gamma) <= 1e-17 * Math.sqrt(alpha * beta)) continue;
        rotated = true;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const up = U[p][i];
          const uq = U[q][i];
          U[p][i] = c * up - s * uq;
          U[q][i] = s * up + c * uq;
        }
      }
    if (!rotated) break;
  }
  const pairs = U.map((col) => {
    const n = Math.hypot(...col);
    return { s: n, u: n > 0 ? col.map((x) => x / n) : col.map(() => 0) };
  }).sort((a, b) => b.s - a.s);
  return { s: pairs.map((p) => p.s), u: pairs.map((p) => p.u) };
}

/** Rango numérico: número de valores singulares mayores que tau · sigma_1. */
export function numericalRank(s: number[], tau: number): number {
  if (!s.length || s[0] === 0) return 0;
  return s.filter((x) => x > tau * s[0]).length;
}

/** Volumen normalizado: sqrt(det Gram) / producto de normas, en [0, 1] (desigualdad de Hadamard). */
export function normalizedVolume(cols: number[][]): number {
  const { s } = svdCols(cols);
  const norms = cols.map((c) => Math.hypot(...c));
  if (norms.some((n) => n === 0)) return 0;
  const vol = s.reduce((a, b) => a * b, 1);
  return Math.min(1, vol / norms.reduce((a, b) => a * b, 1));
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/**
 * Número con signo menos tipográfico; notación e compacta (4.8e−18) si es muy pequeño o grande.
 * Se usa en texto HTML con fuente monoespaciada: los superíndices Unicode no están en su subconjunto latino.
 */
export function fmtAuto(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const a = Math.abs(x);
  if (a !== 0 && (a < 10 ** -digits * 5 || a >= 1e5)) {
    let e = Math.floor(Math.log10(a));
    let m = x / 10 ** e;
    if (Math.abs(Number(m.toFixed(1))) >= 10) {
      e += 1;
      m /= 10;
    }
    return `${m.toFixed(1).replace('-', '−')}e${String(e).replace('-', '−')}`;
  }
  const s = x.toFixed(digits);
  return s.startsWith('-') && Number(s) !== 0 ? `−${s.slice(1)}` : s.replace('-', '');
}

/** Notación e compacta para tolerancias: 1e−10, 3.2e−2. */
export function fmtE(x: number): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)) + 1e-9);
  const m = x / 10 ** e;
  const ms = Math.abs(m - 1) < 0.05 ? '1' : m.toFixed(1);
  return `${ms}e${String(e).replace('-', '−')}`;
}

/** Igual que fmtAuto pero en LaTeX: 3.1 \cdot 10^{-9}. */
export function texAuto(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  const a = Math.abs(x);
  if (a !== 0 && (a < 10 ** -digits * 5 || a >= 1e5)) {
    let e = Math.floor(Math.log10(a));
    let m = x / 10 ** e;
    if (Math.abs(Number(m.toFixed(1))) >= 10) {
      e += 1;
      m /= 10;
    }
    return `${m.toFixed(1)} \\cdot 10^{${e}}`;
  }
  const s = x.toFixed(digits);
  return Number(s) === 0 ? s.replace('-', '') : s;
}

/** Ancho de un elemento (para SVG propios que deben conservar el tamaño del texto). */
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
/* Racionales exactos (para el lema de intercambio)                    */
/* ------------------------------------------------------------------ */

export type Frac = { n: number; d: number };

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
export function frac(n: number, d = 1): Frac {
  if (d === 0) throw new Error('denominador nulo');
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return { n: (s * n) / g, d: (s * d) / g };
}
export const fadd = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const fsub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const fmul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);
export const fdiv = (a: Frac, b: Frac) => frac(a.n * b.d, a.d * b.n);
export const fzero = (a: Frac) => a.n === 0;
export const fabs = (a: Frac) => Math.abs(a.n / a.d);

/** Racional en LaTeX: 3, -2, \tfrac{2}{3}, -\tfrac{1}{3}. */
export function texFrac(a: Frac): string {
  if (a.d === 1) return String(a.n);
  return `${a.n < 0 ? '-' : ''}\\tfrac{${Math.abs(a.n)}}{${a.d}}`;
}

/** Forma escalonada reducida exacta de [cols | rhs] (la columna rhs es nula si no se pasa). */
function rref(cols: number[][], rhs?: number[]) {
  const m = cols[0]?.length ?? rhs?.length ?? 0;
  const n = cols.length;
  const A: Frac[][] = Array.from({ length: m }, (_, i) => [...cols.map((c) => frac(c[i])), frac(rhs ? rhs[i] : 0)]);
  const pivots: number[] = [];
  let row = 0;
  for (let j = 0; j < n && row < m; j++) {
    let p = -1;
    for (let i = row; i < m; i++) if (!fzero(A[i][j])) { p = i; break; }
    if (p < 0) continue;
    [A[row], A[p]] = [A[p], A[row]];
    const piv = A[row][j];
    A[row] = A[row].map((v) => fdiv(v, piv));
    for (let i = 0; i < m; i++) {
      if (i === row || fzero(A[i][j])) continue;
      const f = A[i][j];
      A[i] = A[i].map((v, k) => fsub(v, fmul(f, A[row][k])));
    }
    pivots.push(j);
    row++;
  }
  return { A, pivots, row, m };
}

/**
 * Base exacta del núcleo de la matriz con columnas `cols`: un vector por cada variable libre (esa variable a 1,
 * las demás libres a 0). Cada vector es una relación de dependencia entre las columnas.
 */
export function nullspaceExact(cols: number[][]): Frac[][] {
  if (!cols.length) return [];
  const n = cols.length;
  const { A, pivots } = rref(cols);
  const free = Array.from({ length: n }, (_, j) => j).filter((j) => !pivots.includes(j));
  return free.map((f) => {
    const x: Frac[] = Array.from({ length: n }, () => frac(0));
    x[f] = frac(1);
    pivots.forEach((p, r) => (x[p] = fsub(frac(0), A[r][f])));
    return x;
  });
}

/**
 * Forma escalonada reducida exacta de la matriz con columnas `cols` (enteros). Devuelve las columnas pivote.
 * Si se pasa `rhs`, devuelve también una solución de [cols] x = rhs con las variables libres a cero
 * (o null si el sistema es incompatible).
 */
export function rrefSolve(cols: number[][], rhs?: number[]): { pivots: number[]; x: Frac[] | null } {
  const n = cols.length;
  const { A, pivots, row, m } = rref(cols, rhs);
  if (!rhs) return { pivots, x: null };
  for (let i = row; i < m; i++) if (!fzero(A[i][n])) return { pivots, x: null };
  const x: Frac[] = Array.from({ length: n }, () => frac(0));
  pivots.forEach((j, r) => (x[j] = A[r][n]));
  return { pivots, x };
}

/* ------------------------------------------------------------------ */
/* Polinomios de grado ≤ 3 en [0, 1]                                   */
/* ------------------------------------------------------------------ */

export type PolyBasis = 'mono' | 'leg' | 'bern';

/** Columnas: coeficientes en monomios (1, x, x², x³) de cada función de la base. */
export const BASIS_TO_MONO: Record<PolyBasis, number[][]> = {
  mono: [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ],
  // Legendre desplazados a [0, 1]: 1, 2x − 1, 6x² − 6x + 1, 20x³ − 30x² + 12x − 1
  leg: [
    [1, 0, 0, 0],
    [-1, 2, 0, 0],
    [1, -6, 6, 0],
    [-1, 12, -30, 20],
  ],
  // Bernstein de grado 3: (1 − x)³, 3x(1 − x)², 3x²(1 − x), x³
  bern: [
    [1, -3, 3, -1],
    [0, 3, -6, 3],
    [0, 0, 3, -3],
    [0, 0, 0, 1],
  ],
};

/** Inversas exactas (calculadas con SymPy): columnas = coordenadas de 1, x, x², x³ en cada base. */
const MONO_TO_BASIS: Record<PolyBasis, number[][]> = {
  mono: BASIS_TO_MONO.mono,
  leg: [
    [1, 0, 0, 0],
    [1 / 2, 1 / 2, 0, 0],
    [1 / 3, 1 / 2, 1 / 6, 0],
    [1 / 4, 9 / 20, 1 / 4, 1 / 20],
  ],
  bern: [
    [1, 1, 1, 1],
    [0, 1 / 3, 2 / 3, 1],
    [0, 0, 1 / 3, 1],
    [0, 0, 0, 1],
  ],
};

/** combinación de columnas: sum_k c[k] * cols[k] */
function combine(cols: number[][], c: number[]): number[] {
  const out = [0, 0, 0, 0];
  cols.forEach((col, k) => col.forEach((v, i) => (out[i] += c[k] * v)));
  return out;
}

/** coordenadas en `basis` de un polinomio dado por sus coeficientes en monomios */
export const coordsIn = (basis: PolyBasis, mono: number[]) => combine(MONO_TO_BASIS[basis], mono);
/** coeficientes en monomios de un polinomio dado por sus coordenadas en `basis` */
export const monoFrom = (basis: PolyBasis, c: number[]) => combine(BASIS_TO_MONO[basis], c);

/** valor de la k-ésima función de la base en x */
export function basisFn(basis: PolyBasis, k: number, x: number): number {
  const col = BASIS_TO_MONO[basis][k];
  return col[0] + x * (col[1] + x * (col[2] + x * col[3]));
}

/** valor del polinomio de coeficientes en monomios `a` en x (Horner) */
export const evalMono = (a: number[], x: number) => a[0] + x * (a[1] + x * (a[2] + x * a[3]));

/**
 * Amplificación del error relativo en las coordenadas: max_x sum_k |c_k phi_k(x)| / max_x |p(x)|.
 * Es el factor por el que un error relativo δ en cada coordenada puede aparecer, en el peor caso, en p.
 */
export function amplification(basis: PolyBasis, mono: number[], samples = 241): { amp: number; pmax: number; smax: number } {
  const c = coordsIn(basis, mono);
  let pmax = 0;
  let smax = 0;
  for (let i = 0; i < samples; i++) {
    const x = i / (samples - 1);
    pmax = Math.max(pmax, Math.abs(evalMono(mono, x)));
    let s = 0;
    for (let k = 0; k < 4; k++) s += Math.abs(c[k] * basisFn(basis, k, x));
    smax = Math.max(smax, s);
  }
  return { amp: pmax > 1e-12 ? smax / pmax : NaN, pmax, smax };
}
