// Utilidades numéricas de m09-l26: formatos de coma flotante simulados, álgebra densa pequeña,
// sketches, LSQR, Cholesky pivotado parcial, estimadores de traza y refinamiento iterativo.
// Todo en Float64Array por filas; sin Math.random (las semillas vienen de rng del kit).
import { useEffect, useState } from 'react';
import { rng } from '@/widgets/kit';

export type Rng = ReturnType<typeof rng>;

/**
 * true tras montar en el navegador. Los widgets de esta lección muestran errores del orden de 1e-15, que dependen
 * del último bit de Math.pow o Math.exp: el servidor (Node) y el navegador pueden diferir en ellos y romper la
 * hidratación. Por eso el cálculo se hace solo en el cliente.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Formatos de coma flotante                                           */
/* ------------------------------------------------------------------ */

export type Fmt = 'fp16' | 'bf16' | 'fp32' | 'fp64';
/** bits de significando t (con el implícito), emax y emin (normalizados) */
export const FORMATS: Record<Fmt, { t: number; emax: number; emin: number; label: string }> = {
  fp16: { t: 11, emax: 15, emin: -14, label: 'FP16' },
  bf16: { t: 8, emax: 127, emin: -126, label: 'BF16' },
  fp32: { t: 24, emax: 127, emin: -126, label: 'FP32' },
  fp64: { t: 53, emax: 1023, emin: -1022, label: 'FP64' },
};
/** unidad de redondeo u = 2^{-t} */
export const unitRoundoff = (f: Fmt) => 2 ** -FORMATS[f].t;
export const fmtMax = (f: Fmt) => (2 - 2 ** (1 - FORMATS[f].t)) * 2 ** FORMATS[f].emax;

/** redondeo al más cercano con empates al par, a un número del formato (con subnormales y desbordamiento a ±∞) */
export function roundTo(x: number, f: Fmt): number {
  if (f === 'fp64' || x === 0 || !Number.isFinite(x)) return x;
  if (f === 'fp32') return Math.fround(x);
  const { t, emin } = FORMATS[f];
  const a = Math.abs(x);
  let e = Math.floor(Math.log2(a));
  // corrige el redondeo de log2 cerca de potencias de 2
  if (2 ** e > a) e -= 1;
  else if (2 ** (e + 1) <= a) e += 1;
  if (e < emin) e = emin;
  const ulp = 2 ** (e - t + 1);
  const q = a / ulp;
  let r = Math.round(q);
  if (r - q === 0.5 && r % 2 === 1) r -= 1; // empate: al par
  const v = r * ulp;
  if (v > fmtMax(f)) return x > 0 ? Infinity : -Infinity;
  return x > 0 ? v : -v;
}

/* ------------------------------------------------------------------ */
/* Álgebra densa                                                       */
/* ------------------------------------------------------------------ */

export interface Mat {
  m: number;
  n: number;
  a: Float64Array; // por filas
}
export const zeros = (m: number, n: number): Mat => ({ m, n, a: new Float64Array(m * n) });
export const get = (A: Mat, i: number, j: number) => A.a[i * A.n + j];

export function matvec(A: Mat, x: Float64Array): Float64Array {
  const y = new Float64Array(A.m);
  for (let i = 0; i < A.m; i++) {
    let s = 0;
    const o = i * A.n;
    for (let j = 0; j < A.n; j++) s += A.a[o + j] * x[j];
    y[i] = s;
  }
  return y;
}
export function matTvec(A: Mat, y: Float64Array): Float64Array {
  const x = new Float64Array(A.n);
  for (let i = 0; i < A.m; i++) {
    const o = i * A.n;
    const yi = y[i];
    if (yi === 0) continue;
    for (let j = 0; j < A.n; j++) x[j] += A.a[o + j] * yi;
  }
  return x;
}
export function matmul(A: Mat, B: Mat): Mat {
  const C = zeros(A.m, B.n);
  for (let i = 0; i < A.m; i++)
    for (let k = 0; k < A.n; k++) {
      const aik = A.a[i * A.n + k];
      if (aik === 0) continue;
      const ob = k * B.n;
      const oc = i * B.n;
      for (let j = 0; j < B.n; j++) C.a[oc + j] += aik * B.a[ob + j];
    }
  return C;
}
export const norm = (x: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s);
};
export const dot = (x: ArrayLike<number>, y: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * y[i];
  return s;
};

export function gaussMat(m: number, n: number, r: Rng): Mat {
  const A = zeros(m, n);
  for (let i = 0; i < A.a.length; i++) A.a[i] = r.normal();
  return A;
}

/** QR de Householder fina: Q (m×n, columnas ortonormales) y R (n×n), m ≥ n */
export function qr(A: Mat): { Q: Mat; R: Mat } {
  const { m, n } = A;
  const W = new Float64Array(A.a);
  const vs: Float64Array[] = [];
  for (let k = 0; k < n; k++) {
    const v = new Float64Array(m - k);
    for (let i = k; i < m; i++) v[i - k] = W[i * n + k];
    const al = norm(v);
    const s = v[0] >= 0 ? 1 : -1;
    v[0] += s * al;
    const nv = norm(v);
    if (nv > 0) for (let i = 0; i < v.length; i++) v[i] /= nv;
    vs.push(v);
    for (let j = k; j < n; j++) {
      let d = 0;
      for (let i = k; i < m; i++) d += v[i - k] * W[i * n + j];
      d *= 2;
      for (let i = k; i < m; i++) W[i * n + j] -= d * v[i - k];
    }
  }
  const R = zeros(n, n);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) R.a[i * n + j] = W[i * n + j];
  // Q = H_1 ... H_n [I; 0]
  const Q = zeros(m, n);
  for (let j = 0; j < n; j++) Q.a[j * n + j] = 1;
  for (let k = n - 1; k >= 0; k--) {
    const v = vs[k];
    for (let j = 0; j < n; j++) {
      let d = 0;
      for (let i = k; i < m; i++) d += v[i - k] * Q.a[i * n + j];
      d *= 2;
      for (let i = k; i < m; i++) Q.a[i * n + j] -= d * v[i - k];
    }
  }
  return { Q, R };
}

/** resuelve R x = y con R triangular superior n×n */
export function solveUpper(R: Mat, y: ArrayLike<number>): Float64Array {
  const n = R.n;
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j < n; j++) s -= R.a[i * n + j] * x[j];
    x[i] = s / R.a[i * n + i];
  }
  return x;
}
/** resuelve Rᵀ x = y */
export function solveUpperT(R: Mat, y: ArrayLike<number>): Float64Array {
  const n = R.n;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = y[i];
    for (let j = 0; j < i; j++) s -= R.a[j * n + i] * x[j];
    x[i] = s / R.a[i * n + i];
  }
  return x;
}

/** valores singulares de una matriz pequeña (Jacobi unilateral), en orden decreciente */
export function singularValues(A: Mat): number[] {
  const { m, n } = A;
  const U = new Float64Array(A.a);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        let al = 0;
        let be = 0;
        let ga = 0;
        for (let i = 0; i < m; i++) {
          const up = U[i * n + p];
          const uq = U[i * n + q];
          al += up * up;
          be += uq * uq;
          ga += up * uq;
        }
        if (Math.abs(ga) <= 1e-15 * Math.sqrt(al * be)) continue;
        off = Math.max(off, Math.abs(ga) / Math.sqrt(al * be));
        const zeta = (be - al) / (2 * ga);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const up = U[i * n + p];
          const uq = U[i * n + q];
          U[i * n + p] = c * up - s * uq;
          U[i * n + q] = s * up + c * uq;
        }
      }
    if (off < 1e-14) break;
  }
  const s: number[] = [];
  for (let j = 0; j < n; j++) {
    let t = 0;
    for (let i = 0; i < m; i++) t += U[i * n + j] ** 2;
    s.push(Math.sqrt(t));
  }
  return s.sort((a, b) => b - a);
}

/** matriz m×n con columnas ortonormales aleatorias (QR de una gaussiana) */
export const randOrth = (m: number, n: number, r: Rng) => qr(gaussMat(m, n, r)).Q;

/** A = U diag(s) Vᵀ con valores singulares logarítmicamente espaciados de 1 a 1/κ */
export function randsvd(m: number, n: number, kappa: number, r: Rng): Mat {
  const U = randOrth(m, n, r);
  const V = randOrth(n, n, r);
  const s = Array.from({ length: n }, (_, j) => kappa ** (-j / Math.max(1, n - 1)));
  const A = zeros(m, n);
  for (let i = 0; i < m; i++)
    for (let j = 0; j < n; j++) {
      let t = 0;
      for (let k = 0; k < n; k++) t += U.a[i * n + k] * s[k] * V.a[j * n + k];
      A.a[i * n + j] = t;
    }
  return A;
}

/* ------------------------------------------------------------------ */
/* Sketches                                                            */
/* ------------------------------------------------------------------ */

export type SketchKind = 'gauss' | 'srht' | 'count' | 'unif';

/** transformada de Walsh-Hadamard sin normalizar, por columnas, in situ (m potencia de 2) */
export function fwhtCols(W: Float64Array, m: number, n: number) {
  for (let h = 1; h < m; h *= 2)
    for (let i = 0; i < m; i += 2 * h)
      for (let k = i; k < i + h; k++) {
        const o1 = k * n;
        const o2 = (k + h) * n;
        for (let j = 0; j < n; j++) {
          const a = W[o1 + j];
          const b = W[o2 + j];
          W[o1 + j] = a + b;
          W[o2 + j] = a - b;
        }
      }
}

/** construye un sketch S de d×m y devuelve la función que lo aplica a una matriz m×c */
export function makeSketch(kind: SketchKind, m: number, d: number, r: Rng): (B: Mat) => Mat {
  if (kind === 'gauss') {
    const S = gaussMat(d, m, r);
    const sc = 1 / Math.sqrt(d);
    for (let i = 0; i < S.a.length; i++) S.a[i] *= sc;
    return (B) => matmul(S, B);
  }
  if (kind === 'srht') {
    const signs = Float64Array.from({ length: m }, () => (r.uniform() < 0.5 ? -1 : 1));
    const rows = sampleWithoutReplacement(m, d, r);
    return (B) => {
      const W = new Float64Array(B.a);
      for (let i = 0; i < m; i++) for (let j = 0; j < B.n; j++) W[i * B.n + j] *= signs[i];
      fwhtCols(W, m, B.n);
      const C = zeros(d, B.n);
      const sc = 1 / Math.sqrt(d);
      rows.forEach((ri, k) => {
        for (let j = 0; j < B.n; j++) C.a[k * B.n + j] = W[ri * B.n + j] * sc;
      });
      return C;
    };
  }
  if (kind === 'count') {
    const h = Int32Array.from({ length: m }, () => Math.floor(r.uniform() * d));
    const sg = Float64Array.from({ length: m }, () => (r.uniform() < 0.5 ? -1 : 1));
    return (B) => {
      const C = zeros(d, B.n);
      for (let i = 0; i < m; i++) {
        const o = h[i] * B.n;
        for (let j = 0; j < B.n; j++) C.a[o + j] += sg[i] * B.a[i * B.n + j];
      }
      return C;
    };
  }
  // muestreo uniforme de filas con reemplazamiento, reescalado por sqrt(m/d)
  const rows = Int32Array.from({ length: d }, () => Math.floor(r.uniform() * m));
  const sc = Math.sqrt(m / d);
  return (B) => {
    const C = zeros(d, B.n);
    rows.forEach((ri, k) => {
      for (let j = 0; j < B.n; j++) C.a[k * B.n + j] = B.a[ri * B.n + j] * sc;
    });
    return C;
  };
}

export function sampleWithoutReplacement(N: number, k: number, r: Rng): number[] {
  const idx = Array.from({ length: N }, (_, i) => i);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(r.uniform() * (N - i));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, k);
}

/** coste del sketch en flops (modelo): gaussiano 2dmn, SRHT mn·log2 m, CountSketch mn, uniforme dn */
export function sketchFlops(kind: SketchKind, m: number, n: number, d: number) {
  if (kind === 'gauss') return 2 * d * m * n;
  if (kind === 'srht') return m * n * Math.log2(m);
  if (kind === 'count') return m * n;
  return d * n;
}

/* ------------------------------------------------------------------ */
/* LSQR (Paige y Saunders, 1982)                                       */
/* ------------------------------------------------------------------ */

export function lsqr(
  mv: (v: Float64Array) => Float64Array,
  rmv: (u: Float64Array) => Float64Array,
  b: Float64Array,
  n: number,
  iters: number,
  onIter: (k: number, y: Float64Array) => void,
) {
  const y = new Float64Array(n);
  let beta = norm(b);
  let u = b.map((v) => v / beta);
  let v = rmv(u);
  let alfa = norm(v);
  v = v.map((t) => t / alfa);
  let w = Float64Array.from(v);
  let phibar = beta;
  let rhobar = alfa;
  for (let k = 0; k < iters; k++) {
    const Av = mv(v);
    for (let i = 0; i < u.length; i++) u[i] = Av[i] - alfa * u[i];
    beta = norm(u);
    if (beta === 0) break;
    u = u.map((t) => t / beta);
    const Atu = rmv(u);
    for (let i = 0; i < n; i++) v[i] = Atu[i] - beta * v[i];
    alfa = norm(v);
    if (alfa > 0) v = v.map((t) => t / alfa);
    const rho = Math.hypot(rhobar, beta);
    const c = rhobar / rho;
    const s = beta / rho;
    const theta = s * alfa;
    rhobar = -c * alfa;
    const phi = c * phibar;
    phibar = s * phibar;
    for (let i = 0; i < n; i++) {
      y[i] += (phi / rho) * w[i];
      w[i] = v[i] - (theta / rho) * w[i];
    }
    onIter(k + 1, y);
    if (alfa === 0) break;
  }
}

/* ------------------------------------------------------------------ */
/* Cholesky pivotado parcial (Nyström por columnas)                    */
/* ------------------------------------------------------------------ */

export type PivotRule = 'greedy' | 'uniform' | 'rp';

/**
 * k pasos de Cholesky pivotado parcial sobre la matriz semidefinida positiva de la que solo se sabe pedir la
 * diagonal (diag) y columnas (col). Devuelve los pivotes, la diagonal residual tras cada paso (copia final) y la
 * traza residual tras cada paso (índice i = tras i pivotes).
 */
export function pivotedCholesky(N: number, diag: Float64Array, col: (j: number) => Float64Array, k: number, rule: PivotRule, r: Rng, order?: number[]) {
  const F: Float64Array[] = [];
  const d = Float64Array.from(diag);
  const piv: number[] = [];
  const trace: number[] = [d.reduce((a, b) => a + b, 0)];
  const chosen = new Uint8Array(N);
  for (let i = 0; i < k; i++) {
    let s = 0;
    if (rule === 'greedy') {
      // máximo de la diagonal residual; empates según `order` (un barajado fijo, como en el artículo)
      let best = -1;
      const ord = order ?? Array.from({ length: N }, (_, t) => t);
      for (const j of ord)
        if (d[j] > best) {
          best = d[j];
          s = j;
        }
    } else if (rule === 'uniform') {
      let free = 0;
      for (let j = 0; j < N; j++) if (!chosen[j]) free++;
      let t = Math.floor(r.uniform() * free);
      for (let j = 0; j < N; j++)
        if (!chosen[j]) {
          if (t === 0) {
            s = j;
            break;
          }
          t--;
        }
    } else {
      const tot = d.reduce((a, b) => a + b, 0);
      let t = r.uniform() * tot;
      s = N - 1;
      for (let j = 0; j < N; j++) {
        t -= d[j];
        if (t < 0) {
          s = j;
          break;
        }
      }
    }
    chosen[s] = 1;
    piv.push(s);
    const g = col(s);
    for (const f of F) {
      const fs = f[s];
      if (fs !== 0) for (let j = 0; j < N; j++) g[j] -= f[j] * fs;
    }
    const f = new Float64Array(N);
    if (g[s] > 1e-12) {
      const sq = Math.sqrt(g[s]);
      for (let j = 0; j < N; j++) f[j] = g[j] / sq;
    }
    F.push(f);
    for (let j = 0; j < N; j++) d[j] = Math.max(d[j] - f[j] * f[j], 0);
    trace.push(d.reduce((a, b) => a + b, 0));
  }
  return { piv, d, trace };
}

/* ------------------------------------------------------------------ */
/* Estimadores de traza                                                */
/* ------------------------------------------------------------------ */

/** matriz simétrica Q diag(lam) Qᵀ con Q ortogonal aleatoria */
export function symWithSpectrum(lam: number[], r: Rng): Mat {
  const n = lam.length;
  const Q = randOrth(n, n, r);
  const A = zeros(n, n);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      let t = 0;
      for (let k = 0; k < n; k++) t += Q.a[i * n + k] * lam[k] * Q.a[j * n + k];
      A.a[i * n + j] = t;
      A.a[j * n + i] = t;
    }
  return A;
}

export const rademacher = (n: number, r: Rng) => Float64Array.from({ length: n }, () => (r.uniform() < 0.5 ? -1 : 1));
export const gaussVec = (n: number, r: Rng) => Float64Array.from({ length: n }, () => r.normal());

/** Hutch++ con m productos (m múltiplo de 3): tr(QᵀAQ) + Hutchinson sobre (I − QQᵀ)A(I − QQᵀ) */
export function hutchpp(A: Mat, m: number, r: Rng): number {
  const n = A.n;
  const k = Math.floor(m / 3);
  const S = zeros(n, k);
  for (let i = 0; i < S.a.length; i++) S.a[i] = r.uniform() < 0.5 ? -1 : 1;
  const { Q } = qr(matmul(A, S));
  const AQ = matmul(A, Q);
  let t = 0;
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) t += Q.a[i * k + j] * AQ.a[i * k + j];
  const g = m - 2 * k;
  let h = 0;
  for (let s = 0; s < g; s++) {
    const z = rademacher(n, r);
    // z ← (I − QQᵀ) z
    const c = matTvec(Q, z);
    const Qc = matvec(Q, c);
    for (let i = 0; i < n; i++) z[i] -= Qc[i];
    h += dot(z, matvec(A, z));
  }
  return t + h / g;
}

/* ------------------------------------------------------------------ */
/* LU en precisión simulada y refinamiento iterativo                   */
/* ------------------------------------------------------------------ */

/** LU con pivoteo parcial en la que cada operación se redondea al formato f. Devuelve L\U en una matriz y la permutación. */
export function luLow(A: Mat, f: Fmt): { LU: Mat; p: number[]; finite: boolean } {
  const n = A.n;
  const M = zeros(n, n);
  for (let i = 0; i < n * n; i++) M.a[i] = roundTo(A.a[i], f);
  const p = Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k < n - 1; k++) {
    let q = k;
    let best = -1;
    for (let i = k; i < n; i++) {
      const v = Math.abs(M.a[i * n + k]);
      if (v > best) {
        best = v;
        q = i;
      }
    }
    if (q !== k) {
      for (let j = 0; j < n; j++) {
        const t = M.a[k * n + j];
        M.a[k * n + j] = M.a[q * n + j];
        M.a[q * n + j] = t;
      }
      [p[k], p[q]] = [p[q], p[k]];
    }
    const piv = M.a[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const l = roundTo(M.a[i * n + k] / piv, f);
      M.a[i * n + k] = l;
      if (l === 0) continue;
      for (let j = k + 1; j < n; j++) M.a[i * n + j] = roundTo(M.a[i * n + j] - roundTo(l * M.a[k * n + j], f), f);
    }
  }
  let finite = true;
  for (let i = 0; i < n * n; i++) if (!Number.isFinite(M.a[i])) finite = false;
  return { LU: M, p, finite };
}

/** aplica (LU)^{-1} P a r. Con f, cada operación se redondea a f (sustituciones en la precisión baja). */
export function luSolve(F: { LU: Mat; p: number[] }, r: ArrayLike<number>, f: Fmt = 'fp64'): Float64Array {
  const { LU, p } = F;
  const n = LU.n;
  const R = (x: number) => roundTo(x, f);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = R(r[p[i]]);
    for (let j = 0; j < i; j++) s = R(s - R(LU.a[i * n + j] * y[j]));
    y[i] = s;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j < n; j++) s = R(s - R(LU.a[i * n + j] * y[j]));
    y[i] = R(s / LU.a[i * n + i]);
  }
  return y;
}

/** GMRES en FP64 con ortogonalización de Gram-Schmidt repetida; devuelve la solución y el número de iteraciones */
export function gmres(mv: (v: Float64Array) => Float64Array, rhs: Float64Array, tol: number, maxit: number): { x: Float64Array; its: number } {
  const n = rhs.length;
  const beta = norm(rhs);
  if (beta === 0 || !Number.isFinite(beta)) return { x: new Float64Array(n), its: 0 };
  const V: Float64Array[] = [rhs.map((v) => v / beta)];
  // H en forma de rotaciones de Givens para el residuo
  const H: number[][] = [];
  const cs: number[] = [];
  const sn: number[] = [];
  const g: number[] = [beta];
  let k = 0;
  for (; k < maxit; k++) {
    const w = mv(V[k]);
    const h: number[] = new Array(k + 2).fill(0);
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i <= k; i++) {
        const c = dot(V[i], w);
        h[i] += c;
        for (let t = 0; t < n; t++) w[t] -= c * V[i][t];
      }
    h[k + 1] = norm(w);
    for (let i = 0; i < k; i++) {
      const t = cs[i] * h[i] + sn[i] * h[i + 1];
      h[i + 1] = -sn[i] * h[i] + cs[i] * h[i + 1];
      h[i] = t;
    }
    const den = Math.hypot(h[k], h[k + 1]);
    cs.push(h[k] / den);
    sn.push(h[k + 1] / den);
    const hk1 = h[k + 1];
    h[k] = den;
    h[k + 1] = 0;
    g.push(-sn[k] * g[k]);
    g[k] = cs[k] * g[k];
    H.push(h);
    if (Math.abs(g[k + 1]) / beta < tol || hk1 < 1e-300) {
      k++;
      break;
    }
    V.push(w.map((v) => v / hk1));
  }
  // resolver el triangular k×k
  const y = new Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    let s = g[i];
    for (let j = i + 1; j < k; j++) s -= H[j][i] * y[j];
    y[i] = s / H[i][i];
  }
  const x = new Float64Array(n);
  for (let j = 0; j < k; j++) for (let t = 0; t < n; t++) x[t] += y[j] * V[j][t];
  return { x, its: k };
}

/** paso a texto científico corto: 3.2e−5 */
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : Number.isNaN(x) ? 'NaN' : '−∞';
  if (x === 0) return '0';
  return x.toExponential(digits).replace('e+', 'e').replace(/-/g, '−');
}

/** etiqueta de eje logarítmico como potencia de 10 con superíndice: 10⁻³ (más estrecha que 0.001 o 1e-12) */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  if (e === 0) return '1';
  if (e === 1) return '10';
  return `10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`;
};

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : 0.5 * (s[h - 1] + s[h]);
};
