// Utilidades de los interactivos de m02-l04 (sistemas lineales, eliminación gaussiana y LU).
// Todo se calcula en doble precisión de JavaScript (IEEE 754 binary64), la misma aritmética que NumPy:
// los errores de redondeo que muestran los interactivos son reales, no simulados.

import { useLayoutEffect, useRef, useState } from 'react';
import type { Vec3 } from '@/widgets/kit';

export type Mat = number[][];

/* ------------------------------------------------------------------ */
/* Álgebra básica                                                      */
/* ------------------------------------------------------------------ */

export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const clone = (A: Mat): Mat => A.map((r) => r.slice());

export function matmul(A: Mat, B: Mat): Mat {
  const n = A.length;
  const m = B[0].length;
  const p = B.length;
  const C: Mat = Array.from({ length: n }, () => new Array(m).fill(0));
  for (let i = 0; i < n; i++)
    for (let k = 0; k < p; k++) {
      const a = A[i][k];
      if (a === 0) continue;
      const Bk = B[k];
      const Ci = C[i];
      for (let j = 0; j < m; j++) Ci[j] += a * Bk[j];
    }
  return C;
}

export function matvec(A: Mat, x: number[]): number[] {
  return A.map((r) => r.reduce((s, a, j) => s + a * x[j], 0));
}

export const vnorm = (x: number[]) => Math.sqrt(x.reduce((s, v) => s + v * v, 0));
export const frob = (A: Mat) => Math.sqrt(A.reduce((s, r) => s + r.reduce((t, v) => t + v * v, 0), 0));
export const maxAbs = (A: Mat) => A.reduce((m, r) => r.reduce((t, v) => Math.max(t, Math.abs(v)), m), 0);

/** Error relativo en norma 2 (‖x̂ − x‖ / ‖x‖). */
export function relErr(xh: number[], x: number[]): number {
  return vnorm(xh.map((v, i) => v - x[i])) / vnorm(x);
}

/* ------------------------------------------------------------------ */
/* Formato de números                                                  */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** Entero en superíndice Unicode (para 10¹⁷ en texto plano). */
export const sup = (e: number) =>
  String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
const minus = (s: string) => s.replace(/^-/, '−');

/** Mantisa y exponente decimales con `digits` cifras significativas (corrige el redondeo a 10.0). */
function mantExp(v: number, digits: number): { m: string; e: number } {
  let e = Math.floor(Math.log10(Math.abs(v)));
  let m = (v / 10 ** e).toFixed(Math.max(0, digits - 1));
  if (Math.abs(Number(m)) >= 10) {
    e += 1;
    m = (v / 10 ** e).toFixed(Math.max(0, digits - 1));
  }
  return { m, e };
}

/** Notación científica en texto plano: 1.2×10¹⁷. */
export function sci(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'NaN' : v > 0 ? '∞' : '−∞';
  if (v === 0) return '0';
  const { m, e } = mantExp(v, digits);
  if (e === 0) return minus(m);
  return `${minus(m)}×10${sup(e)}`;
}

/** Notación científica en LaTeX: 1.2 \times 10^{17}. */
export function sciTex(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? '\\text{NaN}' : v > 0 ? '\\infty' : '-\\infty';
  if (v === 0) return '0';
  const { m, e } = mantExp(v, digits);
  if (e === 0) return m;
  return `${m} \\times 10^{${e}}`;
}

/** Potencia de diez como etiqueta de eje: 10⁶ (y la notación científica si no es una potencia exacta). */
export function pow10Label(v: number): string {
  const e = Math.round(Math.log10(v));
  if (Math.abs(v - 10 ** e) <= 1e-9 * 10 ** e) return e === 0 ? '1' : e === 1 ? '10' : `10${sup(e)}`;
  return sci(v, 2);
}

/** ¿Es v una fracción sencilla n/d (d ≤ 12)? Devuelve [n, d] o null. */
export function niceFraction(v: number, maxDen = 12): [number, number] | null {
  if (!Number.isFinite(v) || v === 0) return null;
  for (let d = 1; d <= maxDen; d++) {
    const n = Math.round(v * d);
    if (n !== 0 && Math.abs(n) < 10000 && Math.abs(v * d - n) <= 1e-9 * Math.max(1, Math.abs(n))) return [n, d];
  }
  return null;
}

/**
 * Formato de una entrada de matriz en texto plano: fracción sencilla si lo es (7/4), decimal con 3 cifras
 * significativas en el rango [10⁻³, 10⁴) y notación científica fuera de él.
 */
export function fmtCell(v: number, fractions = true): string {
  if (Number.isNaN(v)) return 'NaN';
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e4) {
    const f = niceFraction(v);
    if (f && (fractions || f[1] === 1)) return minus(f[1] === 1 ? String(f[0]) : `${f[0]}/${f[1]}`);
    return minus(String(Number(v.toPrecision(3))));
  }
  return sci(v, 2);
}

const SUP_INV: Record<string, string> = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));
/** Separa "1.2×10¹⁷" en mantisa y exponente (para componer el exponente como superíndice real). */
export function sciParts(s: string): { mant: string; exp: string } | null {
  const m = /^(.*)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(s);
  if (!m) return null;
  return {
    mant: m[1],
    exp: m[2]
      .split('')
      .map((c) => SUP_INV[c] ?? c)
      .join('')
      .replace('-', '−'),
  };
}

/** Lo mismo en LaTeX (fracciones con \tfrac). */
export function texCell(v: number): string {
  if (Number.isNaN(v)) return '\\text{NaN}';
  if (!Number.isFinite(v)) return v > 0 ? '\\infty' : '-\\infty';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e4) {
    const f = niceFraction(v);
    if (f) return f[1] === 1 ? String(f[0]) : `${f[0] < 0 ? '-' : ''}\\tfrac{${Math.abs(f[0])}}{${f[1]}}`;
    return String(Number(v.toPrecision(3)));
  }
  return sciTex(v, 2);
}

/** Número con cifras significativas fijas y signo menos tipográfico (para lecturas). */
export function fmtSig(v: number, digits = 4): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'NaN' : v > 0 ? '∞' : '−∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e6) return minus(String(Number(v.toPrecision(digits))));
  return sci(v, digits);
}

/** Entero con separador de miles fino (3 000 000). */
export const intU = (n: number) => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');

/* ------------------------------------------------------------------ */
/* Eliminación paso a paso (para el interactivo principal)             */
/* ------------------------------------------------------------------ */

export type Strategy = 'none' | 'partial';

export interface ElimFrame {
  kind: 'start' | 'swap' | 'elim' | 'zero' | 'solve';
  /** matriz aumentada [A | b] tras el paso */
  M: Mat;
  /** multiplicadores guardados hasta ahora (unitriangular inferior) */
  L: Mat;
  /** perm[i] = fila original que ocupa la posición i */
  perm: number[];
  /** matriz elemental del paso (E o P), o null */
  E: Mat | null;
  /** columna del pivote, fila destino, fila intercambiada (índices desde 0) */
  k: number;
  i: number;
  r: number;
  /** multiplicador del paso */
  ell: number;
  /** numerador y denominador del multiplicador (entrada a anular y pivote) */
  num: number;
  den: number;
  /** factor de crecimiento acumulado: máx |a_ij^(s)| / máx |a_ij| */
  growth: number;
  /** solución calculada (solo en el paso final) */
  x?: number[];
}

/**
 * Traza completa de la eliminación gaussiana sobre [A | b], un fotograma por operación elemental,
 * con la matriz elemental de cada paso, los multiplicadores en L y la permutación acumulada.
 */
export function eliminationTrace(A: Mat, b: number[], strategy: Strategy): ElimFrame[] {
  const n = A.length;
  const M: Mat = A.map((r, i) => [...r, b[i]]);
  const L = eye(n);
  const perm = Array.from({ length: n }, (_, i) => i);
  const a0 = maxAbs(A) || 1;
  let growth = 1;
  const frames: ElimFrame[] = [];
  const snap = (f: Omit<ElimFrame, 'M' | 'L' | 'perm' | 'growth'>) => {
    growth = Math.max(growth, maxAbs(M.map((r) => r.slice(0, n))) / a0);
    frames.push({ ...f, M: clone(M), L: clone(L), perm: perm.slice(), growth });
  };
  snap({ kind: 'start', E: null, k: -1, i: -1, r: -1, ell: 0, num: 0, den: 0 });

  for (let k = 0; k < n - 1; k++) {
    let r = k;
    if (strategy === 'partial') {
      for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[r][k])) r = i;
    }
    if (r !== k) {
      [M[k], M[r]] = [M[r], M[k]];
      for (let j = 0; j < k; j++) [L[k][j], L[r][j]] = [L[r][j], L[k][j]];
      [perm[k], perm[r]] = [perm[r], perm[k]];
      const P = eye(n);
      [P[k], P[r]] = [P[r], P[k]];
      snap({ kind: 'swap', E: P, k, i: k, r, ell: 0, num: 0, den: 0 });
    }
    const piv = M[k][k];
    if (piv === 0) {
      let below = false;
      for (let i = k + 1; i < n; i++) if (M[i][k] !== 0) below = true;
      if (!below) continue; // columna ya nula por debajo: nada que eliminar (A singular)
      snap({ kind: 'zero', E: null, k, i: k, r: k, ell: 0, num: 0, den: 0 });
      return frames;
    }
    for (let i = k + 1; i < n; i++) {
      const num = M[i][k];
      if (num === 0) continue; // ya es cero: no hace falta ningún paso
      const ell = num / piv;
      for (let j = k + 1; j <= n; j++) M[i][j] -= ell * M[k][j];
      M[i][k] = 0;
      L[i][k] = ell;
      const E = eye(n);
      E[i][k] = -ell;
      snap({ kind: 'elim', E, k, i, r: k, ell, num, den: piv });
    }
  }
  if (M[n - 1][n - 1] === 0) {
    snap({ kind: 'zero', E: null, k: n - 1, i: n - 1, r: n - 1, ell: 0, num: 0, den: 0 });
    return frames;
  }
  // sustitución hacia atrás sobre [U | y]
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  snap({ kind: 'solve', E: null, k: n, i: -1, r: -1, ell: 0, num: 0, den: 0, x });
  return frames;
}

/* ------------------------------------------------------------------ */
/* LU con pivoteo parcial compacta (para los experimentos de precisión) */
/* ------------------------------------------------------------------ */

export interface LUFactor {
  LU: Float64Array;
  piv: Int32Array;
  n: number;
}

/** PA = LU con pivoteo parcial, en almacenamiento compacto por filas (L bajo la diagonal, U encima). */
export function luFactor(A: Float64Array, n: number): LUFactor {
  const LU = A.slice();
  const piv = new Int32Array(n);
  for (let i = 0; i < n; i++) piv[i] = i;
  for (let k = 0; k < n; k++) {
    let r = k;
    let best = Math.abs(LU[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(LU[i * n + k]);
      if (v > best) {
        best = v;
        r = i;
      }
    }
    if (r !== k) {
      for (let j = 0; j < n; j++) {
        const t = LU[k * n + j];
        LU[k * n + j] = LU[r * n + j];
        LU[r * n + j] = t;
      }
      const t = piv[k];
      piv[k] = piv[r];
      piv[r] = t;
    }
    const p = LU[k * n + k];
    if (p === 0) continue;
    for (let i = k + 1; i < n; i++) {
      const ell = (LU[i * n + k] /= p);
      if (ell === 0) continue;
      for (let j = k + 1; j < n; j++) LU[i * n + j] -= ell * LU[k * n + j];
    }
  }
  return { LU, piv, n };
}

/** Resuelve A x = b con una factorización: Ly = Pb (hacia delante) y Ux = y (hacia atrás). */
export function luSolve(f: LUFactor, b: Float64Array): Float64Array {
  const { LU, piv, n } = f;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = b[piv[i]];
    for (let j = 0; j < i; j++) s -= LU[i * n + j] * x[j];
    x[i] = s;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    for (let j = i + 1; j < n; j++) s -= LU[i * n + j] * x[j];
    x[i] = s / LU[i * n + i];
  }
  return x;
}

/** Inversa explícita a partir de la factorización (como np.linalg.inv: resolver con las columnas de I). */
export function luInverse(f: LUFactor): Float64Array {
  const n = f.n;
  const X = new Float64Array(n * n);
  const e = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    e.fill(0);
    e[j] = 1;
    const col = luSolve(f, e);
    for (let i = 0; i < n; i++) X[i * n + j] = col[i];
  }
  return X;
}

export function matvecF(A: Float64Array, x: Float64Array, n: number): Float64Array {
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += A[i * n + j] * x[j];
    y[i] = s;
  }
  return y;
}

export const vnormF = (x: Float64Array) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s);
};

/** Matriz ortogonal aleatoria: Gram-Schmidt modificado aplicado dos veces a una gaussiana (columnas). */
export function randomOrthogonal(n: number, normal: () => number): Float64Array {
  const Q = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) Q[i] = normal();
  for (let pass = 0; pass < 2; pass++)
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < j; k++) {
        let d = 0;
        for (let i = 0; i < n; i++) d += Q[i * n + k] * Q[i * n + j];
        for (let i = 0; i < n; i++) Q[i * n + j] -= d * Q[i * n + k];
      }
      let s = 0;
      for (let i = 0; i < n; i++) s += Q[i * n + j] * Q[i * n + j];
      s = Math.sqrt(s);
      for (let i = 0; i < n; i++) Q[i * n + j] /= s;
    }
  return Q;
}

/** A = U diag(σ) Vᵀ (todo por filas, n × n). */
export function fromSVD(U: Float64Array, s: number[], V: Float64Array, n: number): Float64Array {
  const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const u = U[i * n + k] * s[k];
      if (u === 0) continue;
      for (let j = 0; j < n; j++) A[i * n + j] += u * V[j * n + k];
    }
  return A;
}

/* ------------------------------------------------------------------ */
/* Forma escalonada reducida con tolerancia                            */
/* ------------------------------------------------------------------ */

export interface RrefResult {
  R: Mat;
  pivots: number[];
}

/** rref con pivoteo parcial y tolerancia relativa (las entradas por debajo de tol se tratan como 0). */
export function rref(M: Mat, tolRel = 1e-9): RrefResult {
  const R = clone(M);
  const m = R.length;
  const n = R[0].length;
  const tol = tolRel * Math.max(1, maxAbs(M));
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < n && row < m; col++) {
    let p = row;
    for (let i = row + 1; i < m; i++) if (Math.abs(R[i][col]) > Math.abs(R[p][col])) p = i;
    if (Math.abs(R[p][col]) <= tol) {
      for (let i = row; i < m; i++) R[i][col] = 0;
      continue;
    }
    [R[row], R[p]] = [R[p], R[row]];
    const pv = R[row][col];
    for (let j = 0; j < n; j++) R[row][j] /= pv;
    for (let i = 0; i < m; i++) {
      if (i === row) continue;
      const f = R[i][col];
      if (f === 0) continue;
      for (let j = 0; j < n; j++) R[i][j] -= f * R[row][j];
    }
    pivots.push(col);
    row++;
  }
  for (const r of R) for (let j = 0; j < n; j++) if (Math.abs(r[j]) <= tol) r[j] = 0;
  return { R, pivots };
}

export interface SystemAnalysis {
  kind: 'unique' | 'line' | 'plane' | 'space' | 'none';
  rankA: number;
  rankAug: number;
  free: number[];
  xp: number[] | null;
  /** soluciones especiales (base del núcleo), una por variable libre */
  special: number[][];
  R: Mat;
  pivots: number[];
}

/** Clasifica A x = b (A de m × n) a partir de rref([A | b]). */
export function analyzeSystem(Aug: Mat): SystemAnalysis {
  const n = Aug[0].length - 1;
  const { R, pivots } = rref(Aug);
  const pivA = pivots.filter((c) => c < n);
  const consistent = !pivots.includes(n);
  const free = Array.from({ length: n }, (_, j) => j).filter((j) => !pivA.includes(j));
  let xp: number[] | null = null;
  const special: number[][] = [];
  if (consistent) {
    xp = new Array(n).fill(0);
    pivA.forEach((c, row) => (xp![c] = R[row][n]));
    for (const f of free) {
      const s = new Array(n).fill(0);
      s[f] = 1;
      pivA.forEach((c, row) => (s[c] = -R[row][f]));
      special.push(s);
    }
  }
  const kind: SystemAnalysis['kind'] = !consistent ? 'none' : free.length === 0 ? 'unique' : free.length === 1 ? 'line' : free.length === 2 ? 'plane' : 'space';
  return { kind, rankA: pivA.length, rankAug: pivots.length, free, xp, special, R, pivots };
}

/* ------------------------------------------------------------------ */
/* Geometría 3D: planos recortados a una caja                          */
/* ------------------------------------------------------------------ */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** Polígono (convexo, ordenado) intersección del plano n·x = d con la caja [−B, B]³. Vacío si no la corta. */
export function planeBoxPolygon(nrm: Vec3, d: number, B: number): Vec3[] {
  const nn = norm3(nrm);
  if (nn < 1e-12) return [];
  const corners: Vec3[] = [];
  for (const x of [-B, B]) for (const y of [-B, B]) for (const z of [-B, B]) corners.push([x, y, z]);
  const pts: Vec3[] = [];
  const push = (p: Vec3) => {
    if (!pts.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-9)) pts.push(p);
  };
  for (let a = 0; a < 8; a++)
    for (let b = a + 1; b < 8; b++) {
      const P = corners[a];
      const Q = corners[b];
      const diff = (P[0] !== Q[0] ? 1 : 0) + (P[1] !== Q[1] ? 1 : 0) + (P[2] !== Q[2] ? 1 : 0);
      if (diff !== 1) continue; // solo aristas
      const fP = dot3(nrm, P) - d;
      const fQ = dot3(nrm, Q) - d;
      const eps = 1e-12 * nn;
      if (Math.abs(fP) <= eps) push(P);
      if (Math.abs(fQ) <= eps) push(Q);
      if ((fP < -eps && fQ > eps) || (fP > eps && fQ < -eps)) {
        const t = fP / (fP - fQ);
        push(add3(P, scale3(sub3(Q, P), t)));
      }
    }
  if (pts.length < 3) return [];
  const c = scale3(pts.reduce((s, p) => add3(s, p), [0, 0, 0] as Vec3), 1 / pts.length);
  const nh = scale3(nrm, 1 / nn);
  const helper: Vec3 = Math.abs(nh[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = cross3(nh, helper);
  const un = scale3(u, 1 / norm3(u));
  const v = cross3(nh, un);
  return pts
    .map((p) => ({ p, a: Math.atan2(dot3(sub3(p, c), v), dot3(sub3(p, c), un)) }))
    .sort((s, t) => s.a - t.a)
    .map((s) => s.p);
}

/** Segmento de la recta p + t·dir dentro de la caja [−B, B]³ (método de las franjas), o null. */
export function lineInBox(p: Vec3, dir: Vec3, B: number): [Vec3, Vec3] | null {
  let t0 = -Infinity;
  let t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dir[a]) < 1e-12) {
      if (p[a] < -B || p[a] > B) return null;
      continue;
    }
    let ta = (-B - p[a]) / dir[a];
    let tb = (B - p[a]) / dir[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
  }
  if (!(t1 > t0)) return null;
  return [add3(p, scale3(dir, t0)), add3(p, scale3(dir, t1))];
}

/** Recta de corte de los planos n1·x = d1 y n2·x = d2 (null si son paralelos o coincidentes). */
export function planesLine(n1: Vec3, d1: number, n2: Vec3, d2: number): { p: Vec3; dir: Vec3 } | null {
  const dir = cross3(n1, n2);
  const dd = dot3(dir, dir);
  if (dd < 1e-10 * Math.max(1e-30, dot3(n1, n1) * dot3(n2, n2))) return null;
  const p = scale3(add3(scale3(cross3(n2, dir), d1), scale3(cross3(dir, n1), d2)), 1 / dd);
  return { p, dir };
}

/* ------------------------------------------------------------------ */
/* Transformaciones sin error (para medir el redondeo de una operación) */
/* ------------------------------------------------------------------ */

/** a + b = s + e exactamente (Knuth). */
export function twoSum(a: number, b: number): [number, number] {
  const s = a + b;
  const bb = s - a;
  const e = a - (s - bb) + (b - bb);
  return [s, e];
}

/** a · b = p + e exactamente (Dekker, con la división de Veltkamp). */
export function twoProd(a: number, b: number): [number, number] {
  const p = a * b;
  const split = (x: number): [number, number] => {
    const c = 134217729 * x;
    const hi = c - (c - x);
    return [hi, x - hi];
  };
  const [ah, al] = split(a);
  const [bh, bl] = split(b);
  const e = ah * bh - p + ah * bl + al * bh + al * bl;
  return [p, e];
}

/* ------------------------------------------------------------------ */
/* Tamaño del contenedor                                               */
/* ------------------------------------------------------------------ */

export function useElementWidth<T extends HTMLElement>(initial = 640) {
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
