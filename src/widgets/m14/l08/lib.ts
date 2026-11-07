/*
  Utilidades de los interactivos de m14-l08 (comparación bayesiana de modelos y aprendizaje de estructura).
  Todo es numérico ligero en JS y reproduce lo que calculan las celdas de la lección:
  - evidencias gaussianas exactas (la figura de MacKay), evidencia Beta-binomial exacta y BIC;
  - regresión polinómica bayesiana con evidencia en forma cerrada, promediado de modelos y stacking (LOO);
  - redes discretas: muestreo ancestral (Asia y un árbol de 10 variables), puntuaciones BIC y BDeu por familia,
    búsqueda local con trazas y desempates, CPDAG (clase de equivalencia de Markov) y SHD;
  - información mutua empírica y exacta y el algoritmo de Kruskal con traza (Chow-Liu).
*/
import { rng } from '@/widgets/kit/math';

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

const LG = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** log Γ(x) (Lanczos, error relativo ~1e-15). */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const z = x - 1;
  let a = LG[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += LG[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

export const lbeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b);

export function logSumExp(a: number[]): number {
  const m = Math.max(...a);
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (const v of a) s += Math.exp(v - m);
  return m + Math.log(s);
}

const LOG2PI = Math.log(2 * Math.PI);
export const logNormal = (y: number, mu: number, v: number) => -0.5 * (LOG2PI + Math.log(v) + ((y - mu) * (y - mu)) / v);

/* ------------------------------------------------------------------ */
/* Evidencia gaussiana exacta (interactivo 1)                          */
/* ------------------------------------------------------------------ */

export interface GaussEvidence {
  /** log p(ȳ | M) */
  logEv: number;
  /** log del máximo de la verosimilitud posible, log N(ȳ | ȳ, s²) */
  ceiling: number;
  /** coste de ajuste: (ȳ − m)² / 2s², con m la moda posterior */
  fitCost: number;
  /** coste Occam: −ln(σ_post/τ) + m²/2τ² (0 si el modelo no tiene parámetros) */
  occamCost: number;
  /** desviación posterior y moda posterior */
  sdPost: number;
  mode: number;
}

/**
 * Datos: la media muestral ȳ de n observaciones, con ruido s = σ/√n. Modelo M_τ: μ ~ N(0, τ²) (τ = 0 es el modelo sin parámetros μ = 0).
 * La evidencia es exacta: ȳ | M_τ ~ N(0, s² + τ²). Su descomposición: log ev = ceiling − fitCost − occamCost.
 */
export function gaussEvidence(ybar: number, s: number, tau: number): GaussEvidence {
  const ceiling = -Math.log(s) - 0.5 * LOG2PI;
  if (tau <= 0) {
    return { logEv: logNormal(ybar, 0, s * s), ceiling, fitCost: (ybar * ybar) / (2 * s * s), occamCost: 0, sdPost: 0, mode: 0 };
  }
  const v = 1 / (1 / (s * s) + 1 / (tau * tau));
  const m = (v * ybar) / (s * s);
  return {
    logEv: logNormal(ybar, 0, s * s + tau * tau),
    ceiling,
    fitCost: ((ybar - m) * (ybar - m)) / (2 * s * s),
    occamCost: -Math.log(Math.sqrt(v) / tau) + (m * m) / (2 * tau * tau),
    sdPost: Math.sqrt(v),
    mode: m,
  };
}

/* ------------------------------------------------------------------ */
/* Beta-binomial y BIC (interactivo 2)                                 */
/* ------------------------------------------------------------------ */

/** ln BF₁₀ exacto: M1 (θ ~ Beta(a, a)) frente a M0 (θ = 1/2), con s caras en n lanzamientos. */
export function lnBFExact(s: number, n: number, a: number): number {
  return lbeta(s + a, n - s + a) - lbeta(a, a) + n * Math.LN2;
}

const xlogx = (x: number) => (x > 0 ? x * Math.log(x) : 0);

/** ln BF₁₀ según BIC: log-verosimilitud maximizada de M1 menos la de M0, menos ½ ln n (M1 tiene un parámetro más). */
export function lnBFBic(s: number, n: number): number {
  const ph = s / n;
  const ll1 = s * (ph > 0 ? Math.log(ph) : 0) + (n - s) * (ph < 1 ? Math.log(1 - ph) : 0);
  return ll1 + n * Math.LN2 - 0.5 * Math.log(n);
}

export const betaPdf = (x: number, a: number) => Math.exp((a - 1) * (Math.log(x) + Math.log(1 - x)) - lbeta(a, a));

/** Límite de (exacto − BIC) cuando n → ∞ con la proporción p̂ fija: ln π(p̂) + ½ ln 2π + ½ ln(p̂(1 − p̂)). */
export const bicGapLimit = (ph: number, a: number) => Math.log(betaPdf(ph, a)) + 0.5 * LOG2PI + 0.5 * Math.log(ph * (1 - ph));

/* ------------------------------------------------------------------ */
/* Regresión polinómica bayesiana, BMA y stacking (interactivo 3)       */
/* ------------------------------------------------------------------ */

export type Truth = 'quad' | 'quart' | 'tanh' | 'sin';
export const TRUTHS: Record<Truth, { label: string; f: (x: number) => number; inside: boolean }> = {
  quad: { label: 'Cuadrática, grado 2: 0.2 + 0.9x − 1.8x²', f: (x) => 0.2 + 0.9 * x - 1.8 * x * x, inside: true },
  quart: { label: 'Cuártica, grado 4: 1.5x⁴ − 1.6x² + 0.3x', f: (x) => 1.5 * x ** 4 - 1.6 * x * x + 0.3 * x, inside: true },
  tanh: { label: 'Escalón suave tanh(6x): ningún grado', f: (x) => Math.tanh(6 * x), inside: false },
  sin: { label: 'Onda sen(5x): ningún grado', f: (x) => Math.sin(5 * x), inside: false },
};

export const DEGREES = [1, 2, 3, 4, 5, 6];
/** desviación típica del prior de los pesos del polinomio (monomios en [−1, 1]) */
export const PRIOR_SD = 3;

type Mat = number[][];

function cholesky(A: Mat): Mat {
  const n = A.length;
  const L: Mat = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j][j];
    }
  }
  return L;
}

function cholSolve(L: Mat, b: number[]): number[] {
  const n = L.length;
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

const logDetChol = (L: Mat) => 2 * L.reduce((s, r, i) => s + Math.log(r[i]), 0);

function cholInverse(L: Mat): Mat {
  const n = L.length;
  const cols = Array.from({ length: n }, (_, j) => cholSolve(L, Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))));
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => cols[j][i]));
}

const phi = (x: number, d: number) => {
  const p = new Array(d + 1);
  let v = 1;
  for (let j = 0; j <= d; j++) {
    p[j] = v;
    v *= x;
  }
  return p as number[];
};

export interface PolyFit {
  d: number;
  m: number[];
  S: Mat;
  logEv: number;
}

/** Posterior de pesos y evidencia log p(y | M_d) con prior N(0, τ²I) y ruido σ conocido (fórmula de Bishop 3.86). */
export function fitPoly(x: number[], y: number[], d: number, sigma: number, tau = PRIOR_SD): PolyFit {
  const k = d + 1;
  const n = x.length;
  const A: Mat = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 / (tau * tau) : 0)));
  const b = new Array(k).fill(0);
  const s2 = sigma * sigma;
  for (let t = 0; t < n; t++) {
    const p = phi(x[t], d);
    for (let i = 0; i < k; i++) {
      b[i] += (p[i] * y[t]) / s2;
      for (let j = 0; j < k; j++) A[i][j] += (p[i] * p[j]) / s2;
    }
  }
  const L = cholesky(A);
  const m = cholSolve(L, b);
  let rss = 0;
  for (let t = 0; t < n; t++) {
    const p = phi(x[t], d);
    const r = y[t] - p.reduce((s, v, i) => s + v * m[i], 0);
    rss += r * r;
  }
  const mm = m.reduce((s, v) => s + v * v, 0);
  const E = rss / (2 * s2) + mm / (2 * tau * tau);
  const logEv = -k * Math.log(tau) - n * Math.log(sigma) - 0.5 * n * LOG2PI - E - 0.5 * logDetChol(L);
  return { d, m, S: cholInverse(L), logEv };
}

/** Predictiva gaussiana de un dato nuevo en x: media y varianza. */
export function predPoly(f: PolyFit, x: number, sigma: number): [number, number] {
  const p = phi(x, f.d);
  let mu = 0;
  let q = 0;
  for (let i = 0; i < p.length; i++) {
    mu += p[i] * f.m[i];
    for (let j = 0; j < p.length; j++) q += p[i] * f.S[i][j] * p[j];
  }
  return [mu, sigma * sigma + q];
}

/** log p(y_i | y_{-i}, M_d) para todos los i, con actualizaciones de rango uno de la precisión. */
export function loo(x: number[], y: number[], d: number, sigma: number, tau = PRIOR_SD): number[] {
  const k = d + 1;
  const n = x.length;
  const s2 = sigma * sigma;
  const A: Mat = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 / (tau * tau) : 0)));
  const b = new Array(k).fill(0);
  const P = x.map((v) => phi(v, d));
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < k; i++) {
      b[i] += (P[t][i] * y[t]) / s2;
      for (let j = 0; j < k; j++) A[i][j] += (P[t][i] * P[t][j]) / s2;
    }
  }
  return x.map((_, t) => {
    const Ai: Mat = A.map((r, i) => r.map((v, j) => v - (P[t][i] * P[t][j]) / s2));
    const bi = b.map((v, i) => v - (P[t][i] * y[t]) / s2);
    const L = cholesky(Ai);
    const m = cholSolve(L, bi);
    const S = cholInverse(L);
    let mu = 0;
    let q = 0;
    for (let i = 0; i < k; i++) {
      mu += P[t][i] * m[i];
      for (let j = 0; j < k; j++) q += P[t][i] * S[i][j] * P[t][j];
    }
    return logNormal(y[t], mu, s2 + q);
  });
}

/** Pesos de stacking: maximizan Σ_i log Σ_k w_k p_ik con p_ik la predictiva LOO (punto fijo de EM para pesos de mezcla). */
export function stackingWeights(logLoo: number[][]): number[] {
  const K = logLoo.length;
  const n = logLoo[0].length;
  let w = new Array(K).fill(1 / K);
  const P = logLoo.map((r) => r.map(Math.exp));
  for (let it = 0; it < 400; it++) {
    const nw = new Array(K).fill(0);
    for (let i = 0; i < n; i++) {
      let mix = 0;
      for (let k = 0; k < K; k++) mix += w[k] * P[k][i];
      for (let k = 0; k < K; k++) nw[k] += (w[k] * P[k][i]) / mix / n;
    }
    w = nw;
  }
  return w;
}

export interface PolyDataset {
  x: number[];
  y: number[];
  xt: number[];
  yt: number[];
}

export function makePolyData(truth: Truth, n: number, sigma: number, seed: number, ntest = 300): PolyDataset {
  const r = rng(seed);
  const f = TRUTHS[truth].f;
  const x = Array.from({ length: n }, () => -1 + 2 * r.uniform());
  const y = x.map((v) => f(v) + sigma * r.normal());
  const rt = rng(seed + 7919);
  const xt = Array.from({ length: ntest }, () => -1 + 2 * rt.uniform());
  const yt = xt.map((v) => f(v) + sigma * rt.normal());
  return { x, y, xt, yt };
}

export interface BmaAnalysis {
  fits: PolyFit[];
  /** probabilidades posteriores de modelo (prior uniforme) */
  w: number[];
  /** pesos de stacking */
  ws: number[];
  best: number;
  /** log densidad predictiva media en los datos de prueba */
  lpd: { best: number; bma: number; stack: number };
  /** fracción de datos de prueba dentro de la media ± 1.96 desviaciones de cada predictiva */
  cover: { best: number; bma: number; stack: number };
}

export interface Mixture {
  mean: number;
  sd: number;
  /** log densidad en y */
  logp: (y: number) => number;
}

export function mixtureAt(fits: PolyFit[], weights: number[], x: number, sigma: number): Mixture {
  const comps = fits.map((f) => predPoly(f, x, sigma));
  let mean = 0;
  let second = 0;
  comps.forEach(([m, v], k) => {
    mean += weights[k] * m;
    second += weights[k] * (v + m * m);
  });
  const sd = Math.sqrt(Math.max(second - mean * mean, 1e-12));
  return {
    mean,
    sd,
    logp: (y) => logSumExp(comps.map(([m, v], k) => (weights[k] > 1e-300 ? Math.log(weights[k]) + logNormal(y, m, v) : -Infinity))),
  };
}

export function analyzePoly(data: PolyDataset, sigma: number, withStacking = true): BmaAnalysis {
  const { x, y, xt, yt } = data;
  const fits = DEGREES.map((d) => fitPoly(x, y, d, sigma));
  const lz = logSumExp(fits.map((f) => f.logEv));
  const w = fits.map((f) => Math.exp(f.logEv - lz));
  const best = w.indexOf(Math.max(...w));
  const ws = withStacking ? stackingWeights(DEGREES.map((d) => loo(x, y, d, sigma))) : w;
  const onehot = w.map((_, k) => (k === best ? 1 : 0));
  const sets = { best: onehot, bma: w, stack: ws };
  const lpd = { best: 0, bma: 0, stack: 0 };
  const cover = { best: 0, bma: 0, stack: 0 };
  (Object.keys(sets) as (keyof typeof sets)[]).forEach((key) => {
    let s = 0;
    let c = 0;
    xt.forEach((xv, i) => {
      const mx = mixtureAt(fits, sets[key], xv, sigma);
      s += mx.logp(yt[i]);
      if (Math.abs(yt[i] - mx.mean) < 1.96 * mx.sd) c++;
    });
    lpd[key] = s / xt.length;
    cover[key] = c / xt.length;
  });
  return { fits, w, ws, best, lpd, cover };
}

/* ------------------------------------------------------------------ */
/* Redes discretas: Asia y árbol de 10 variables                        */
/* ------------------------------------------------------------------ */

export interface BNSpec {
  names: string[];
  labels: string[];
  /** padres de cada nodo; los índices crecen en orden topológico */
  parents: number[][];
  /** P(X_i = 1 | configuración de los padres), el primer padre es el bit más significativo */
  cpt: number[][];
  /** posiciones normalizadas en [0, 1]² */
  pos: [number, number][];
}

export const ASIA: BNSpec = {
  names: ['asia', 'smoke', 'tub', 'lung', 'bronc', 'either', 'xray', 'dysp'],
  labels: ['Viaje', 'Fumar', 'TB', 'Cáncer', 'Bronq.', 'TB o C', 'Rayos X', 'Disnea'],
  parents: [[], [], [0], [1], [1], [2, 3], [5], [4, 5]],
  cpt: [[0.01], [0.5], [0.01, 0.05], [0.01, 0.1], [0.3, 0.6], [0, 1, 1, 1], [0.05, 0.98], [0.1, 0.7, 0.8, 0.9]],
  pos: [
    [0.1, 0.08],
    [0.76, 0.08],
    [0.1, 0.4],
    [0.5, 0.4],
    [0.94, 0.4],
    [0.3, 0.68],
    [0.12, 0.94],
    [0.7, 0.94],
  ],
};

/** Árbol verdadero de 10 variables binarias: nodo 0 raíz; cpt[i] = [P(X_i=1 | pa=0), P(X_i=1 | pa=1)]. */
export const TREE10: BNSpec = {
  names: ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9', 'X10'],
  labels: ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9', 'X10'],
  parents: [[], [0], [0], [1], [1], [2], [2], [4], [5], [5]],
  cpt: [[0.5], [0.1, 0.9], [0.2, 0.8], [0.15, 0.75], [0.3, 0.65], [0.1, 0.85], [0.4, 0.65], [0.2, 0.8], [0.35, 0.6], [0.25, 0.75]],
  pos: [
    [0.5, 0.06],
    [0.28, 0.3],
    [0.72, 0.3],
    [0.12, 0.56],
    [0.4, 0.56],
    [0.62, 0.56],
    [0.88, 0.56],
    [0.4, 0.88],
    [0.5, 0.88],
    [0.74, 0.88],
  ],
};

export const cfgIndex = (cols: Uint8Array[], parents: number[], t: number) => {
  let idx = 0;
  for (const p of parents) idx = idx * 2 + cols[p][t];
  return idx;
};

/** Muestreo ancestral: n filas, devuelve una columna Uint8Array por variable. */
export function sampleBN(spec: BNSpec, n: number, seed: number): Uint8Array[] {
  const d = spec.names.length;
  const r = rng(seed);
  const cols = Array.from({ length: d }, () => new Uint8Array(n));
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < d; i++) {
      const p1 = spec.cpt[i][cfgIndex(cols, spec.parents[i], t)];
      cols[i][t] = r.uniform() < p1 ? 1 : 0;
    }
  }
  return cols;
}

/** Conjunta exacta como vector de 2^d probabilidades (bit i = variable i). */
export function exactJoint(spec: BNSpec): Float64Array {
  const d = spec.names.length;
  const J = new Float64Array(1 << d);
  for (let s = 0; s < 1 << d; s++) {
    let p = 1;
    for (let i = 0; i < d; i++) {
      let idx = 0;
      for (const q of spec.parents[i]) idx = idx * 2 + ((s >> q) & 1);
      const p1 = spec.cpt[i][idx];
      p *= (s >> i) & 1 ? p1 : 1 - p1;
    }
    J[s] = p;
  }
  return J;
}

/* ------------------------------------------------------------------ */
/* Puntuaciones por familia                                            */
/* ------------------------------------------------------------------ */

export type ScoreKind = 'bic' | 'bdeu';

export function familyCounts(cols: Uint8Array[], n: number, child: number, parents: number[]): Float64Array {
  const q = 1 << parents.length;
  const N = new Float64Array(q * 2);
  for (let t = 0; t < n; t++) N[cfgIndex(cols, parents, t) * 2 + cols[child][t]]++;
  return N;
}

export function bicFamily(N: Float64Array, n: number): number {
  const q = N.length / 2;
  let ll = 0;
  for (let j = 0; j < q; j++) {
    const nj = N[2 * j] + N[2 * j + 1];
    for (let k = 0; k < 2; k++) if (N[2 * j + k] > 0) ll += N[2 * j + k] * Math.log(N[2 * j + k] / nj);
  }
  return ll - 0.5 * Math.log(n) * q;
}

/** Puntuación BDeu de una familia con r = 2 estados y tamaño muestral equivalente alpha: log de la evidencia Dirichlet-multinomial. */
export function bdeuFamily(N: Float64Array, alpha: number): number {
  const q = N.length / 2;
  const ajk = alpha / (2 * q);
  const aj = alpha / q;
  let s = 0;
  for (let j = 0; j < q; j++) {
    const nj = N[2 * j] + N[2 * j + 1];
    s += lgamma(aj) - lgamma(aj + nj);
    for (let k = 0; k < 2; k++) s += lgamma(ajk + N[2 * j + k]) - lgamma(ajk);
  }
  return s;
}

export function makeScorer(cols: Uint8Array[], n: number, kind: ScoreKind, alpha = 1) {
  const cache = new Map<string, number>();
  return (child: number, parents: number[]): number => {
    const ps = [...parents].sort((a, b) => a - b);
    const key = `${child}|${ps.join(',')}`;
    let v = cache.get(key);
    if (v === undefined) {
      const N = familyCounts(cols, n, child, ps);
      v = kind === 'bic' ? bicFamily(N, n) : bdeuFamily(N, alpha);
      cache.set(key, v);
    }
    return v;
  };
}

/* ------------------------------------------------------------------ */
/* Grafos: ciclos, CPDAG y SHD                                         */
/* ------------------------------------------------------------------ */

/** ¿Añadir a → b crea un ciclo? Sí si b es ancestro de a. */
export function createsCycle(parents: number[][], a: number, b: number): boolean {
  const stack = [a];
  const seen = new Set<number>();
  while (stack.length) {
    const v = stack.pop()!;
    if (v === b) return true;
    if (seen.has(v)) continue;
    seen.add(v);
    stack.push(...parents[v]);
  }
  return false;
}

/** Estado de cada par de una clase de equivalencia: 0 sin arista, 1 a → b, 2 b → a, 3 a – b (matriz [a][b] con a < b). */
export function cpdag(parents: number[][]): number[][] {
  const d = parents.length;
  const adjM = Array.from({ length: d }, () => new Array(d).fill(false));
  const dir = Array.from({ length: d }, () => new Array(d).fill(false));
  parents.forEach((ps, b) =>
    ps.forEach((a) => {
      adjM[a][b] = true;
      adjM[b][a] = true;
    }),
  );
  // v-estructuras
  for (let z = 0; z < d; z++) {
    const ps = parents[z];
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++)
        if (!adjM[ps[i]][ps[j]]) {
          dir[ps[i]][z] = true;
          dir[ps[j]][z] = true;
        }
  }
  // reglas de Meek 1 a 3
  let changed = true;
  while (changed) {
    changed = false;
    for (let u = 0; u < d; u++)
      for (let v = 0; v < d; v++) {
        if (u === v || !adjM[u][v] || dir[u][v] || dir[v][u]) continue;
        let ok = false;
        for (let w = 0; w < d && !ok; w++) {
          if (w === u || w === v) continue;
          if (dir[w][u] && !adjM[w][v]) ok = true; // R1
          if (dir[u][w] && dir[w][v]) ok = true; // R2
        }
        if (!ok) {
          // R3: u – w1 → v, u – w2 → v con w1, w2 no adyacentes
          const ws: number[] = [];
          for (let w = 0; w < d; w++) if (w !== u && w !== v && adjM[u][w] && !dir[u][w] && !dir[w][u] && dir[w][v]) ws.push(w);
          for (let i = 0; i < ws.length && !ok; i++) for (let j = i + 1; j < ws.length; j++) if (!adjM[ws[i]][ws[j]]) ok = true;
        }
        if (ok) {
          dir[u][v] = true;
          changed = true;
        }
      }
  }
  const out = Array.from({ length: d }, () => new Array(d).fill(0));
  for (let a = 0; a < d; a++)
    for (let b = a + 1; b < d; b++) {
      if (!adjM[a][b]) continue;
      out[a][b] = dir[a][b] ? 1 : dir[b][a] ? 2 : 3;
    }
  return out;
}

export function shd(P: number[][], Q: number[][]): number {
  const A = cpdag(P);
  const B = cpdag(Q);
  let s = 0;
  for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) if (A[a][b] !== B[a][b]) s++;
  return s;
}

/* ------------------------------------------------------------------ */
/* Búsqueda local con traza                                            */
/* ------------------------------------------------------------------ */

export interface Move {
  op: 'add' | 'del' | 'rev';
  a: number;
  b: number;
}

export interface Candidate {
  move: Move;
  delta: number;
  tied: boolean;
}

export interface ClimbStep {
  /** padres tras aplicar los movimientos hasta este paso */
  parents: number[][];
  /** movimiento que llevó a este estado (null en el paso 0) */
  move: Move | null;
  delta: number;
  /** puntuación total de la estructura */
  total: number;
  /** candidatos evaluados desde este estado, ordenados por mejora decreciente (como mucho 8) */
  cands: Candidate[];
  /** índice dentro de `cands` del movimiento elegido a continuación (−1 si es un óptimo local) */
  chosen: number;
  /** cuántos candidatos empatan con el mejor */
  nTied: number;
}

export const TIE_TOL = 1e-6;

/** Estructura resultante de aplicar un movimiento (sin modificar la original). */
export function applyMove(parents: number[][], m: Move): number[][] {
  const next = parents.map((p) => [...p]);
  if (m.op === 'add') next[m.b].push(m.a);
  else if (m.op === 'del') next[m.b] = next[m.b].filter((p) => p !== m.a);
  else {
    next[m.b] = next[m.b].filter((p) => p !== m.a);
    next[m.a].push(m.b);
  }
  return next;
}

/**
 * Ascenso de colina sobre DAG con movimientos de añadir, quitar e invertir aristas. `order` es el orden de enumeración de
 * variables: entre candidatos empatados gana el primero. Devuelve el estado inicial y un estado por movimiento.
 */
export function hillClimb(d: number, score: (child: number, parents: number[]) => number, order: number[], maxParents = 4): ClimbStep[] {
  let parents: number[][] = Array.from({ length: d }, () => []);
  const steps: ClimbStep[] = [];
  const total = (P: number[][]) => P.reduce((s, ps, i) => s + score(i, ps), 0);
  let cur = total(parents);
  let move: Move | null = null;
  let lastDelta = 0;
  for (let guard = 0; guard < 60; guard++) {
    const cands: Candidate[] = [];
    for (const a of order)
      for (const b of order) {
        if (a === b) continue;
        if (parents[b].includes(a)) {
          const without = parents[b].filter((p) => p !== a);
          cands.push({ move: { op: 'del', a, b }, delta: score(b, without) - score(b, parents[b]), tied: false });
          if (parents[a].length < maxParents) {
            const tmp = parents.map((p) => [...p]);
            tmp[b] = without;
            if (!createsCycle(tmp, b, a)) {
              cands.push({
                move: { op: 'rev', a, b },
                delta: score(b, without) - score(b, parents[b]) + score(a, [...parents[a], b]) - score(a, parents[a]),
                tied: false,
              });
            }
          }
        } else if (parents[b].length < maxParents && !createsCycle(parents, a, b)) {
          cands.push({ move: { op: 'add', a, b }, delta: score(b, [...parents[b], a]) - score(b, parents[b]), tied: false });
        }
      }
    const top = cands.length ? Math.max(...cands.map((c) => c.delta)) : -Infinity;
    const improving = top > TIE_TOL;
    const tiedIdx = cands.map((c, i) => (top - c.delta < TIE_TOL ? i : -1)).filter((i) => i >= 0);
    cands.forEach((c, i) => (c.tied = improving && tiedIdx.includes(i)));
    const chosenIdx = improving ? tiedIdx[0] : -1;
    const ranked = cands.map((c, i) => ({ c, i })).sort((p, q) => q.c.delta - p.c.delta || p.i - q.i);
    const shown = ranked.slice(0, 8);
    steps.push({
      parents: parents.map((p) => [...p]),
      move,
      delta: lastDelta,
      total: cur,
      cands: shown.map((s) => s.c),
      chosen: chosenIdx < 0 ? -1 : shown.findIndex((s) => s.i === chosenIdx),
      nTied: improving ? tiedIdx.length : 0,
    });
    if (!improving) break;
    const c = cands[chosenIdx];
    parents = applyMove(parents, c.move);
    cur += c.delta;
    move = c.move;
    lastDelta = c.delta;
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* Información mutua y Kruskal (Chow-Liu)                              */
/* ------------------------------------------------------------------ */

/** Información mutua empírica (en nats) entre dos columnas binarias. */
export function empiricalMI(a: Uint8Array, b: Uint8Array, n: number): number {
  const c = [0, 0, 0, 0];
  for (let t = 0; t < n; t++) c[a[t] * 2 + b[t]]++;
  const pa = [c[0] + c[1], c[2] + c[3]];
  const pb = [c[0] + c[2], c[1] + c[3]];
  let mi = 0;
  for (let i = 0; i < 4; i++) if (c[i] > 0) mi += (c[i] / n) * Math.log((c[i] * n) / (pa[i >> 1] * pb[i & 1]));
  return Math.max(mi, 0);
}

/** Información mutua exacta entre dos variables de una conjunta (bit i = variable i). */
export function exactMI(J: Float64Array, d: number, i: number, j: number): number {
  const c = [0, 0, 0, 0];
  for (let s = 0; s < 1 << d; s++) c[((s >> i) & 1) * 2 + ((s >> j) & 1)] += J[s];
  const pa = [c[0] + c[1], c[2] + c[3]];
  const pb = [c[0] + c[2], c[1] + c[3]];
  let mi = 0;
  for (let k = 0; k < 4; k++) if (c[k] > 0) mi += c[k] * Math.log(c[k] / (pa[k >> 1] * pb[k & 1]));
  return mi;
}

export function miMatrix(d: number, f: (i: number, j: number) => number): number[][] {
  const M = Array.from({ length: d }, () => new Array(d).fill(0));
  for (let i = 0; i < d; i++)
    for (let j = i + 1; j < d; j++) {
      M[i][j] = f(i, j);
      M[j][i] = M[i][j];
    }
  return M;
}

export interface KruskalStep {
  i: number;
  j: number;
  w: number;
  accepted: boolean;
}

/** Kruskal de máximo peso: examina los pares por peso decreciente hasta completar d − 1 aristas. */
export function kruskalMax(mi: number[][]): KruskalStep[] {
  const d = mi.length;
  const pairs: KruskalStep[] = [];
  for (let i = 0; i < d; i++) for (let j = i + 1; j < d; j++) pairs.push({ i, j, w: mi[i][j], accepted: false });
  pairs.sort((p, q) => q.w - p.w || p.i - q.i || p.j - q.j);
  const uf = Array.from({ length: d }, (_, i) => i);
  const find = (x: number): number => (uf[x] === x ? x : (uf[x] = find(uf[x])));
  const out: KruskalStep[] = [];
  let taken = 0;
  for (const p of pairs) {
    const ri = find(p.i);
    const rj = find(p.j);
    const ok = ri !== rj;
    if (ok) {
      uf[ri] = rj;
      taken++;
    }
    out.push({ ...p, accepted: ok });
    if (taken === d - 1) break;
  }
  return out;
}

/** Aristas (como pares no ordenados i < j) del esqueleto de una estructura. */
export function skeleton(parents: number[][]): Set<string> {
  const s = new Set<string>();
  parents.forEach((ps, b) => ps.forEach((a) => s.add(`${Math.min(a, b)}-${Math.max(a, b)}`)));
  return s;
}
