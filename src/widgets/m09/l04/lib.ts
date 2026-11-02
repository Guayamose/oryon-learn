/*
  Utilidades compartidas por los interactivos de m09-l04 (LU con pivoteo, Cholesky, relleno y refinamiento).
  - Formato científico compacto con signo menos tipográfico y texto SVG en coordenadas de un <Plot>.
  - Eliminación gaussiana in situ, con o sin pivoteo parcial, en doble o en float32 exacto (Math.fround tras
    cada operación), guardando una instantánea por columna eliminada.
  - Factor de crecimiento de la eliminación con pivoteo parcial.
  - Matrices aleatorias de condición prescrita (U diag(s) Vᵀ con U, V ortogonales de Householder).
  - LU en float32 y refinamiento iterativo con residuo en doble (el esquema de LAPACK dsgesv).
  - Factorización simbólica de Cholesky: patrón de L y relleno.
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, r2, rng, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (e: number) =>
  String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');

/** Notación científica legible: 1.24 × 10⁻¹⁷. Entre 0.01 y 10⁴ usa notación decimal. */
export function sci(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (a >= 0.01 && a < 1e4) {
    const d = a >= 100 ? Math.max(0, digits - 2) : a >= 10 ? Math.max(0, digits - 1) : digits;
    return sign + a.toFixed(d);
  }
  let e = Math.floor(Math.log10(a));
  let m = a / 10 ** e;
  if (Number(m.toFixed(Math.max(0, digits - 1))) >= 10) {
    e += 1;
    m /= 10;
  }
  return `${sign}${m.toFixed(Math.max(0, digits - 1))} × 10${sup(e)}`;
}

/** Notación científica en LaTeX: 1.2 \times 10^{-17}. */
export function texSci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return String.raw`\infty`;
  if (x === 0) return '0';
  const a = Math.abs(x);
  const sign = x < 0 ? '-' : '';
  if (a >= 0.01 && a < 1e4) return sign + a.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : digits);
  let e = Math.floor(Math.log10(a));
  let m = a / 10 ** e;
  if (Number(m.toFixed(Math.max(0, digits - 1))) >= 10) {
    e += 1;
    m /= 10;
  }
  return `${sign}${m.toFixed(Math.max(0, digits - 1))} \\times 10^{${e}}`;
}

/** Formato corto para celdas de matriz: 3 cifras entre 10⁻³ y 10⁴; si no, 1.3e12. */
export function cell(x: number, compact = false): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (a >= 1e-3 && a < 1e4) {
    const s = a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2);
    return sign + (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
  }
  let e = Math.floor(Math.log10(a));
  let m = a / 10 ** e;
  if (Number(m.toFixed(compact ? 0 : 1)) >= 10) {
    e += 1;
    m /= 10;
  }
  return `${sign}${m.toFixed(compact ? 0 : 1)}e${e}`.replace('e-', 'e−');
}

/** Potencia de diez como etiqueta de eje: 10⁻⁸. */
export function pow10(e: number): string {
  if (e === 0) return '1';
  if (e === 1) return '10';
  return '10' + sup(e);
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** true solo en el cliente (para cálculos que no deben hacerse en el renderizado del servidor). */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Eliminación gaussiana in situ                                       */
/* ------------------------------------------------------------------ */

export type Mat = number[][];
export const f32 = Math.fround;
export const ident = (x: number) => x;
export const U64 = 2 ** -53;
export const U32 = 2 ** -24;

export interface ElimSnapshot {
  /** matriz in situ: multiplicadores bajo la diagonal en las columnas ya eliminadas, U encima */
  M: Mat;
  /** lado derecho transformado (L⁻¹ P b en las filas ya procesadas) */
  rhs: number[];
  /** columnas ya eliminadas */
  k: number;
  /** fila (en el orden original) que se ha llevado al pivote en este paso, o −1 */
  swappedFrom: number;
  /** orden actual de las filas originales */
  perm: number[];
}

export interface ElimResult {
  snaps: ElimSnapshot[];
  x: number[];
  /** factor de crecimiento: máx |a⁽ᵏ⁾| / máx |a| */
  rho: number;
  maxL: number;
  /** máx |L̂Û − PA| (calculado en doble a partir de los factores) */
  resid: number;
  zeroPivot: boolean;
}

/** Eliminación gaussiana con (o sin) pivoteo parcial, con la aritmética fl, y sustituciones. */
export function eliminate(A: Mat, b: number[], pivot: boolean, fl: (x: number) => number): ElimResult {
  const n = A.length;
  const M = A.map((r) => r.map(fl));
  const rhs = b.map(fl);
  const perm = Array.from({ length: n }, (_, i) => i);
  const maxA = Math.max(...M.flat().map(Math.abs));
  let maxAll = maxA;
  let maxL = 0;
  let zeroPivot = false;
  const snaps: ElimSnapshot[] = [{ M: M.map((r) => r.slice()), rhs: rhs.slice(), k: 0, swappedFrom: -1, perm: perm.slice() }];
  for (let k = 0; k < n - 1; k++) {
    let p = k;
    if (pivot) for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    const swappedFrom = p !== k ? perm[p] : -1;
    if (p !== k) {
      [M[p], M[k]] = [M[k], M[p]];
      [rhs[p], rhs[k]] = [rhs[k], rhs[p]];
      [perm[p], perm[k]] = [perm[k], perm[p]];
    }
    if (M[k][k] === 0) {
      zeroPivot = true;
      snaps.push({ M: M.map((r) => r.slice()), rhs: rhs.slice(), k: k + 1, swappedFrom, perm: perm.slice() });
      break;
    }
    for (let i = k + 1; i < n; i++) {
      const l = fl(M[i][k] / M[k][k]);
      M[i][k] = l;
      maxL = Math.max(maxL, Math.abs(l));
      for (let j = k + 1; j < n; j++) {
        M[i][j] = fl(M[i][j] - fl(l * M[k][j]));
        maxAll = Math.max(maxAll, Math.abs(M[i][j]));
      }
      rhs[i] = fl(rhs[i] - fl(l * rhs[k]));
    }
    snaps.push({ M: M.map((r) => r.slice()), rhs: rhs.slice(), k: k + 1, swappedFrom, perm: perm.slice() });
  }
  const x = new Array(n).fill(NaN);
  if (!zeroPivot && M[n - 1][n - 1] !== 0) {
    for (let i = n - 1; i >= 0; i--) {
      let s = rhs[i];
      for (let j = i + 1; j < n; j++) s = fl(s - fl(M[i][j] * x[j]));
      x[i] = fl(s / M[i][i]);
    }
  } else zeroPivot = true;
  // |L̂Û − PA|, con productos y sumas en doble-doble: en doble, el redondeo de L̂Û sería del mismo tamaño que lo que se mide
  let resid = 0;
  if (!zeroPivot) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        let hi = -fl(A[perm[i]][j]);
        let lo = 0;
        for (let k = 0; k <= Math.min(i, j); k++) {
          const [p, pe] = twoProd(k === i ? 1 : M[i][k], M[k][j]);
          const [s, se] = twoSum(hi, p);
          hi = s;
          lo += se + pe;
        }
        resid = Math.max(resid, Math.abs(hi + lo));
      }
  }
  return { snaps, x, rho: maxAll / maxA, maxL, resid, zeroPivot };
}

/** Factor de crecimiento de la eliminación con pivoteo parcial (en doble, sin copiar instantáneas). */
export function growthFactor(A: Mat): number {
  const n = A.length;
  const M = A.map((r) => Float64Array.from(r));
  let maxA = 0;
  for (const r of M) for (const v of r) maxA = Math.max(maxA, Math.abs(v));
  let mx = maxA;
  for (let k = 0; k < n - 1; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (p !== k) [M[p], M[k]] = [M[k], M[p]];
    const piv = M[k][k];
    if (piv === 0) continue;
    const rk = M[k];
    for (let i = k + 1; i < n; i++) {
      const ri = M[i];
      const l = ri[k] / piv;
      for (let j = k + 1; j < n; j++) {
        const v = ri[j] - l * rk[j];
        ri[j] = v;
        const a = v < 0 ? -v : v;
        if (a > mx) mx = a;
      }
    }
  }
  return mx / maxA;
}

/** Matriz de Wilkinson: 1 en la diagonal y en la última columna, −1 bajo la diagonal. */
export function wilkinsonMatrix(n: number): Mat {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j === n - 1 || i === j ? 1 : i > j ? -1 : 0)));
}

/* ------------------------------------------------------------------ */
/* Matrices de condición prescrita                                     */
/* ------------------------------------------------------------------ */

/** Matriz ortogonal aleatoria (QR de Householder de una gaussiana, en doble). */
function randomOrthogonal(n: number, R: ReturnType<typeof rng>): Mat {
  const G: Mat = Array.from({ length: n }, () => Array.from({ length: n }, () => R.normal()));
  const Q: Mat = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const vs: number[][] = [];
  for (let k = 0; k < n - 1; k++) {
    const x = G.slice(k).map((row) => row[k]);
    const nx = Math.hypot(...x);
    const v = x.slice();
    v[0] += (x[0] >= 0 ? 1 : -1) * nx;
    const nv = Math.hypot(...v);
    for (let i = 0; i < v.length; i++) v[i] /= nv;
    vs.push(v);
    for (let j = k; j < n; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += v[i - k] * G[i][j];
      for (let i = k; i < n; i++) G[i][j] -= 2 * v[i - k] * s;
    }
  }
  for (let k = vs.length - 1; k >= 0; k--) {
    const v = vs[k];
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += v[i - k] * Q[i][j];
      for (let i = k; i < n; i++) Q[i][j] -= 2 * v[i - k] * s;
    }
  }
  return Q;
}

/**
 * A = U diag(s) Vᵀ con valores singulares logarítmicamente espaciados de 1 a 1/κ, en doble.
 * κ₂(A) es κ salvo el redondeo de la construcción (error relativo ~ n u κ en σ_min, despreciable para κ ≤ 10¹⁰).
 */
export function matrixWithCond(n: number, kappa: number, seed: number): Mat {
  const R = rng(seed);
  const U = randomOrthogonal(n, R);
  const V = randomOrthogonal(n, R);
  const s = Array.from({ length: n }, (_, i) => kappa ** (-i / (n - 1)));
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let acc = 0;
      for (let k = 0; k < n; k++) acc += U[i][k] * s[k] * V[j][k];
      return acc;
    }),
  );
}

/* ------------------------------------------------------------------ */
/* LU en float32 y refinamiento iterativo                              */
/* ------------------------------------------------------------------ */

export interface LU32 {
  LU: Float32Array[];
  perm: number[];
  ok: boolean;
}

/** LU con pivoteo parcial de fl32(A), con cada operación redondeada a float32. */
export function lu32(A: Mat): LU32 {
  const n = A.length;
  const M = A.map((r) => Float32Array.from(r));
  const perm = Array.from({ length: n }, (_, i) => i);
  let ok = true;
  for (let k = 0; k < n - 1; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (p !== k) {
      [M[p], M[k]] = [M[k], M[p]];
      [perm[p], perm[k]] = [perm[k], perm[p]];
    }
    const piv = M[k][k];
    if (piv === 0) {
      ok = false;
      continue;
    }
    for (let i = k + 1; i < n; i++) {
      const l = f32(M[i][k] / piv);
      M[i][k] = l;
      for (let j = k + 1; j < n; j++) M[i][j] = f32(M[i][j] - f32(l * M[k][j]));
    }
  }
  if (M[n - 1][n - 1] === 0) ok = false;
  return { LU: M, perm, ok };
}

/** Resuelve (L̂Û) d = P r en float32 (r se redondea a float32 antes). */
export function solve32(F: LU32, r: number[]): number[] {
  const n = r.length;
  const y = F.perm.map((p) => f32(r[p]));
  for (let i = 0; i < n; i++) {
    let s = y[i];
    for (let j = 0; j < i; j++) s = f32(s - f32(F.LU[i][j] * y[j]));
    y[i] = s;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j < n; j++) s = f32(s - f32(F.LU[i][j] * y[j]));
    y[i] = f32(s / F.LU[i][i]);
  }
  return y;
}

/** Eliminación con pivoteo parcial en doble (referencia). */
export function solve64(A: Mat, b: number[]): number[] {
  return eliminate(A, b, true, ident).x;
}

export const norm2v = (v: number[]) => Math.hypot(...v);
export const normInf = (v: number[]) => Math.max(...v.map(Math.abs));

/* aritmética doble-doble mínima (Dekker y Knuth) para residuos casi exactos */
function twoSum(a: number, b: number): [number, number] {
  const s = a + b;
  const bb = s - a;
  return [s, a - (s - bb) + (b - bb)];
}
function split(a: number): [number, number] {
  const c = 134217729 * a; // 2²⁷ + 1
  const hi = c - (c - a);
  return [hi, a - hi];
}
function twoProd(a: number, b: number): [number, number] {
  const p = a * b;
  const [ah, al] = split(a);
  const [bh, bl] = split(b);
  return [p, ah * bh - p + ah * bl + al * bh + al * bl];
}

/** r = b − A x con unas 32 cifras (doble-doble) y redondeado a doble al final. */
export function residualDD(A: Mat, b: number[], x: number[]): number[] {
  return A.map((row, i) => {
    let hi = b[i];
    let lo = 0;
    for (let j = 0; j < row.length; j++) {
      const [p, pe] = twoProd(row[j], -x[j]);
      const [s, se] = twoSum(hi, p);
      hi = s;
      lo += se + pe;
    }
    return hi + lo;
  });
}

/**
 * Solución de referencia de A x = b para los datos almacenados: eliminación con pivoteo en doble y refinamiento con
 * residuos en doble-doble. Converge a la solución exacta de los datos, con error relativo del orden de u, si κ u ≪ 1.
 */
export function referenceSolve(A: Mat, b: number[], iters = 6): number[] {
  const F = eliminate(A, b, true, ident);
  const LUx = (r: number[]) => {
    // reutiliza la factorización guardada en la última instantánea
    const last = F.snaps[F.snaps.length - 1];
    const n = r.length;
    const y = last.perm.map((p) => r[p]);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) y[i] -= last.M[i][j] * y[j];
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) y[i] -= last.M[i][j] * y[j];
      y[i] /= last.M[i][i];
    }
    return y;
  };
  let x = F.x.slice();
  for (let it = 0; it < iters; it++) {
    const d = LUx(residualDD(A, b, x));
    x = x.map((v, i) => v + d[i]);
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Cholesky simbólica                                                  */
/* ------------------------------------------------------------------ */

/**
 * Patrón de L en la factorización de Cholesky (o LU sin pivoteo de una matriz con patrón simétrico) a partir del
 * patrón de A, suponiendo que no hay cancelaciones exactas. Devuelve, para cada (i, j) con i ≥ j, el paso en que la
 * entrada se vuelve no nula: −1 si es nula, 0 si ya lo era en A y k + 1 si la crea el paso k (relleno).
 */
export function symbolicCholesky(pattern: boolean[][]): number[][] {
  const n = pattern.length;
  const born: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j <= i && pattern[i][j] ? 0 : -1)));
  for (let k = 0; k < n; k++) {
    const rows: number[] = [];
    for (let i = k + 1; i < n; i++) if (born[i][k] >= 0) rows.push(i);
    for (const i of rows)
      for (const j of rows)
        if (j <= i && j > k && born[i][j] < 0) born[i][j] = k + 1;
  }
  return born;
}
