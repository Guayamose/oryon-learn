import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Mat2, Vec2 } from '@/widgets/kit';

/*
  Utilidades de los interactivos de m02-l13 (matrices definidas positivas, Gram y Cholesky).
  Álgebra lineal pequeña y exacta en lo posible: simétricas 2x2 en forma cerrada y
  Cholesky n x n con traza de cada paso para el animador.
*/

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

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (n: number) => String(n).split('').map((ch) => SUP[ch] ?? ch).join('');

/** Número con notación científica fuera de un rango cómodo (signo menos tipográfico). */
export function fmtSci(x: number, digits = 2, fixedRange: [number, number] = [1e-3, 1e4]): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : 'NaN';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (ax >= fixedRange[0] && ax < fixedRange[1]) return sign + ax.toFixed(digits);
  const e = Math.floor(Math.log10(ax));
  let mant = ax / 10 ** e;
  let ee = e;
  if (Number(mant.toFixed(1)) >= 10) {
    mant /= 10;
    ee += 1;
  }
  return `${sign}${mant.toFixed(1)} × 10${sup(ee)}`;
}

/** Igual que fmtSci, en LaTeX: 0.123, 3.4 \times 10^{-6}. */
export function texSci(x: number, digits = 2, fixedRange: [number, number] = [1e-3, 1e4]): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '\\text{NaN}';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  const sign = x < 0 ? '-' : '';
  if (ax >= fixedRange[0] && ax < fixedRange[1]) return sign + tnc(ax, digits);
  const e = Math.floor(Math.log10(ax));
  let mant = ax / 10 ** e;
  let ee = e;
  if (Number(mant.toFixed(1)) >= 10) {
    mant /= 10;
    ee += 1;
  }
  return `${sign}${mant.toFixed(1)} \\times 10^{${ee}}`;
}

/** Número en LaTeX con decimales fijos, signo menos correcto y sin "-0.00". */
export function tn(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : 'NaN';
  if (Math.abs(x) < 0.5 * 10 ** -digits) return (0).toFixed(digits);
  return x.toFixed(digits);
}

/** Igual que tn, pero quita ceros finales ("2.50" -> "2.5", "3.00" -> "3"). */
export function tnc(x: number, digits = 2): string {
  const s = tn(x, digits);
  if (!s.includes('.')) return s;
  return s.replace(/0+$/, '').replace(/\.$/, '');
}

/** Matriz LaTeX con decimales compactos. */
export function texMat(m: number[][], digits = 2): string {
  return `\\begin{bmatrix} ${m.map((r) => r.map((v) => tnc(v, digits)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;
}

/* ------------------------------------------------------------------ */
/* Simétricas 2x2: A = [[a, b], [b, c]]                                */
/* ------------------------------------------------------------------ */

export interface SymEig2 {
  /** autovalores, l1 >= l2 */
  l1: number;
  l2: number;
  /** autovectores unitarios (ortogonales) */
  v1: Vec2;
  v2: Vec2;
}

export function eigSym2(a: number, b: number, c: number): SymEig2 {
  const m = (a + c) / 2;
  const r = Math.hypot((a - c) / 2, b);
  const l1 = m + r;
  const l2 = m - r;
  // ángulo del autovector principal: tan(2θ) = 2b / (a - c)
  const th = r < 1e-14 ? 0 : 0.5 * Math.atan2(2 * b, a - c);
  const v1: Vec2 = [Math.cos(th), Math.sin(th)];
  const v2: Vec2 = [-Math.sin(th), Math.cos(th)];
  return { l1, l2, v1, v2 };
}

/** Matriz simétrica a partir de su descomposición espectral. */
export function fromEig2(l1: number, l2: number, v1: Vec2): Mat2 {
  const [x, y] = v1;
  // Q diag(l1, l2) Qᵀ con Q = [v1, v2], v2 = (-y, x)
  return [
    [l1 * x * x + l2 * y * y, (l1 - l2) * x * y],
    [(l1 - l2) * x * y, l1 * y * y + l2 * x * x],
  ];
}

/** Raíz cuadrada simétrica semidefinida (los autovalores negativos se recortan a 0). */
export function sqrtSym2(a: number, b: number, c: number): Mat2 {
  const e = eigSym2(a, b, c);
  return fromEig2(Math.sqrt(Math.max(e.l1, 0)), Math.sqrt(Math.max(e.l2, 0)), e.v1);
}

/** Cholesky 2x2: L = [[l11, 0], [l21, l22]] o null si no es definida positiva. */
export function chol2(a: number, b: number, c: number): Mat2 | null {
  if (!(a > 0)) return null;
  const l11 = Math.sqrt(a);
  const l21 = b / l11;
  const s = c - l21 * l21;
  if (!(s > 0)) return null;
  return [
    [l11, 0],
    [l21, Math.sqrt(s)],
  ];
}

/** Puntos de la elipse {A^{1/2} u : ||u|| = 1} (o del segmento, si A tiene rango 1). */
export function ellipsePoints(a: number, b: number, c: number, n = 160, scale = 1): Vec2[] {
  const S = sqrtSym2(a, b, c);
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    const u: Vec2 = [Math.cos(t), Math.sin(t)];
    out.push([scale * (S[0][0] * u[0] + S[0][1] * u[1]), scale * (S[1][0] * u[0] + S[1][1] * u[1])]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Matrices n x n pequeñas                                             */
/* ------------------------------------------------------------------ */

export type Mat = number[][];

export const zeros = (n: number, m = n): Mat => Array.from({ length: n }, () => new Array(m).fill(0));
export const clone = (A: Mat): Mat => A.map((r) => r.slice());
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export function matmul(A: Mat, B: Mat): Mat {
  const n = A.length;
  const m = B[0].length;
  const k = B.length;
  const C = zeros(n, m);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    let s = 0;
    for (let t = 0; t < k; t++) s += A[i][t] * B[t][j];
    C[i][j] = s;
  }
  return C;
}
export const addDiag = (A: Mat, tau: number): Mat => A.map((r, i) => r.map((v, j) => (i === j ? v + tau : v)));

/** Determinante por eliminación con pivoteo parcial. */
export function det(A: Mat): number {
  const M = clone(A);
  const n = M.length;
  let d = 1;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (M[p][k] === 0) return 0;
    if (p !== k) {
      [M[p], M[k]] = [M[k], M[p]];
      d = -d;
    }
    d *= M[k][k];
    for (let i = k + 1; i < n; i++) {
      const f = M[i][k] / M[k][k];
      for (let j = k; j < n; j++) M[i][j] -= f * M[k][j];
    }
  }
  return d;
}

/** Menores principales líderes det(A_k), k = 1..n. */
export const leadingMinors = (A: Mat): number[] => A.map((_, k) => det(A.slice(0, k + 1).map((r) => r.slice(0, k + 1))));

/** Autovalores de una simétrica por Jacobi cíclico (n pequeño), en orden creciente. */
export function eigvalsSym(A: Mat): number[] {
  const M = clone(A);
  const n = M.length;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += M[p][q] * M[p][q];
    if (off < 1e-26) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(M[p][q]) < 1e-300) continue;
        const theta = (M[q][q] - M[p][p]) / (2 * M[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const cs = 1 / Math.sqrt(t * t + 1);
        const sn = t * cs;
        for (let k = 0; k < n; k++) {
          const mkp = M[k][p];
          const mkq = M[k][q];
          M[k][p] = cs * mkp - sn * mkq;
          M[k][q] = sn * mkp + cs * mkq;
        }
        for (let k = 0; k < n; k++) {
          const mpk = M[p][k];
          const mqk = M[q][k];
          M[p][k] = cs * mpk - sn * mqk;
          M[q][k] = sn * mpk + cs * mqk;
        }
      }
  }
  return M.map((r, i) => r[i]).sort((x, y) => x - y);
}

/* ------------------------------------------------------------------ */
/* Cholesky por la derecha (right-looking) con traza de cada paso      */
/* ------------------------------------------------------------------ */

export type CholPhase = 'start' | 'pivot' | 'column' | 'update' | 'fail' | 'zero' | 'done';

export interface CholState {
  phase: CholPhase;
  /** columna en curso (0-indexada) */
  k: number;
  /** L parcial (columnas < k completas; la k según la fase) */
  L: Mat;
  /** matriz de trabajo: complemento de Schur en el bloque inferior derecho */
  S: Mat;
  /** cuántas columnas de L están completas */
  doneCols: number;
  /** pivote s_k = S_kk en el momento de tomar la raíz */
  pivot?: number;
}

/**
 * Cholesky A = L Lᵀ por la derecha. Cada columna k da tres estados:
 * raíz del pivote, división de la columna y actualización del complemento de Schur.
 * Se detiene si el pivote es <= 0 (fail) o nulo (zero, semidefinida).
 */
export function choleskyTrace(A: Mat, zeroTol = 1e-12): { states: CholState[]; pivots: number[]; status: 'ok' | 'fail' | 'zero'; failAt: number } {
  const n = A.length;
  const L = zeros(n);
  let S = clone(A);
  const states: CholState[] = [{ phase: 'start', k: 0, L: clone(L), S: clone(S), doneCols: 0 }];
  const pivots: number[] = [];
  const scale = Math.max(1, ...A.map((r, i) => Math.abs(r[i])));
  for (let k = 0; k < n; k++) {
    const s = S[k][k];
    pivots.push(s);
    if (s < -zeroTol * scale) {
      states.push({ phase: 'fail', k, L: clone(L), S: clone(S), doneCols: k, pivot: s });
      return { states, pivots, status: 'fail', failAt: k };
    }
    if (Math.abs(s) <= zeroTol * scale) {
      states.push({ phase: 'zero', k, L: clone(L), S: clone(S), doneCols: k, pivot: s });
      return { states, pivots, status: 'zero', failAt: k };
    }
    const lkk = Math.sqrt(s);
    L[k][k] = lkk;
    states.push({ phase: 'pivot', k, L: clone(L), S: clone(S), doneCols: k, pivot: s });
    if (k === n - 1) break;
    for (let i = k + 1; i < n; i++) L[i][k] = S[i][k] / lkk;
    states.push({ phase: 'column', k, L: clone(L), S: clone(S), doneCols: k + 1, pivot: s });
    const S2 = clone(S);
    for (let i = k + 1; i < n; i++) for (let j = k + 1; j < n; j++) S2[i][j] = S[i][j] - L[i][k] * L[j][k];
    for (let i = k; i < n; i++) {
      S2[i][k] = 0;
      S2[k][i] = 0;
    }
    S = S2;
    states.push({ phase: 'update', k, L: clone(L), S: clone(S), doneCols: k + 1, pivot: s });
  }
  states.push({ phase: 'done', k: n - 1, L: clone(L), S: clone(S), doneCols: n });
  return { states, pivots, status: 'ok', failAt: -1 };
}

/* ------------------------------------------------------------------ */
/* Muestras                                                            */
/* ------------------------------------------------------------------ */

/** Muestras z ~ N(0, I) de R² con semilla (Box-Muller sobre un generador mulberry32). */
export function normalCloud(n: number, seed: number): Vec2[] {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    out.push([r * Math.cos(2 * Math.PI * v), r * Math.sin(2 * Math.PI * v)]);
  }
  return out;
}

/** Covarianza empírica (con media 0 conocida) de una nube 2D. */
export function empiricalCov(pts: Vec2[]): Mat2 {
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const [x, y] of pts) {
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
  }
  const n = Math.max(1, pts.length);
  return [
    [sxx / n, sxy / n],
    [sxy / n, syy / n],
  ];
}

export const apply2 = (M: Mat2, v: Vec2): Vec2 => [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
