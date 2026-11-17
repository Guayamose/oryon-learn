/*
  Utilidades de m13-l18 (el régimen de kernel). Sin dependencias: los widgets pasan el generador `rng(seed)` del kit.

  1. NTK analítico H∞ de una red ReLU de dos capas (solo se entrena la primera capa, Arora et al. 2019):
     H∞(x, x') = u (π − arccos u) / (2π) con u = xᵀx' y ‖x‖ = ‖x'‖ = 1.
  2. Cota dependiente de los datos √(2 yᵀ(H∞)⁻¹y / n) sobre dos lunas embebidas en la esfera.
  3. Espectro de H∞ en n puntos equiespaciados de la circunferencia (matriz circulante: autovectores de Fourier).
  4. Curvas de aprendizaje espectrales (Canatar, Bordelon y Pehlevan 2021) para un kernel periódico de Laplace.
  5. Red de dos capas con escala de salida α (Chizat, Oyallon y Bach 2019) sobre un modelo de índice único.
*/

export type Rand = { uniform: () => number; normal: (mu?: number, sigma?: number) => number };

/* ------------------------------------------------------------------ */
/* Álgebra lineal densa                                                */
/* ------------------------------------------------------------------ */

/** Cholesky de una matriz simétrica definida positiva (fila mayor). Devuelve L triangular inferior. */
export function cholesky(A: Float64Array, n: number, jitter = 0): Float64Array {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j] + (i === j ? jitter : 0);
      const Li = i * n;
      const Lj = j * n;
      for (let k = 0; k < j; k++) s -= L[Li + k] * L[Lj + k];
      if (i === j) L[Li + i] = Math.sqrt(Math.max(s, 1e-300));
      else L[Li + j] = s / L[Lj + j];
    }
  }
  return L;
}

/** Resuelve L Lᵀ x = b. */
export function cholSolve(L: Float64Array, n: number, b: ArrayLike<number>): Float64Array {
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * z[k];
    z[i] = s / L[i * n + i];
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k];
    x[i] = s / L[i * n + i];
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* 1-2. NTK H∞ y la cota de Arora et al. sobre dos lunas                */
/* ------------------------------------------------------------------ */

/** H∞ como función del producto escalar u = xᵀx' de dos vectores unitarios. */
export function hInf(u: number): number {
  const c = Math.max(-1, Math.min(1, u));
  return (c * (Math.PI - Math.acos(c))) / (2 * Math.PI);
}

/** Embebe un punto del plano en la esfera unidad de R³: (z₁ − 0.5, z₂ − 0.25, 1) / norma. */
export function embed(z1: number, z2: number): [number, number, number] {
  const a = z1 - 0.5;
  const b = z2 - 0.25;
  const r = Math.sqrt(a * a + b * b + 1);
  return [a / r, b / r, 1 / r];
}

/** Dos lunas: la mitad de los puntos en cada clase, ángulo uniforme en [0, π] y ruido gaussiano. Etiquetas ±1. */
export function moons(n: number, noise: number, R: Rand) {
  const z = new Float64Array(2 * n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = Math.PI * R.uniform();
    const cls = i % 2;
    const x0 = cls === 0 ? Math.cos(t) : 1 - Math.cos(t);
    const x1 = cls === 0 ? Math.sin(t) : 0.5 - Math.sin(t);
    z[2 * i] = x0 + noise * R.normal();
    z[2 * i + 1] = x1 + noise * R.normal();
    y[i] = cls === 0 ? -1 : 1;
  }
  return { z, y };
}

export const MOON_NOISE = 0.1;
export const P_GRID = Array.from({ length: 21 }, (_, i) => i / 20);
export const LABEL_SEEDS = 4;
export const N_TEST_MOONS = 1000;

export interface AroraEngine {
  n: number;
  ztr: Float64Array;
  ytr: Float64Array;
  zte: Float64Array;
  yte: Float64Array;
  Xtr: Float64Array; // n × 3
  L: Float64Array; // Cholesky de H∞
  Kte: Float64Array; // N_TEST × n
  lamMin: number;
  /** variables comunes para aleatorizar etiquetas: u < p ⇒ etiqueta s (con s = ±1 uniforme) */
  uTr: Float64Array[];
  sTr: Float64Array[];
  uTe: Float64Array[];
  sTe: Float64Array[];
}

/** Menor autovalor de una matriz simétrica por iteración inversa con su Cholesky. */
function minEigFromChol(L: Float64Array, n: number): number {
  let v: Float64Array = new Float64Array(n).fill(1 / Math.sqrt(n));
  let mu = 0;
  for (let it = 0; it < 60; it++) {
    const w = cholSolve(L, n, v);
    let nr = 0;
    for (let i = 0; i < n; i++) nr += w[i] * w[i];
    nr = Math.sqrt(nr);
    mu = nr;
    v = w.map((x) => x / nr) as Float64Array;
  }
  return 1 / mu;
}

export function buildArora(n: number, seed: number, mk: (s: number) => Rand): AroraEngine {
  const R = mk(seed);
  const tr = moons(n, MOON_NOISE, R);
  const te = moons(N_TEST_MOONS, MOON_NOISE, R);
  const Xtr = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) Xtr.set(embed(tr.z[2 * i], tr.z[2 * i + 1]), 3 * i);
  const H = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      const u = Xtr[3 * i] * Xtr[3 * j] + Xtr[3 * i + 1] * Xtr[3 * j + 1] + Xtr[3 * i + 2] * Xtr[3 * j + 2];
      H[i * n + j] = H[j * n + i] = hInf(u);
    }
  const L = cholesky(H, n);
  const Kte = new Float64Array(N_TEST_MOONS * n);
  for (let t = 0; t < N_TEST_MOONS; t++) {
    const e = embed(te.z[2 * t], te.z[2 * t + 1]);
    for (let i = 0; i < n; i++) Kte[t * n + i] = hInf(e[0] * Xtr[3 * i] + e[1] * Xtr[3 * i + 1] + e[2] * Xtr[3 * i + 2]);
  }
  const uTr: Float64Array[] = [];
  const sTr: Float64Array[] = [];
  const uTe: Float64Array[] = [];
  const sTe: Float64Array[] = [];
  for (let s = 0; s < LABEL_SEEDS; s++) {
    const Q = mk(1000 + 17 * s + seed);
    const a = new Float64Array(n);
    const b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      a[i] = Q.uniform();
      b[i] = Q.uniform() < 0.5 ? -1 : 1;
    }
    const c = new Float64Array(N_TEST_MOONS);
    const d = new Float64Array(N_TEST_MOONS);
    for (let i = 0; i < N_TEST_MOONS; i++) {
      c[i] = Q.uniform();
      d[i] = Q.uniform() < 0.5 ? -1 : 1;
    }
    uTr.push(a);
    sTr.push(b);
    uTe.push(c);
    sTe.push(d);
  }
  return { n, ztr: tr.z, ytr: tr.y, zte: te.z, yte: te.y, Xtr, L, Kte, lamMin: minEigFromChol(L, n), uTr, sTr, uTe, sTe };
}

export function noisyLabels(y: Float64Array, u: Float64Array, s: Float64Array, p: number): Float64Array {
  const out = new Float64Array(y.length);
  for (let i = 0; i < y.length; i++) out[i] = u[i] < p ? s[i] : y[i];
  return out;
}

export interface AroraPoint {
  p: number;
  bound: number;
  quad: number; // yᵀH⁻¹y
  errNoisy: number; // error 0-1 en test con etiquetas de la misma distribución D_p
  errClean: number; // error 0-1 frente a las etiquetas limpias
  alpha: Float64Array; // coeficientes de la semilla 0
  yNoisy: Float64Array; // etiquetas de entrenamiento de la semilla 0
}

export function evalArora(E: AroraEngine, p: number, labelSeed = 0): AroraPoint {
  const { n } = E;
  let bound = 0;
  let quad = 0;
  let eN = 0;
  let eC = 0;
  let alpha0: Float64Array = new Float64Array(n);
  let y0: Float64Array = new Float64Array(n);
  for (let s = 0; s < LABEL_SEEDS; s++) {
    const ss = (s + labelSeed) % LABEL_SEEDS;
    const y = noisyLabels(E.ytr, E.uTr[ss], E.sTr[ss], p);
    const a = cholSolve(E.L, n, y);
    let q = 0;
    for (let i = 0; i < n; i++) q += y[i] * a[i];
    const yt = noisyLabels(E.yte, E.uTe[ss], E.sTe[ss], p);
    let wn = 0;
    let wc = 0;
    for (let t = 0; t < N_TEST_MOONS; t++) {
      let f = 0;
      for (let i = 0; i < n; i++) f += E.Kte[t * n + i] * a[i];
      const sg = f >= 0 ? 1 : -1;
      if (sg !== yt[t]) wn++;
      if (sg !== E.yte[t]) wc++;
    }
    quad += q / LABEL_SEEDS;
    bound += Math.sqrt((2 * q) / n) / LABEL_SEEDS;
    eN += wn / N_TEST_MOONS / LABEL_SEEDS;
    eC += wc / N_TEST_MOONS / LABEL_SEEDS;
    if (s === 0) {
      alpha0 = a;
      y0 = y;
    }
  }
  return { p, bound, quad, errNoisy: eN, errClean: eC, alpha: alpha0, yNoisy: y0 };
}

/** Predictor kernel f(z) = Σ αᵢ H∞(embed(z)ᵀxᵢ). */
export function aroraPredict(E: AroraEngine, alpha: Float64Array, z1: number, z2: number): number {
  const e = embed(z1, z2);
  let f = 0;
  for (let i = 0; i < E.n; i++) f += alpha[i] * hInf(e[0] * E.Xtr[3 * i] + e[1] * E.Xtr[3 * i + 1] + e[2] * E.Xtr[3 * i + 2]);
  return f;
}

/* ------------------------------------------------------------------ */
/* 3. Espectro de H∞ en la circunferencia                              */
/* ------------------------------------------------------------------ */

export const CIRC_N = 64;
export const CIRC_ETA = 0.1;

/** Kernel en la circunferencia con la entrada aumentada x = (cos φ, sen φ, 1)/√2: depende solo de Δ = φ − φ'. */
export const circKernel = (delta: number) => hInf((1 + Math.cos(delta)) / 2);

/** Autovalores de la matriz de Gram n × n (circulante) para cada frecuencia k = 0..n/2. */
export function circEigs(n = CIRC_N): Float64Array {
  const lam = new Float64Array(n / 2 + 1);
  for (let k = 0; k <= n / 2; k++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += circKernel((2 * Math.PI * j) / n) * Math.cos((2 * Math.PI * k * j) / n);
    lam[k] = s;
  }
  return lam;
}

/** Coeficientes reales de Fourier de muestras y_j (j = 0..n−1): y_j = a₀ + Σ_k (a_k cos kφ_j + b_k sen kφ_j). */
export function realDft(y: ArrayLike<number>) {
  const n = y.length;
  const K = n / 2;
  const a = new Float64Array(K + 1);
  const b = new Float64Array(K + 1);
  for (let k = 0; k <= K; k++) {
    let sc = 0;
    let ss = 0;
    for (let j = 0; j < n; j++) {
      const t = (2 * Math.PI * k * j) / n;
      sc += y[j] * Math.cos(t);
      ss += y[j] * Math.sin(t);
    }
    const w = k === 0 || k === K ? 1 / n : 2 / n;
    a[k] = sc * w;
    b[k] = ss * w;
  }
  return { a, b };
}

/* ------------------------------------------------------------------ */
/* 4. Curvas de aprendizaje espectrales (Canatar, Bordelon y Pehlevan)  */
/* ------------------------------------------------------------------ */

export const KM_THEORY = 1000;
export const KM_GAUSS = 300;
export const RIDGE = 1e-4;

/** Autovalores c_k del kernel periódico de Laplace normalizado, k(Δ) = cosh((π − |Δ|)/ℓ) / cosh(π/ℓ). */
export function laplaceSpec(ell: number, KM = KM_THEORY): Float64Array {
  const Z = (Math.PI / ell) / Math.tanh(Math.PI / ell);
  const c = new Float64Array(KM + 1);
  for (let k = 0; k <= KM; k++) c[k] = 1 / (1 + ell * ell * k * k) / Z;
  return c;
}

/** El mismo kernel evaluado de forma estable. */
export function laplaceKernel(delta: number, ell: number): number {
  let d = Math.abs(delta) % (2 * Math.PI);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return (Math.exp(-d / ell) * (1 + Math.exp(-2 * (Math.PI - d) / ell))) / (1 + Math.exp((-2 * Math.PI) / ell));
}

/** Autovalores con multiplicidad (k = 0 una vez, k ≥ 1 dos veces: coseno y seno) y energía del objetivo en cada modo. */
export function modes(c: Float64Array, rho: number, Khi: number) {
  const KM = c.length - 1;
  const eta = new Float64Array(2 * KM + 1);
  const v2 = new Float64Array(2 * KM + 1);
  eta[0] = c[0];
  for (let k = 1; k <= KM; k++) {
    eta[2 * k - 1] = c[k];
    eta[2 * k] = c[k];
  }
  v2[1] = 1 - rho; // √2 cos φ
  v2[2 * Khi - 1] += rho; // √2 cos Kφ
  return { eta, v2 };
}

/** Error de generalización predicho (ecuación 4 de Canatar et al.) con n ejemplos y ridge λ, sin ruido. */
export function canatarEg(n: number, eta: Float64Array, v2: Float64Array, lam = RIDGE): number {
  const F = (kap: number) => {
    let s = 0;
    for (let i = 0; i < eta.length; i++) s += eta[i] / (kap + n * eta[i]);
    return kap - lam - kap * s;
  };
  let lo = Math.log(1e-16);
  let hi = Math.log(1e3);
  for (let it = 0; it < 90; it++) {
    const m = 0.5 * (lo + hi);
    if (F(Math.exp(m)) > 0) hi = m;
    else lo = m;
  }
  const kap = Math.exp(0.5 * (lo + hi));
  let g = 0;
  let e = 0;
  for (let i = 0; i < eta.length; i++) {
    const den = kap + n * eta[i];
    g += (n * eta[i] * eta[i]) / (den * den);
    e += v2[i] * (kap / den) * (kap / den);
  }
  return e / (1 - g);
}

export const N_SIM = [2, 4, 8, 16, 32, 64, 128, 256];
const N_GRID_TEST = 256;

/** Simulación: regresión kernel ridge con n puntos uniformes en la circunferencia; error medio frente a f* en una malla. */
export function simCircle(n: number, ell: number, rho: number, Khi: number, seeds: number, R: Rand): number {
  const fs = (t: number) => Math.sqrt(2 * (1 - rho)) * Math.cos(t) + Math.sqrt(2 * rho) * Math.cos(Khi * t);
  let tot = 0;
  for (let s = 0; s < seeds; s++) {
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = 2 * Math.PI * R.uniform();
    const K = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) K[i * n + j] = K[j * n + i] = laplaceKernel(x[i] - x[j], ell);
    const L = cholesky(K, n, RIDGE);
    const a = cholSolve(L, n, Array.from(x, fs));
    let e = 0;
    for (let t = 0; t < N_GRID_TEST; t++) {
      const th = (2 * Math.PI * t) / N_GRID_TEST;
      let f = 0;
      for (let i = 0; i < n; i++) f += a[i] * laplaceKernel(th - x[i], ell);
      e += (f - fs(th)) ** 2;
    }
    tot += e / N_GRID_TEST;
  }
  return tot / seeds;
}

/** Simulación con rasgos gaussianos: φ_ρ(x) i.i.d. N(0, 1) con el mismo espectro (truncado en KM_GAUSS frecuencias). */
export function simGauss(n: number, ell: number, rho: number, Khi: number, seeds: number, R: Rand): number {
  const { eta, v2 } = modes(laplaceSpec(ell, KM_GAUSS), rho, Khi);
  const M = eta.length;
  const v = Array.from(v2, Math.sqrt);
  let tot = 0;
  for (let s = 0; s < seeds; s++) {
    const Z = new Float64Array(n * M);
    for (let i = 0; i < n * M; i++) Z[i] = R.normal();
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (let r = 0; r < M; r++) t += Z[i * M + r] * v[r];
      y[i] = t;
    }
    const K = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let t = 0;
        for (let r = 0; r < M; r++) t += Z[i * M + r] * eta[r] * Z[j * M + r];
        K[i * n + j] = K[j * n + i] = t;
      }
    const L = cholesky(K, n, RIDGE);
    const a = cholSolve(L, n, y);
    let e = 0;
    for (let r = 0; r < M; r++) {
      let w = 0;
      for (let i = 0; i < n; i++) w += Z[i * M + r] * a[i];
      e += (eta[r] * w - v[r]) ** 2;
    }
    tot += e;
  }
  return tot / seeds;
}

/* ------------------------------------------------------------------ */
/* 5. Perezoso frente a rico: escala de salida α                       */
/* ------------------------------------------------------------------ */

export const LR = { d: 20, n: 200, nt: 1000, m: 64, steps: 1500, every: 50 };
export const ALPHAS = [1, Math.sqrt(10), 10, 10 * Math.sqrt(10), 100, 1000];
const C0 = Math.sqrt(2 / Math.PI);
const S0 = Math.sqrt(1 - 2 / Math.PI);
/** Objetivo de índice único: g(z) = (|z| − √(2/π)) / √(1 − 2/π), con z = x₁ (media 0 y varianza 1 si z ~ N(0, 1)). */
export const target = (z: number) => (Math.abs(z) - C0) / S0;

export interface LRData {
  X: Float64Array; // n × d, en la esfera de radio √d
  y: Float64Array;
  Xt: Float64Array;
  yt: Float64Array;
  W0: Float64Array; // m × d
  a0: Float64Array;
  h0: Float64Array;
  h0t: Float64Array;
  K0: Float64Array;
  kernelTest: number; // error cuadrático medio de la regresión kernel (sin ridge) con el NTK inicial
}

function sphere(n: number, d: number, R: Rand): Float64Array {
  const X = new Float64Array(n * d);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < d; k++) {
      const v = R.normal();
      X[i * d + k] = v;
      s += v * v;
    }
    const f = Math.sqrt(d / s);
    for (let k = 0; k < d; k++) X[i * d + k] *= f;
  }
  return X;
}

/** h(x) = (1/m) Σ_j a_j relu(w_jᵀx) para todas las filas de X. Devuelve también U = X Wᵀ. */
function forward(X: Float64Array, nr: number, W: Float64Array, a: Float64Array, U?: Float64Array): Float64Array {
  const { d, m } = LR;
  const h = new Float64Array(nr);
  for (let i = 0; i < nr; i++) {
    let s = 0;
    for (let j = 0; j < m; j++) {
      let u = 0;
      for (let k = 0; k < d; k++) u += X[i * d + k] * W[j * d + k];
      if (U) U[i * m + j] = u;
      if (u > 0) s += a[j] * u;
    }
    h[i] = s / m;
  }
  return h;
}

/** NTK empírico de h: K(x, x') = (1/m²) Σ_j [relu(u_j)relu(u'_j) + a_j² 1{u_j > 0}1{u'_j > 0} xᵀx']. */
export function ntkGram(XA: Float64Array, na: number, XB: Float64Array, nb: number, W: Float64Array, a: Float64Array): Float64Array {
  const { d, m } = LR;
  const UA = new Float64Array(na * m);
  const UB = new Float64Array(nb * m);
  forward(XA, na, W, a, UA);
  forward(XB, nb, W, a, UB);
  const K = new Float64Array(na * nb);
  const a2 = a.map((v) => v * v);
  for (let i = 0; i < na; i++)
    for (let l = 0; l < nb; l++) {
      let s1 = 0;
      let s2 = 0;
      for (let j = 0; j < m; j++) {
        const u = UA[i * m + j];
        const v = UB[l * m + j];
        if (u > 0 && v > 0) {
          s1 += u * v;
          s2 += a2[j];
        }
      }
      let xx = 0;
      for (let k = 0; k < d; k++) xx += XA[i * d + k] * XB[l * d + k];
      K[i * nb + l] = (s1 + s2 * xx) / (m * m);
    }
  return K;
}

export function buildLR(seed: number, R: Rand): LRData {
  const { d, n, nt, m } = LR;
  const X = sphere(n, d, R);
  const Xt = sphere(nt, d, R);
  const y = new Float64Array(n);
  const yt = new Float64Array(nt);
  for (let i = 0; i < n; i++) y[i] = target(X[i * d]);
  for (let i = 0; i < nt; i++) yt[i] = target(Xt[i * d]);
  const W0 = new Float64Array(m * d);
  for (let i = 0; i < m * d; i++) W0[i] = R.normal() / Math.sqrt(d);
  const a0 = new Float64Array(m);
  for (let j = 0; j < m; j++) a0[j] = R.normal();
  const h0 = forward(X, n, W0, a0);
  const h0t = forward(Xt, nt, W0, a0);
  const K0 = ntkGram(X, n, X, n, W0, a0);
  let tr = 0;
  for (let i = 0; i < n; i++) tr += K0[i * n + i];
  const L = cholesky(K0, n, (1e-9 * tr) / n);
  const c = cholSolve(L, n, y);
  const Kt = ntkGram(Xt, nt, X, n, W0, a0);
  let e = 0;
  for (let t = 0; t < nt; t++) {
    let f = 0;
    for (let i = 0; i < n; i++) f += Kt[t * n + i] * c[i];
    e += (f - yt[t]) ** 2;
  }
  void seed;
  return { X, y, Xt, yt, W0, a0, h0, h0t, K0, kernelTest: e / nt };
}

export interface LRSnap {
  step: number;
  train: number;
  test: number;
  drift: number; // ‖K_t − K_0‖_F / ‖K_0‖_F
  energy: number; // ‖W e₁‖² / ‖W‖²_F
}

/** Entrenamiento por GD de f = α(h_θ − h_θ₀) con pérdida (1/(2nα²)) Σ (f − y)² y paso η = m. */
export class LRTrainer {
  D: LRData;
  alpha: number;
  W: Float64Array;
  a: Float64Array;
  step = 0;
  snaps: LRSnap[] = [];
  private U: Float64Array;
  private K0norm: number;
  constructor(D: LRData, alpha: number) {
    this.D = D;
    this.alpha = alpha;
    this.W = D.W0.slice();
    this.a = D.a0.slice();
    this.U = new Float64Array(LR.n * LR.m);
    let s = 0;
    for (const v of D.K0) s += v * v;
    this.K0norm = Math.sqrt(s);
    this.snap();
  }
  get done() {
    return this.step >= LR.steps;
  }
  /** Avanza k pasos de GD. */
  run(k: number) {
    const { d, n, m } = LR;
    const eta = m * 1.0;
    const { X, y, h0 } = this.D;
    const al = this.alpha;
    const res = new Float64Array(n);
    const ga = new Float64Array(m);
    const gW = new Float64Array(m * d);
    for (let it = 0; it < k && this.step < LR.steps; it++) {
      const h = forward(X, n, this.W, this.a, this.U);
      for (let i = 0; i < n; i++) res[i] = (al * (h[i] - h0[i]) - y[i]) / (n * al);
      ga.fill(0);
      gW.fill(0);
      for (let i = 0; i < n; i++) {
        const r = res[i];
        for (let j = 0; j < m; j++) {
          const u = this.U[i * m + j];
          if (u > 0) {
            ga[j] += u * r;
            const c = r * this.a[j];
            for (let q = 0; q < d; q++) gW[j * d + q] += c * X[i * d + q];
          }
        }
      }
      for (let j = 0; j < m; j++) this.a[j] -= (eta * ga[j]) / m;
      for (let q = 0; q < m * d; q++) this.W[q] -= (eta * gW[q]) / m;
      this.step++;
      if (this.step % LR.every === 0) this.snap();
    }
  }
  predictTest(): Float64Array {
    const h = forward(this.D.Xt, LR.nt, this.W, this.a);
    return h.map((v, i) => this.alpha * (v - this.D.h0t[i]));
  }
  private snap() {
    const { n, d, m } = LR;
    const { X, y, yt, K0 } = this.D;
    const h = forward(X, n, this.W, this.a);
    let tr = 0;
    for (let i = 0; i < n; i++) tr += (this.alpha * (h[i] - this.D.h0[i]) - y[i]) ** 2;
    const ft = this.predictTest();
    let te = 0;
    for (let i = 0; i < LR.nt; i++) te += (ft[i] - yt[i]) ** 2;
    let drift = 0;
    if (this.step > 0) {
      const K = ntkGram(X, n, X, n, this.W, this.a);
      let s = 0;
      for (let i = 0; i < K.length; i++) s += (K[i] - K0[i]) ** 2;
      drift = Math.sqrt(s) / this.K0norm;
    }
    let e1 = 0;
    let all = 0;
    for (let j = 0; j < m; j++)
      for (let q = 0; q < d; q++) {
        const w = this.W[j * d + q];
        all += w * w;
        if (q === 0) e1 += w * w;
      }
    this.snaps.push({ step: this.step, train: tr / n, test: te / LR.nt, drift, energy: e1 / all });
  }
}

/* ------------------------------------------------------------------ */
/* Color (para canvas: los tokens llegan resueltos de useThemeTokens)  */
/* ------------------------------------------------------------------ */

function hexToRgb(h: string): [number, number, number] {
  const s = h.trim();
  if (s.startsWith('rgb')) {
    const m = s.match(/[\d.]+/g) ?? ['0', '0', '0'];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  let x = s.replace('#', '');
  if (x.length === 3) x = x.split('').map((ch) => ch + ch).join('');
  const n = parseInt(x.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mezcla lineal de dos colores en t ∈ [0, 1]. */
export function mix(c1: string, c2: string, t: number): string {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  const u = Math.min(1, Math.max(0, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}
