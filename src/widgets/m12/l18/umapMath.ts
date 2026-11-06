/*
  Cálculos de UMAP y t-SNE para los interactivos de m12-l18.
*/

/**
  Ajuste de (a, b) en Φ(d) = 1/(1 + a d^{2b}) a ψ(d) = 1 si d < min_dist y exp(−(d − min_dist)/spread) si no, en 300
  puntos equiespaciados de [0, 3·spread], por mínimos cuadrados con Levenberg-Marquardt (lo que hace curve_fit en
  find_ab_params de umap-learn).
*/
export function fitAB(minDist: number, spread: number): { a: number; b: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let t = 0; t < 300; t++) {
    const x = (3 * spread * t) / 299;
    xs.push(x);
    ys.push(x < minDist ? 1 : Math.exp(-(x - minDist) / spread));
  }
  let a = 1;
  let b = 1;
  let lam = 1e-3;
  const sse = (a: number, b: number) => xs.reduce((s, x, t) => s + (1 / (1 + a * Math.pow(x, 2 * b)) - ys[t]) ** 2, 0);
  let cur = sse(a, b);
  for (let it = 0; it < 200; it++) {
    let jaa = 0;
    let jab = 0;
    let jbb = 0;
    let ga = 0;
    let gb = 0;
    for (let t = 0; t < xs.length; t++) {
      const x = xs[t];
      if (x === 0) continue;
      const p = Math.pow(x, 2 * b);
      const den = 1 + a * p;
      const r = 1 / den - ys[t];
      const da = -p / (den * den);
      const db = (-a * p * 2 * Math.log(x)) / (den * den);
      jaa += da * da;
      jab += da * db;
      jbb += db * db;
      ga += da * r;
      gb += db * r;
    }
    let improved = false;
    for (let tries = 0; tries < 20; tries++) {
      const A11 = jaa * (1 + lam);
      const A22 = jbb * (1 + lam);
      const det = A11 * A22 - jab * jab;
      const sa = -(A22 * ga - jab * gb) / det;
      const sb = -(A11 * gb - jab * ga) / det;
      const na = a + sa;
      const nb = b + sb;
      if (na > 0 && nb > 0) {
        const nv = sse(na, nb);
        if (nv < cur) {
          a = na;
          b = nb;
          const rel = (cur - nv) / (cur || 1);
          cur = nv;
          lam = Math.max(lam / 10, 1e-12);
          improved = true;
          if (rel < 1e-13) return { a, b };
          break;
        }
      }
      lam *= 10;
    }
    if (!improved) break;
  }
  return { a, b };
}

/** Objetivo efectivo de Damrich y Hamprecht: ν* = μ/(μ + r) con r = (d_i + d_j) m/(2n). */
export const nuStar = (mu: number, r: number) => mu / (mu + r);

/**
  t-SNE exacto con exageración ρ, como en el prototipo de la lección: gradiente sin el factor 4,
  G_i = Σ_j (ρ_t p_ij − w_ij/Z) w_ij (y_i − y_j) con w_ij = 1/(1 + ‖y_i − y_j‖²) y Z = Σ_{k≠l} w_kl;
  250 iteraciones de exageración temprana ρ_t = max(12, ρ) con momento 0.5 y después ρ_t = ρ con momento 0.8;
  tasa η = n/ρ_t (la regla learning_rate='auto' de openTSNE) y ganancias adaptativas (+0.2 si el gradiente cambia de signo, ×0.8 si no).
*/
export class TsneRun {
  n: number;
  P: Float64Array;
  rho: number;
  Y: Float64Array;
  upd: Float64Array;
  gains: Float64Array;
  it = 0;
  total: number;
  early: number;
  private W: Float64Array;
  constructor(P: Float64Array, n: number, init: [number, number][], rho: number, total = 750, early = 250) {
    this.P = P;
    this.n = n;
    this.rho = rho;
    this.total = total;
    this.early = early;
    this.Y = new Float64Array(2 * n);
    init.forEach((p, i) => {
      this.Y[2 * i] = p[0];
      this.Y[2 * i + 1] = p[1];
    });
    this.upd = new Float64Array(2 * n);
    this.gains = new Float64Array(2 * n).fill(1);
    this.W = new Float64Array(n * n);
  }
  get done() {
    return this.it >= this.total;
  }
  step(k: number) {
    const { n, P, Y, upd, gains, W } = this;
    const G = new Float64Array(2 * n);
    for (let s = 0; s < k && this.it < this.total; s++, this.it++) {
      const ex = this.it < this.early ? Math.max(12, this.rho) : this.rho;
      const eta = n / ex;
      const mom = this.it < this.early ? 0.5 : 0.8;
      let Z = 0;
      for (let i = 0; i < n; i++) {
        const xi = Y[2 * i];
        const yi = Y[2 * i + 1];
        for (let j = i + 1; j < n; j++) {
          const dx = xi - Y[2 * j];
          const dy = yi - Y[2 * j + 1];
          const w = 1 / (1 + dx * dx + dy * dy);
          W[i * n + j] = w;
          Z += 2 * w;
        }
      }
      G.fill(0);
      for (let i = 0; i < n; i++) {
        const xi = Y[2 * i];
        const yi = Y[2 * i + 1];
        for (let j = i + 1; j < n; j++) {
          const w = W[i * n + j];
          const f = (ex * P[i * n + j] - w / Z) * w;
          const fx = f * (xi - Y[2 * j]);
          const fy = f * (yi - Y[2 * j + 1]);
          G[2 * i] += fx;
          G[2 * i + 1] += fy;
          G[2 * j] -= fx;
          G[2 * j + 1] -= fy;
        }
      }
      let mx = 0;
      let my = 0;
      for (let c = 0; c < 2 * n; c++) {
        const g = G[c];
        gains[c] = Math.sign(g) !== Math.sign(upd[c]) ? gains[c] + 0.2 : gains[c] * 0.8;
        if (gains[c] < 0.01) gains[c] = 0.01;
        upd[c] = mom * upd[c] - eta * gains[c] * g;
        Y[c] += upd[c];
        if (c % 2 === 0) mx += Y[c] / n;
        else my += Y[c] / n;
      }
      for (let i = 0; i < n; i++) {
        Y[2 * i] -= mx;
        Y[2 * i + 1] -= my;
      }
    }
  }
  points(): [number, number][] {
    return Array.from({ length: this.n }, (_, i) => [this.Y[2 * i], this.Y[2 * i + 1]] as [number, number]);
  }
}

/* ------------------------------------------------------------------ */
/* Datos                                                               */
/* ------------------------------------------------------------------ */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodifica una incrustación 2D cuantizada a 12 bits por coordenada dentro de la caja bb = [x0, y0, x1, y1]. */
export function decodeEmb(s: string, bb: number[]): [number, number][] {
  const out: [number, number][] = [];
  const v = (k: number) => (B64.indexOf(s[k]) << 6) | B64.indexOf(s[k + 1]);
  for (let k = 0; k + 3 < s.length; k += 4) {
    out.push([bb[0] + (v(k) / 4095) * (bb[2] - bb[0]), bb[1] + (v(k + 2) / 4095) * (bb[3] - bb[1])]);
  }
  return out;
}

/** Dígitos de 8x8 en base 17 ('0' a 'g' son los niveles 0 a 16). */
export function decodeDigits(rows: string[]): number[][] {
  return rows.map((r) => Array.from(r, (c) => parseInt(c, 17)));
}

/* ------------------------------------------------------------------ */
/* Geometría y grafos                                                  */
/* ------------------------------------------------------------------ */

/** Matriz n x n de distancias euclídeas al cuadrado, en un Float64Array por filas. */
export function sqDists(X: ArrayLike<number>[]): Float64Array {
  const n = X.length;
  const d = X[0].length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let c = 0; c < d; c++) {
        const t = X[i][c] - X[j][c];
        s += t * t;
      }
      D[i * n + j] = s;
      D[j * n + i] = s;
    }
  }
  return D;
}

/** Los k vecinos más cercanos de cada punto (sin el propio punto), ordenados por distancia. */
export function knnFromD2(D2: Float64Array, n: number, k: number): number[][] {
  const out: number[][] = [];
  const idx = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    const row = idx.filter((j) => j !== i).sort((a, b) => D2[i * n + a] - D2[i * n + b] || a - b);
    out.push(row.slice(0, k));
  }
  return out;
}

export interface FuzzyRow {
  /** vecinos j (los n_neighbors − 1 más cercanos, sin el propio punto) */
  nbr: number[];
  /** distancias d(x_i, x_j) */
  dist: number[];
  rho: number;
  sigma: number;
  /** pesos dirigidos w_{j|i} = exp(−(d − ρ_i)/σ_i) */
  w: number[];
}

/**
  Fila del grafo difuso de UMAP, como umap-learn: con n_neighbors = k, los k − 1 vecinos distintos de i, ρ_i = distancia
  al más cercano y σ_i por bisección (64 pasos) hasta que Σ_j exp(−max(0, d_ij − ρ_i)/σ_i) = log2(k).
*/
export function fuzzyRow(dists: number[], nbr: number[], k: number): FuzzyRow {
  const rho = dists[0];
  const target = Math.log2(k);
  let lo = 0;
  let hi = Infinity;
  let sig = 1;
  for (let it = 0; it < 64; it++) {
    let s = 0;
    for (const d of dists) s += Math.exp(-Math.max(0, d - rho) / sig);
    if (Math.abs(s - target) < 1e-5) break;
    if (s > target) {
      hi = sig;
      sig = (lo + hi) / 2;
    } else {
      lo = sig;
      sig = hi === Infinity ? sig * 2 : (lo + hi) / 2;
    }
  }
  return { nbr, dist: dists, rho, sigma: sig, w: dists.map((d) => Math.exp(-Math.max(0, d - rho) / sig)) };
}

/** Grafo difuso completo: filas dirigidas y matriz simétrica densa μ = A + Aᵀ − A∘Aᵀ. */
export function fuzzyGraph(D2: Float64Array, n: number, k: number) {
  const nb = knnFromD2(D2, n, k - 1);
  const rows = nb.map((r, i) => fuzzyRow(r.map((j) => Math.sqrt(D2[i * n + j])), r, k));
  const A = new Float64Array(n * n);
  rows.forEach((r, i) => r.nbr.forEach((j, t) => (A[i * n + j] = r.w[t])));
  const Mu = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = A[i * n + j];
      const b = A[j * n + i];
      Mu[i * n + j] = a + b - a * b;
    }
  return { rows, A, Mu, nb };
}

/**
  Afinidades condicionales de t-SNE p_{j|i} con perplejidad dada (bisección en β = 1/(2s²) sobre todos los demás puntos).
  Devuelve la matriz densa dirigida y los anchos s_i.
*/
export function tsneConditional(D2: Float64Array, n: number, perp: number) {
  const Pc = new Float64Array(n * n);
  const s = new Float64Array(n);
  const H = Math.log(perp);
  for (let i = 0; i < n; i++) {
    let lo = 0;
    let hi = Infinity;
    let beta = 1;
    let dmin = Infinity;
    for (let j = 0; j < n; j++) if (j !== i) dmin = Math.min(dmin, D2[i * n + j]);
    for (let it = 0; it < 100; it++) {
      let sum = 0;
      let sd = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dd = D2[i * n + j] - dmin;
        const p = Math.exp(-dd * beta);
        sum += p;
        sd += dd * p;
      }
      const ent = Math.log(sum) + (beta * sd) / sum;
      if (Math.abs(ent - H) < 1e-6) break;
      if (ent > H) {
        lo = beta;
        beta = hi === Infinity ? beta * 2 : (lo + hi) / 2;
      } else {
        hi = beta;
        beta = (lo + hi) / 2;
      }
    }
    let sum = 0;
    for (let j = 0; j < n; j++) if (j !== i) sum += Math.exp(-(D2[i * n + j] - dmin) * beta);
    for (let j = 0; j < n; j++) if (j !== i) Pc[i * n + j] = Math.exp(-(D2[i * n + j] - dmin) * beta) / sum;
    s[i] = Math.sqrt(1 / (2 * beta));
  }
  return { Pc, s };
}

/** P simétrica de t-SNE: p_ij = (p_{j|i} + p_{i|j}) / (2n). */
export function symmetrizeTsne(Pc: Float64Array, n: number): Float64Array {
  const P = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P[i * n + j] = (Pc[i * n + j] + Pc[j * n + i]) / (2 * n);
  return P;
}

/** Dos primeras componentes principales (iteración de subespacio sobre la covarianza d x d). */
export function pca2(X: number[][]): [number, number][] {
  const n = X.length;
  const d = X[0].length;
  const mean = new Array(d).fill(0);
  for (const x of X) for (let c = 0; c < d; c++) mean[c] += x[c] / n;
  const C = Array.from({ length: d }, () => new Array(d).fill(0));
  for (const x of X)
    for (let a = 0; a < d; a++) {
      const xa = x[a] - mean[a];
      for (let b = a; b < d; b++) C[a][b] += xa * (x[b] - mean[b]);
    }
  for (let a = 0; a < d; a++) for (let b = 0; b < a; b++) C[a][b] = C[b][a];
  let V = [Array.from({ length: d }, (_, c) => 1 + ((c * 7) % 5)), Array.from({ length: d }, (_, c) => ((c * 3) % 4) - 1.5)];
  for (let it = 0; it < 300; it++) {
    V = V.map((v) => C.map((row) => row.reduce((s, cab, b) => s + cab * v[b], 0)));
    // Gram-Schmidt
    const n0 = Math.hypot(...V[0]);
    V[0] = V[0].map((x) => x / n0);
    const pr = V[0].reduce((s, x, c) => s + x * V[1][c], 0);
    V[1] = V[1].map((x, c) => x - pr * V[0][c]);
    const n1 = Math.hypot(...V[1]);
    V[1] = V[1].map((x) => x / n1);
  }
  return X.map((x) => [0, 1].map((k) => x.reduce((s, xc, c) => s + (xc - mean[c]) * V[k][c], 0)) as [number, number]);
}

/* ------------------------------------------------------------------ */
/* Métricas                                                            */
/* ------------------------------------------------------------------ */

/** Fracción media de los k vecinos de cada punto en `ref` que siguen entre sus k vecinos en Y. */
export function knnRecall(ref: number[][], Y: [number, number][], k: number): number {
  const n = Y.length;
  let acc = 0;
  const d = new Float64Array(n);
  const idx = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) d[j] = (Y[i][0] - Y[j][0]) ** 2 + (Y[i][1] - Y[j][1]) ** 2;
    d[i] = Infinity;
    const nb = idx.slice().sort((a, b) => d[a] - d[b]).slice(0, k);
    const set = new Set(ref[i].slice(0, k));
    acc += nb.filter((j) => set.has(j)).length / k;
  }
  return acc / n;
}

/** Correlación de Pearson entre las distancias por pares de dos incrustaciones 2D. */
export function distCorr(A: [number, number][], B: [number, number][]): number {
  const n = A.length;
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  let m = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = Math.hypot(A[i][0] - A[j][0], A[i][1] - A[j][1]);
      const b = Math.hypot(B[i][0] - B[j][0], B[i][1] - B[j][1]);
      sa += a;
      sb += b;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
      m++;
    }
  const cov = sab / m - (sa / m) * (sb / m);
  return cov / Math.sqrt((saa / m - (sa / m) ** 2) * (sbb / m - (sb / m) ** 2) || 1);
}

/** Cociente entre la distancia media entre centroides de clase y el radio medio de las clases. */
export function separation(Y: [number, number][], lab: number[], K: number): number {
  const cx = new Array(K).fill(0);
  const cy = new Array(K).fill(0);
  const cnt = new Array(K).fill(0);
  Y.forEach((p, i) => {
    cx[lab[i]] += p[0];
    cy[lab[i]] += p[1];
    cnt[lab[i]]++;
  });
  for (let c = 0; c < K; c++) {
    cx[c] /= cnt[c] || 1;
    cy[c] /= cnt[c] || 1;
  }
  let within = 0;
  Y.forEach((p, i) => (within += Math.hypot(p[0] - cx[lab[i]], p[1] - cy[lab[i]])));
  within /= Y.length;
  let between = 0;
  let m = 0;
  for (let a = 0; a < K; a++)
    for (let b = a + 1; b < K; b++) {
      between += Math.hypot(cx[a] - cx[b], cy[a] - cy[b]);
      m++;
    }
  return between / m / (within || 1);
}


/**
  Descenso por gradiente completo (sin muestreo) de L = Σ_{i<j} μ_ij (−log Φ_ij) + r_ij (−log(1 − Φ_ij)) con
  Φ = 1/(1 + d²) (a = b = 1) y ε = 0.001 en la repulsión, como en umap-learn. El gradiente de cada punto se recorta a
  [−4, 4] por coordenada y la tasa baja linealmente de 1 a 0 en `total` iteraciones.
*/
export class UmapFullRun {
  n: number;
  Mu: Float64Array;
  R: Float64Array;
  Y: Float64Array;
  it = 0;
  total: number;
  constructor(Mu: Float64Array, R: Float64Array, n: number, init: [number, number][], total = 500) {
    this.Mu = Mu;
    this.R = R;
    this.n = n;
    this.total = total;
    this.Y = new Float64Array(2 * n);
    init.forEach((p, i) => {
      this.Y[2 * i] = p[0];
      this.Y[2 * i + 1] = p[1];
    });
  }
  get done() {
    return this.it >= this.total;
  }
  step(k: number) {
    const { n, Mu, R, Y } = this;
    const G = new Float64Array(2 * n);
    for (let s = 0; s < k && this.it < this.total; s++, this.it++) {
      G.fill(0);
      for (let i = 0; i < n; i++) {
        const xi = Y[2 * i];
        const yi = Y[2 * i + 1];
        for (let j = i + 1; j < n; j++) {
          const dx = xi - Y[2 * j];
          const dy = yi - Y[2 * j + 1];
          const d2 = dx * dx + dy * dy;
          const q = 1 / (1 + d2);
          const c = 2 * Mu[i * n + j] * q - (2 * R[i * n + j] * q) / (0.001 + d2);
          G[2 * i] += c * dx;
          G[2 * i + 1] += c * dy;
          G[2 * j] -= c * dx;
          G[2 * j + 1] -= c * dy;
        }
      }
      const lr = 1 - this.it / this.total;
      for (let c = 0; c < 2 * n; c++) Y[c] -= lr * Math.max(-4, Math.min(4, G[c]));
    }
  }
  points(): [number, number][] {
    return Array.from({ length: this.n }, (_, i) => [this.Y[2 * i], this.Y[2 * i + 1]] as [number, number]);
  }
}
