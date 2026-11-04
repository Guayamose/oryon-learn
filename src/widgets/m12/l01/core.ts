/*
  Núcleo numérico de los interactivos de m12-l01 (sin React, sin dependencias): distancias, grafo de k vecinos,
  hubness, disimilitud de Gower, k-medoides, MDS clásico, TwoNN y Levina-Bickel. Todo es determinista: la
  aleatoriedad llega desde fuera con el generador con semilla del kit (rng).
*/

export interface Rng {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
  int: (lo: number, hi: number) => number;
}

/* ------------------------------------------------------------------ */
/* Estadísticos                                                        */
/* ------------------------------------------------------------------ */

export function mean(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
}

export function sd(a: ArrayLike<number>): number {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return Math.sqrt(s / a.length);
}

/** Asimetría muestral (momento estandarizado de orden 3, como scipy.stats.skew). */
export function skewness(a: ArrayLike<number>): number {
  const m = mean(a);
  const s = sd(a);
  if (s === 0) return 0;
  let t = 0;
  for (let i = 0; i < a.length; i++) t += ((a[i] - m) / s) ** 3;
  return t / a.length;
}

export function corr(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}

export function median(a: ArrayLike<number>): number {
  const s = Array.from(a).sort((x, y) => x - y);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]);
}

/** log Γ(x) (Lanczos, g = 7), para la densidad de la distribución chi. */
export function lgamma(x: number): number {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Densidad de U ~ chi_m. */
export function chiPdf(u: number, m: number): number {
  if (u <= 0) return 0;
  return Math.exp((m - 1) * Math.log(u) - (u * u) / 2 - (m / 2 - 1) * Math.LN2 - lgamma(m / 2));
}

/** E[U] para U ~ chi_m. */
export function chiMean(m: number): number {
  return Math.SQRT2 * Math.exp(lgamma((m + 1) / 2) - lgamma(m / 2));
}

/* ------------------------------------------------------------------ */
/* Distancias y k vecinos                                              */
/* ------------------------------------------------------------------ */

/** Matriz de distancias euclídeas n×n de los n puntos (filas de X, de dimensión d). */
export function pairwiseDist(X: Float64Array, n: number, d: number): Float64Array {
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    const oi = i * d;
    for (let j = i + 1; j < n; j++) {
      const oj = j * d;
      let s = 0;
      for (let t = 0; t < d; t++) {
        const u = X[oi + t] - X[oj + t];
        s += u * u;
      }
      const r = Math.sqrt(s);
      D[i * n + j] = r;
      D[j * n + i] = r;
    }
  }
  return D;
}

/** Índices de los k vecinos más próximos de cada fila (sin ella misma), ordenados de menor a mayor distancia. */
export function knnIndices(D: ArrayLike<number>, n: number, k: number): Int32Array {
  const out = new Int32Array(n * k);
  const bd = new Float64Array(k);
  const bi = new Int32Array(k);
  for (let i = 0; i < n; i++) {
    let cnt = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const v = D[i * n + j];
      if (cnt < k) {
        let p = cnt++;
        while (p > 0 && bd[p - 1] > v) {
          bd[p] = bd[p - 1];
          bi[p] = bi[p - 1];
          p--;
        }
        bd[p] = v;
        bi[p] = j;
      } else if (v < bd[k - 1]) {
        let p = k - 1;
        while (p > 0 && bd[p - 1] > v) {
          bd[p] = bd[p - 1];
          bi[p] = bi[p - 1];
          p--;
        }
        bd[p] = v;
        bi[p] = j;
      }
    }
    for (let t = 0; t < k; t++) out[i * k + t] = bi[t];
  }
  return out;
}

/** k-ocurrencias N_k(x): en cuántas listas de k vecinos aparece cada punto. */
export function kOccurrences(D: ArrayLike<number>, n: number, k: number): Int32Array {
  const idx = knnIndices(D, n, k);
  const N = new Int32Array(n);
  for (let t = 0; t < idx.length; t++) N[idx[t]]++;
  return N;
}

/** Escalado local (NICDM): d(x, y) / sqrt(mu_x mu_y), con mu_x la distancia media a los k vecinos de x. */
export function localScaling(D: ArrayLike<number>, n: number, k: number): Float64Array {
  const idx = knnIndices(D, n, k);
  const mu = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let t = 0; t < k; t++) s += D[i * n + idx[i * k + t]];
    mu[i] = s / k;
  }
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out[i * n + j] = i === j ? 0 : D[i * n + j] / Math.sqrt(mu[i] * mu[j]);
  return out;
}

/** Mutual proximity con la distribución empírica y supuesto de independencia: 1 - P(X > d_xy) P(Y > d_yx). */
export function mutualProximity(D: ArrayLike<number>, n: number): Float64Array {
  const P = new Float64Array(n * n);
  const row = new Float64Array(n - 1);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = 0; j < n; j++) if (j !== i) row[c++] = D[i * n + j];
    row.sort();
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const v = D[i * n + j];
      // número de distancias <= v (búsqueda binaria)
      let lo = 0;
      let hi = n - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (row[mid] <= v) lo = mid + 1;
        else hi = mid;
      }
      P[i * n + j] = 1 - lo / (n - 1);
    }
  }
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out[i * n + j] = i === j ? 0 : 1 - P[i * n + j] * P[j * n + i];
  return out;
}

/* ------------------------------------------------------------------ */
/* Gower, k-medoides, ARI y MDS (interactivo de los hosts)             */
/* ------------------------------------------------------------------ */

export const N_PORTS = 10;
export const PORT_NAMES = ['80', '443', '8080', '135', '445', '3389', '3306', '5432', '1433', '6379'];
export const ROLE_NAMES = ['web', 'puesto', 'base de datos'];

export interface Hosts {
  n: number;
  role: Int8Array;
  cpu: Float64Array;
  traffic: Float64Array;
  os: Int8Array;
  /** uniforme en [0, 1): el nivel de «sede» es floor(u * L) */
  sedeU: Float64Array;
  ports: Int8Array;
}

/**
 * Modelo generativo explícito de 60 hosts con tres papeles (20 de cada): web, puesto de trabajo y base de datos.
 * cpu ~ N(mu_papel, 11^2) con mu = 55, 25, 70; tráfico (log10 MB/día) ~ N(mu_papel, 0.38^2) con mu = 3.0, 1.6, 2.3;
 * so (Windows, Linux, macOS) con probabilidades por papel; sede uniforme e independiente del papel; 10 puertos con
 * probabilidad 0.55 en los tres que caracterizan al papel y 0.03 en los demás.
 */
export function makeHosts(rng: Rng, n = 60): Hosts {
  const role = new Int8Array(n);
  const cpu = new Float64Array(n);
  const traffic = new Float64Array(n);
  const os = new Int8Array(n);
  const sedeU = new Float64Array(n);
  const ports = new Int8Array(n * N_PORTS);
  const muCpu = [55, 25, 70];
  const muTr = [3.0, 1.6, 2.3];
  const pOs = [
    [0.15, 0.8, 0.05],
    [0.6, 0.1, 0.3],
    [0.1, 0.85, 0.05],
  ];
  for (let i = 0; i < n; i++) {
    const r = Math.floor((i * 3) / n);
    role[i] = r;
    cpu[i] = rng.normal(muCpu[r], 11);
    traffic[i] = rng.normal(muTr[r], 0.38);
    const u = rng.uniform();
    os[i] = u < pOs[r][0] ? 0 : u < pOs[r][0] + pOs[r][1] ? 1 : 2;
    sedeU[i] = rng.uniform();
    for (let p = 0; p < N_PORTS; p++) ports[i * N_PORTS + p] = rng.uniform() < (Math.floor(p / 3) === r && p < 9 ? 0.55 : 0.03) ? 1 : 0;
  }
  return { n, role, cpu, traffic, os, sedeU, ports };
}

export type GowerWeights = [number, number, number, number]; // numéricas, so, sede, puertos (peso por variable)
export const FAMILY_NAMES = ['numéricas (2)', 'sistema operativo', 'sede', 'puertos (10)'];

export interface GowerResult {
  D: Float64Array;
  /** parte de la varianza de la disimilitud que aporta cada familia; suma 1 */
  share: number[];
}

/**
 * Coeficiente de Gower sobre los hosts. d_ij = sum_k w_k delta_ijk d_ijk / sum_k w_k delta_ijk, con d numérica = |dif|/rango,
 * d categórica = 1[distintos] y d binaria = 1[distintos]; delta = 1 salvo en las binarias asimétricas, donde es 1[x_i o x_j].
 */
export function gowerHosts(h: Hosts, L: number, w: GowerWeights, asym: boolean): GowerResult {
  const n = h.n;
  const fam = 4;
  const num = new Float64Array(n * n * fam);
  const den = new Float64Array(n * n);
  const sede = new Int32Array(n);
  for (let i = 0; i < n; i++) sede[i] = Math.min(L - 1, Math.floor(h.sedeU[i] * L));
  const range = (a: Float64Array) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of a) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return hi - lo || 1;
  };
  const rc = range(h.cpu);
  const rt = range(h.traffic);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const at = i * n + j;
      num[at * fam] = w[0] * (Math.abs(h.cpu[i] - h.cpu[j]) / rc + Math.abs(h.traffic[i] - h.traffic[j]) / rt);
      let dn = 2 * w[0];
      num[at * fam + 1] = w[1] * (h.os[i] !== h.os[j] ? 1 : 0);
      dn += w[1];
      num[at * fam + 2] = w[2] * (sede[i] !== sede[j] ? 1 : 0);
      dn += w[2];
      let nb = 0;
      for (let p = 0; p < N_PORTS; p++) {
        const a = h.ports[i * N_PORTS + p];
        const b = h.ports[j * N_PORTS + p];
        const delta = asym ? (a || b ? 1 : 0) : 1;
        nb += delta * (a !== b ? 1 : 0);
        dn += w[3] * delta;
      }
      num[at * fam + 3] = w[3] * nb;
      den[at] = dn;
    }
  }
  const D = new Float64Array(n * n);
  const part = [new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n)];
  for (let at = 0; at < n * n; at++) {
    if (!den[at]) continue;
    for (let f = 0; f < fam; f++) {
      part[f][at] = num[at * fam + f] / den[at];
      D[at] += part[f][at];
    }
  }
  // reparto exacto de la varianza: Var(d) = sum_f Cov(c_f, d), con c_f la parte de d que aporta la familia f
  let md = 0;
  let cnt = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) (md += D[i * n + j]), cnt++;
  md /= cnt;
  let vd = 0;
  const cov = [0, 0, 0, 0];
  const mf = part.map((p) => {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += p[i * n + j];
    return s / cnt;
  });
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const dd = D[i * n + j] - md;
      vd += dd * dd;
      for (let f = 0; f < fam; f++) cov[f] += (part[f][i * n + j] - mf[f]) * dd;
    }
  const share = cov.map((c) => (vd > 0 ? c / vd : 0));
  return { D, share };
}

/** k-medoides determinista: inicialización voraz (BUILD) y alternancia asignar/recolocar hasta converger. */
export function kMedoids(D: ArrayLike<number>, n: number, k: number): { labels: Int32Array; medoids: number[] } {
  const rowSum = (i: number) => {
    let s = 0;
    for (let j = 0; j < n; j++) s += D[i * n + j];
    return s;
  };
  let first = 0;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const s = rowSum(i);
    if (s < best) (best = s), (first = i);
  }
  let med = [first];
  while (med.length < k) {
    let bj = -1;
    let bg = -1;
    for (let j = 0; j < n; j++) {
      if (med.includes(j)) continue;
      let g = 0;
      for (let i = 0; i < n; i++) {
        let cur = Infinity;
        for (const m of med) cur = Math.min(cur, D[i * n + m]);
        g += Math.max(cur - D[i * n + j], 0);
      }
      if (g > bg) (bg = g), (bj = j);
    }
    med.push(bj);
  }
  const labels = new Int32Array(n);
  const assign = () => {
    for (let i = 0; i < n; i++) {
      let bc = 0;
      let bv = Infinity;
      for (let c = 0; c < k; c++) {
        const v = D[i * n + med[c]];
        if (v < bv) (bv = v), (bc = c);
      }
      labels[i] = bc;
    }
  };
  for (let it = 0; it < 50; it++) {
    assign();
    const next: number[] = [];
    for (let c = 0; c < k; c++) {
      let bi = med[c];
      let bs = Infinity;
      for (let i = 0; i < n; i++) {
        if (labels[i] !== c) continue;
        let s = 0;
        for (let j = 0; j < n; j++) if (labels[j] === c) s += D[i * n + j];
        if (s < bs) (bs = s), (bi = i);
      }
      next.push(bi);
    }
    if (next.every((v, c) => v === med[c])) break;
    med = next;
  }
  assign();
  return { labels, medoids: med };
}

/** Índice de Rand ajustado entre dos particiones. */
export function adjustedRand(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  const tab = new Map<string, number>();
  const ra = new Map<number, number>();
  const rb = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const key = `${a[i]}|${b[i]}`;
    tab.set(key, (tab.get(key) ?? 0) + 1);
    ra.set(a[i], (ra.get(a[i]) ?? 0) + 1);
    rb.set(b[i], (rb.get(b[i]) ?? 0) + 1);
  }
  const c2 = (x: number) => (x * (x - 1)) / 2;
  let sij = 0;
  for (const v of tab.values()) sij += c2(v);
  let sa = 0;
  for (const v of ra.values()) sa += c2(v);
  let sb = 0;
  for (const v of rb.values()) sb += c2(v);
  const exp = (sa * sb) / c2(n);
  const max = 0.5 * (sa + sb);
  return max === exp ? 1 : (sij - exp) / (max - exp);
}

/** MDS clásico a 2 dimensiones por iteración de la potencia sobre la matriz de Gram doblemente centrada. */
export function classicalMds2(D: ArrayLike<number>, n: number): Float64Array {
  const B = new Float64Array(n * n);
  const rm = new Float64Array(n);
  let gm = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) rm[i] += D[i * n + j] ** 2 / n;
    gm += rm[i] / n;
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) B[i * n + j] = -0.5 * (D[i * n + j] ** 2 - rm[i] - rm[j] + gm);
  const out = new Float64Array(n * 2);
  const vecs: Float64Array[] = [];
  for (let c = 0; c < 2; c++) {
    let v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = Math.sin(1.3 * (i + 1) + 2.1 * c) + 0.01 * i;
    let lam = 0;
    for (let it = 0; it < 300; it++) {
      for (const u of vecs) {
        let dp = 0;
        for (let i = 0; i < n; i++) dp += v[i] * u[i];
        for (let i = 0; i < n; i++) v[i] -= dp * u[i];
      }
      const w = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = 0; j < n; j++) s += B[i * n + j] * v[j];
        w[i] = s;
      }
      let nr = 0;
      for (let i = 0; i < n; i++) nr += w[i] * w[i];
      nr = Math.sqrt(nr) || 1;
      lam = nr;
      for (let i = 0; i < n; i++) w[i] /= nr;
      v = w;
    }
    vecs.push(v);
    const s = Math.sqrt(Math.max(lam, 0));
    for (let i = 0; i < n; i++) out[2 * i + c] = v[i] * s;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Swiss roll, TwoNN y Levina-Bickel                                   */
/* ------------------------------------------------------------------ */

export const ROLL_N = 2000;
export const ROLL_HEIGHT = 21;

export interface RollBase {
  n: number;
  t: Float64Array;
  y: Float64Array;
  eps: Float64Array; // n × 3 normales estándar
  perm: Int32Array;
}

export function makeRollBase(rng: Rng, n = ROLL_N): RollBase {
  const t = new Float64Array(n);
  const y = new Float64Array(n);
  const eps = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    t[i] = 1.5 * Math.PI * (1 + 2 * rng.uniform());
    y[i] = ROLL_HEIGHT * rng.uniform();
    for (let c = 0; c < 3; c++) eps[i * 3 + c] = rng.normal();
  }
  const perm = new Int32Array(n);
  for (let i = 0; i < n; i++) perm[i] = i;
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  return { n, t, y, eps, perm };
}

/** Swiss roll de sklearn (x = t cos t, y = altura, z = t sin t) más ruido gaussiano isótropo de desviación sigma. */
export function rollPoints(b: RollBase, sigma: number): Float64Array {
  const X = new Float64Array(b.n * 3);
  for (let i = 0; i < b.n; i++) {
    X[i * 3] = b.t[i] * Math.cos(b.t[i]) + sigma * b.eps[i * 3];
    X[i * 3 + 1] = b.y[i] + sigma * b.eps[i * 3 + 1];
    X[i * 3 + 2] = b.t[i] * Math.sin(b.t[i]) + sigma * b.eps[i * 3 + 2];
  }
  return X;
}

/** Distancias al primer y al segundo vecino de cada punto de la lista idx (índices de filas de X, dimensión d). */
export function twoNeighbors(X: Float64Array, d: number, idx: ArrayLike<number>): { r1: Float64Array; r2: Float64Array } {
  const m = idx.length;
  const r1 = new Float64Array(m);
  const r2 = new Float64Array(m);
  for (let a = 0; a < m; a++) {
    let b1 = Infinity;
    let b2 = Infinity;
    const oa = idx[a] * d;
    for (let b = 0; b < m; b++) {
      if (b === a) continue;
      const ob = idx[b] * d;
      let s = 0;
      for (let t = 0; t < d; t++) {
        const u = X[oa + t] - X[ob + t];
        s += u * u;
      }
      if (s < b1) (b2 = b1), (b1 = s);
      else if (s < b2) b2 = s;
    }
    r1[a] = Math.sqrt(b1);
    r2[a] = Math.sqrt(b2);
  }
  return { r1, r2 };
}

export interface TwoNNFit {
  /** log mu y -log(1 - F) de los puntos ajustados */
  x: Float64Array;
  y: Float64Array;
  /** todos los log mu ordenados (para la regresión y el MLE) */
  dim: number;
  mle: number;
  meanR1: number;
  meanR2: number;
  n: number;
}

/** TwoNN sobre una lista de cocientes mu = r2/r1: regresión de -log(1 - F) sobre log mu por el origen, descartando el 10 % superior. */
export function twonnFromMu(mu: number[], discard = 0.1): { x: Float64Array; y: Float64Array; dim: number; mle: number } {
  const s = mu.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const N = s.length;
  const keep = Math.max(2, Math.floor((1 - discard) * N));
  const x = new Float64Array(keep);
  const y = new Float64Array(keep);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < keep; i++) {
    x[i] = Math.log(s[i]);
    y[i] = -Math.log(1 - (i + 1) / N);
    sxy += x[i] * y[i];
    sxx += x[i] * x[i];
  }
  let sl = 0;
  for (const v of s) sl += Math.log(v);
  return { x, y, dim: sxx > 0 ? sxy / sxx : NaN, mle: sl > 0 ? N / sl : NaN };
}

/** TwoNN «por submuestreo»: reparte la nube barajada en grupos de m puntos, calcula mu en cada grupo y junta todos los mu. */
export function twonnLevel(X: Float64Array, d: number, perm: Int32Array, m: number): TwoNNFit {
  const total = perm.length;
  const groups = Math.max(1, Math.floor(total / m));
  const mu: number[] = [];
  let s1 = 0;
  let s2 = 0;
  let c = 0;
  for (let g = 0; g < groups; g++) {
    const idx = perm.subarray(g * m, (g + 1) * m);
    const { r1, r2 } = twoNeighbors(X, d, idx);
    for (let a = 0; a < idx.length; a++) {
      if (r1[a] > 0) {
        mu.push(r2[a] / r1[a]);
        s1 += r1[a];
        s2 += r2[a];
        c++;
      }
    }
  }
  const f = twonnFromMu(mu);
  return { ...f, meanR1: s1 / c, meanR2: s2 / c, n: m };
}

/** Distancias ordenadas (sin el propio punto) desde cada punto de muestra a todos los de X, con sumas acumuladas de log T_j. */
export interface RadiusProfile {
  sorted: Float64Array[];
  cumLog: Float64Array[];
}

export function radiusProfile(X: Float64Array, n: number, d: number, sample: ArrayLike<number>): RadiusProfile {
  const sorted: Float64Array[] = [];
  const cumLog: Float64Array[] = [];
  for (let a = 0; a < sample.length; a++) {
    const oa = sample[a] * d;
    const row = new Float64Array(n - 1);
    let c = 0;
    for (let b = 0; b < n; b++) {
      if (b === sample[a]) continue;
      let s = 0;
      for (let t = 0; t < d; t++) {
        const u = X[oa + t] - X[b * d + t];
        s += u * u;
      }
      row[c++] = Math.sqrt(s);
    }
    row.sort();
    const cl = new Float64Array(n);
    for (let j = 0; j < n - 1; j++) cl[j + 1] = cl[j] + Math.log(Math.max(row[j], 1e-12));
    sorted.push(row);
    cumLog.push(cl);
  }
  return { sorted, cumLog };
}

/** Número de distancias estrictamente menores que R en una fila ordenada. */
export function countBelow(row: Float64Array, R: number): number {
  let lo = 0;
  let hi = row.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (row[mid] < R) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Levina-Bickel con radio fijo R: en cada punto, S_i = sum_{j<=N} log(R / T_j), con N los vecinos a distancia < R
 * (se exigen N >= 3). Dado N, m S_i ~ Gamma(N, 1), así que S_i / N es insesgado para 1/m: se promedian esos inversos
 * y se invierte la media, como proponen MacKay y Ghahramani. (Promediar S_i / (N - 1) sesgaría a la baja por (N - 1)/N,
 * un 25 % con 4 vecinos.)
 */
export function levinaBickelRadius(p: RadiusProfile, R: number): { dim: number; used: number; meanCount: number } {
  let sInv = 0;
  let used = 0;
  let cnt = 0;
  for (let a = 0; a < p.sorted.length; a++) {
    const N = countBelow(p.sorted[a], R);
    if (N < 3) continue;
    const S = N * Math.log(R) - p.cumLog[a][N];
    if (S <= 0) continue;
    sInv += S / N;
    cnt += N;
    used++;
  }
  return { dim: used ? used / sInv : NaN, used, meanCount: used ? cnt / used : 0 };
}
