// Utilidades de los interactivos de m02-l05 (rango y los cuatro subespacios fundamentales).
// Álgebra en R³, SVD por Jacobi de un solo lado para matrices pequeñas (bases ortonormales de los cuatro
// subespacios y rango numérico), ajuste de capas de rango uno y formato de lecturas.

import { useLayoutEffect, useRef, useState } from 'react';
import type { Vec3 } from '@/widgets/kit';

export type Mat = number[][];

/* ------------------------------------------------------------------ */
/* Colores con significado (iguales en todos los interactivos y en el texto) */
/* ------------------------------------------------------------------ */

/** Color CSS de cada subespacio: fila azul, núcleo rojo, columna verde, núcleo izquierdo amarillo; resultado magenta. */
export const SUB = {
  row: 'var(--viz-1)',
  null: 'var(--viz-8)',
  col: 'var(--viz-6)',
  leftNull: 'var(--viz-4)',
  result: 'var(--viz-5)',
} as const;
/** Índices en useThemeTokens().viz (para WebGL). */
export const SUB_IDX = { row: 0, null: 7, col: 5, leftNull: 3, result: 4 } as const;

/* ------------------------------------------------------------------ */
/* Vectores en R³                                                      */
/* ------------------------------------------------------------------ */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function normalize3(a: Vec3): Vec3 {
  const n = norm3(a);
  return n > 0 ? scale3(a, 1 / n) : [0, 0, 0];
}
export const round3 = (a: Vec3, step = 0.01): Vec3 => a.map((x) => Math.round(x / step) * step) as Vec3;

/* ------------------------------------------------------------------ */
/* Matrices pequeñas                                                   */
/* ------------------------------------------------------------------ */

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => new Array(n).fill(0));
export const transpose = (A: Mat): Mat => (A[0] ?? []).map((_, j) => A.map((r) => r[j]));
export const matVec = (A: Mat, x: number[]): number[] => A.map((r) => r.reduce((s, a, j) => s + a * x[j], 0));
export const matVec3 = (A: Mat, x: Vec3): Vec3 => matVec(A, x) as Vec3;
export function matMul(A: Mat, B: Mat): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0]?.length ?? 0;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++) for (let p = 0; p < k; p++) for (let j = 0; j < n; j++) C[i][j] += A[i][p] * B[p][j];
  return C;
}
export const col = (A: Mat, j: number): number[] => A.map((r) => r[j]);
export const frob = (A: Mat) => Math.sqrt(A.reduce((s, r) => s + r.reduce((t, x) => t + x * x, 0), 0));
export const outer = (u: number[], v: number[]): Mat => u.map((ui) => v.map((vj) => ui * vj));
export const addMat = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((x, j) => x + B[i][j]));
export const subMat = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((x, j) => x - B[i][j]));
export const det3 = (A: Mat) =>
  A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);

/* ------------------------------------------------------------------ */
/* SVD de una matriz pequeña (Jacobi de un solo lado)                  */
/* ------------------------------------------------------------------ */

export interface SVD {
  /** m×m, columnas ortonormales: las r primeras son base de col(A); las demás, de null(Aᵀ) */
  U: Mat;
  /** valores singulares en orden descendente (longitud n; los sobrantes valen 0) */
  s: number[];
  /** n×n, columnas ortonormales: las r primeras son base de col(Aᵀ); las demás, de null(A) */
  V: Mat;
}

/**
 * A = U diag(s) Vᵀ por Jacobi de un solo lado (Hestenes): rota pares de columnas de A hasta que son ortogonales
 * y acumula las rotaciones en V. Tiene alta precisión relativa incluso en valores singulares diminutos, que es
 * justo lo que decide el rango. Pensado para matrices de hasta 10×10.
 */
export function svd(A: Mat): SVD {
  const m = A.length;
  const n = A[0]?.length ?? 0;
  // trabajamos por columnas: W[j] es la columna j (longitud m)
  const W = Array.from({ length: n }, (_, j) => A.map((r) => r[j]));
  const Vc: number[][] = Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        let alpha = 0;
        let beta = 0;
        let gamma = 0;
        for (let i = 0; i < m; i++) {
          alpha += W[p][i] * W[p][i];
          beta += W[q][i] * W[q][i];
          gamma += W[p][i] * W[q][i];
        }
        if (gamma === 0 || Math.abs(gamma) <= 1e-15 * Math.sqrt(alpha * beta)) continue;
        rotated = true;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const wp = W[p][i];
          const wq = W[q][i];
          W[p][i] = c * wp - s * wq;
          W[q][i] = s * wp + c * wq;
        }
        for (let i = 0; i < n; i++) {
          const vp = Vc[p][i];
          const vq = Vc[q][i];
          Vc[p][i] = c * vp - s * vq;
          Vc[q][i] = s * vp + c * vq;
        }
      }
    if (!rotated) break;
  }
  const order = W.map((w, j) => ({ j, s: Math.hypot(...w) })).sort((a, b) => b.s - a.s);
  const s = order.map((o) => o.s);
  const Vcols = order.map((o) => Vc[o.j]);
  // columnas de U: W_j / s_j para los valores singulares no despreciables; el resto se completa
  const s1 = s[0] ?? 0;
  const Ucols: number[][] = [];
  for (let k = 0; k < Math.min(m, n); k++) {
    if (s[k] > 1e-13 * s1 && s[k] > 1e-300) Ucols.push(W[order[k].j].map((x) => x / s[k]));
    else break;
  }
  completeOrthonormal(Ucols, m);
  const U = Array.from({ length: m }, (_, i) => Ucols.map((c) => c[i]));
  const V = Array.from({ length: n }, (_, i) => Vcols.map((c) => c[i]));
  while (s.length < n) s.push(0);
  return { U, s, V };
}

/** Completa una lista de vectores ortonormales de R^m hasta una base ortonormal (Gram-Schmidt con la base canónica). */
export function completeOrthonormal(cols: number[][], m: number) {
  for (let e = 0; e < m && cols.length < m; e++) {
    let v: number[] = Array.from({ length: m }, (_, i) => (i === e ? 1 : 0));
    for (let pass = 0; pass < 2; pass++)
      for (const q of cols) {
        const d = q.reduce((acc, qi, i) => acc + qi * v[i], 0);
        v = v.map((vi, i) => vi - d * q[i]);
      }
    const nv = Math.hypot(...v);
    if (nv > 1e-8) cols.push(v.map((x) => x / nv));
  }
}

/** Rango numérico: valores singulares mayores que tol · σ₁. */
export function numericalRank(s: number[], tol = 1e-9): number {
  if (!s.length || !(s[0] > 1e-12)) return 0;
  return s.filter((x) => x > tol * s[0]).length;
}

export interface Subspaces3 {
  r: number;
  s: number[];
  /** bases ortonormales (vectores de R³) */
  row: Vec3[];
  null: Vec3[];
  col: Vec3[];
  leftNull: Vec3[];
}

/** Bases ortonormales de los cuatro subespacios de una matriz 3×3. */
export function fourSubspaces3(A: Mat, tol = 1e-9): Subspaces3 {
  const { U, s, V } = svd(A);
  const r = numericalRank(s, tol);
  const cols = (M: Mat) => [0, 1, 2].map((j) => [M[0][j], M[1][j], M[2][j]] as Vec3);
  const Vc = cols(V);
  const Uc = cols(U);
  return { r, s, row: Vc.slice(0, r), null: Vc.slice(r), col: Uc.slice(0, r), leftNull: Uc.slice(r) };
}

/** Proyección ortogonal sobre el subespacio generado por una base ortonormal. */
export function projectOnto(x: Vec3, basis: Vec3[]): Vec3 {
  let p: Vec3 = [0, 0, 0];
  for (const q of basis) p = add3(p, scale3(q, dot3(q, x)));
  return p;
}

/* ------------------------------------------------------------------ */
/* Capas de rango uno                                                  */
/* ------------------------------------------------------------------ */

/** Suma de productos exteriores Σ u_k v_kᵀ (m×n). */
export function sumOfOuters(us: number[][], vs: number[][], m: number, n: number): Mat {
  const S = zeros(m, n);
  us.forEach((u, k) => {
    const v = vs[k];
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) S[i][j] += u[i] * v[j];
  });
  return S;
}

/**
 * Mejor capa de rango uno u vᵀ para una matriz R (mínimo de ‖R − u vᵀ‖_F) por mínimos cuadrados alternos:
 * con v fijo, el mejor u es R v / ‖v‖², y viceversa. Es la iteración de la potencia sobre RᵀR, y converge al
 * primer par de vectores singulares. Devuelve u y v con el mismo máximo absoluto (para que quepan en las barras).
 */
export function bestRankOne(R: Mat, v0?: number[], iters = 200): { u: number[]; v: number[] } {
  const m = R.length;
  const n = R[0].length;
  let v = v0 && v0.some((x) => Math.abs(x) > 1e-9) ? [...v0] : new Array(n).fill(1);
  // si v es casi ortogonal a todo R, se arranca con la columna de R de mayor norma
  const Rt = transpose(R);
  let u = matVec(R, v);
  if (Math.hypot(...u) < 1e-9 * (frob(R) * Math.hypot(...v) + 1e-300)) {
    let best = 0;
    let bi = 0;
    for (let i = 0; i < m; i++) {
      const nr = Math.hypot(...R[i]);
      if (nr > best) {
        best = nr;
        bi = i;
      }
    }
    v = [...R[bi]];
  }
  if (frob(R) < 1e-12) return { u: new Array(m).fill(0), v: new Array(n).fill(0) };
  for (let it = 0; it < iters; it++) {
    const vv = v.reduce((s, x) => s + x * x, 0);
    if (vv < 1e-300) break;
    u = matVec(R, v).map((x) => x / vv);
    const uu = u.reduce((s, x) => s + x * x, 0);
    if (uu < 1e-300) break;
    v = matVec(Rt, u).map((x) => x / uu);
  }
  return balance(u, v);
}

/** Reparte la escala entre u y v para que tengan el mismo máximo absoluto (u vᵀ no cambia). */
export function balance(u: number[], v: number[]): { u: number[]; v: number[] } {
  const mu = Math.max(...u.map(Math.abs));
  const mv = Math.max(...v.map(Math.abs));
  if (!(mu > 0) || !(mv > 0)) return { u: u.map(() => 0), v: v.map(() => 0) };
  // signo: que la entrada mayor de v sea positiva (la capa no cambia al cambiar el signo de los dos)
  const jv = v.reduce((bj, x, j) => (Math.abs(x) > Math.abs(v[bj]) ? j : bj), 0);
  const sg = v[jv] < 0 ? -1 : 1;
  const k = Math.sqrt(mv / mu);
  return { u: u.map((x) => sg * x * k), v: v.map((x) => (sg * x) / k) };
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico; notación e compacta si es muy pequeño. */
export function fmtAuto(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const a = Math.abs(x);
  if (a !== 0 && a < 0.5 * 10 ** -digits) {
    let e = Math.floor(Math.log10(a));
    let mant = x / 10 ** e;
    if (Math.abs(Number(mant.toFixed(1))) >= 10) {
      e += 1;
      mant /= 10;
    }
    return `${mant.toFixed(1).replace('-', '−')}e${String(e).replace('-', '−')}`;
  }
  const s = x.toFixed(digits);
  return Number(s) === 0 ? s.replace('-', '') : s.replace('-', '−');
}

/** Número en LaTeX con decimales fijos y sin «−0.00». */
export function texN(x: number, digits = 2): string {
  const s = x.toFixed(digits);
  return Number(s) === 0 ? (0).toFixed(digits) : s;
}

/** Vector columna en LaTeX. */
export const texCol = (v: number[], digits = 2) => `\\begin{bmatrix} ${v.map((x) => texN(x, digits)).join(' \\\\ ')} \\end{bmatrix}`;

/** Vector como tupla en texto: (1.00, −0.50, 2.00). */
export const fmtTuple = (v: number[], digits = 2) => `(${v.map((x) => fmtAuto(x, digits)).join(', ')})`;

/** Ancho de un elemento (para SVG propios que conservan el tamaño del texto). */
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
