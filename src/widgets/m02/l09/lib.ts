// Utilidades compartidas por los interactivos de m02-l09 (matrices ortogonales, Gram-Schmidt y QR).
// Aritmética simulada de p cifras significativas, Gram-Schmidt en R³ paso a paso, las tres QR densas
// (clásico, modificado y Householder) para medir la pérdida de ortogonalidad, Householder y Givens en 2D,
// formato científico y una silueta de mano para distinguir rotaciones de reflexiones.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { rng as kitRng, type Vec2, type Vec3 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Aritmética de p cifras significativas                               */
/* ------------------------------------------------------------------ */

/** Redondea x a p cifras significativas (redondeo al más cercano). */
export function roundSig(x: number, p: number): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  const e = Math.floor(Math.log10(Math.abs(x)));
  const f = 10 ** (p - 1 - e);
  const y = Math.round(x * f) / f;
  // corrige el caso en que log10 cae justo por debajo de una potencia de 10
  return Number(y.toPrecision(p));
}

/**
 * Aritmética de coma flotante simulada: cada operación elemental se redondea a p cifras.
 * Con p = null es la doble precisión de JavaScript (la de NumPy).
 */
export interface Arith {
  p: number | null;
  /** unidad de redondeo */
  u: number;
  r: (x: number) => number;
  add: (a: number, b: number) => number;
  sub: (a: number, b: number) => number;
  mul: (a: number, b: number) => number;
  div: (a: number, b: number) => number;
  sqrt: (a: number) => number;
  dot: (a: number[], b: number[]) => number;
}

export const U_DOUBLE = 2 ** -53;

export function makeArith(p: number | null): Arith {
  const r = p === null ? (x: number) => x : (x: number) => roundSig(x, p);
  const dot = (a: number[], b: number[]) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s = r(s + r(a[i] * b[i]));
    return s;
  };
  return {
    p,
    u: p === null ? U_DOUBLE : 0.5 * 10 ** (1 - p),
    r,
    add: (a, b) => r(a + b),
    sub: (a, b) => r(a - b),
    mul: (a, b) => r(a * b),
    div: (a, b) => r(a / b),
    sqrt: (a) => r(Math.sqrt(a)),
    dot,
  };
}

/* ------------------------------------------------------------------ */
/* Vectores en R³                                                      */
/* ------------------------------------------------------------------ */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const det3 = (a: Vec3, b: Vec3, c: Vec3) => dot3(a, cross3(b, c));

/* ------------------------------------------------------------------ */
/* Gram-Schmidt en R³ con registro de cada paso                        */
/* ------------------------------------------------------------------ */

export type GSVariant = 'cgs' | 'mgs';

export interface GS3Result {
  /** columnas de Q calculadas (null si el proceso se interrumpe) */
  q: (Vec3 | null)[];
  /** R (3x3), NaN donde no se ha llegado */
  R: number[][];
  /** restos v_k antes de normalizar */
  v: (Vec3 | null)[];
  /** para cada k, el camino a_k, a_k - r_1k q_1, ..., v_k (las sombras que se restan) */
  path: Vec3[][];
  /** índice del primer resto nulo (dependencia numérica), o null */
  breakdown: number | null;
  /** vectores de entrada tal como los ve la aritmética (redondeados) */
  a: Vec3[];
}

/** Gram-Schmidt clásico o modificado sobre tres vectores de R³, con la aritmética indicada. */
export function gramSchmidt3(input: Vec3[], variant: GSVariant, ar: Arith): GS3Result {
  const a = input.map((x) => x.map(ar.r) as Vec3);
  const n = a.length;
  const q: (Vec3 | null)[] = Array(n).fill(null);
  const v: (Vec3 | null)[] = Array(n).fill(null);
  const R = Array.from({ length: n }, () => Array(n).fill(NaN));
  const path: Vec3[][] = Array.from({ length: n }, () => []);
  let breakdown: number | null = null;
  for (let k = 0; k < n; k++) {
    let w: Vec3 = [...a[k]] as Vec3;
    path[k].push(w);
    for (let j = 0; j < k; j++) {
      const qj = q[j] as Vec3;
      const rjk = ar.dot(qj, variant === 'mgs' ? w : a[k]);
      R[j][k] = rjk;
      w = [0, 1, 2].map((i) => ar.sub(w[i], ar.mul(rjk, qj[i]))) as Vec3;
      path[k].push(w);
    }
    const rkk = ar.sqrt(ar.dot(w, w));
    R[k][k] = rkk;
    v[k] = w;
    if (!(rkk > 0) || rkk < 1e-300) {
      breakdown = k;
      break;
    }
    q[k] = w.map((x) => ar.div(x, rkk)) as Vec3;
  }
  return { q, R, v, path, breakdown, a };
}

/** Máximo de |q_i^T q_j| (i distinto de j) y de |‖q_i‖ - 1|, calculado en doble precisión. */
export function orthLoss3(q: (Vec3 | null)[]): number {
  let m = 0;
  for (let i = 0; i < q.length; i++) {
    const qi = q[i];
    if (!qi) continue;
    m = Math.max(m, Math.abs(dot3(qi, qi) - 1));
    for (let j = i + 1; j < q.length; j++) {
      const qj = q[j];
      if (qj) m = Math.max(m, Math.abs(dot3(qi, qj)));
    }
  }
  return m;
}

/** Ángulo (en grados) entre dos vectores. */
export function angleDeg3(a: Vec3, b: Vec3): number {
  const c = dot3(a, b) / (norm3(a) * norm3(b));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

/* ------------------------------------------------------------------ */
/* QR densas (en doble precisión) para la carrera de ortogonalidad     */
/* ------------------------------------------------------------------ */

/** Matriz guardada por columnas: cols[j] es la columna j (longitud m). */
export type Cols = number[][];

const dotv = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const normv = (a: number[]) => Math.sqrt(dotv(a, a));

/** Gram-Schmidt clásico: r_jk = q_j^T a_k (proyecta el vector original). */
export function qrCGS(A: Cols): Cols {
  const n = A.length;
  const Q: Cols = [];
  for (let k = 0; k < n; k++) {
    const a = A[k];
    const r = Q.map((qj) => dotv(qj, a));
    const v = a.slice();
    for (let j = 0; j < k; j++) for (let i = 0; i < v.length; i++) v[i] -= r[j] * Q[j][i];
    const nv = Math.max(normv(v), 1e-300);
    Q.push(v.map((x) => x / nv));
  }
  return Q;
}

/** Gram-Schmidt clásico con reortogonalización (CGS2: «dos veces bastan»). */
export function qrCGS2(A: Cols): Cols {
  const n = A.length;
  const Q: Cols = [];
  for (let k = 0; k < n; k++) {
    let v = A[k].slice();
    for (let pass = 0; pass < 2; pass++) {
      const r = Q.map((qj) => dotv(qj, v));
      const w = v.slice();
      for (let j = 0; j < k; j++) for (let i = 0; i < w.length; i++) w[i] -= r[j] * Q[j][i];
      v = w;
    }
    const nv = Math.max(normv(v), 1e-300);
    Q.push(v.map((x) => x / nv));
  }
  return Q;
}

/** Gram-Schmidt modificado: cada proyección se resta en cuanto se calcula. */
export function qrMGS(A: Cols): Cols {
  const n = A.length;
  const V = A.map((c) => c.slice());
  const Q: Cols = [];
  for (let k = 0; k < n; k++) {
    const nv = Math.max(normv(V[k]), 1e-300);
    const qk = V[k].map((x) => x / nv);
    Q.push(qk);
    for (let j = k + 1; j < n; j++) {
      const r = dotv(qk, V[j]);
      for (let i = 0; i < qk.length; i++) V[j][i] -= r * qk[i];
    }
  }
  return Q;
}

/** QR de Householder: devuelve la Q reducida (m x n) formada a partir de los reflectores, y la R. */
export function qrHouseholder(A: Cols): { Q: Cols; R: number[][] } {
  const n = A.length;
  const m = A[0].length;
  // copia por filas para operar cómodamente
  const W = Array.from({ length: m }, (_, i) => A.map((c) => c[i]));
  const vs: number[][] = [];
  for (let k = 0; k < n; k++) {
    const x = W.slice(k).map((row) => row[k]);
    const nx = normv(x);
    const v = x.slice();
    v[0] += (x[0] >= 0 ? 1 : -1) * nx;
    const nv = normv(v);
    if (nv > 0) for (let i = 0; i < v.length; i++) v[i] /= nv;
    vs.push(v);
    for (let j = k; j < n; j++) {
      let s = 0;
      for (let i = 0; i < v.length; i++) s += v[i] * W[k + i][j];
      for (let i = 0; i < v.length; i++) W[k + i][j] -= 2 * v[i] * s;
    }
  }
  const R = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j >= i ? W[i][j] : 0)));
  // Q = H_1 H_2 ... H_n aplicada a las n primeras columnas de la identidad
  const Q: Cols = Array.from({ length: n }, (_, j) => Array.from({ length: m }, (_, i) => (i === j ? 1 : 0)));
  for (let k = n - 1; k >= 0; k--) {
    const v = vs[k];
    for (const col of Q) {
      let s = 0;
      for (let i = 0; i < v.length; i++) s += v[i] * col[k + i];
      for (let i = 0; i < v.length; i++) col[k + i] -= 2 * v[i] * s;
    }
  }
  return { Q, R };
}

/** E = Q^T Q - I (n x n). */
export function gramError(Q: Cols): number[][] {
  const n = Q.length;
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => dotv(Q[i], Q[j]) - (i === j ? 1 : 0)));
}

/** Autovalores de una matriz simétrica pequeña por el método de Jacobi cíclico. */
export function symEigenvalues(S: number[][]): number[] {
  const n = S.length;
  const a = S.map((r) => r.slice());
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    let diag = 0;
    for (let p = 0; p < n; p++) diag += a[p][p] * a[p][p];
    if (off <= 1e-30 * (diag + off) || off === 0) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (a[p][q] === 0) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
      }
  }
  return a.map((r, i) => r[i]);
}

/** ‖Q^T Q - I‖₂ (norma espectral) y la matriz de errores. */
export function orthLoss(Q: Cols): { loss: number; E: number[][] } {
  const E = gramError(Q);
  if (E.some((r) => r.some((x) => !Number.isFinite(x)))) return { loss: Infinity, E };
  const ev = symEigenvalues(E);
  return { loss: Math.max(...ev.map(Math.abs)), E };
}

/** Bases ortonormales aleatorias (con semilla) para fabricar A = U diag(σ) V^T con κ prescrito. */
export function randomFactors(m: number, n: number, seed: number): { U: Cols; V: Cols } {
  const g = kitRng(seed);
  const gauss = (rows: number, cols: number): Cols => Array.from({ length: cols }, () => Array.from({ length: rows }, () => g.normal()));
  return { U: qrHouseholder(gauss(m, n)).Q, V: qrHouseholder(gauss(n, n)).Q };
}

/** A = U diag(σ) V^T con σ_i = κ^(-i/(n-1)) (de 1 a 1/κ, en progresión geométrica). */
export function testMatrix(U: Cols, V: Cols, kappa: number): Cols {
  const n = V.length;
  const m = U[0].length;
  const s = Array.from({ length: n }, (_, i) => kappa ** (-i / (n - 1)));
  // columna j de A: sum_i U_i s_i V[i][j]  (V[i] es la columna i de V, de modo que V^T tiene filas V[i])
  return Array.from({ length: n }, (_, j) => {
    const col = Array(m).fill(0);
    for (let i = 0; i < n; i++) {
      const w = s[i] * V[i][j];
      for (let r = 0; r < m; r++) col[r] += U[i][r] * w;
    }
    return col;
  });
}

/* ------------------------------------------------------------------ */
/* Householder en el plano                                             */
/* ------------------------------------------------------------------ */

export type HouseSign = 'stable' | 'plus';

/**
 * Reflector de Householder que lleva x a un múltiplo de e1, calculado con la aritmética dada.
 * 'stable': v = x + sign(x1)‖x‖e1 (destino -sign(x1)‖x‖e1). 'plus': v = x - ‖x‖e1 (destino +‖x‖e1).
 */
export function householder2(x: Vec2, sign: HouseSign, ar: Arith) {
  const xr: Vec2 = [ar.r(x[0]), ar.r(x[1])];
  const nx = ar.sqrt(ar.dot(xr, xr));
  const s = sign === 'stable' ? (xr[0] >= 0 ? 1 : -1) : -1;
  // v = x + s‖x‖e1  (con s = -1 es la elección ingenua x - ‖x‖e1)
  const v: Vec2 = [ar.add(xr[0], ar.mul(s, nx)), xr[1]];
  const vv = ar.dot(v, v);
  const vx = ar.dot(v, xr);
  // destino exacto para la entrada ya redondeada: se mide el error del algoritmo, no el del dato
  const target: Vec2 = [-s * Math.hypot(xr[0], xr[1]), 0];
  if (!(vv > 0)) return { v, Hx: xr, target, nx, degenerate: true };
  const f = ar.div(ar.mul(2, vx), vv);
  const Hx: Vec2 = [ar.sub(xr[0], ar.mul(f, v[0])), ar.sub(xr[1], ar.mul(f, v[1]))];
  return { v, Hx, target, nx, degenerate: false };
}

/* ------------------------------------------------------------------ */
/* Givens                                                              */
/* ------------------------------------------------------------------ */

/** c, s, r con [c s; -s c] [a; b] = [r; 0] y r = hypot(a, b) >= 0. */
export function givens(a: number, b: number): { c: number; s: number; r: number } {
  if (b === 0) return { c: a < 0 ? -1 : 1, s: 0, r: Math.abs(a) };
  const r = Math.hypot(a, b);
  return { c: a / r, s: b / r, r };
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (k: number) =>
  String(k)
    .split('')
    .map((ch) => SUP[ch] ?? ch)
    .join('');

/** Formato científico legible: 3.2 × 10⁻¹⁶ (o decimal si el número es moderado). */
export function fmtSci(x: number, digits = 1, fixedRange: [number, number] = [1e-3, 1e4]): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : 'NaN';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (ax >= fixedRange[0] && ax < fixedRange[1]) {
    const s = Number(ax.toPrecision(digits + 1));
    return sign + String(s);
  }
  const e = Math.floor(Math.log10(ax));
  let mant = ax / 10 ** e;
  let ee = e;
  if (Number(mant.toFixed(digits)) >= 10) {
    mant /= 10;
    ee += 1;
  }
  return `${sign}${mant.toFixed(digits)} × 10${sup(ee)}`;
}

/** Igual que fmtSci, en LaTeX. */
export function texSci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return '\\infty';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  const sign = x < 0 ? '-' : '';
  if (ax >= 1e-3 && ax < 1e4) return sign + String(Number(ax.toPrecision(digits + 1)));
  const e = Math.floor(Math.log10(ax));
  let mant = ax / 10 ** e;
  let ee = e;
  if (Number(mant.toFixed(digits)) >= 10) {
    mant /= 10;
    ee += 1;
  }
  return `${sign}${mant.toFixed(digits)} \\times 10^{${ee}}`;
}

/** Número con decimales fijos y signo menos tipográfico. */
export function fx(x: number, d = 2): string {
  if (!Number.isFinite(x)) return '·';
  const s = (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Número en LaTeX con decimales fijos. */
export function tx(x: number, d = 2): string {
  return (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

/**
 * true solo en el cliente, tras montar. Los errores de redondeo (del orden de 10⁻¹⁶) pueden diferir en el último
 * bit entre el motor del servidor y el del navegador; esas lecturas se calculan solo en el cliente para que la
 * hidratación no falle.
 */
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
/* Silueta de una mano (asimétrica: delata las reflexiones)            */
/* ------------------------------------------------------------------ */

function capsule(base: Vec2, angDeg: number, w: number, L: number, n = 9): Vec2[] {
  const a = (angDeg * Math.PI) / 180;
  const d: Vec2 = [Math.cos(a), Math.sin(a)];
  const nr: Vec2 = [-Math.sin(a), Math.cos(a)];
  const r = w / 2;
  const c: Vec2 = [base[0] + d[0] * (L - r), base[1] + d[1] * (L - r)];
  const pts: Vec2[] = [
    [base[0] + nr[0] * r, base[1] + nr[1] * r],
    [c[0] + nr[0] * r, c[1] + nr[1] * r],
  ];
  for (let i = 1; i < n; i++) {
    const t = (Math.PI * i) / n;
    pts.push([c[0] + nr[0] * r * Math.cos(t) + d[0] * r * Math.sin(t), c[1] + nr[1] * r * Math.cos(t) + d[1] * r * Math.sin(t)]);
  }
  pts.push([c[0] - nr[0] * r, c[1] - nr[1] * r], [base[0] - nr[0] * r, base[1] - nr[1] * r]);
  return pts;
}

/**
 * Mano derecha vista por el dorso (pulgar a la izquierda, dedos hacia arriba), centrada cerca del origen.
 * Altura ≈ 2.1 unidades.
 */
export const HAND: Vec2[] = (() => {
  const P: Vec2[] = [
    [0.4, -1.05],
    [-0.4, -1.05],
    [-0.46, -0.55],
  ];
  P.push(...capsule([-0.5, -0.3], 128, 0.27, 0.62));
  P.push([-0.47, 0.12]);
  const fingers: [Vec2, number, number, number][] = [
    [[-0.345, 0.15], 92, 0.21, 0.8],
    [[-0.115, 0.18], 90, 0.215, 0.92],
    [[0.11, 0.17], 88, 0.21, 0.84],
    [[0.325, 0.12], 84, 0.19, 0.62],
  ];
  for (const [b, a, w, L] of fingers) P.push(...capsule(b, a, w, L));
  P.push([0.43, -0.2]);
  return P.map(([x, y]) => [x, y + 0.05] as Vec2);
})();

/** Puntos del círculo unidad (cerrado). */
export const UNIT_CIRCLE: Vec2[] = Array.from({ length: 121 }, (_, i) => {
  const t = (2 * Math.PI * i) / 120;
  return [Math.cos(t), Math.sin(t)] as Vec2;
});
