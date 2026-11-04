/*
  Cálculo de los interactivos de m12-l07 (evaluar un clustering). Sin dependencias de React ni del DOM, para poder
  comprobarlo contra scikit-learn: distancias, k-means con k-means++ y semilla, silhouette, Davies-Bouldin,
  Calinski-Harabasz, tabla de contingencia, Rand, ARI, NMI, AMI (con el valor esperado de la información mutua bajo el
  modelo hipergeométrico), estadístico gap, estabilidad por bootstrap y enlace simple por árbol de expansión mínima.
*/

export type Pt = [number, number];

/** Interfaz mínima del generador del kit (rng): se pasa como argumento para no depender del kit. */
export interface Rand {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/* ------------------------------------------------------------------ */
/* Distancias y k-means                                                */
/* ------------------------------------------------------------------ */

const sq = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let t = 0; t < a.length; t++) s += (a[t] - b[t]) ** 2;
  return s;
};

/** Matriz n × n (fila a fila) de distancias euclídeas. */
export function pairDist(X: number[][]): Float64Array {
  const n = X.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d = Math.sqrt(sq(X[i], X[j]));
      D[i * n + j] = d;
      D[j * n + i] = d;
    }
  return D;
}

export interface KMeansResult {
  labels: number[];
  centers: number[][];
  inertia: number;
}

/** k-means de Lloyd con siembra k-means++; se queda con la menor inercia de `restarts` arranques. */
export function kmeans(X: number[][], k: number, uniform: () => number, restarts = 3, maxIter = 60): KMeansResult {
  const n = X.length;
  const dim = X[0].length;
  let best: KMeansResult = { labels: new Array(n).fill(0), centers: [X[0].slice()], inertia: Infinity };
  for (let r = 0; r < restarts; r++) {
    const C: number[][] = [X[Math.floor(uniform() * n)].slice()];
    const dmin = X.map((x) => sq(x, C[0]));
    while (C.length < k) {
      const tot = dmin.reduce((a, b) => a + b, 0);
      let u = uniform() * tot;
      let pick = n - 1;
      for (let i = 0; i < n; i++) {
        u -= dmin[i];
        if (u <= 0) {
          pick = i;
          break;
        }
      }
      if (tot <= 0) pick = Math.floor(uniform() * n);
      C.push(X[pick].slice());
      for (let i = 0; i < n; i++) dmin[i] = Math.min(dmin[i], sq(X[i], C[C.length - 1]));
    }
    const labels = new Array<number>(n).fill(-1);
    for (let it = 0; it < maxIter; it++) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        let bj = 0;
        let bd = Infinity;
        for (let j = 0; j < k; j++) {
          const dd = sq(X[i], C[j]);
          if (dd < bd) {
            bd = dd;
            bj = j;
          }
        }
        if (labels[i] !== bj) {
          labels[i] = bj;
          changed = true;
        }
      }
      const S = Array.from({ length: k }, () => new Array<number>(dim).fill(0));
      const cnt = new Array<number>(k).fill(0);
      for (let i = 0; i < n; i++) {
        cnt[labels[i]]++;
        for (let t = 0; t < dim; t++) S[labels[i]][t] += X[i][t];
      }
      for (let j = 0; j < k; j++) if (cnt[j] > 0) C[j] = S[j].map((s) => s / cnt[j]);
      if (!changed) break;
    }
    let inertia = 0;
    for (let i = 0; i < n; i++) inertia += sq(X[i], C[labels[i]]);
    if (inertia < best.inertia - 1e-12) best = { labels, centers: C.map((c) => c.slice()), inertia };
  }
  return best;
}

/** Asigna cada punto al centro más cercano. */
export function assign(X: number[][], C: number[][]): number[] {
  return X.map((x) => {
    let bj = 0;
    let bd = Infinity;
    for (let j = 0; j < C.length; j++) {
      const d = sq(x, C[j]);
      if (d < bd) {
        bd = d;
        bj = j;
      }
    }
    return bj;
  });
}

/** Reetiqueta a 0, 1, ... en orden de aparición. */
export function relabel(l: number[]): { labels: number[]; k: number } {
  const m = new Map<number, number>();
  const labels = l.map((x) => {
    if (!m.has(x)) m.set(x, m.size);
    return m.get(x)!;
  });
  return { labels, k: m.size };
}

/** Suma de cuadrados intra-cluster W de una partición. */
export function withinSS(X: number[][], labels: number[]): number {
  const { labels: l, k } = relabel(labels);
  const { C } = centroids(X, l, k);
  let w = 0;
  X.forEach((x, i) => (w += sq(x, C[l[i]])));
  return w;
}

/* ------------------------------------------------------------------ */
/* Índices internos                                                    */
/* ------------------------------------------------------------------ */

export interface SilhouetteResult {
  /** s(i) de cada punto */
  s: Float64Array;
  /** a(i): distancia media a los demás puntos de su cluster */
  a: Float64Array;
  /** b(i): menor distancia media a los puntos de otro cluster */
  b: Float64Array;
  /** cluster vecino que alcanza el mínimo de b(i) (-1 si solo hay un cluster) */
  nearest: Int32Array;
  mean: number;
}

/** Silhouette de Rousseeuw (1987) a partir de la matriz de distancias; s(i) = 0 si el cluster de i es unitario. */
export function silhouette(D: Float64Array, n: number, labels: number[]): SilhouetteResult {
  const { labels: l, k } = relabel(labels);
  const size = new Array<number>(k).fill(0);
  l.forEach((c) => size[c]++);
  const s = new Float64Array(n);
  const a = new Float64Array(n);
  const b = new Float64Array(n);
  const nearest = new Int32Array(n).fill(-1);
  const sums = new Float64Array(k);
  for (let i = 0; i < n; i++) {
    sums.fill(0);
    for (let j = 0; j < n; j++) sums[l[j]] += D[i * n + j];
    const own = l[i];
    a[i] = size[own] > 1 ? sums[own] / (size[own] - 1) : 0;
    let bi = Infinity;
    for (let c = 0; c < k; c++)
      if (c !== own && size[c] > 0) {
        const m = sums[c] / size[c];
        if (m < bi) {
          bi = m;
          nearest[i] = c;
        }
      }
    b[i] = bi === Infinity ? 0 : bi;
    s[i] = size[own] > 1 && k > 1 ? (b[i] - a[i]) / Math.max(a[i], b[i]) : 0;
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += s[i];
  return { s, a, b, nearest, mean: mean / n };
}

function centroids(X: number[][], l: number[], k: number) {
  const dim = X[0].length;
  const S = Array.from({ length: k }, () => new Array<number>(dim).fill(0));
  const cnt = new Array<number>(k).fill(0);
  X.forEach((x, i) => {
    cnt[l[i]]++;
    for (let t = 0; t < dim; t++) S[l[i]][t] += x[t];
  });
  return { C: S.map((s, j) => s.map((v) => v / cnt[j])), cnt };
}

/** Davies-Bouldin: media sobre clusters de max_j (S_i + S_j) / M_ij; S_i es la distancia media al centroide. Menor es mejor. */
export function daviesBouldin(X: number[][], labels: number[]): number {
  const { labels: l, k } = relabel(labels);
  if (k < 2) return NaN;
  const { C, cnt } = centroids(X, l, k);
  const S = new Array<number>(k).fill(0);
  X.forEach((x, i) => (S[l[i]] += Math.sqrt(sq(x, C[l[i]]))));
  for (let j = 0; j < k; j++) S[j] /= cnt[j];
  let tot = 0;
  for (let i = 0; i < k; i++) {
    let mx = 0;
    for (let j = 0; j < k; j++) if (j !== i) mx = Math.max(mx, (S[i] + S[j]) / Math.sqrt(sq(C[i], C[j])));
    tot += mx;
  }
  return tot / k;
}

/** Calinski-Harabasz: [B / (k - 1)] / [W / (n - k)]. Mayor es mejor. */
export function calinskiHarabasz(X: number[][], labels: number[]): number {
  const { labels: l, k } = relabel(labels);
  const n = X.length;
  if (k < 2 || k >= n) return NaN;
  const { C, cnt } = centroids(X, l, k);
  const dim = X[0].length;
  const mu = new Array<number>(dim).fill(0);
  X.forEach((x) => x.forEach((v, t) => (mu[t] += v / n)));
  let B = 0;
  for (let j = 0; j < k; j++) B += cnt[j] * sq(C[j], mu);
  let W = 0;
  X.forEach((x, i) => (W += sq(x, C[l[i]])));
  return B / (k - 1) / (W / (n - k));
}

/* ------------------------------------------------------------------ */
/* Índices externos                                                    */
/* ------------------------------------------------------------------ */

export interface Contingency {
  M: number[][];
  rows: number[];
  cols: number[];
  n: number;
}

export function contingency(a: number[], b: number[]): Contingency {
  const ra = relabel(a);
  const rb = relabel(b);
  const M = Array.from({ length: ra.k }, () => new Array<number>(rb.k).fill(0));
  for (let i = 0; i < a.length; i++) M[ra.labels[i]][rb.labels[i]]++;
  return {
    M,
    rows: M.map((r) => r.reduce((p, q) => p + q, 0)),
    cols: Array.from({ length: rb.k }, (_, j) => M.reduce((s, r) => s + r[j], 0)),
    n: a.length,
  };
}

const c2 = (x: number) => (x * (x - 1)) / 2;

/** Índice de Rand: fracción de pares en los que las dos particiones coinciden. */
export function randIndex(ct: Contingency): number {
  const sij = ct.M.reduce((s, r) => s + r.reduce((p, q) => p + c2(q), 0), 0);
  const sa = ct.rows.reduce((s, x) => s + c2(x), 0);
  const sb = ct.cols.reduce((s, x) => s + c2(x), 0);
  const tot = c2(ct.n);
  return (tot + 2 * sij - sa - sb) / tot;
}

/** Índice de Rand ajustado (Hubert y Arabie, 1985). */
export function adjustedRand(ct: Contingency): number {
  const sij = ct.M.reduce((s, r) => s + r.reduce((p, q) => p + c2(q), 0), 0);
  const sa = ct.rows.reduce((s, x) => s + c2(x), 0);
  const sb = ct.cols.reduce((s, x) => s + c2(x), 0);
  const expct = (sa * sb) / c2(ct.n);
  const mx = (sa + sb) / 2;
  if (mx === expct) return 1;
  return (sij - expct) / (mx - expct);
}

export const ari = (a: number[], b: number[]) => adjustedRand(contingency(a, b));

const entropy = (counts: number[], n: number) => {
  let h = 0;
  for (const c of counts) if (c > 0) h -= (c / n) * Math.log(c / n);
  return h;
};

/** Información mutua (en nats) de la tabla de contingencia. */
export function mutualInfo(ct: Contingency): number {
  let mi = 0;
  ct.M.forEach((r, i) =>
    r.forEach((nij, j) => {
      if (nij > 0) mi += (nij / ct.n) * Math.log((ct.n * nij) / (ct.rows[i] * ct.cols[j]));
    }),
  );
  return mi;
}

let LF: Float64Array = new Float64Array(2);
function logFact(n: number): Float64Array {
  if (LF.length > n) return LF;
  const t = new Float64Array(Math.max(n + 1, 2 * LF.length));
  for (let i = 2; i < t.length; i++) t[i] = t[i - 1] + Math.log(i);
  LF = t;
  return LF;
}

/** Valor esperado de la información mutua bajo el modelo hipergeométrico (marginales fijas), Vinh, Epps y Bailey (2010). */
export function expectedMI(ct: Contingency): number {
  const N = ct.n;
  const lf = logFact(N);
  let e = 0;
  for (const a of ct.rows)
    for (const b of ct.cols) {
      const lo = Math.max(1, a + b - N);
      const hi = Math.min(a, b);
      for (let nij = lo; nij <= hi; nij++) {
        const lp = lf[a] + lf[N - a] + lf[b] + lf[N - b] - lf[N] - lf[nij] - lf[a - nij] - lf[b - nij] - lf[N - a - b + nij];
        e += (nij / N) * Math.log((N * nij) / (a * b)) * Math.exp(lp);
      }
    }
  return e;
}

/** NMI con normalización aritmética: I / ((H(U) + H(V)) / 2). */
export function nmi(ct: Contingency): number {
  const hu = entropy(ct.rows, ct.n);
  const hv = entropy(ct.cols, ct.n);
  const mean = (hu + hv) / 2;
  if (mean === 0) return 1;
  return mutualInfo(ct) / mean;
}

/** AMI con normalización aritmética: (I - E[I]) / (mean(H(U), H(V)) - E[I]). */
export function ami(ct: Contingency): number {
  const hu = entropy(ct.rows, ct.n);
  const hv = entropy(ct.cols, ct.n);
  const mean = (hu + hv) / 2;
  const e = expectedMI(ct);
  const den = mean - e;
  if (Math.abs(den) < 1e-15) return 1;
  return (mutualInfo(ct) - e) / den;
}

/* ------------------------------------------------------------------ */
/* Estadístico gap y estabilidad                                       */
/* ------------------------------------------------------------------ */

/** Caja envolvente de los datos. */
export function bbox(X: number[][]): { lo: number[]; hi: number[] } {
  const dim = X[0].length;
  const lo = new Array<number>(dim).fill(Infinity);
  const hi = new Array<number>(dim).fill(-Infinity);
  X.forEach((x) =>
    x.forEach((v, t) => {
      if (v < lo[t]) lo[t] = v;
      if (v > hi[t]) hi[t] = v;
    }),
  );
  return { lo, hi };
}

export interface GapResult {
  ks: number[];
  logW: number[];
  logWref: number[];
  gap: number[];
  s: number[];
  /** k elegido por la regla de una desviación típica: menor k con Gap(k) >= Gap(k+1) - s_{k+1} */
  khat: number;
}

/** Estadístico gap de Tibshirani, Walther y Hastie (2001) con referencia uniforme en la caja envolvente. */
export function gapStatistic(X: number[][], kMax: number, B: number, rand: Rand, restarts = 2): GapResult {
  const n = X.length;
  const dim = X[0].length;
  const { lo, hi } = bbox(X);
  const ks = Array.from({ length: kMax }, (_, i) => i + 1);
  const logW = ks.map((k) => Math.log(withinSS(X, kmeans(X, k, rand.uniform, restarts).labels)));
  const refs: number[][] = ks.map(() => []);
  for (let b = 0; b < B; b++) {
    const Z = Array.from({ length: n }, () => Array.from({ length: dim }, (_, t) => lo[t] + (hi[t] - lo[t]) * rand.uniform()));
    ks.forEach((k, i) => refs[i].push(Math.log(withinSS(Z, kmeans(Z, k, rand.uniform, restarts).labels))));
  }
  const logWref = refs.map((r) => r.reduce((a, c) => a + c, 0) / B);
  const sd = refs.map((r, i) => Math.sqrt(r.reduce((a, c) => a + (c - logWref[i]) ** 2, 0) / B));
  const s = sd.map((v) => v * Math.sqrt(1 + 1 / B));
  const gap = ks.map((_, i) => logWref[i] - logW[i]);
  let khat = kMax;
  for (let i = 0; i < kMax - 1; i++)
    if (gap[i] >= gap[i + 1] - s[i + 1]) {
      khat = ks[i];
      break;
    }
  return { ks, logW, logWref, gap, s, khat };
}

/**
 * Estabilidad por bootstrap: por cada réplica, dos remuestreos con reemplazo de los datos, k-means en cada uno, y los
 * centros se usan para etiquetar todos los puntos originales; se compara con el ARI. Devuelve la lista de ARI.
 */
export function bootstrapStability(X: number[][], k: number, R: number, rand: Rand, restarts = 2): number[] {
  const n = X.length;
  const out: number[] = [];
  for (let r = 0; r < R; r++) {
    const labs: number[][] = [];
    for (let t = 0; t < 2; t++) {
      const S = Array.from({ length: n }, () => X[Math.floor(rand.uniform() * n)]);
      labs.push(assign(X, kmeans(S, k, rand.uniform, restarts).centers));
    }
    out.push(ari(labs[0], labs[1]));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Enlace simple por árbol de expansión mínima (Prim)                  */
/* ------------------------------------------------------------------ */

export interface MstEdge {
  i: number;
  j: number;
  w: number;
}

/** Aristas del árbol de expansión mínima de una matriz de distancias, ordenadas por peso (y por índices en empates). */
export function mst(D: Float64Array, n: number): MstEdge[] {
  const inT = new Array<boolean>(n).fill(false);
  const dist = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const edges: MstEdge[] = [];
  dist[0] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let v = 0; v < n; v++) if (!inT[v] && (u < 0 || dist[v] < dist[u])) u = v;
    inT[u] = true;
    if (from[u] >= 0) edges.push({ i: from[u], j: u, w: dist[u] });
    for (let v = 0; v < n; v++)
      if (!inT[v] && D[u * n + v] < dist[v]) {
        dist[v] = D[u * n + v];
        from[v] = u;
      }
  }
  return edges.sort((p, q) => p.w - q.w || p.i - q.i || p.j - q.j);
}

/** Componentes que resultan de aplicar las `m` primeras aristas (ya ordenadas) del árbol de expansión mínima. */
export function cutMst(edges: MstEdge[], n: number, m: number): number[] {
  const par = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x])));
  for (let t = 0; t < Math.min(m, edges.length); t++) par[find(edges[t].i)] = find(edges[t].j);
  return relabel(Array.from({ length: n }, (_, i) => find(i))).labels;
}
