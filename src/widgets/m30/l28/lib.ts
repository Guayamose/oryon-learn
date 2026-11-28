import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Víctima y sustituto de la figura "Robar una frontera de decisión"   */
/* ------------------------------------------------------------------ */

/**
 * Víctima: MLP 2-16-1 con ReLU entrenado en numpy (semilla 0, 1500 pasos de Adam) sobre 160 puntos
 * de [-2, 2]^2 etiquetados por el círculo (x-0.2)^2 + y^2 < 1 con un 8 % de etiquetas cambiadas.
 * Los pesos son los de la víctima que entrena la celda "Víctima: un MLP entrenado con etiquetas ruidosas",
 * redondeados a 4 decimales (la celda imprime los primeros para comprobarlo).
 */
export const VICTIM = {
  W1: [
    [-0.177, -4.2868, -2.3322, -1.1226, 0.2646, -0.4503, 1.198, -0.0257, 1.2882, 2.3546, 1.6968, -1.6376, 0.5945, 1.4563, -1.3563, 0.3792],
    [-1.3596, -4.5086, -1.22, -2.0193, -1.1069, -2.666, 2.3104, -0.0556, 1.1601, -0.1562, -0.1128, -3.6746, -1.8391, -2.0974, 1.1458, 1.4904],
  ],
  b1: [-0.0217, 0.0647, -0.3143, -0.6409, -0.33, -2.6554, -0.0821, -0.158, 1.9104, -1.7028, -1.2283, 0.6604, -0.194, -0.0676, 0.1266, -0.6573],
  w2: [0.1614, 3.3104, -4.4354, -1.1678, 0.5502, 1.1177, -2.1705, -0.0418, 1.8875, -1.4722, -0.8355, -2.2574, -2.6687, 1.1905, -0.2999, 0.1061],
  b2: -0.9167,
};

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Log-odds que calcula la víctima antes de la sigmoide. */
export function victimLogit(x: number, y: number): number {
  let z = VICTIM.b2;
  for (let j = 0; j < 16; j++) {
    const a = VICTIM.W1[0][j] * x + VICTIM.W1[1][j] * y + VICTIM.b1[j];
    if (a > 0) z += VICTIM.w2[j] * a;
  }
  return z;
}

/** Etiqueta verdadera de la tarea (no la de la víctima). */
export const truthLabel = (x: number, y: number) => ((x - 0.2) ** 2 + y * y < 1 ? 1 : 0);

export const H = 12;
const NP = 4 * H + 1;

/** Sustituto: MLP 2-12-1 con tanh; parámetros planos [W1x(12), W1y(12), b1(12), w2(12), b2]. */
export type Surrogate = Float64Array;

export function initSurrogate(seed: number): Surrogate {
  const r = rng(seed);
  const p = new Float64Array(NP);
  for (let j = 0; j < H; j++) {
    p[j] = 0.8 * r.normal();
    p[H + j] = 0.8 * r.normal();
    p[3 * H + j] = 0.3 * r.normal();
  }
  return p;
}

export function surrogateLogit(p: Surrogate, x: number, y: number): number {
  let z = p[4 * H];
  for (let j = 0; j < H; j++) z += p[3 * H + j] * Math.tanh(p[j] * x + p[H + j] * y + p[2 * H + j]);
  return z;
}

/** Ajusta el sustituto por Adam sobre entropía cruzada con objetivos Y en [0, 1] (etiquetas o probabilidades). */
export function fitSurrogate(p0: Surrogate, X: [number, number][], Y: number[], steps: number, lr = 0.03): Surrogate {
  const p = Float64Array.from(p0);
  const m = new Float64Array(NP);
  const v = new Float64Array(NP);
  const g = new Float64Array(NP);
  const n = X.length;
  const a = new Float64Array(H);
  for (let t = 1; t <= steps; t++) {
    g.fill(0);
    for (let i = 0; i < n; i++) {
      const [x, y] = X[i];
      let z = p[4 * H];
      for (let j = 0; j < H; j++) {
        a[j] = Math.tanh(p[j] * x + p[H + j] * y + p[2 * H + j]);
        z += p[3 * H + j] * a[j];
      }
      const d = (sigmoid(z) - Y[i]) / n;
      g[4 * H] += d;
      for (let j = 0; j < H; j++) {
        g[3 * H + j] += d * a[j];
        const da = d * p[3 * H + j] * (1 - a[j] * a[j]);
        g[j] += da * x;
        g[H + j] += da * y;
        g[2 * H + j] += da;
      }
    }
    const c1 = 1 - 0.9 ** t;
    const c2 = 1 - 0.999 ** t;
    for (let k = 0; k < NP; k++) {
      m[k] = 0.9 * m[k] + 0.1 * g[k];
      v[k] = 0.999 * v[k] + 0.001 * g[k] * g[k];
      p[k] -= (lr * (m[k] / c1)) / (Math.sqrt(v[k] / c2) + 1e-8);
    }
  }
  return p;
}

export type Output = 'label' | 'prob';
export type Strategy = 'random' | 'active' | 'mixed';

/** Conjunto de test fijo: 1600 puntos uniformes de [-2, 2]^2. */
export const TEST: [number, number][] = (() => {
  const r = rng(1);
  return Array.from({ length: 1600 }, () => [4 * r.uniform() - 2, 4 * r.uniform() - 2] as [number, number]);
})();

const VICTIM_TEST_LABEL = TEST.map(([x, y]) => (victimLogit(x, y) > 0 ? 1 : 0));
const TRUTH_TEST_LABEL = TEST.map(([x, y]) => truthLabel(x, y));

export const oracle = (x: number, y: number, out: Output) => (out === 'label' ? (victimLogit(x, y) > 0 ? 1 : 0) : sigmoid(victimLogit(x, y)));

/** Fidelidad (coincidencia con la víctima) y exactitud (coincidencia con la etiqueta verdadera) sobre TEST. */
export function metrics(p: Surrogate) {
  let f = 0;
  let a = 0;
  TEST.forEach(([x, y], i) => {
    const c = surrogateLogit(p, x, y) > 0 ? 1 : 0;
    if (c === VICTIM_TEST_LABEL[i]) f++;
    if (c === TRUTH_TEST_LABEL[i]) a++;
  });
  return { fidelity: f / TEST.length, accuracy: a / TEST.length };
}

export const victimAccuracy = (() => {
  let a = 0;
  VICTIM_TEST_LABEL.forEach((c, i) => {
    if (c === TRUTH_TEST_LABEL[i]) a++;
  });
  return a / TEST.length;
})();

export const BUDGETS = [8, 16, 32, 64, 128, 256];

/** Puntos de consulta de la estrategia aleatoria: secuencia fija; el presupuesto B usa los B primeros. */
export function randomQueries(seed: number, n = 256): [number, number][] {
  const r = rng(100 + seed);
  return Array.from({ length: n }, () => [4 * r.uniform() - 2, 4 * r.uniform() - 2] as [number, number]);
}

export interface Chain {
  X: [number, number][];
  Y: number[];
  /** modelo tras cada ronda de 8 consultas (índice r = presupuesto 8 (r + 1)) */
  snaps: Surrogate[];
}

/**
 * Estrategias adaptativas: 8 puntos aleatorios; después, en cada ronda se sortean 320 candidatos y se consultan
 * 8 puntos. 'active': los 8 de menor |logit| del sustituto actual (los más cercanos a su frontera). 'mixed': los 4 más
 * cercanos a la frontera y 4 candidatos al azar (los 4 últimos del sorteo), como la celda del laboratorio.
 */
export function activeChain(out: Output, seed: number, strategy: Strategy = 'active', maxBudget = 256): Chain {
  const nNear = strategy === 'mixed' ? 4 : 8;
  const r = rng(100 + seed);
  const X: [number, number][] = Array.from({ length: 8 }, () => [4 * r.uniform() - 2, 4 * r.uniform() - 2] as [number, number]);
  let Y = X.map(([x, y]) => oracle(x, y, out));
  let S = fitSurrogate(initSurrogate(seed), X, Y, 300);
  const snaps = [S];
  while (X.length < maxBudget) {
    const pool: [number, number][] = Array.from({ length: 320 }, () => [4 * r.uniform() - 2, 4 * r.uniform() - 2] as [number, number]);
    const order = pool.map((q, i) => ({ i, s: Math.abs(surrogateLogit(S, q[0], q[1])) })).sort((a, b) => a.s - b.s);
    for (let k = 0; k < 8; k++) {
      const q = k < nNear ? pool[order[k].i] : pool[320 - 8 + k];
      X.push(q);
      Y = [...Y, oracle(q[0], q[1], out)];
    }
    S = fitSurrogate(S, X, Y, 120);
    snaps.push(S);
  }
  return { X, Y, snaps };
}

/** Modelo final para un presupuesto B con una estrategia (se pule con pasos extra sobre las consultas hechas). */
export function modelAt(strategy: Strategy, out: Output, budget: number, seed: number, chain: Chain | null) {
  if (strategy !== 'random' && chain) {
    const X = chain.X.slice(0, budget);
    const Y = chain.Y.slice(0, budget);
    const S = fitSurrogate(chain.snaps[budget / 8 - 1], X, Y, 200);
    return { X, Y, S };
  }
  const X = randomQueries(seed).slice(0, budget);
  const Y = X.map(([x, y]) => oracle(x, y, out));
  return { X, Y, S: fitSurrogate(initSurrogate(seed), X, Y, 300) };
}

/* ------------------------------------------------------------------ */
/* Defensas de API: robar una logística de d = 10 con salidas degradadas */
/* ------------------------------------------------------------------ */

export const D = 10;

/** Víctima logística: w de norma 3 (semilla fija) y sesgo 1. */
export const LOGISTIC = (() => {
  const r = rng(7);
  const w = Array.from({ length: D }, () => r.normal());
  const nrm = Math.hypot(...w);
  return { w: w.map((x) => (3 * x) / nrm), b: 1 };
})();

const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

/** Resuelve las ecuaciones normales A c = r por eliminación gaussiana con pivote parcial. */
function solve(A: number[][], r: number[]): number[] {
  const n = r.length;
  const M = A.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    [M[c], M[p]] = [M[p], M[c]];
    for (let i = c + 1; i < n; i++) {
      const f = M[i][c] / M[c][c];
      for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

/** Mínimos cuadrados y ~ [x, 1] c; devuelve c (D + 1 coeficientes). */
function lstsq(X: number[][], y: number[]): number[] {
  const k = X[0].length + 1;
  const A = Array.from({ length: k }, () => new Array(k).fill(0));
  const r = new Array(k).fill(0);
  X.forEach((x, i) => {
    const row = [...x, 1];
    for (let a = 0; a < k; a++) {
      r[a] += row[a] * y[i];
      for (let b = 0; b < k; b++) A[a][b] += row[a] * row[b];
    }
  });
  return solve(A, r);
}

/** Distancia entre las direcciones unitarias de w_hat y w (cota del error de la dirección). */
function dirError(wh: number[]): number {
  const nh = Math.hypot(...wh);
  const nw = Math.hypot(...LOGISTIC.w);
  return Math.hypot(...wh.map((x, i) => x / nh - LOGISTIC.w[i] / nw));
}

const logit = (p: number) => Math.log(p / (1 - p));
const roundTo = (x: number, k: number) => Math.round(x * 10 ** k) / 10 ** k;

/**
 * Ataque por ecuaciones con n consultas x ~ N(0, 0.5^2 I). Si k es null la API devuelve la probabilidad en doble
 * precisión; si no, la redondea a k decimales. Las consultas que salen saturadas (0 o 1 tras redondear) se descartan.
 */
export function attackProbabilities(n: number, k: number | null): { error: number; used: number } {
  const r = rng(11);
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = Array.from({ length: D }, () => 0.5 * r.normal());
    let p = sigmoid(dot(LOGISTIC.w, x) + LOGISTIC.b);
    if (k !== null) p = roundTo(p, k);
    if (p <= 0 || p >= 1) continue;
    X.push(x);
    y.push(logit(p));
  }
  if (X.length < D + 1) return { error: 2, used: X.length };
  const c = lstsq(X, y);
  return { error: Math.min(2, dirError(c.slice(0, D))), used: X.length };
}

/**
 * Ataque con solo la etiqueta: m pares con etiquetas distintas, bisección de b pasos sobre cada segmento
 * (b + 2 consultas por punto) y ajuste del hiperplano w'.p = -1 a los puntos frontera.
 */
export function attackLabels(m: number, bits: number): { error: number; queries: number } {
  const r = rng(13);
  const label = (x: number[]) => (dot(LOGISTIC.w, x) + LOGISTIC.b > 0 ? 1 : 0);
  const pts: number[][] = [];
  let queries = 0;
  while (pts.length < m) {
    const a = Array.from({ length: D }, () => 2 * r.normal());
    const c = Array.from({ length: D }, () => 2 * r.normal());
    queries += 2;
    if (label(a) === label(c)) continue;
    let lo = a;
    let hi = c;
    for (let s = 0; s < bits; s++) {
      const mid = lo.map((v, i) => (v + hi[i]) / 2);
      queries += 1;
      if (label(mid) === label(lo)) lo = mid;
      else hi = mid;
    }
    pts.push(lo.map((v, i) => (v + hi[i]) / 2));
  }
  // w'.p = -1 (el sesgo vale 1): mínimos cuadrados sin término independiente
  const A = Array.from({ length: D }, () => new Array(D).fill(0));
  const rr = new Array(D).fill(0);
  pts.forEach((p) => {
    for (let i = 0; i < D; i++) {
      rr[i] += -p[i];
      for (let j = 0; j < D; j++) A[i][j] += p[i] * p[j];
    }
  });
  const wh = solve(A, rr);
  return { error: Math.min(2, dirError(wh)), queries };
}

/** Error medio de la probabilidad que ve un usuario legítimo (x ~ N(0, I)) cuando se redondea a k decimales. */
export function legitMAE(k: number | null): number {
  if (k === null) return 0;
  const r = rng(17);
  let s = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) {
    const x = Array.from({ length: D }, () => r.normal());
    const p = sigmoid(dot(LOGISTIC.w, x) + LOGISTIC.b);
    s += Math.abs(p - roundTo(p, k));
  }
  return s / N;
}

/* ------------------------------------------------------------------ */
/* Marca de agua de lista verde: el mismo hash que usa el laboratorio   */
/* ------------------------------------------------------------------ */

const imul = Math.imul;

export function fmix32(x: number): number {
  x = (x ^ (x >>> 16)) >>> 0;
  x = imul(x, 0x85ebca6b) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  x = imul(x, 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export const KEY = 15485863;

/** ¿Es verde el token t cuando el anterior es prev? Misma regla que green_mask del laboratorio. */
export function isGreen(prev: number, t: number, gamma: number): boolean {
  const h = fmix32((KEY + imul(prev >>> 0, 0x9e3779b1) + imul(t >>> 0, 0x85ebca77)) >>> 0);
  return h < Math.floor(gamma * 4294967296);
}

/** z = (G - gamma T) / sqrt(T gamma (1 - gamma)) y p-valor unilateral normal. */
export function zScore(green: number, T: number, gamma: number): number {
  if (T <= 0) return 0;
  return (green - gamma * T) / Math.sqrt(T * gamma * (1 - gamma));
}

/** Cola superior de la normal estándar (Abramowitz y Stegun 26.2.17, error < 7.5e-8). */
export function normalTail(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const q = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? q : 1 - q;
}
