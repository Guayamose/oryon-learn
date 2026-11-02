/*
  Utilidades numéricas de los interactivos de m09-l05 (QR y mínimos cuadrados).
  Todo se calcula en el navegador en doble precisión (la de JavaScript, idéntica a float64 de NumPy), salvo
  el redondeo a p bits que simula precisiones menores en el espejo de Householder.
  - Matrices como number[][] (filas).
  - Gram-Schmidt clásico, modificado y con reortogonalización; QR de Householder con reflectores compactos.
  - SVD por Jacobi de un lado (muy precisa, suficiente para matrices de unas decenas de columnas).
  - Cholesky con detección de fallo y eliminación gaussiana con pivoteo parcial (lo que hace np.linalg.solve).
  - Rotaciones de Givens estables.
*/
import { createElement, Fragment, useEffect, useState, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export type Mat = number[][];

export const U53 = 2 ** -53;

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (e: number) =>
  String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');

/** Notación científica legible con signo menos tipográfico: 1.2 × 10⁻¹⁶. Entre 0.01 y 10⁴, decimal. */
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

/** Potencia de diez compacta: «10⁶» si el exponente es entero, «3.2 × 10⁶» si no. */
export function pow10(v: number): string {
  if (Math.abs(v - Math.round(v)) < 1e-9) return Math.round(v) === 0 ? '1' : `10${sup(Math.round(v))}`;
  return sci(10 ** v, 2);
}

/* ------------------------------------------------------------------ */
/* Álgebra básica                                                      */
/* ------------------------------------------------------------------ */

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => new Array(n).fill(0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const copy = (A: Mat): Mat => A.map((r) => r.slice());
export const col = (A: Mat, j: number) => A.map((r) => r[j]);
export const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
export const nrm = (a: number[]) => {
  // norma 2 con escalado (como dnrm2): sin desbordamiento ni subdesbordamiento
  let scale = 0;
  let ssq = 1;
  for (const v of a) {
    if (v !== 0) {
      const av = Math.abs(v);
      if (scale < av) {
        ssq = 1 + ssq * (scale / av) ** 2;
        scale = av;
      } else ssq += (av / scale) ** 2;
    }
  }
  return scale * Math.sqrt(ssq);
};
export function matmul(A: Mat, B: Mat): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++)
    for (let p = 0; p < k; p++) {
      const a = A[i][p];
      if (a === 0) continue;
      const Bp = B[p];
      const Ci = C[i];
      for (let j = 0; j < n; j++) Ci[j] += a * Bp[j];
    }
  return C;
}
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export const matvec = (A: Mat, x: number[]) => A.map((r) => dot(r, x));

/* ------------------------------------------------------------------ */
/* Aleatoriedad reproducible                                           */
/* ------------------------------------------------------------------ */

/** Generador de normales estándar sobre rng(seed) del kit (Box-Muller). */
export function normalGen(seed: number) {
  const r = rng(seed);
  return () => r.normal();
}

/* ------------------------------------------------------------------ */
/* Householder                                                         */
/* ------------------------------------------------------------------ */

export interface HouseQR {
  /** R en el triángulo superior y v_k (sin su 1 inicial) bajo la diagonal: formato de LAPACK geqrf */
  QR: Mat;
  tau: number[];
  m: number;
  n: number;
}

/** QR de Householder con el destino −sign(x₁)‖x‖e₁ (dlarfg de LAPACK). */
export function householderQR(A: Mat): HouseQR {
  const QR = copy(A);
  const m = QR.length;
  const n = QR[0].length;
  const tau = new Array(n).fill(0);
  for (let k = 0; k < Math.min(m - 1, n); k++) {
    const alpha = QR[k][k];
    const x: number[] = [];
    for (let i = k + 1; i < m; i++) x.push(QR[i][k]);
    const sigma = nrm(x);
    if (sigma === 0) continue;
    const beta = -Math.sign(alpha || 1) * Math.hypot(alpha, sigma);
    tau[k] = (beta - alpha) / beta;
    const scal = 1 / (alpha - beta);
    for (let i = k + 1; i < m; i++) QR[i][k] *= scal;
    QR[k][k] = beta;
    for (let j = k + 1; j < n; j++) {
      let w = QR[k][j];
      for (let i = k + 1; i < m; i++) w += QR[i][k] * QR[i][j];
      w *= tau[k];
      QR[k][j] -= w;
      for (let i = k + 1; i < m; i++) QR[i][j] -= w * QR[i][k];
    }
  }
  return { QR, tau, m, n };
}

/** Qᵀb sin formar Q. */
export function applyQt(h: HouseQR, b: number[]): number[] {
  const y = b.slice();
  for (let k = 0; k < h.tau.length; k++) {
    if (h.tau[k] === 0) continue;
    let w = y[k];
    for (let i = k + 1; i < h.m; i++) w += h.QR[i][k] * y[i];
    w *= h.tau[k];
    y[k] -= w;
    for (let i = k + 1; i < h.m; i++) y[i] -= w * h.QR[i][k];
  }
  return y;
}

/** Q delgada (m × n) por acumulación hacia atrás. */
export function formQ(h: HouseQR): Mat {
  const { m, n, QR, tau } = h;
  const Q = zeros(m, n);
  for (let i = 0; i < n; i++) Q[i][i] = 1;
  for (let k = tau.length - 1; k >= 0; k--) {
    if (tau[k] === 0) continue;
    for (let j = k; j < n; j++) {
      let w = Q[k][j];
      for (let i = k + 1; i < m; i++) w += QR[i][k] * Q[i][j];
      w *= tau[k];
      Q[k][j] -= w;
      for (let i = k + 1; i < m; i++) Q[i][j] -= w * QR[i][k];
    }
  }
  return Q;
}

export const triuR = (h: HouseQR): Mat => Array.from({ length: h.n }, (_, i) => Array.from({ length: h.n }, (_, j) => (j >= i ? h.QR[i][j] : 0)));

/** Sustitución regresiva R x = c (R triangular superior n × n). */
export function backSolve(R: Mat, c: number[]): number[] {
  const n = R.length;
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = c[i];
    for (let j = i + 1; j < n; j++) s -= R[i][j] * x[j];
    x[i] = s / R[i][i];
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Gram-Schmidt                                                        */
/* ------------------------------------------------------------------ */

export type QRPair = { Q: Mat; R: Mat };

/** Columnas de A como vectores. */
const cols = (A: Mat) => A[0].map((_, j) => col(A, j));
const fromCols = (C: number[][]): Mat => C[0].map((_, i) => C.map((c) => c[i]));

export function cgs(A: Mat): QRPair {
  const a = cols(A);
  const n = a.length;
  const q: number[][] = [];
  const R = zeros(n, n);
  for (let k = 0; k < n; k++) {
    const v = a[k].slice();
    for (let j = 0; j < k; j++) R[j][k] = dot(q[j], a[k]); // sombras con el vector original
    for (let j = 0; j < k; j++) for (let i = 0; i < v.length; i++) v[i] -= R[j][k] * q[j][i];
    R[k][k] = nrm(v);
    q.push(v.map((t) => t / R[k][k]));
  }
  return { Q: fromCols(q), R };
}

export function mgs(A: Mat): QRPair {
  const v = cols(A);
  const n = v.length;
  const R = zeros(n, n);
  for (let k = 0; k < n; k++) {
    R[k][k] = nrm(v[k]);
    v[k] = v[k].map((t) => t / R[k][k]);
    for (let j = k + 1; j < n; j++) {
      R[k][j] = dot(v[k], v[j]); // sombra sobre el vector ya limpiado
      for (let i = 0; i < v[j].length; i++) v[j][i] -= R[k][j] * v[k][i];
    }
  }
  return { Q: fromCols(v), R };
}

export function cgs2(A: Mat): QRPair {
  const a = cols(A);
  const n = a.length;
  const q: number[][] = [];
  const R = zeros(n, n);
  for (let k = 0; k < n; k++) {
    const v = a[k].slice();
    for (let pass = 0; pass < 2; pass++) {
      const h = q.map((qj) => dot(qj, v));
      for (let j = 0; j < k; j++) {
        R[j][k] += h[j];
        for (let i = 0; i < v.length; i++) v[i] -= h[j] * q[j][i];
      }
    }
    R[k][k] = nrm(v);
    q.push(v.map((t) => t / R[k][k]));
  }
  return { Q: fromCols(q), R };
}

/* ------------------------------------------------------------------ */
/* SVD por Jacobi de un lado                                           */
/* ------------------------------------------------------------------ */

/** Valores singulares (descendentes) y, si se piden, U (m × n) y V (n × n). Para m ≥ n. */
export function svdJacobi(A: Mat, wantUV = false): { s: number[]; U?: Mat; V?: Mat } {
  const m = A.length;
  const n = A[0].length;
  const W = cols(A); // columnas que se ortogonalizan entre sí
  const V = wantUV ? eye(n) : null;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const a = dot(W[p], W[p]);
        const b = dot(W[q], W[q]);
        const g = dot(W[p], W[q]);
        if (g === 0 || Math.abs(g) <= 1e-15 * Math.sqrt(a * b)) continue;
        off = Math.max(off, Math.abs(g) / Math.sqrt(a * b));
        const zeta = (b - a) / (2 * g);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        const wp = W[p];
        const wq = W[q];
        for (let i = 0; i < m; i++) {
          const x = wp[i];
          const y = wq[i];
          wp[i] = c * x - s * y;
          wq[i] = s * x + c * y;
        }
        if (V)
          for (let i = 0; i < n; i++) {
            const x = V[i][p];
            const y = V[i][q];
            V[i][p] = c * x - s * y;
            V[i][q] = s * x + c * y;
          }
      }
    if (off <= 1e-15) break;
  }
  const sv = W.map((w) => nrm(w));
  const order = sv.map((_, i) => i).sort((i, j) => sv[j] - sv[i]);
  const s = order.map((i) => sv[i]);
  if (!wantUV || !V) return { s };
  const U = zeros(m, n);
  const Vs = zeros(n, n);
  order.forEach((src, dst) => {
    for (let i = 0; i < m; i++) U[i][dst] = sv[src] > 0 ? W[src][i] / sv[src] : 0;
    for (let i = 0; i < n; i++) Vs[i][dst] = V[i][src];
  });
  return { s, U, V: Vs };
}

export const norm2 = (A: Mat) => svdJacobi(A.length >= A[0].length ? A : transpose(A)).s[0];

/* ------------------------------------------------------------------ */
/* Ecuaciones normales                                                 */
/* ------------------------------------------------------------------ */

/** Cholesky G = L Lᵀ; null si algún pivote no es positivo (como np.linalg.cholesky, que lanza). */
export function cholesky(G: Mat): Mat | null {
  const n = G.length;
  const L = zeros(n, n);
  for (let j = 0; j < n; j++) {
    let d = G[j][j];
    for (let k = 0; k < j; k++) d -= L[j][k] * L[j][k];
    if (!(d > 0)) return null;
    L[j][j] = Math.sqrt(d);
    for (let i = j + 1; i < n; i++) {
      let s = G[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = s / L[j][j];
    }
  }
  return L;
}

/** Resuelve M x = c con eliminación gaussiana y pivoteo parcial (lo que hace np.linalg.solve). */
export function luSolve(M: Mat, c: number[]): number[] {
  const n = M.length;
  const A = M.map((r, i) => [...r, c[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    [A[k], A[p]] = [A[p], A[k]];
    for (let i = k + 1; i < n; i++) {
      const l = A[i][k] / A[k][k];
      for (let j = k; j <= n; j++) A[i][j] -= l * A[k][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = A[i][n];
    for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
    x[i] = s / A[i][i];
  }
  return x;
}

/** Gram AᵀA y Aᵀb. */
export function normalEq(A: Mat, b: number[]) {
  const n = A[0].length;
  const G = zeros(n, n);
  const h = new Array(n).fill(0);
  for (const [r, row] of A.entries())
    for (let i = 0; i < n; i++) {
      h[i] += row[i] * b[r];
      for (let j = 0; j < n; j++) G[i][j] += row[i] * row[j];
    }
  return { G, h };
}

/* ------------------------------------------------------------------ */
/* Givens                                                              */
/* ------------------------------------------------------------------ */

/** (c, s, r) con [c s; −s c][a; b] = [r; 0], r = hypot(a, b) ≥ 0. */
export function givens(a: number, b: number): [number, number, number] {
  if (b === 0) return a >= 0 ? [1, 0, a] : [-1, 0, -a];
  const r = Math.hypot(a, b);
  return [a / r, b / r, r];
}

/* ------------------------------------------------------------------ */
/* Aritmética de p bits                                                */
/* ------------------------------------------------------------------ */

/** Redondeo al más cercano (empates al par) a p bits de mantisa. p = 53 deja el número intacto. */
export function roundP(x: number, p: number): number {
  if (p >= 53 || x === 0 || !Number.isFinite(x)) return x;
  const e = Math.floor(Math.log2(Math.abs(x)));
  const q = 2 ** (e - p + 1); // separación de los números de p bits en [2^e, 2^(e+1))
  const y = x / q;
  let r = Math.round(y);
  if (Math.abs(y - Math.trunc(y)) === 0.5) r = 2 * Math.round(y / 2); // empate: al par
  return r * q;
}

/** Separación entre números de p bits junto a x (ulp). */
export const ulpP = (x: number, p: number) => 2 ** (Math.floor(Math.log2(Math.abs(x))) - p + 1);

/* ------------------------------------------------------------------ */
/* Solo en el cliente                                                  */
/* ------------------------------------------------------------------ */

/** true tras el montaje. Math.cos, Math.log o Math.pow pueden diferir en la última cifra entre el motor del
 * servidor y el del navegador, y las lecturas que dependen de errores de redondeo (10⁻¹⁶) cambiarían su texto:
 * los interactivos que las muestran se dibujan solo en el cliente para evitar fallos de hidratación. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}
