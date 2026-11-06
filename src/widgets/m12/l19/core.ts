/*
  Cálculo de los interactivos de m12-l19 (detección de anomalías), en TypeScript puro y sin dependencias para poder
  verificarlo contra scikit-learn: Mahalanobis, MCD (FastMCD con pasos C), GMM por EM, KDE, distancia al k-ésimo
  vecino, LOF, Isolation Forest, One-Class SVM (dual resuelto con SMO) y las métricas de evaluación.
  Toda la aleatoriedad entra por un generador con semilla (el rng del kit).
*/

export type Pt = [number, number];
export type Cov = [number, number, number]; // [sxx, sxy, syy]
export interface Rng {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
  int: (lo: number, hi: number) => number;
}

/* ------------------------------------------------------------------ */
/* Álgebra 2 × 2                                                       */
/* ------------------------------------------------------------------ */

export const det2c = (S: Cov) => S[0] * S[2] - S[1] * S[1];

export function meanCov(X: Pt[], idx?: number[]): { mu: Pt; S: Cov } {
  const ids = idx ?? X.map((_, i) => i);
  const n = ids.length;
  let mx = 0;
  let my = 0;
  for (const i of ids) {
    mx += X[i][0];
    my += X[i][1];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const i of ids) {
    const dx = X[i][0] - mx;
    const dy = X[i][1] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  return { mu: [mx, my], S: [sxx / n, sxy / n, syy / n] };
}

export function mahalaSq(x: Pt, mu: Pt, S: Cov): number {
  const d = det2c(S) || 1e-300;
  const dx = x[0] - mu[0];
  const dy = x[1] - mu[1];
  return (S[2] * dx * dx - 2 * S[1] * dx * dy + S[0] * dy * dy) / d;
}

/** Autovalores (l1 ≥ l2) y autovectores unitarios de una covarianza 2 × 2. */
export function eigenCov(S: Cov): { l1: number; l2: number; v1: Pt; v2: Pt; angle: number } {
  const a = S[0];
  const b = S[1];
  const c = S[2];
  const tr = a + c;
  const disc = Math.sqrt(Math.max(0, ((a - c) / 2) ** 2 + b * b));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(0, tr / 2 - disc);
  const angle = 0.5 * Math.atan2(2 * b, a - c);
  return { l1, l2, v1: [Math.cos(angle), Math.sin(angle)], v2: [-Math.sin(angle), Math.cos(angle)], angle };
}

/** Cuantil de una χ² con 2 grados de libertad: F(x) = 1 − e^{−x/2}. */
export const chi2q2 = (p: number) => -2 * Math.log(1 - p);

/* ------------------------------------------------------------------ */
/* MCD                                                                 */
/* ------------------------------------------------------------------ */

/** Factor de consistencia de la covarianza MCD bruta para p = 2 y fracción de soporte α = h/n. */
export function mcdFactor2(alpha: number): number {
  if (alpha >= 1) return 1;
  const x = chi2q2(alpha); // χ²_{2,α}
  const cdf4 = 1 - Math.exp(-x / 2) * (1 + x / 2); // P(χ²_4 ≤ x)
  return alpha / cdf4;
}

export interface McdFit {
  mu: Pt;
  S: Cov; // reponderada y corregida por consistencia
  raw: { mu: Pt; S: Cov; det: number };
  support: number[];
}

/** FastMCD simplificado: varios inicios con p + 1 puntos y pasos C hasta que el soporte no cambie. */
export function fitMcd(X: Pt[], hFrac: number, r: Rng, starts = 30): McdFit {
  const n = X.length;
  const h = Math.max(4, Math.min(n, Math.ceil(hFrac * n)));
  let best: { mu: Pt; S: Cov; det: number; idx: number[] } | null = null;
  const order = X.map((_, i) => i);
  for (let s = 0; s < starts; s++) {
    let idx: number[] = [];
    let est = { mu: [0, 0] as Pt, S: [1, 0, 1] as Cov };
    for (let tries = 0; tries < 20; tries++) {
      idx = [r.int(0, n - 1), r.int(0, n - 1), r.int(0, n - 1)];
      est = meanCov(X, idx);
      if (det2c(est.S) > 1e-12) break;
    }
    if (det2c(est.S) <= 1e-12) continue;
    let prev = '';
    let det = det2c(est.S);
    for (let it = 0; it < 40; it++) {
      const d2 = X.map((p) => mahalaSq(p, est.mu, est.S));
      order.sort((a, b) => d2[a] - d2[b]);
      idx = order.slice(0, h).sort((a, b) => a - b);
      const key = idx.join(',');
      est = meanCov(X, idx);
      det = det2c(est.S);
      if (key === prev || det <= 1e-14) break;
      prev = key;
    }
    if (det > 1e-14 && (!best || det < best.det)) best = { mu: est.mu, S: est.S, det, idx: [...idx] };
  }
  if (!best) {
    const e = meanCov(X);
    best = { mu: e.mu, S: e.S, det: det2c(e.S), idx: X.map((_, i) => i) };
  }
  const c = mcdFactor2(h / n);
  const Sraw: Cov = [best.S[0] * c, best.S[1] * c, best.S[2] * c];
  // reponderación: estimación clásica de los puntos con d² ≤ χ²_{2, 0.975} según el MCD bruto, con su factor de consistencia
  const cut = chi2q2(0.975);
  const keep: number[] = [];
  X.forEach((p, i) => {
    if (mahalaSq(p, best!.mu, Sraw) <= cut) keep.push(i);
  });
  let mu = best.mu;
  let S = Sraw;
  if (keep.length >= 4) {
    const e = meanCov(X, keep);
    const c2 = mcdFactor2(0.975);
    if (det2c(e.S) > 1e-14) {
      mu = e.mu;
      S = [e.S[0] * c2, e.S[1] * c2, e.S[2] * c2];
    }
  }
  return { mu, S, raw: { mu: best.mu, S: best.S, det: best.det }, support: best.idx };
}

/* ------------------------------------------------------------------ */
/* Detectores: todos devuelven score(x) (mayor = más anómalo) y las    */
/* puntuaciones de los puntos de entrenamiento                         */
/* ------------------------------------------------------------------ */

export interface Detector {
  score: (x: Pt) => number;
  train: number[];
}

const sq = (a: Pt, b: Pt) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

export function fitMahalanobis(X: Pt[]): Detector {
  const { mu, S } = meanCov(X);
  const score = (x: Pt) => mahalaSq(x, mu, S);
  return { score, train: X.map(score) };
}

export function fitMcdScore(X: Pt[], hFrac: number, r: Rng): Detector & { fit: McdFit } {
  const fit = fitMcd(X, hFrac, r);
  const score = (x: Pt) => mahalaSq(x, fit.mu, fit.S);
  return { score, train: X.map(score), fit };
}

function logsumexp(v: number[]): number {
  let m = -Infinity;
  for (const a of v) if (a > m) m = a;
  if (!isFinite(m)) return m;
  let s = 0;
  for (const a of v) s += Math.exp(a - m);
  return m + Math.log(s);
}

export function fitKde(X: Pt[], bw: number): Detector {
  const n = X.length;
  const c = -Math.log(n) - Math.log(2 * Math.PI * bw * bw);
  const score = (x: Pt) => {
    const t: number[] = new Array(n);
    for (let i = 0; i < n; i++) t[i] = -sq(x, X[i]) / (2 * bw * bw);
    return -(c + logsumexp(t));
  };
  return { score, train: X.map(score) };
}

type GmmFit = Detector & { means: Pt[]; covs: Cov[]; weights: number[]; loglik: number };

function gmmOnce(X: Pt[], K: number, r: Rng, iters: number): GmmFit {
  const n = X.length;
  // inicio kmeans++
  const means: Pt[] = [X[r.int(0, n - 1)]];
  while (means.length < K) {
    const d = X.map((p) => Math.min(...means.map((m) => sq(p, m))));
    const tot = d.reduce((a, b) => a + b, 0);
    let u = r.uniform() * tot;
    let j = 0;
    for (; j < n - 1; j++) {
      u -= d[j];
      if (u <= 0) break;
    }
    means.push(X[j]);
  }
  const g = meanCov(X);
  let covs: Cov[] = means.map(() => [g.S[0] / K + 1e-3, 0, g.S[2] / K + 1e-3] as Cov);
  let w: number[] = means.map(() => 1 / K);
  const resp: number[][] = X.map(() => new Array(K).fill(0));
  const logp = (x: Pt, k: number) => {
    const S = covs[k];
    const dd = Math.max(det2c(S), 1e-12);
    return Math.log(w[k]) - Math.log(2 * Math.PI) - 0.5 * Math.log(dd) - 0.5 * mahalaSq(x, means[k], S);
  };
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      const lp = means.map((_, k) => logp(X[i], k));
      const l = logsumexp(lp);
      for (let k = 0; k < K; k++) resp[i][k] = Math.exp(lp[k] - l);
    }
    for (let k = 0; k < K; k++) {
      let nk = 0;
      let mx = 0;
      let my = 0;
      for (let i = 0; i < n; i++) {
        nk += resp[i][k];
        mx += resp[i][k] * X[i][0];
        my += resp[i][k] * X[i][1];
      }
      nk = Math.max(nk, 1e-9);
      mx /= nk;
      my /= nk;
      let sxx = 0;
      let sxy = 0;
      let syy = 0;
      for (let i = 0; i < n; i++) {
        const dx = X[i][0] - mx;
        const dy = X[i][1] - my;
        sxx += resp[i][k] * dx * dx;
        sxy += resp[i][k] * dx * dy;
        syy += resp[i][k] * dy * dy;
      }
      means[k] = [mx, my];
      covs[k] = [sxx / nk + 1e-3, sxy / nk, syy / nk + 1e-3];
      w[k] = nk / n;
    }
  }
  covs = covs.slice();
  const score = (x: Pt) => -logsumexp(means.map((_, k) => logp(x, k)));
  const train = X.map(score);
  return { score, train, means, covs, weights: w, loglik: -train.reduce((a, b) => a + b, 0) };
}

/** EM con `restarts` inicios (kmeans++) y se queda con el de mayor verosimilitud, como n_init de scikit-learn. */
export function fitGmm(X: Pt[], K: number, r: Rng, restarts = 5, iters = 100): GmmFit {
  let best: GmmFit | null = null;
  for (let s = 0; s < restarts; s++) {
    const f = gmmOnce(X, K, r, iters);
    if (!best || f.loglik > best.loglik) best = f;
  }
  return best as GmmFit;
}

/** Distancia al k-ésimo vecino; en los puntos de entrenamiento se excluye el propio punto. */
export function fitKnn(X: Pt[], k: number): Detector {
  const n = X.length;
  const kth = (x: Pt, skipSelf: boolean) => {
    const d: number[] = [];
    for (let i = 0; i < n; i++) d.push(Math.sqrt(sq(x, X[i])));
    d.sort((a, b) => a - b);
    return d[Math.min(n - 1, skipSelf ? k : k - 1)];
  };
  return { score: (x) => kth(x, false), train: X.map((x) => kth(x, true)) };
}

export function fitLof(X: Pt[], k: number): Detector & { kdist: number[]; lrd: number[] } {
  const n = X.length;
  const kk = Math.min(k, n - 1);
  const D: number[][] = X.map((a) => X.map((b) => Math.sqrt(sq(a, b))));
  const nbr: number[][] = [];
  const kdist: number[] = [];
  for (let i = 0; i < n; i++) {
    const o = Array.from({ length: n }, (_, j) => j)
      .filter((j) => j !== i)
      .sort((a, b) => D[i][a] - D[i][b]);
    nbr.push(o.slice(0, kk));
    kdist.push(D[i][o[kk - 1]]);
  }
  const lrd = X.map((_, i) => {
    let s = 0;
    for (const j of nbr[i]) s += Math.max(kdist[j], D[i][j]);
    return 1 / (s / kk + 1e-10);
  });
  const train = X.map((_, i) => {
    let s = 0;
    for (const j of nbr[i]) s += lrd[j];
    return s / kk / lrd[i];
  });
  const score = (x: Pt) => {
    const d = X.map((p) => Math.sqrt(sq(x, p)));
    const o = d.map((_, j) => j).sort((a, b) => d[a] - d[b]).slice(0, kk);
    let s = 0;
    let l = 0;
    for (const j of o) {
      s += Math.max(kdist[j], d[j]);
      l += lrd[j];
    }
    const lx = 1 / (s / kk + 1e-10);
    return l / kk / lx;
  };
  return { score, train, kdist, lrd };
}

/* ------------------------------------------------------------------ */
/* Isolation Forest                                                    */
/* ------------------------------------------------------------------ */

export interface ITNode {
  size: number;
  axis?: 0 | 1;
  val?: number;
  l?: ITNode;
  r?: ITNode;
}

/** c(n): longitud media de una búsqueda fallida en un árbol binario de búsqueda con n nodos. */
export const cFn = (n: number) => (n <= 1 ? 0 : n === 2 ? 1 : 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n);

function buildITree(X: Pt[], idx: number[], depth: number, maxDepth: number, r: Rng): ITNode {
  if (depth >= maxDepth || idx.length <= 1) return { size: idx.length };
  const lo: Pt = [Infinity, Infinity];
  const hi: Pt = [-Infinity, -Infinity];
  for (const i of idx) for (const a of [0, 1] as const) {
    if (X[i][a] < lo[a]) lo[a] = X[i][a];
    if (X[i][a] > hi[a]) hi[a] = X[i][a];
  }
  const cand = ([0, 1] as const).filter((a) => hi[a] > lo[a]);
  if (!cand.length) return { size: idx.length };
  const axis = cand[Math.floor(r.uniform() * cand.length)];
  const val = lo[axis] + r.uniform() * (hi[axis] - lo[axis]);
  const L: number[] = [];
  const R: number[] = [];
  for (const i of idx) (X[i][axis] < val ? L : R).push(i);
  return { size: idx.length, axis, val, l: buildITree(X, L, depth + 1, maxDepth, r), r: buildITree(X, R, depth + 1, maxDepth, r) };
}

export interface Cut {
  axis: 0 | 1;
  val: number;
  left: boolean; // el punto cae a la izquierda del corte
}

/** Camino de x por un árbol: los cortes y la longitud h(x) = profundidad + c(tamaño de la hoja). */
export function routeTree(t: ITNode, x: Pt): { cuts: Cut[]; leafSize: number; h: number } {
  const cuts: Cut[] = [];
  let node = t;
  while (node.l && node.r && node.axis !== undefined && node.val !== undefined) {
    const left = x[node.axis] < node.val;
    cuts.push({ axis: node.axis, val: node.val, left });
    node = left ? node.l : node.r;
  }
  return { cuts, leafSize: node.size, h: cuts.length + cFn(node.size) };
}

export interface IForest extends Detector {
  trees: ITNode[];
  subsamples: number[][];
  psi: number;
  hOf: (x: Pt) => number[];
  sOf: (meanH: number) => number;
}

export function fitIForest(X: Pt[], nTrees: number, psiReq: number, r: Rng): IForest {
  const n = X.length;
  const psi = Math.min(psiReq, n);
  const maxDepth = Math.ceil(Math.log2(Math.max(2, psi)));
  const trees: ITNode[] = [];
  const subsamples: number[][] = [];
  for (let t = 0; t < nTrees; t++) {
    const perm = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < psi; i++) {
      const j = r.int(i, n - 1);
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const idx = perm.slice(0, psi);
    subsamples.push(idx);
    trees.push(buildITree(X, idx, 0, maxDepth, r));
  }
  const cpsi = cFn(psi);
  const sOf = (m: number) => Math.pow(2, -m / cpsi);
  const hOf = (x: Pt) => trees.map((t) => routeTree(t, x).h);
  const score = (x: Pt) => {
    let s = 0;
    for (const t of trees) s += routeTree(t, x).h;
    return sOf(s / nTrees);
  };
  return { score, train: X.map(score), trees, subsamples, psi, hOf, sOf };
}

/* ------------------------------------------------------------------ */
/* One-Class SVM con núcleo RBF (formulación de libsvm: Σ α = ν n,     */
/* 0 ≤ α ≤ 1; decisión f(x) = Σ α_i k(x_i, x) − ρ)                     */
/* ------------------------------------------------------------------ */

export function fitOcsvm(X: Pt[], nu: number, gamma: number): Detector & { rho: number; alpha: number[]; nSv: number; nBound: number } {
  const n = X.length;
  const K = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) K[i * n + j] = K[j * n + i] = Math.exp(-gamma * sq(X[i], X[j]));
  const alpha = new Array(n).fill(0);
  let rest = nu * n;
  for (let i = 0; i < n && rest > 0; i++) {
    alpha[i] = Math.min(1, rest);
    rest -= alpha[i];
  }
  const G = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += K[i * n + j] * alpha[j];
    G[i] = s;
  }
  const eps = 1e-12;
  for (let it = 0; it < 20000; it++) {
    let iUp = -1;
    let gUp = -Infinity;
    let jLo = -1;
    let gLo = Infinity;
    for (let t = 0; t < n; t++) {
      if (alpha[t] > eps && G[t] > gUp) {
        gUp = G[t];
        iUp = t;
      }
      if (alpha[t] < 1 - eps && G[t] < gLo) {
        gLo = G[t];
        jLo = t;
      }
    }
    if (iUp < 0 || jLo < 0 || gUp - gLo < 1e-6) break;
    const q = K[iUp * n + iUp] + K[jLo * n + jLo] - 2 * K[iUp * n + jLo];
    const delta = Math.min((gUp - gLo) / Math.max(q, 1e-12), alpha[iUp], 1 - alpha[jLo]);
    alpha[iUp] -= delta;
    alpha[jLo] += delta;
    for (let t = 0; t < n; t++) G[t] += delta * (K[t * n + jLo] - K[t * n + iUp]);
  }
  let gHi = -Infinity;
  let gLow = Infinity;
  const free: number[] = [];
  for (let t = 0; t < n; t++) {
    if (alpha[t] > eps && G[t] > gHi) gHi = G[t];
    if (alpha[t] < 1 - eps && G[t] < gLow) gLow = G[t];
    if (alpha[t] > eps && alpha[t] < 1 - eps) free.push(G[t]);
  }
  const rho = free.length ? free.reduce((a, b) => a + b, 0) / free.length : (gHi + gLow) / 2;
  const sv = alpha.map((a, i) => (a > eps ? i : -1)).filter((i) => i >= 0);
  const decision = (x: Pt) => {
    let s = 0;
    for (const i of sv) s += alpha[i] * Math.exp(-gamma * sq(x, X[i]));
    return s - rho;
  };
  const score = (x: Pt) => -decision(x);
  return { score, train: X.map(score), rho, alpha, nSv: sv.length, nBound: alpha.filter((a) => a > 1 - eps).length };
}

/* ------------------------------------------------------------------ */
/* Métricas                                                            */
/* ------------------------------------------------------------------ */

export function rocAuc(score: number[], y: boolean[]): number {
  let pos = 0;
  let neg = 0;
  const idx = score.map((_, i) => i).sort((a, b) => score[a] - score[b]);
  let rankSum = 0;
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && score[idx[j + 1]] === score[idx[i]]) j++;
    const rank = (i + j) / 2 + 1;
    for (let t = i; t <= j; t++) if (y[idx[t]]) rankSum += rank;
    i = j + 1;
  }
  for (const v of y) v ? pos++ : neg++;
  if (!pos || !neg) return NaN;
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}

/** Precisión media (la definición de scikit-learn): Σ (R_n − R_{n−1}) P_n sobre umbrales distintos. */
export function averagePrecision(score: number[], y: boolean[]): number {
  const idx = score.map((_, i) => i).sort((a, b) => score[b] - score[a]);
  const P = y.filter(Boolean).length;
  if (!P) return NaN;
  let tp = 0;
  let seen = 0;
  let ap = 0;
  let prevR = 0;
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && score[idx[j + 1]] === score[idx[i]]) j++;
    for (let t = i; t <= j; t++) if (y[idx[t]]) tp++;
    seen = j + 1;
    const rec = tp / P;
    ap += (rec - prevR) * (tp / seen);
    prevR = rec;
    i = j + 1;
  }
  return ap;
}

export function precisionAtK(score: number[], y: boolean[], k: number): number {
  const idx = score.map((_, i) => i).sort((a, b) => score[b] - score[a]);
  let tp = 0;
  for (let i = 0; i < k; i++) if (y[idx[i]]) tp++;
  return tp / k;
}

/** Umbral que deja marcada una fracción `frac` de los valores (mayor = anómalo). */
export function quantileThreshold(v: number[], frac: number): number {
  const s = [...v].sort((a, b) => b - a);
  const k = Math.max(0, Math.min(s.length - 1, Math.round(frac * s.length) - 1));
  return frac <= 0 ? Infinity : (s[k] + (s[k + 1] ?? s[k] - 1e-9)) / 2;
}

/* ------------------------------------------------------------------ */
/* Datos del zoo                                                       */
/* ------------------------------------------------------------------ */

export interface ZooData {
  X: Pt[];
  y: boolean[]; // verdadera anomalía
  kind: ('denso' | 'disperso' | 'global' | 'local' | 'micro')[];
}

/**
 * Dos grupos de densidad muy distinta (uno compacto y otro disperso y alargado), 12 atípicos globales dispersos,
 * 2 atípicos locales pegados al grupo denso y un microgrupo de 6 puntos. Total: 260 puntos, 20 anomalías (7.7 %).
 */
export function zooData(r: Rng): ZooData {
  const X: Pt[] = [];
  const kind: ZooData['kind'] = [];
  const add = (p: Pt, k: ZooData['kind'][number]) => {
    X.push(p);
    kind.push(k);
  };
  for (let i = 0; i < 110; i++) add([-1.7 + r.normal(0, 0.28), 0.2 + r.normal(0, 0.28)], 'denso');
  for (let i = 0; i < 130; i++) {
    const a = r.normal(0, 1.0);
    const b = r.normal(0, 0.45);
    add([1.8 + 0.94 * a - 0.34 * b, 0.4 + 0.34 * a + 0.94 * b], 'disperso');
  }
  // atípicos globales: uniformes en la caja, lejos de todo
  while (kind.filter((k) => k === 'global').length < 12) {
    const p: Pt = [-4.4 + 8.8 * r.uniform(), -3.2 + 6.4 * r.uniform()];
    if (X.every((q, i) => kind[i] === 'global' || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.25) && Math.hypot(p[0] - 1.8, (p[1] - 0.4) / 0.6) > 3.2) add(p, 'global');
  }
  add([-1.7 + 1.15, 0.2 + 0.55], 'local');
  add([-1.7 - 0.2, 0.2 - 1.2], 'local');
  for (let i = 0; i < 6; i++) add([0.2 + r.normal(0, 0.07), -2.4 + r.normal(0, 0.07)], 'micro');
  return { X, kind, y: kind.map((k) => k !== 'denso' && k !== 'disperso') };
}

/* ------------------------------------------------------------------ */
/* Normal estándar: Φ (Abramowitz-Stegun 7.1.26) y Φ⁻¹ (Acklam)       */
/* ------------------------------------------------------------------ */

export function normCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

export function normInv(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
