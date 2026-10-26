import { useLayoutEffect, useRef, useState } from 'react';
import { rng } from '@/widgets/kit';

/* Utilidades de los interactivos de m02-l14 (bloques, Schur, Woodbury, mínimos cuadrados recursivos). */

export type Mat = number[][];

export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const clone = (A: Mat): Mat => A.map((r) => r.slice());
export const block = (M: Mat, r0: number, r1: number, c0: number, c1: number): Mat => M.slice(r0, r1).map((r) => r.slice(c0, c1));

export function matmul(A: Mat, B: Mat): Mat {
  const n = A.length;
  const m = B[0]?.length ?? 0;
  const k = B.length;
  const C: Mat = Array.from({ length: n }, () => new Array(m).fill(0));
  for (let i = 0; i < n; i++)
    for (let l = 0; l < k; l++) {
      const a = A[i][l];
      if (a === 0) continue;
      for (let j = 0; j < m; j++) C[i][j] += a * B[l][j];
    }
  return C;
}

export const matsub = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((v, j) => v - B[i][j]));

/** Inversa por Gauss-Jordan con pivoteo parcial; null si la matriz es (numéricamente) singular. */
export function inverse(A: Mat, tol = 1e-12): Mat | null {
  const n = A.length;
  const M = A.map((r, i) => [...r, ...eye(n)[i]]);
  const scale = Math.max(1e-300, ...A.flat().map(Math.abs));
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (Math.abs(M[p][k]) <= tol * scale) return null;
    [M[k], M[p]] = [M[p], M[k]];
    const piv = M[k][k];
    for (let j = 0; j < 2 * n; j++) M[k][j] /= piv;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const f = M[i][k];
      if (f === 0) continue;
      for (let j = 0; j < 2 * n; j++) M[i][j] -= f * M[k][j];
    }
  }
  return M.map((r) => r.slice(n));
}

/** Determinante por eliminación con pivoteo parcial. */
export function det(A: Mat): number {
  const n = A.length;
  if (n === 0) return 1;
  const M = clone(A);
  let d = 1;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (M[p][k] === 0) return 0;
    if (p !== k) {
      [M[k], M[p]] = [M[p], M[k]];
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

/** Autovalores de una matriz simétrica pequeña (Jacobi cíclico). */
export function symEigvals(A: Mat): number[] {
  const n = A.length;
  const M = clone(A);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += M[i][j] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(M[p][q]) < 1e-300) continue;
        const th = (M[q][q] - M[p][p]) / (2 * M[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const mkp = M[k][p];
          const mkq = M[k][q];
          M[k][p] = c * mkp - s * mkq;
          M[k][q] = s * mkp + c * mkq;
        }
        for (let k = 0; k < n; k++) {
          const mpk = M[p][k];
          const mqk = M[q][k];
          M[p][k] = c * mpk - s * mqk;
          M[q][k] = s * mpk + c * mqk;
        }
      }
  }
  return M.map((r, i) => r[i]).sort((a, b) => a - b);
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (e: number) =>
  String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
const minus = (s: string) => (s.startsWith('-') ? `−${s.slice(1)}` : s);

function mantExp(v: number, digits: number) {
  let e = Math.floor(Math.log10(Math.abs(v)));
  let m = v / 10 ** e;
  let ms = m.toFixed(digits - 1);
  if (Math.abs(parseFloat(ms)) >= 10) {
    e += 1;
    m = v / 10 ** e;
    ms = m.toFixed(digits - 1);
  }
  return { m: ms, e };
}

/** Notación científica compacta con superíndices: 1.2×10⁻⁷. */
export function sci(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'NaN' : v > 0 ? '∞' : '−∞';
  if (v === 0) return '0';
  const { m, e } = mantExp(v, digits);
  if (e === 0) return minus(m);
  return `${minus(m)}×10${sup(e)}`;
}

/** Notación científica en LaTeX. */
export function sciTex(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? '\\text{NaN}' : v > 0 ? '\\infty' : '-\\infty';
  if (v === 0) return '0';
  const { m, e } = mantExp(v, digits);
  if (e === 0) return m;
  return `${m} \\times 10^{${e}}`;
}

/** Número de operaciones legible: 3.3×10¹¹ o 4 200. */
export function flopsLabel(v: number): string {
  if (v < 1e4) return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return sci(v, 3);
}

/** Entero con separador de miles (espacio), igual en el servidor y en el navegador. */
export const intLabel = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Celda de matriz: entero si lo es (a 1e-9), si no con dos decimales; signo menos tipográfico. */
export function fmtCell(v: number, digits = 2): string {
  if (Math.abs(v) < 5e-10) return '0';
  if (Math.abs(v - Math.round(v)) < 1e-9) return minus(String(Math.round(v)));
  return minus(v.toFixed(digits));
}

/** Celda en LaTeX. */
export const texCell = (v: number, digits = 2) => fmtCell(v, digits).replace('−', '-');

/** Ancho del contenedor (ResizeObserver). */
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

/** Tinte de un color sobre transparente. */
export const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

/* ------------------------------------------------------------------ */
/* Coste de las tres estrategias para (A + U Uᵀ) x = b, A SPD ya factorizada */
/* ------------------------------------------------------------------ */

export type StrategyId = 'refactor' | 'woodbury' | 'cholup';

/**
 * Operaciones en coma flotante (orden principal) para resolver m sistemas con A + U Uᵀ,
 * A de n×n simétrica definida positiva con su factor de Cholesky ya calculado y U de n×k.
 */
export function strategyFlops(n: number, k: number, m: number): Record<StrategyId, number> {
  return {
    // formar A + U Uᵀ (simétrica: n²k), Cholesky (n³/3) y m pares de sustituciones (2n² cada uno)
    refactor: n * n * k + (n * n * n) / 3 + 2 * n * n * m,
    // Z = A⁻¹U (2n²k), I + UᵀZ (nk², simétrica), Cholesky k×k (k³/3); por sistema: 2n² + 4nk + 2k²
    woodbury: 2 * n * n * k + n * k * k + (k * k * k) / 3 + m * (2 * n * n + 4 * n * k + 2 * k * k),
    // k actualizaciones de rango uno del factor (≈ 3n² cada una) y m pares de sustituciones
    cholup: 3 * n * n * k + 2 * n * n * m,
  };
}

export function cheapest(n: number, k: number, m: number): StrategyId {
  const f = strategyFlops(n, k, m);
  let best: StrategyId = 'refactor';
  for (const s of ['woodbury', 'cholup'] as StrategyId[]) if (f[s] < f[best]) best = s;
  return best;
}

/* ------------------------------------------------------------------ */
/* Álgebra densa en Float64Array (fila mayor) para el experimento de error */
/* ------------------------------------------------------------------ */

/** Factor de Cholesky inferior L (n×n) de A; null si falla. */
export function cholesky(A: Float64Array, n: number): Float64Array | null {
  const L = new Float64Array(n * n);
  for (let j = 0; j < n; j++) {
    let s = A[j * n + j];
    for (let k = 0; k < j; k++) s -= L[j * n + k] ** 2;
    if (!(s > 0)) return null;
    const d = Math.sqrt(s);
    L[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = A[i * n + j];
      for (let k = 0; k < j; k++) t -= L[i * n + k] * L[j * n + k];
      L[i * n + j] = t / d;
    }
  }
  return L;
}

/** Resuelve L Lᵀ x = b. */
export function cholSolve(L: Float64Array, n: number, b: Float64Array): Float64Array {
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k];
    y[i] = s / L[i * n + i];
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k];
    x[i] = s / L[i * n + i];
  }
  return x;
}

/** Actualización de rango uno del factor: devuelve L' con L'L'ᵀ = L Lᵀ + x xᵀ (rotaciones). */
export function cholUpdate(L0: Float64Array, n: number, x0: Float64Array): Float64Array {
  const L = L0.slice();
  const x = x0.slice();
  for (let k = 0; k < n; k++) {
    const lkk = L[k * n + k];
    const r = Math.hypot(lkk, x[k]);
    const c = r / lkk;
    const s = x[k] / lkk;
    L[k * n + k] = r;
    for (let i = k + 1; i < n; i++) {
      L[i * n + k] = (L[i * n + k] + s * x[i]) / c;
      x[i] = c * x[i] - s * L[i * n + k];
    }
  }
  return L;
}

/** Matriz ortogonal aleatoria n×n (Gram-Schmidt modificado dos veces sobre columnas gaussianas). */
export function randomOrthogonal(n: number, seed: number): Float64Array {
  const r = rng(seed);
  const cols: Float64Array[] = [];
  for (let j = 0; j < n; j++) {
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = r.normal();
    for (let pass = 0; pass < 2; pass++)
      for (const q of cols) {
        let d = 0;
        for (let i = 0; i < n; i++) d += q[i] * v[i];
        for (let i = 0; i < n; i++) v[i] -= d * q[i];
      }
    let nv = 0;
    for (let i = 0; i < n; i++) nv += v[i] * v[i];
    nv = Math.sqrt(nv);
    for (let i = 0; i < n; i++) v[i] /= nv;
    cols.push(v);
  }
  const Q = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) Q[i * n + j] = cols[j][i];
  return Q;
}

/** Solución de un sistema k×k pequeño (eliminación con pivoteo parcial). */
function smallSolve(A: number[][], b: number[]): number[] {
  const k = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let i = c + 1; i < k; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    [M[c], M[p]] = [M[p], M[c]];
    for (let i = c + 1; i < k; i++) {
      const f = M[i][c] / M[c][c];
      for (let j = c; j <= k; j++) M[i][j] -= f * M[c][j];
    }
  }
  const x = new Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    let s = M[i][k];
    for (let j = i + 1; j < k; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

export interface ErrorPoint {
  kappa: number;
  refactor: number;
  woodbury: number;
  cholup: number;
  condM: number;
}

/**
 * Experimento de error: A = Q diag(λ) Qᵀ con κ(A) = kappa, b = (A + U Uᵀ) x*, y se mide ‖x̂ − x*‖/‖x*‖
 * con las tres estrategias. mode 'fix': A tiene k autovalores 1/κ y U apunta (con ruido) a esas
 * direcciones, de modo que A + U Uᵀ queda bien condicionada. mode 'generic': espectro geométrico y U aleatoria.
 */
export function errorExperiment(n: number, k: number, kappas: number[], mode: 'fix' | 'generic', seed = 7): ErrorPoint[] {
  const Q = randomOrthogonal(n, seed);
  const r = rng(seed + 1);
  const noise = Array.from({ length: n * k }, () => r.normal());
  const xs = new Float64Array(n);
  for (let i = 0; i < n; i++) xs[i] = r.normal();
  let nx = 0;
  for (let i = 0; i < n; i++) nx += xs[i] ** 2;
  nx = Math.sqrt(nx);
  const out: ErrorPoint[] = [];
  for (const kappa of kappas) {
    const ev = new Float64Array(n);
    for (let i = 0; i < n; i++) ev[i] = mode === 'fix' ? (i >= n - k ? 1 / kappa : 1) : kappa ** (-i / (n - 1));
    const A = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = 0;
        for (let l = 0; l < n; l++) s += Q[i * n + l] * ev[l] * Q[j * n + l];
        A[i * n + j] = s;
        A[j * n + i] = s;
      }
    // U (n×k)
    const U: Float64Array[] = [];
    for (let c = 0; c < k; c++) {
      const u = new Float64Array(n);
      for (let i = 0; i < n; i++) u[i] = mode === 'fix' ? Q[i * n + (n - k + c)] + (0.3 * noise[c * n + i]) / Math.sqrt(n) : noise[c * n + i] / Math.sqrt(n);
      U.push(u);
    }
    const M = A.slice();
    for (const u of U) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) M[i * n + j] += u[i] * u[j];
    const b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += M[i * n + j] * xs[j];
      b[i] = s;
    }
    const err = (x: Float64Array | null) => {
      if (!x) return NaN;
      let s = 0;
      for (let i = 0; i < n; i++) s += (x[i] - xs[i]) ** 2;
      return Math.sqrt(s) / nx;
    };
    const LM = cholesky(M, n);
    const refactor = err(LM ? cholSolve(LM, n, b) : null);
    const LA = cholesky(A, n);
    let woodbury = NaN;
    let cholup = NaN;
    if (LA) {
      const Z = U.map((u) => cholSolve(LA, n, u));
      const y = cholSolve(LA, n, b);
      const cap = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0) + U[i].reduce((s, v, l) => s + v * Z[j][l], 0)));
      const rhs = U.map((u) => u.reduce((s, v, l) => s + v * y[l], 0));
      const w = smallSolve(cap, rhs);
      const x = y.slice();
      for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) x[i] -= Z[c][i] * w[c];
      woodbury = err(x);
      let L = LA;
      for (const u of U) L = cholUpdate(L, n, u);
      cholup = err(cholSolve(L, n, b));
    }
    // κ₂(A + U Uᵀ) aproximado: cociente de autovalores extremos por iteración de potencia sobre M y M⁻¹
    const condM = LM ? powerCond(M, LM, n) : Infinity;
    out.push({ kappa, refactor, woodbury, cholup, condM });
  }
  return out;
}

function powerCond(M: Float64Array, L: Float64Array, n: number): number {
  const r = rng(3);
  let v = new Float64Array(n).map(() => r.normal());
  let w = v.slice();
  let lmax = 0;
  let lminInv = 0;
  for (let it = 0; it < 60; it++) {
    const mv = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += M[i * n + j] * v[j];
      mv[i] = s;
    }
    const nm = Math.hypot(...mv);
    lmax = nm;
    v = mv.map((x) => x / nm);
    const iw = cholSolve(L, n, w);
    const ni = Math.hypot(...iw);
    lminInv = ni;
    w = iw.map((x) => x / ni);
  }
  return lmax * lminInv;
}

/* ------------------------------------------------------------------ */
/* Mínimos cuadrados recursivos (recta y = a + b x)                    */
/* ------------------------------------------------------------------ */

export interface RlsStep {
  x: number;
  y: number;
  /** parámetros reales en el instante t */
  truth: [number, number];
  /** estimación RLS tras incorporar el punto t */
  theta: [number, number];
  /** estimación por lotes (ponderada) con los mismos datos y el mismo a priori */
  batch: [number, number];
  /** predicción antes de ver el punto e innovación y − ŷ */
  pred: number;
  innov: number;
  /** ganancia g_t = P_t x_t */
  gain: [number, number];
  /** P_t */
  P: [[number, number], [number, number]];
}

export const RLS_T = 140;
export const RLS_CHANGE = 70;
export const RLS_DELTA = 0.01; // a priori: P₀ = I/δ

/** Flujo determinista de puntos: la relación cambia en t = RLS_CHANGE si drift. */
export function rlsStream(drift: boolean, seed = 11) {
  const r = rng(seed);
  const pts: { x: number; y: number; truth: [number, number] }[] = [];
  for (let t = 0; t < RLS_T; t++) {
    const truth: [number, number] = !drift || t < RLS_CHANGE ? [0.6, 0.9] : [-0.5, -0.7];
    // redondeo a 10⁻⁶: Math.log/cos del generador pueden diferir en el último bit entre el servidor y el
    // navegador; con datos redondeados, el resto de la cuenta (solo + − × ÷) es idéntica en los dos
    const x = Math.round((-1 + 2 * r.uniform()) * 1e6) / 1e6;
    const y = Math.round((truth[0] + truth[1] * x + 0.28 * r.normal()) * 1e6) / 1e6;
    pts.push({ x, y, truth });
  }
  return pts;
}

/** Trayectoria completa de RLS con olvido λ y su comparación con la solución por lotes en cada paso. */
export function rlsTrajectory(lambda: number, drift: boolean): RlsStep[] {
  const pts = rlsStream(drift);
  let P: [[number, number], [number, number]] = [
    [1 / RLS_DELTA, 0],
    [0, 1 / RLS_DELTA],
  ];
  let th: [number, number] = [0, 0];
  // acumuladores por lotes: G = λ^t δ I + Σ λ^{t−i} φφᵀ, h = Σ λ^{t−i} φ y
  let G = [
    [RLS_DELTA, 0],
    [0, RLS_DELTA],
  ];
  let h = [0, 0];
  const out: RlsStep[] = [];
  for (const p of pts) {
    const phi: [number, number] = [1, p.x];
    const pred = th[0] + th[1] * p.x;
    const innov = p.y - pred;
    const Pphi: [number, number] = [P[0][0] * phi[0] + P[0][1] * phi[1], P[1][0] * phi[0] + P[1][1] * phi[1]];
    const den = lambda + phi[0] * Pphi[0] + phi[1] * Pphi[1];
    const g: [number, number] = [Pphi[0] / den, Pphi[1] / den];
    th = [th[0] + g[0] * innov, th[1] + g[1] * innov];
    P = [
      [(P[0][0] - g[0] * Pphi[0]) / lambda, (P[0][1] - g[0] * Pphi[1]) / lambda],
      [(P[1][0] - g[1] * Pphi[0]) / lambda, (P[1][1] - g[1] * Pphi[1]) / lambda],
    ];
    G = [
      [lambda * G[0][0] + phi[0] * phi[0], lambda * G[0][1] + phi[0] * phi[1]],
      [lambda * G[1][0] + phi[1] * phi[0], lambda * G[1][1] + phi[1] * phi[1]],
    ];
    h = [lambda * h[0] + phi[0] * p.y, lambda * h[1] + phi[1] * p.y];
    const dG = G[0][0] * G[1][1] - G[0][1] * G[1][0];
    const batch: [number, number] = [(G[1][1] * h[0] - G[0][1] * h[1]) / dG, (-G[1][0] * h[0] + G[0][0] * h[1]) / dG];
    out.push({ x: p.x, y: p.y, truth: p.truth, theta: th, batch, pred, innov, gain: g, P });
  }
  return out;
}
