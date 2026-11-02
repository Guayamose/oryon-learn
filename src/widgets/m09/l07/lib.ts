// Utilidades numéricas de los interactivos de m09-l07 (matrices dispersas y métodos de Krylov).

/* ------------------------------------------------------------------ */
/* Gradiente conjugado sobre una matriz diagonal                       */
/* ------------------------------------------------------------------ */

export interface CgRun {
  /** ‖e_k‖_A / ‖e_0‖_A para k = 0, 1, ... */
  errA: number[];
  /** coeficientes α_k y β_k de cada iteración (para reconstruir el polinomio residual) */
  alphas: number[];
  betas: number[];
  /** primera iteración con errA ≤ tol (o null si no se alcanza) */
  iters: number | null;
}

/**
 * CG sobre A = diag(lams) con b de componentes iguales en la base de autovectores (b_i = 1) y x_0 = 0.
 * Como A es diagonal, el error en norma A es exacto: ‖e‖_A² = Σ λ_i e_i².
 */
export function cgDiag(lams: number[], maxIter = 400, tol = 1e-8, floor = 1e-14): CgRun {
  const n = lams.length;
  const x = new Float64Array(n);
  const r = new Float64Array(n).fill(1);
  const p = new Float64Array(n).fill(1);
  const xs = lams.map((l) => 1 / l);
  const errNorm = () => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const e = x[i] - xs[i];
      s += lams[i] * e * e;
    }
    return Math.sqrt(s);
  };
  const e0 = errNorm();
  const errA = [1];
  const alphas: number[] = [];
  const betas: number[] = [];
  let rr = n;
  let iters: number | null = null;
  for (let k = 0; k < maxIter; k++) {
    let pAp = 0;
    for (let i = 0; i < n; i++) pAp += lams[i] * p[i] * p[i];
    if (!(pAp > 0)) break;
    const alpha = rr / pAp;
    let rrNew = 0;
    for (let i = 0; i < n; i++) {
      x[i] += alpha * p[i];
      r[i] -= alpha * lams[i] * p[i];
      rrNew += r[i] * r[i];
    }
    const beta = rrNew / rr;
    for (let i = 0; i < n; i++) p[i] = r[i] + beta * p[i];
    rr = rrNew;
    alphas.push(alpha);
    betas.push(beta);
    const e = errNorm() / e0;
    errA.push(e);
    if (iters === null && e <= tol) iters = k + 1;
    if (e <= floor) break;
  }
  return { errA, alphas, betas, iters };
}

/**
 * Polinomio residual de CG tras k pasos, R_k(λ), con R_k(0) = 1: r_k = R_k(A) r_0 y e_k = R_k(A) e_0.
 * Recurrencias: R_{j+1} = R_j − α_j λ P_j,  P_{j+1} = R_{j+1} + β_j P_j,  R_0 = P_0 = 1.
 */
export function residualPoly(run: CgRun, k: number, lam: number): number {
  let R = 1;
  let P = 1;
  const kk = Math.min(k, run.alphas.length);
  for (let j = 0; j < kk; j++) {
    R = R - run.alphas[j] * lam * P;
    P = R + run.betas[j] * P;
  }
  return R;
}

/** Cota clásica 2((√κ − 1)/(√κ + 1))^k del error relativo en norma A. */
export const cgBound = (kappa: number, k: number) => {
  const s = Math.sqrt(kappa);
  return 2 * ((s - 1) / (s + 1)) ** k;
};

/** Menor k con 2((√κ − 1)/(√κ + 1))^k ≤ tol. */
export const cgBoundIters = (kappa: number, tol = 1e-8) => {
  if (kappa <= 1) return 1;
  const s = Math.sqrt(kappa);
  return Math.ceil(Math.log(tol / 2) / Math.log((s - 1) / (s + 1)));
};

/** Autovalores de la matriz de Poisson 2D (5 puntos, Dirichlet) en una malla m × m, sin el factor 1/h². */
export function poissonEigs(m: number): number[] {
  const out: number[] = [];
  const s = (i: number) => 4 * Math.sin((i * Math.PI) / (2 * (m + 1))) ** 2;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= m; j++) out.push(s(i) + s(j));
  return out.sort((a, b) => a - b);
}

/* ------------------------------------------------------------------ */
/* Relajación en la malla de Poisson (error con contorno nulo)         */
/* ------------------------------------------------------------------ */

export type RelaxMethod = 'jacobi' | 'wjacobi' | 'gs' | 'cg';

/** Suma de los cuatro vecinos de (i, j) con valor 0 fuera de la malla. */
const nb = (e: Float64Array, m: number, i: number, j: number) =>
  (i > 0 ? e[(i - 1) * m + j] : 0) + (i < m - 1 ? e[(i + 1) * m + j] : 0) + (j > 0 ? e[i * m + j - 1] : 0) + (j < m - 1 ? e[i * m + j + 1] : 0);

/** y = A e para la matriz de Poisson de 5 puntos (diagonal 4, vecinos −1). */
export function applyPoisson(e: Float64Array, m: number, y: Float64Array) {
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) y[i * m + j] = 4 * e[i * m + j] - nb(e, m, i, j);
}

const norm = (v: Float64Array) => {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  return Math.sqrt(s);
};

/**
 * Evoluciona el error e_k de A x = b (con x* fija) desde e_0. Para los métodos estacionarios, e_{k+1} = G e_k;
 * para CG se resuelve A x = 0 desde x_0 = e_0, de modo que x_k = e_k. Devuelve las normas ‖e_k‖₂ para todo k ≤ maxIter
 * y copias de e_k en las iteraciones de `snaps`.
 */
export function relax(method: RelaxMethod, e0: Float64Array, m: number, maxIter: number, snaps: number[]) {
  const n = m * m;
  let e = Float64Array.from(e0);
  let tmp = new Float64Array(n);
  const norms = new Float64Array(maxIter + 1);
  const shots = new Map<number, Float64Array>();
  const want = new Set(snaps);
  norms[0] = norm(e);
  if (want.has(0)) shots.set(0, Float64Array.from(e));
  const omega = 2 / 3;
  // estado de CG
  const r = new Float64Array(n);
  const p = new Float64Array(n);
  const Ap = new Float64Array(n);
  let rr = 0;
  let cgDone = false;
  if (method === 'cg') {
    applyPoisson(e, m, r);
    for (let i = 0; i < n; i++) {
      r[i] = -r[i];
      p[i] = r[i];
    }
    rr = r.reduce((s, v) => s + v * v, 0);
  }
  const rr0 = rr;
  for (let k = 1; k <= maxIter; k++) {
    if (method === 'jacobi' || method === 'wjacobi') {
      for (let i = 0; i < m; i++)
        for (let j = 0; j < m; j++) {
          const jac = nb(e, m, i, j) / 4;
          tmp[i * m + j] = method === 'jacobi' ? jac : (1 - omega) * e[i * m + j] + omega * jac;
        }
      [e, tmp] = [tmp, e];
    } else if (method === 'gs') {
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) e[i * m + j] = nb(e, m, i, j) / 4;
    } else if (!cgDone) {
      applyPoisson(p, m, Ap);
      let pAp = 0;
      for (let i = 0; i < n; i++) pAp += p[i] * Ap[i];
      const alpha = rr / pAp;
      let rrNew = 0;
      for (let i = 0; i < n; i++) {
        e[i] += alpha * p[i];
        r[i] -= alpha * Ap[i];
        rrNew += r[i] * r[i];
      }
      const beta = rrNew / rr;
      for (let i = 0; i < n; i++) p[i] = r[i] + beta * p[i];
      rr = rrNew;
      if (rr <= 1e-28 * rr0) cgDone = true;
    }
    norms[k] = norm(e);
    if (want.has(k)) shots.set(k, Float64Array.from(e));
  }
  return { norms, shots };
}

/** Coeficientes en la base de senos (modos propios de A): ê = Φ E Φ con Φ_{ip} = √(2/(m+1)) sin(π i p/(m+1)). */
export function sineModes(e: Float64Array, m: number): Float64Array {
  const phi = new Float64Array(m * m);
  const c = Math.sqrt(2 / (m + 1));
  for (let i = 0; i < m; i++) for (let p = 0; p < m; p++) phi[i * m + p] = c * Math.sin((Math.PI * (i + 1) * (p + 1)) / (m + 1));
  const t = new Float64Array(m * m);
  // t = Φ E
  for (let i = 0; i < m; i++)
    for (let q = 0; q < m; q++) {
      let s = 0;
      for (let p = 0; p < m; p++) s += phi[i * m + p] * e[p * m + q];
      t[i * m + q] = s;
    }
  const out = new Float64Array(m * m);
  // out = t Φ
  for (let i = 0; i < m; i++)
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let q = 0; q < m; q++) s += t[i * m + q] * phi[q * m + j];
      out[i * m + j] = s;
    }
  return out;
}

/* ------------------------------------------------------------------ */
/* Colores en canvas                                                   */
/* ------------------------------------------------------------------ */

export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}

export const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Rampa continua por tramos a partir de una lista de colores (t en [0, 1]). */
export function ramp(stops: [number, number, number][], t: number): [number, number, number] {
  const u = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  return mix(stops[i], stops[i + 1], u - i);
}
