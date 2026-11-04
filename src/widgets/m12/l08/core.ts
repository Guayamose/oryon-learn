/*
  Núcleo numérico de los interactivos de m12-l08: mezclas gaussianas en el plano (EM con cuatro tipos de covarianza), k-means (Lloyd),
  generadores de datos y criterios de información. Es código puro y determinista: la aleatoriedad llega desde fuera como un
  generador con semilla (rng del kit). Los puntos se guardan planos: X[2 * i] y X[2 * i + 1] son las coordenadas del punto i.
  Las covarianzas 2x2 simétricas se guardan como [sxx, sxy, syy].
*/

export interface Rng {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
  int: (lo: number, hi: number) => number;
}

export type P2 = [number, number];
export type Cov = [number, number, number];
export type CovType = 'full' | 'tied' | 'diag' | 'spherical';

export interface Gmm {
  pi: number[];
  mu: P2[];
  cov: Cov[];
}

const LOG2PI = Math.log(2 * Math.PI);
const EPS = 2.220446049250313e-16;

export const COV_TYPES: { value: CovType; label: string; short: string }[] = [
  { value: 'full', label: 'Completa', short: 'completa' },
  { value: 'tied', label: 'Ligada', short: 'ligada' },
  { value: 'diag', label: 'Diagonal', short: 'diagonal' },
  { value: 'spherical', label: 'Esférica', short: 'esférica' },
];

/** Número de parámetros libres de una mezcla de K componentes en el plano (d = 2). */
export function nParams(K: number, type: CovType, d = 2): number {
  const cov = type === 'full' ? (K * d * (d + 1)) / 2 : type === 'tied' ? (d * (d + 1)) / 2 : type === 'diag' ? K * d : K;
  return K - 1 + K * d + cov;
}

export const bicOf = (ll: number, p: number, n: number) => -2 * ll + p * Math.log(n);
export const aicOf = (ll: number, p: number) => -2 * ll + 2 * p;

/** Logaritmo de la densidad N(x; mu, cov) en el plano, con la forma cuadrática de Mahalanobis. */
export function logGauss(x: number, y: number, mu: P2, c: Cov): number {
  const det = c[0] * c[2] - c[1] * c[1];
  const dx = x - mu[0];
  const dy = y - mu[1];
  const q = (c[2] * dx * dx - 2 * c[1] * dx * dy + c[0] * dy * dy) / det;
  return -0.5 * (2 * LOG2PI + Math.log(det) + q);
}

/** Cuadrado de la distancia de Mahalanobis. */
export function mahal2(x: number, y: number, mu: P2, c: Cov): number {
  const det = c[0] * c[2] - c[1] * c[1];
  const dx = x - mu[0];
  const dy = y - mu[1];
  return (c[2] * dx * dx - 2 * c[1] * dx * dy + c[0] * dy * dy) / det;
}

export function logsumexp(a: ArrayLike<number>, m: number, off = 0): number {
  let mx = -Infinity;
  for (let k = 0; k < m; k++) if (a[off + k] > mx) mx = a[off + k];
  if (!Number.isFinite(mx)) return mx;
  let s = 0;
  for (let k = 0; k < m; k++) s += Math.exp(a[off + k] - mx);
  return mx + Math.log(s);
}

/**
 * Paso E en log-espacio: responsabilidades (n x K) y log-verosimilitud total de la muestra con los parámetros dados.
 */
export function eStep(X: ArrayLike<number>, n: number, g: Gmm): { resp: Float64Array; ll: number } {
  const K = g.pi.length;
  const resp = new Float64Array(n * K);
  const lp = new Float64Array(K);
  let ll = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < K; k++) lp[k] = Math.log(g.pi[k]) + logGauss(X[2 * i], X[2 * i + 1], g.mu[k], g.cov[k]);
    const lse = logsumexp(lp, K);
    ll += lse;
    for (let k = 0; k < K; k++) resp[i * K + k] = Math.exp(lp[k] - lse);
  }
  return { resp, ll };
}

/** Log-verosimilitud total de una muestra bajo una mezcla (sin calcular responsabilidades). */
export function logLik(X: ArrayLike<number>, n: number, g: Gmm): number {
  const K = g.pi.length;
  const lp = new Float64Array(K);
  let ll = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < K; k++) lp[k] = Math.log(g.pi[k]) + logGauss(X[2 * i], X[2 * i + 1], g.mu[k], g.cov[k]);
    ll += logsumexp(lp, K);
  }
  return ll;
}

/** Paso M: pesos, medias y covarianzas con las responsabilidades dadas, para el tipo de covarianza elegido. */
export function mStep(X: ArrayLike<number>, n: number, resp: ArrayLike<number>, K: number, type: CovType, reg = 1e-6): Gmm {
  const Nk = new Float64Array(K);
  const mu: P2[] = [];
  const S: Cov[] = [];
  for (let k = 0; k < K; k++) {
    let nk = 0;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
      const r = resp[i * K + k];
      nk += r;
      sx += r * X[2 * i];
      sy += r * X[2 * i + 1];
    }
    nk += 10 * EPS;
    Nk[k] = nk;
    const mx = sx / nk;
    const my = sy / nk;
    mu.push([mx, my]);
    let a = 0;
    let b = 0;
    let c = 0;
    for (let i = 0; i < n; i++) {
      const r = resp[i * K + k];
      const dx = X[2 * i] - mx;
      const dy = X[2 * i + 1] - my;
      a += r * dx * dx;
      b += r * dx * dy;
      c += r * dy * dy;
    }
    S.push([a / nk, b / nk, c / nk]);
  }
  let cov: Cov[];
  if (type === 'full') cov = S.map((s) => [s[0] + reg, s[1], s[2] + reg]);
  else if (type === 'diag') cov = S.map((s) => [s[0] + reg, 0, s[2] + reg]);
  else if (type === 'spherical') cov = S.map((s) => [(s[0] + s[2]) / 2 + reg, 0, (s[0] + s[2]) / 2 + reg]);
  else {
    let a = 0;
    let b = 0;
    let c = 0;
    let tot = 0;
    for (let k = 0; k < K; k++) {
      a += Nk[k] * S[k][0];
      b += Nk[k] * S[k][1];
      c += Nk[k] * S[k][2];
      tot += Nk[k];
    }
    const t: Cov = [a / tot + reg, b / tot, c / tot + reg];
    cov = S.map(() => [t[0], t[1], t[2]]);
  }
  const tot = Nk.reduce((s, v) => s + v, 0);
  return { pi: Array.from(Nk, (v) => v / tot), mu, cov };
}

export interface EmFrame {
  g: Gmm;
  /** log-verosimilitud media por punto de los parámetros g */
  ll: number;
  resp: Float64Array;
}

export interface EmRun {
  /** frames[t] = parámetros tras t iteraciones, con las responsabilidades y la log-verosimilitud en ESOS parámetros */
  frames: EmFrame[];
  converged: boolean;
  iters: number;
}

/**
 * EM completo (con fixedVar, la covarianza queda fija en fixedVar·I y solo se reestiman pesos y medias): se detiene cuando la log-verosimilitud media sube menos de tol entre dos iteraciones o al llegar a maxIter.
 */
export function emRun(X: ArrayLike<number>, n: number, init: Gmm, type: CovType, opt: { reg?: number; maxIter?: number; tol?: number; fixedVar?: number } = {}): EmRun {
  const reg = opt.reg ?? 1e-6;
  const maxIter = opt.maxIter ?? 100;
  const tol = opt.tol ?? 1e-6;
  const K = init.pi.length;
  let g = init;
  const frames: EmFrame[] = [];
  let prev = -Infinity;
  let converged = false;
  for (let t = 0; t <= maxIter; t++) {
    const { resp, ll } = eStep(X, n, g);
    const m = ll / n;
    frames.push({ g, ll: m, resp });
    if (Math.abs(m - prev) < tol) {
      converged = true;
      break;
    }
    prev = m;
    if (t === maxIter) break;
    g = mStep(X, n, resp, K, type, reg);
    if (opt.fixedVar !== undefined) g = { ...g, cov: g.cov.map(() => [opt.fixedVar as number, 0, opt.fixedVar as number] as Cov) };
  }
  return { frames, converged, iters: frames.length - 1 };
}

/* ------------------------------------------------------------------ */
/* k-means                                                             */
/* ------------------------------------------------------------------ */

const d2 = (X: ArrayLike<number>, i: number, c: P2) => (X[2 * i] - c[0]) ** 2 + (X[2 * i + 1] - c[1]) ** 2;

/** Siembra k-means++ (Arthur y Vassilvitskii): cada centro nuevo se elige con probabilidad proporcional a D(x)^2. */
export function kmeansPP(X: ArrayLike<number>, n: number, K: number, r: Rng): P2[] {
  const first = Math.min(n - 1, Math.floor(r.uniform() * n));
  const C: P2[] = [[X[2 * first], X[2 * first + 1]]];
  const D = new Float64Array(n).fill(Infinity);
  while (C.length < K) {
    const last = C[C.length - 1];
    let tot = 0;
    for (let i = 0; i < n; i++) {
      D[i] = Math.min(D[i], d2(X, i, last));
      tot += D[i];
    }
    let u = r.uniform() * tot;
    let pick = n - 1;
    for (let i = 0; i < n; i++) {
      u -= D[i];
      if (u <= 0) {
        pick = i;
        break;
      }
    }
    C.push([X[2 * pick], X[2 * pick + 1]]);
  }
  return C;
}

export interface LloydRun {
  /** centroides tras cada iteración (el primero es la siembra) */
  paths: P2[][];
  z: Int32Array;
  iters: number;
}

/** Lloyd completo desde unos centroides dados, guardando la trayectoria. */
export function lloyd(X: ArrayLike<number>, n: number, C0: P2[], maxIter = 100): LloydRun {
  const K = C0.length;
  let C = C0.map((c) => [c[0], c[1]] as P2);
  const paths: P2[][] = [C.map((c) => [c[0], c[1]] as P2)];
  const z = new Int32Array(n).fill(-1);
  let iters = 0;
  for (let t = 0; t < maxIter; t++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < K; k++) {
        const v = d2(X, i, C[k]);
        if (v < bd) {
          bd = v;
          best = k;
        }
      }
      if (best !== z[i]) changed = true;
      z[i] = best;
    }
    if (!changed) break;
    const S = C.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      S[z[i]][0] += X[2 * i];
      S[z[i]][1] += X[2 * i + 1];
      S[z[i]][2] += 1;
    }
    C = C.map((c, k) => (S[k][2] > 0 ? ([S[k][0] / S[k][2], S[k][1] / S[k][2]] as P2) : c));
    paths.push(C.map((c) => [c[0], c[1]] as P2));
    iters++;
  }
  return { paths, z, iters };
}

/** Inicialización estándar de un GMM: k-means++ y Lloyd, y las asignaciones duras como responsabilidades del primer paso M. */
export function initFromKmeans(X: ArrayLike<number>, n: number, K: number, type: CovType, r: Rng, reg = 1e-6): Gmm {
  const run = lloyd(X, n, kmeansPP(X, n, K, r), 50);
  const resp = new Float64Array(n * K);
  for (let i = 0; i < n; i++) resp[i * K + run.z[i]] = 1;
  return mStep(X, n, resp, K, type, reg);
}

/** Mezcla inicial con medias dadas, covarianzas esféricas de varianza s2 y pesos iguales. */
export function initFromMeans(mu: P2[], s2: number): Gmm {
  const K = mu.length;
  return { pi: mu.map(() => 1 / K), mu: mu.map((m) => [m[0], m[1]] as P2), cov: mu.map(() => [s2, 0, s2] as Cov) };
}

/** Mejor de varias siembras k-means++ (por log-verosimilitud final). */
export function bestOfRuns(X: ArrayLike<number>, n: number, K: number, type: CovType, r: Rng, runs: number, opt: { reg?: number; maxIter?: number; tol?: number } = {}): { best: EmRun; all: EmRun[] } {
  const all: EmRun[] = [];
  let best: EmRun | null = null;
  for (let i = 0; i < runs; i++) {
    const run = emRun(X, n, initFromKmeans(X, n, K, type, r, opt.reg), type, opt);
    all.push(run);
    if (!best || run.frames[run.frames.length - 1].ll > best.frames[best.frames.length - 1].ll) best = run;
  }
  return { best: best as EmRun, all };
}

/* ------------------------------------------------------------------ */
/* Geometría y datos                                                   */
/* ------------------------------------------------------------------ */

/** Autovalores (mayor primero) y ángulo del autovector mayor de una covarianza 2x2. */
export function eig2sym(c: Cov): { l1: number; l2: number; ang: number } {
  const m = (c[0] + c[2]) / 2;
  const dd = Math.hypot((c[0] - c[2]) / 2, c[1]);
  return { l1: m + dd, l2: Math.max(0, m - dd), ang: 0.5 * Math.atan2(2 * c[1], c[0] - c[2]) };
}

/** Puntos de la elipse de Mahalanobis {x: (x-mu)^T cov^{-1} (x-mu) = r^2}. */
export function ellipse(mu: P2, c: Cov, r: number, m = 64): P2[] {
  const { l1, l2, ang } = eig2sym(c);
  const a = r * Math.sqrt(l1);
  const b = r * Math.sqrt(l2);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const out: P2[] = [];
  for (let j = 0; j <= m; j++) {
    const t = (2 * Math.PI * j) / m;
    const u = a * Math.cos(t);
    const v = b * Math.sin(t);
    out.push([mu[0] + ca * u - sa * v, mu[1] + sa * u + ca * v]);
  }
  return out;
}

/** Covarianza de eje mayor sx, menor sy, girada un ángulo (en radianes). */
export function covFrom(sx: number, sy: number, ang: number): Cov {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const a = sx * sx;
  const b = sy * sy;
  return [a * c * c + b * s * s, (a - b) * c * s, a * s * s + b * c * c];
}

/** Muestra de una mezcla gaussiana por muestreo ancestral: z ~ pi y x | z ~ N(mu_z, cov_z). Devuelve también z. */
export function sampleGmm(g: Gmm, n: number, r: Rng): { X: Float64Array; z: Int32Array } {
  const X = new Float64Array(2 * n);
  const z = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let u = r.uniform();
    let k = 0;
    while (k < g.pi.length - 1 && u > g.pi[k]) {
      u -= g.pi[k];
      k++;
    }
    z[i] = k;
    const c = g.cov[k];
    const l11 = Math.sqrt(c[0]);
    const l21 = c[1] / l11;
    const l22 = Math.sqrt(Math.max(1e-12, c[2] - l21 * l21));
    const e1 = r.normal();
    const e2 = r.normal();
    X[2 * i] = g.mu[k][0] + l11 * e1;
    X[2 * i + 1] = g.mu[k][1] + l21 * e1 + l22 * e2;
  }
  return { X, z };
}

/** Dos lunas entrelazadas con ruido gaussiano (modelo explícito: semicircunferencias de radio 1 desplazadas). */
export function moons(n: number, noise: number, r: Rng): { X: Float64Array; z: Int32Array } {
  const X = new Float64Array(2 * n);
  const z = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = i % 2;
    const t = Math.PI * r.uniform();
    X[2 * i] = (k === 0 ? Math.cos(t) : 1 - Math.cos(t)) + r.normal(0, noise);
    X[2 * i + 1] = (k === 0 ? Math.sin(t) : 0.5 - Math.sin(t)) + r.normal(0, noise);
    z[i] = k;
  }
  return { X, z };
}

/** Color de una mezcla de colores de componente ponderada por las responsabilidades (color-mix anidado, en sRGB). */
export function mixColor(w: ArrayLike<number>, off: number, K: number, palette: string[]): string {
  let col = palette[0];
  let acc = w[off];
  for (let k = 1; k < K; k++) {
    const wk = w[off + k];
    if (wk <= 1e-4) continue;
    const tot = acc + wk;
    if (acc <= 1e-4) {
      col = palette[k];
      acc = wk;
      continue;
    }
    col = `color-mix(in srgb, ${col} ${Math.round((acc / tot) * 100)}%, ${palette[k]})`;
    acc = tot;
  }
  return col;
}

/** Entropía (en nats) de una fila de responsabilidades. */
export function rowEntropy(resp: ArrayLike<number>, i: number, K: number): number {
  let h = 0;
  for (let k = 0; k < K; k++) {
    const p = resp[i * K + k];
    if (p > 1e-300) h -= p * Math.log(p);
  }
  return h;
}
