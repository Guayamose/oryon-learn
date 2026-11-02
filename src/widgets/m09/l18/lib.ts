// Utilidades de m09-l18 (Monte Carlo). Todo es un modelo explícito: muestreo con rng(seed) del kit y
// fórmulas exactas que la lección deriva y que sus celdas comprueban.
import { rng } from '@/widgets/kit';

export const Z95 = 1.96;

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** log Γ(x) para x > 0 (Lanczos, g = 7, 9 coeficientes): error relativo ~1e-15. */
const LZ = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012,
  9.9843695780195716e-6, 1.5056327351493116e-7,
];
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = LZ[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LZ[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** log de la masa binomial P(K = k), K ~ Bin(n, p). */
export function logBinomPmf(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return -Infinity;
  if (p <= 0) return k === 0 ? 0 : -Infinity;
  if (p >= 1) return k === n ? 0 : -Infinity;
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log1p(-p);
}

/** log de la masa de Poisson P(K = k), K ~ Poi(lam). */
export function logPoisPmf(k: number, lam: number): number {
  if (k < 0) return -Infinity;
  if (lam === 0) return k === 0 ? 0 : -Infinity;
  return k * Math.log(lam) - lam - lgamma(k + 1);
}

/* ------------------------------------------------------------------ */
/* Buffon: dardos y agujas                                             */
/* ------------------------------------------------------------------ */

export type BuffonMode = 'dardos' | 'agujas';
/** Probabilidad de acierto: dardo dentro del cuarto de círculo (π/4) o aguja de longitud ℓ = t que corta una recta (2/π). */
export const pHit = (mode: BuffonMode) => (mode === 'dardos' ? Math.PI / 4 : 2 / Math.PI);

/** Estimación de π y su error estándar (delta en el caso de las agujas) a partir de k aciertos en n lanzamientos. */
export function piEstimate(mode: BuffonMode, k: number, n: number): { est: number; se: number } {
  const ph = k / n;
  if (mode === 'dardos') return { est: 4 * ph, se: 4 * Math.sqrt((ph * (1 - ph)) / n) };
  if (k === 0) return { est: Infinity, se: Infinity };
  const est = 2 / ph; // ℓ = t: P(corte) = 2/π
  return { est, se: est * Math.sqrt((1 - ph) / (n * ph)) };
}

export interface Throw {
  /** dardos: el punto (x, y) en [0, 1]²; agujas: el centro (x, y) en [0, 3]² */
  x: number;
  y: number;
  /** agujas: dirección unitaria (c, s) */
  c: number;
  s: number;
  hit: boolean;
}

/**
 * Un lanzamiento. Las agujas (ℓ = t = 1, rectas y = 0, 1, 2, 3) toman la dirección por rechazo en el disco
 * unidad, de modo que la simulación no usa π en ningún sitio.
 */
export function makeThrower(mode: BuffonMode, seed: number) {
  const r = rng(seed);
  return (): Throw => {
    if (mode === 'dardos') {
      const x = r.uniform();
      const y = r.uniform();
      return { x, y, c: 0, s: 0, hit: x * x + y * y <= 1 };
    }
    const x = 3 * r.uniform();
    const y = 3 * r.uniform();
    let u = 0;
    let v = 0;
    let q = 0;
    do {
      u = 2 * r.uniform() - 1;
      v = 2 * r.uniform() - 1;
      q = u * u + v * v;
    } while (q > 1 || q === 0);
    const len = Math.sqrt(q);
    const c = u / len;
    const s = v / len;
    const y1 = y - s / 2;
    const y2 = y + s / 2;
    return { x, y, c, s, hit: Math.floor(y1) !== Math.floor(y2) };
  };
}

/** Cobertura exacta del intervalo de Wald al 95 % con n lanzamientos: suma sobre K ~ Bin(n, p). */
export function exactCoverage(mode: BuffonMode, n: number): number {
  const p = pHit(mode);
  const mu = n * p;
  const sd = Math.sqrt(n * p * (1 - p));
  const lo = Math.max(0, Math.floor(mu - 12 * sd - 2));
  const hi = Math.min(n, Math.ceil(mu + 12 * sd + 2));
  let cov = 0;
  for (let k = lo; k <= hi; k++) {
    const { est, se } = piEstimate(mode, k, n);
    if (Number.isFinite(est) && Math.abs(est - Math.PI) <= Z95 * se) cov += Math.exp(logBinomPmf(k, n, p));
  }
  return cov;
}

/* ------------------------------------------------------------------ */
/* Integrando gaussiano en [0, 1]^d: f(x) = exp(−|x|²)                 */
/* ------------------------------------------------------------------ */

/** I1 = ∫₀¹ e^{−x²} dx = (√π/2) erf(1) y E[g²] = ∫₀¹ e^{−2x²} dx = √(π/8) erf(√2), con mpmath a 25 cifras. */
export const I1 = 0.746824132812427;
export const EG2 = 0.5981440066613041;
/** σ relativa exacta de f(U)/I con U uniforme en [0, 1]^d. */
export const sigmaRel = (d: number) => Math.sqrt((EG2 / (I1 * I1)) ** d - 1);

/** Trapecio 1D de e^{−x²} en [0, 1] con n ≥ 2 puntos (suma por pares para no perder cifras). */
export function trap1(n: number): number {
  const h = 1 / (n - 1);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * h;
    y[i] = Math.exp(-x * x);
  }
  y[0] *= 0.5;
  y[n - 1] *= 0.5;
  return pairSum(y, 0, n) * h;
}

function pairSum(a: Float64Array, i: number, j: number): number {
  if (j - i <= 16) {
    let s = 0;
    for (let k = i; k < j; k++) s += a[k];
    return s;
  }
  const m = (i + j) >> 1;
  return pairSum(a, i, m) + pairSum(a, m, j);
}

/** Nodos y pesos de Gauss-Legendre en [−1, 1] por Newton sobre la recurrencia de tres términos. */
export function gaussLegendre(n: number): { x: number[]; w: number[] } {
  const x: number[] = new Array(n);
  const w: number[] = new Array(n);
  for (let i = 0; i < Math.ceil(n / 2); i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let dp = 1;
    for (let it = 0; it < 100; it++) {
      let p0 = 1;
      let p1 = z;
      for (let k = 2; k <= n; k++) {
        const p2 = ((2 * k - 1) * z * p1 - (k - 1) * p0) / k;
        p0 = p1;
        p1 = p2;
      }
      const pn = n === 1 ? z : p1;
      const pnm1 = n === 1 ? 1 : p0;
      dp = (n * (z * pn - pnm1)) / (z * z - 1);
      const dz = pn / dp;
      z -= dz;
      if (Math.abs(dz) < 1e-15) break;
    }
    x[i] = -z;
    x[n - 1 - i] = z;
    w[i] = 2 / ((1 - z * z) * dp * dp);
    w[n - 1 - i] = w[i];
  }
  return { x, w };
}

/** Gauss-Legendre 1D de e^{−x²} en [0, 1] con n nodos. */
export function gauss1(n: number): number {
  const { x, w } = gaussLegendre(n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const t = (x[i] + 1) / 2;
    s += w[i] * Math.exp(-t * t);
  }
  return s / 2;
}

/** Error relativo de la regla producto: |(Q/I1)^d − 1| (el integrando es separable). */
export const productRelErr = (q: number, d: number) => Math.abs(Math.expm1(d * Math.log(q / I1)));

/* ------------------------------------------------------------------ */
/* Pareto                                                              */
/* ------------------------------------------------------------------ */

/** X = U^{−1/α} con U uniforme en (0, 1]: P(X > x) = x^{−α} para x ≥ 1. */
export function paretoSampler(alpha: number, seed: number) {
  const r = rng(seed);
  return () => (1 - r.uniform()) ** (-1 / alpha);
}

/* ------------------------------------------------------------------ */
/* Cola M/M/1                                                          */
/* ------------------------------------------------------------------ */

export interface QueueSnapshot {
  t: number;
  kind: 'inicio' | 'llegada' | 'salida';
  who: number;
  inService: number | null;
  queue: number[];
  /** lista de eventos futuros, ordenada por instante */
  fel: { t: number; kind: 'llegada' | 'salida'; who: number }[];
  /** clientes ya atendidos y su espera en cola */
  done: number;
  lastWait: number | null;
}

export interface QueueRun {
  /** tiempos entre llegadas A[i] (antes del cliente i) y servicios S[i] */
  A: Float64Array;
  S: Float64Array;
  /** espera en cola de cada cliente, por la recursión de Lindley */
  W: Float64Array;
}

export function queueRun(lam: number, mu: number, n: number, seed: number): QueueRun {
  const r = rng(seed);
  const A = new Float64Array(n);
  const S = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    A[i] = -Math.log(1 - r.uniform()) / lam;
    S[i] = -Math.log(1 - r.uniform()) / mu;
  }
  const W = new Float64Array(n);
  let w = 0;
  for (let i = 0; i < n; i++) {
    W[i] = w;
    if (i + 1 < n) w = Math.max(0, w + S[i] - A[i + 1]);
  }
  return { A, S, W };
}

/**
 * Simulación por sucesos discretos de los primeros clientes con los mismos A y S: una lista de eventos futuros
 * (como mucho la próxima llegada y la próxima salida en M/M/1) y un reloj que salta de evento en evento.
 * Devuelve una instantánea tras cada evento. Las esperas coinciden con las de Lindley.
 */
export function queueEvents(run: QueueRun, nCustomers: number, maxEvents: number): QueueSnapshot[] {
  const { A, S } = run;
  const snaps: QueueSnapshot[] = [];
  let t = 0;
  let nextArrival = { t: A[0], who: 0 };
  let departure: { t: number; who: number } | null = null;
  let inService: number | null = null;
  const queue: number[] = [];
  const arrivedAt: number[] = [];
  let done = 0;
  let lastWait: number | null = null;
  const fel = () => {
    const l: QueueSnapshot['fel'] = [];
    if (nextArrival.who < nCustomers) l.push({ t: nextArrival.t, kind: 'llegada', who: nextArrival.who });
    if (departure) l.push({ t: departure.t, kind: 'salida', who: departure.who });
    return l.sort((a, b) => a.t - b.t);
  };
  snaps.push({ t: 0, kind: 'inicio', who: -1, inService, queue: [], fel: fel(), done, lastWait });
  while (snaps.length <= maxEvents) {
    const arr = nextArrival.who < nCustomers ? nextArrival.t : Infinity;
    const dep = departure ? departure.t : Infinity;
    if (!Number.isFinite(arr) && !Number.isFinite(dep)) break;
    if (arr <= dep) {
      t = arr;
      const i = nextArrival.who;
      arrivedAt[i] = t;
      nextArrival = { t: t + (i + 1 < A.length ? A[i + 1] : Infinity), who: i + 1 };
      if (inService === null) {
        inService = i;
        lastWait = 0;
        departure = { t: t + S[i], who: i };
      } else queue.push(i);
      snaps.push({ t, kind: 'llegada', who: i, inService, queue: [...queue], fel: fel(), done, lastWait });
    } else {
      t = dep;
      const j = departure!.who;
      done++;
      if (queue.length > 0) {
        const k = queue.shift()!;
        inService = k;
        lastWait = t - arrivedAt[k];
        departure = { t: t + S[k], who: k };
      } else {
        inService = null;
        departure = null;
      }
      snaps.push({ t, kind: 'salida', who: j, inService, queue: [...queue], fel: fel(), done, lastWait });
    }
  }
  return snaps;
}

/** Media y error estándar por medias por lotes (b lotes contiguos de igual tamaño). */
export function batchMeans(x: Float64Array, b: number): { mean: number; se: number } {
  const m = Math.floor(x.length / b);
  const means: number[] = [];
  for (let j = 0; j < b; j++) {
    let s = 0;
    for (let i = j * m; i < (j + 1) * m; i++) s += x[i];
    means.push(s / m);
  }
  const mean = means.reduce((a, c) => a + c, 0) / b;
  const v = means.reduce((a, c) => a + (c - mean) ** 2, 0) / (b - 1);
  return { mean, se: Math.sqrt(v / b) };
}

/** Media, error estándar ingenuo (como si fueran independientes) y autocorrelación a retardo h. */
export function naiveStats(x: Float64Array): { mean: number; se: number; acf: (h: number) => number } {
  const n = x.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += (x[i] - m) / (i + 1);
  let ss = 0;
  for (let i = 0; i < n; i++) ss += (x[i] - m) ** 2;
  const acf = (h: number) => {
    let s = 0;
    for (let i = 0; i + h < n; i++) s += (x[i] - m) * (x[i + h] - m);
    return ss > 0 ? s / ss : 0;
  };
  return { mean: m, se: Math.sqrt(ss / (n - 1) / n), acf };
}

/* ------------------------------------------------------------------ */
/* Recuentos de sucesos raros                                          */
/* ------------------------------------------------------------------ */

/**
 * K ~ Poi(λ) como aproximación de Bin(N, p) con λ = Np (distancia en variación total ≤ p, Barbour y Hall, 1984).
 * Inversión exacta para λ ≤ 60; para λ mayor, normal redondeada (asimetría 1/√λ < 0.13).
 */
export function poissonDraw(lam: number, u: () => number, nrm: () => number): number {
  if (lam <= 60) {
    let k = 0;
    let pk = Math.exp(-lam);
    let F = pk;
    const v = u();
    while (v > F && k < 2000) {
      k++;
      pk *= lam / k;
      F += pk;
    }
    return k;
  }
  return Math.max(0, Math.round(lam + Math.sqrt(lam) * nrm()));
}
