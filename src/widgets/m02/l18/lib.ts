// Utilidades numéricas de los interactivos de m02-l18 (pseudoinversa, mínima norma y filtros espectrales).
// Todo es determinista: el ruido sale de rng(seed) del kit.

import { rng, type Vec3 } from '@/widgets/kit/math';

/* ------------------------------------------------------------------ */
/* Vectores en R³                                                      */
/* ------------------------------------------------------------------ */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export function normalize3(a: Vec3): Vec3 {
  const n = norm3(a);
  return n > 1e-12 ? scale3(a, 1 / n) : [0, 0, 0];
}

/* ------------------------------------------------------------------ */
/* Autovalores de matrices simétricas: Jacobi cíclico                  */
/* ------------------------------------------------------------------ */

/**
 * Autodescomposición de una matriz simétrica n×n (fila a fila en `S`) con el método de Jacobi cíclico.
 * Devuelve los autovalores `w` y los autovectores en las columnas de `V` (fila a fila), sin ordenar.
 * Con `V0` (ortogonal) arranca de `V0ᵀ S V0`: si V0 ya casi diagonaliza S, bastan dos o tres barridos.
 */
export function jacobiEig(S: Float64Array, n: number, V0?: Float64Array, maxSweeps = 30) {
  const a = new Float64Array(n * n);
  const V = new Float64Array(n * n);
  if (V0) {
    // a = V0ᵀ S V0
    const T = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const sik = S[i * n + k];
        if (sik === 0) continue;
        for (let j = 0; j < n; j++) T[i * n + j] += sik * V0[k * n + j];
      }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const vki = V0[k * n + i];
        if (vki === 0) continue;
        for (let j = 0; j < n; j++) a[i * n + j] += vki * T[k * n + j];
      }
    V.set(V0);
  } else {
    a.set(S);
    for (let i = 0; i < n; i++) V[i * n + i] = 1;
  }
  let total = 0;
  for (let i = 0; i < n * n; i++) total += a[i] * a[i];
  const tol = 1e-30 * total;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p * n + q] * a[p * n + q];
    if (off <= tol) break;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q];
        if (Math.abs(apq) < 1e-300) continue;
        const app = a[p * n + p];
        const aqq = a[q * n + q];
        const theta = (aqq - app) / (2 * apq);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k * n + p];
          const akq = a[k * n + q];
          a[k * n + p] = c * akp - s * akq;
          a[k * n + q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p * n + k];
          const aqk = a[q * n + k];
          a[p * n + k] = c * apk - s * aqk;
          a[q * n + k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k * n + p];
          const vkq = V[k * n + q];
          V[k * n + p] = c * vkp - s * vkq;
          V[k * n + q] = s * vkp + c * vkq;
        }
      }
  }
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = a[i * n + i];
  return { w, V };
}

/* ------------------------------------------------------------------ */
/* El problema de deconvolución 1D                                     */
/* ------------------------------------------------------------------ */

export const DECONV_N = 64;
export const BLUR_WIDTH = 0.04;

export interface Deconv {
  n: number;
  t: number[];
  /** Matriz de desenfoque gaussiano (simétrica definida positiva), fila a fila. */
  A: Float64Array;
  xTrue: number[];
  bExact: number[];
  /** Valores singulares en orden decreciente (aquí, los autovalores de A). */
  sigma: number[];
  /** Vectores singulares: columnas de U (= V porque A es simétrica definida positiva), fila a fila. */
  U: Float64Array;
  /** Coeficientes exactos uᵢᵀ b_exacto. */
  coefExact: number[];
  rmsB: number;
}

let deconvCache: Deconv | null = null;

/** Construye (una sola vez) el problema de desenfoque: señal con un pico suave y un pulso rectangular. */
export function getDeconv(): Deconv {
  if (deconvCache) return deconvCache;
  const n = DECONV_N;
  const h = 1 / n;
  const s = BLUR_WIDTH;
  const t = Array.from({ length: n }, (_, i) => (i + 0.5) * h);
  const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) A[i * n + j] = (h / (Math.sqrt(2 * Math.PI) * s)) * Math.exp(-((t[i] - t[j]) ** 2) / (2 * s * s));
  const xTrue = t.map((x) => Math.exp(-(((x - 0.28) / 0.07) ** 2)) + (x > 0.55 && x < 0.8 ? 0.7 : 0));
  const bExact = Array.from({ length: n }, (_, i) => {
    let acc = 0;
    for (let j = 0; j < n; j++) acc += A[i * n + j] * xTrue[j];
    return acc;
  });
  const { w, V } = jacobiEig(A, n);
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => Math.abs(w[j]) - Math.abs(w[i]));
  const U = new Float64Array(n * n);
  const sigma: number[] = [];
  order.forEach((src, dst) => {
    // A es definida positiva: σᵢ = |λᵢ|; si el redondeo diera un λ negativo, el signo pasa a uᵢ.
    const sg = w[src] < 0 ? -1 : 1;
    sigma.push(Math.abs(w[src]));
    // convenio de signo estable: la mayor componente de vᵢ positiva
    let big = 0;
    for (let k = 0; k < n; k++) if (Math.abs(V[k * n + src]) > Math.abs(big)) big = V[k * n + src];
    const fix = big < 0 ? -1 : 1;
    for (let k = 0; k < n; k++) U[k * n + dst] = V[k * n + src] * fix * sg;
  });
  const coefExact = utb(U, bExact, n);
  const rmsB = Math.sqrt(bExact.reduce((acc, v) => acc + v * v, 0) / n);
  deconvCache = { n, t, A, xTrue, bExact, sigma, U, coefExact, rmsB };
  return deconvCache;
}

/** Uᵀ b con U guardada fila a fila (columnas = vectores singulares). */
export function utb(U: Float64Array, b: number[], n: number): number[] {
  const c = new Array(n).fill(0);
  for (let k = 0; k < n; k++) {
    const bk = b[k];
    for (let i = 0; i < n; i++) c[i] += U[k * n + i] * bk;
  }
  return c;
}

/** Vector de ruido gaussiano estándar (determinista por semilla). */
export function noiseVector(seed: number, n: number): number[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => r.normal());
}

/** Datos con ruido relativo `level`: desviación típica del ruido = level · rms(b_exacto). */
export function noisyData(D: Deconv, e: number[], level: number) {
  const sd = level * D.rmsB;
  const b = D.bExact.map((v, i) => v + sd * e[i]);
  const eNorm = sd * Math.sqrt(e.reduce((acc, v) => acc + v * v, 0));
  return { b, sd, eNorm, coef: utb(D.U, b, D.n) };
}

export type FilterKind = 'tsvd' | 'tikhonov' | 'gd';

/**
 * Factor de filtro φ(σ). `param`: k (número de componentes) para la SVD truncada, λ para Tikhonov
 * y número de iteraciones para descenso por gradiente con paso η = 1/σ₁² desde cero.
 */
export function filterFactor(kind: FilterKind, sigma: number, param: number, sigmaK = 0, sigma1 = 1): number {
  if (kind === 'tsvd') return sigma >= sigmaK ? 1 : 0;
  if (kind === 'tikhonov') return (sigma * sigma) / (sigma * sigma + param);
  // 1 − (1 − σ²/σ₁²)^m, estable para σ diminuto: −expm1(m · log1p(−σ²/σ₁²))
  const q = Math.min(1, (sigma * sigma) / (sigma1 * sigma1));
  if (q >= 1) return 1;
  return -Math.expm1(param * Math.log1p(-q));
}

/** Reconstrucción filtrada x = Σ φᵢ (uᵢᵀb / σᵢ) vᵢ (con V = U). */
export function reconstruct(D: Deconv, phi: number[], coef: number[]): number[] {
  const n = D.n;
  const x = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const w = (phi[i] * coef[i]) / D.sigma[i];
    if (w === 0) continue;
    for (let k = 0; k < n; k++) x[k] += w * D.U[k * n + i];
  }
  return x;
}

export const norm = (v: number[]) => Math.sqrt(v.reduce((acc, x) => acc + x * x, 0));
export const relErr = (x: number[], ref: number[]) => norm(x.map((v, i) => v - ref[i])) / norm(ref);

/** Norma del residuo ‖A x − b‖ en coordenadas espectrales: Σ ((1 − φᵢ) uᵢᵀb)². */
export function residualNorm(phi: number[], coef: number[]) {
  return Math.sqrt(coef.reduce((acc, c, i) => acc + ((1 - phi[i]) * c) ** 2, 0));
}

/** Norma de la solución filtrada: Σ (φᵢ uᵢᵀb / σᵢ)². */
export function solutionNorm(phi: number[], coef: number[], sigma: number[]) {
  return Math.sqrt(coef.reduce((acc, c, i) => acc + ((phi[i] * c) / sigma[i]) ** 2, 0));
}

/** Error de la reconstrucción en coordenadas espectrales (V ortogonal): ‖x − x_true‖ / ‖x_true‖. */
export function spectralRelErr(D: Deconv, phi: number[], coef: number[], xTrueCoef: number[]) {
  let acc = 0;
  let ref = 0;
  for (let i = 0; i < D.n; i++) {
    const xi = (phi[i] * coef[i]) / D.sigma[i];
    acc += (xi - xTrueCoef[i]) ** 2;
    ref += xTrueCoef[i] ** 2;
  }
  return Math.sqrt(acc / ref);
}

/**
 * Corte que sugiere el gráfico de Picard: último índice en que los coeficientes |uᵢᵀb| (mediana móvil de 5)
 * siguen claramente por encima del suelo de ruido (2.5 veces su desviación típica).
 */
export function picardCut(coef: number[], sd: number) {
  const n = coef.length;
  const abs = coef.map(Math.abs);
  let last = 1;
  for (let i = 0; i < n; i++) {
    const win = abs.slice(Math.max(0, i - 2), Math.min(n, i + 3)).sort((a, b) => a - b);
    const med = win[Math.floor(win.length / 2)];
    if (med > 2.5 * sd) last = i + 1;
  }
  return last;
}

/* ------------------------------------------------------------------ */
/* El pico de interpolación: regresión lineal con p de D características */
/* ------------------------------------------------------------------ */

export const DD_N = 30;
export const DD_D = 120;
export const DD_SEEDS = 5;

export type DDScenario = 'repartida' | 'concentrada';
export const DD_SCEN: Record<DDScenario, { decay: number; noise: number }> = {
  repartida: { decay: 0, noise: 0.25 },
  concentrada: { decay: 0.6, noise: 0.2 },
};

/** Valores de p en los que se evalúa la curva (densos cerca de p = n). */
export const DD_GRID: number[] = (() => {
  const g: number[] = [];
  for (let p = 1; p <= DD_D; p++) if (p <= 6 || (p >= 18 && p <= 44) || p % 3 === 0) g.push(p);
  return g;
})();

interface DDFit {
  p: number;
  ev: Float64Array;
  U: Float64Array;
}
export interface DDSeed {
  X: Float64Array; // n×D, fila a fila
  y: Float64Array;
  fits: DDFit[];
}
export interface DDPre {
  scenario: DDScenario;
  beta: Float64Array;
  noise: number;
  seeds: DDSeed[];
}

/** Precalcula, para cada semilla y cada p de la rejilla, la autodescomposición de G = X_p X_pᵀ (n×n). */
export function precomputeDD(scenario: DDScenario): DDPre {
  const { decay, noise } = DD_SCEN[scenario];
  const n = DD_N;
  const D = DD_D;
  const beta = new Float64Array(D);
  for (let j = 0; j < D; j++) beta[j] = Math.pow(j + 1, -decay);
  const bn = Math.sqrt(beta.reduce((acc, v) => acc + v * v, 0));
  for (let j = 0; j < D; j++) beta[j] /= bn;
  const seeds: DDSeed[] = [];
  for (let s = 0; s < DD_SEEDS; s++) {
    const r = rng(1000 + 17 * s);
    const X = new Float64Array(n * D);
    for (let i = 0; i < n * D; i++) X[i] = r.normal();
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let j = 0; j < D; j++) acc += X[i * D + j] * beta[j];
      y[i] = acc + noise * r.normal();
    }
    const G = new Float64Array(n * n);
    const fits: DDFit[] = [];
    let Vprev: Float64Array | undefined;
    let gi = 0;
    for (let p = 1; p <= D && gi < DD_GRID.length; p++) {
      const j = p - 1;
      for (let a = 0; a < n; a++) {
        const xa = X[a * D + j];
        for (let b = 0; b < n; b++) G[a * n + b] += xa * X[b * D + j];
      }
      if (p === DD_GRID[gi]) {
        const { w, V } = jacobiEig(G, n, Vprev, 40);
        fits.push({ p, ev: w, U: V });
        Vprev = V;
        gi++;
      }
    }
    seeds.push({ X, y, fits });
  }
  return { scenario, beta, noise, seeds };
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
};

export interface DDCurve {
  p: number[];
  err: number[];
  wnorm: number[];
  invSmin: number[];
}

/**
 * Error de test exacto E(y − xᵀŵ)² = δ² + ‖ŵ − β‖² (δ: desviación típica del ruido) (características gaussianas isótropas), norma de ŵ y 1/σ_min(X_p),
 * en mediana sobre las semillas. λ = 0 es la solución de mínima norma ŵ = X_p⁺ y.
 */
export function evalDD(pre: DDPre, lambda: number): DDCurve {
  const n = DD_N;
  const D = DD_D;
  const out: DDCurve = { p: [], err: [], wnorm: [], invSmin: [] };
  const nG = DD_GRID.length;
  const errs: number[][] = Array.from({ length: nG }, () => []);
  const norms: number[][] = Array.from({ length: nG }, () => []);
  const invs: number[][] = Array.from({ length: nG }, () => []);
  const c = new Float64Array(n);
  const alpha = new Float64Array(n);
  for (const sd of pre.seeds) {
    sd.fits.forEach((f, gi) => {
      const { p, ev, U } = f;
      let evMax = 0;
      for (let i = 0; i < n; i++) evMax = Math.max(evMax, ev[i]);
      const tol = 1e-10 * evMax;
      // σ_min de X_p: el menor de los min(n, p) autovalores no nulos de G
      const sorted = Array.from(ev).sort((a, b) => a - b);
      const smin2 = Math.max(sorted[n - Math.min(n, p)], 0);
      invs[gi].push(1 / Math.sqrt(Math.max(smin2, 1e-300)));
      c.fill(0);
      for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) c[i] += U[k * n + i] * sd.y[k];
      for (let i = 0; i < n; i++) c[i] *= lambda > 0 ? 1 / (ev[i] + lambda) : ev[i] > tol ? 1 / ev[i] : 0;
      alpha.fill(0);
      for (let k = 0; k < n; k++) {
        let acc = 0;
        for (let i = 0; i < n; i++) acc += U[k * n + i] * c[i];
        alpha[k] = acc;
      }
      let e2 = pre.noise * pre.noise;
      let w2 = 0;
      for (let j = 0; j < p; j++) {
        let wj = 0;
        for (let k = 0; k < n; k++) wj += sd.X[k * D + j] * alpha[k];
        w2 += wj * wj;
        e2 += (wj - pre.beta[j]) ** 2;
      }
      for (let j = p; j < D; j++) e2 += pre.beta[j] ** 2;
      errs[gi].push(e2);
      norms[gi].push(Math.sqrt(w2));
    });
  }
  DD_GRID.forEach((p, gi) => {
    out.p.push(p);
    out.err.push(median(errs[gi]));
    out.wnorm.push(median(norms[gi]));
    out.invSmin.push(median(invs[gi]));
  });
  return out;
}

/** Valores singulares de X_p (de la repetición `seed`) para dibujar el espectro. */
export function ddSingularValues(pre: DDPre, p: number, seed = 0): number[] {
  const fits = pre.seeds[seed].fits;
  let best = fits[0];
  for (const f of fits) if (Math.abs(f.p - p) < Math.abs(best.p - p)) best = f;
  const ev = Array.from(best.ev).sort((a, b) => b - a);
  return ev.slice(0, Math.min(DD_N, best.p)).map((v) => Math.sqrt(Math.max(v, 0)));
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** 10^k con superíndices Unicode (para marcas de ejes en SVG). */
export const pow10Label = (k: number) => (k === 0 ? '1' : k === 1 ? '10' : `10${String(k).split('').map((ch) => SUP[ch]).join('')}`);

/** Número en notación científica legible: 3.2·10⁻⁵, con signo menos tipográfico. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 0.01 && a < 1e4) {
    const s = a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(digits);
    return (x < 0 ? '−' : '') + s;
  }
  const k = Math.floor(Math.log10(a));
  const m = a / 10 ** k;
  const ms = m.toFixed(1);
  return `${x < 0 ? '−' : ''}${ms}·${pow10Label(k)}`;
}

/** Igual que sci pero con exponente «e» (para textos en fuente monoespaciada, que no tiene todos los superíndices). */
export function sciE(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 0.01 && a < 1e4) return sci(x, digits);
  const k = Math.floor(Math.log10(a));
  return `${x < 0 ? '−' : ''}${(a / 10 ** k).toFixed(1)}e${k < 0 ? '−' : ''}${Math.abs(k)}`;
}

/** Igual que sci, en LaTeX. */
export function sciTex(x: number): string {
  if (!Number.isFinite(x)) return '\\infty';
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a >= 0.01 && a < 1e4) return (x < 0 ? '-' : '') + (a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2));
  const k = Math.floor(Math.log10(a));
  return `${x < 0 ? '-' : ''}${(a / 10 ** k).toFixed(1)}\\cdot 10^{${k}}`;
}

export const r2 = (x: number) => Math.round(x * 100) / 100;
