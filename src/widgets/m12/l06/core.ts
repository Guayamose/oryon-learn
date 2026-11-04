/*
  Cálculo de los interactivos de m12-l06 (clustering espectral). Sin dependencias de React ni del DOM, para poder
  comprobarlo contra NumPy: autodescomposición simétrica densa (tridiagonalización de Householder y QL implícito, el
  par tred2/tql2 de EISPACK en la versión de JAMA), grafos de similitud, Laplacianos, k-means con k-means++ y semilla,
  índice de Rand ajustado, componentes conexas y alineación de Procrustes.
*/

export type Pt = [number, number];

/** Generador uniforme en [0, 1) con semilla (el del kit, mulberry32); se pasa como argumento para no depender del kit. */
export interface Rand {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/* ------------------------------------------------------------------ */
/* Autodescomposición simétrica densa                                  */
/* ------------------------------------------------------------------ */

export interface SymEig {
  /** autovalores en orden creciente */
  values: Float64Array;
  /** V[i][j] = componente i del autovector j (columnas ortonormales) */
  V: Float64Array[];
}

/** Autovalores y autovectores de una matriz simétrica n × n (fila a fila en A). Orden creciente. */
export function eigSym(A: ArrayLike<number>, n: number): SymEig {
  const V: Float64Array[] = [];
  for (let i = 0; i < n; i++) {
    const row = new Float64Array(n);
    for (let j = 0; j < n; j++) row[j] = A[i * n + j];
    V.push(row);
  }
  const d = new Float64Array(n);
  const e = new Float64Array(n);
  if (n === 1) return { values: Float64Array.from([V[0][0]]), V: [Float64Array.from([1])] };

  // tred2: reducción a forma tridiagonal por Householder, acumulando las transformaciones
  for (let j = 0; j < n; j++) d[j] = V[n - 1][j];
  for (let i = n - 1; i > 0; i--) {
    let scale = 0;
    let h = 0;
    for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
    if (scale === 0) {
      e[i] = d[i - 1];
      for (let j = 0; j < i; j++) {
        d[j] = V[i - 1][j];
        V[i][j] = 0;
        V[j][i] = 0;
      }
    } else {
      for (let k = 0; k < i; k++) {
        d[k] /= scale;
        h += d[k] * d[k];
      }
      let f = d[i - 1];
      let g = Math.sqrt(h);
      if (f > 0) g = -g;
      e[i] = scale * g;
      h -= f * g;
      d[i - 1] = f - g;
      for (let j = 0; j < i; j++) e[j] = 0;
      for (let j = 0; j < i; j++) {
        f = d[j];
        V[j][i] = f;
        g = e[j] + V[j][j] * f;
        for (let k = j + 1; k <= i - 1; k++) {
          g += V[k][j] * d[k];
          e[k] += V[k][j] * f;
        }
        e[j] = g;
      }
      f = 0;
      for (let j = 0; j < i; j++) {
        e[j] /= h;
        f += e[j] * d[j];
      }
      const hh = f / (h + h);
      for (let j = 0; j < i; j++) e[j] -= hh * d[j];
      for (let j = 0; j < i; j++) {
        f = d[j];
        g = e[j];
        for (let k = j; k <= i - 1; k++) V[k][j] -= f * e[k] + g * d[k];
        d[j] = V[i - 1][j];
        V[i][j] = 0;
      }
    }
    d[i] = h;
  }
  for (let i = 0; i < n - 1; i++) {
    V[n - 1][i] = V[i][i];
    V[i][i] = 1;
    const h = d[i + 1];
    if (h !== 0) {
      for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / h;
      for (let j = 0; j <= i; j++) {
        let g = 0;
        for (let k = 0; k <= i; k++) g += V[k][i + 1] * V[k][j];
        for (let k = 0; k <= i; k++) V[k][j] -= g * d[k];
      }
    }
    for (let k = 0; k <= i; k++) V[k][i + 1] = 0;
  }
  for (let j = 0; j < n; j++) {
    d[j] = V[n - 1][j];
    V[n - 1][j] = 0;
  }
  V[n - 1][n - 1] = 1;
  e[0] = 0;

  // tql2: QL implícito sobre la tridiagonal
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0;
  let tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n) {
      if (Math.abs(e[m]) <= eps * tst1) break;
      m++;
    }
    if (m > l) {
      let iter = 0;
      do {
        iter++;
        let g = d[l];
        let p = (d[l + 1] - g) / (2 * e[l]);
        let r = Math.hypot(p, 1);
        if (p < 0) r = -r;
        d[l] = e[l] / (p + r);
        d[l + 1] = e[l] * (p + r);
        const dl1 = d[l + 1];
        let h = g - d[l];
        for (let i = l + 2; i < n; i++) d[i] -= h;
        f += h;
        p = d[m];
        let c = 1;
        let c2 = c;
        let c3 = c;
        const el1 = e[l + 1];
        let s = 0;
        let s2 = 0;
        for (let i = m - 1; i >= l; i--) {
          c3 = c2;
          c2 = c;
          s2 = s;
          g = c * e[i];
          h = c * p;
          r = Math.hypot(p, e[i]);
          e[i + 1] = s * r;
          s = e[i] / r;
          c = p / r;
          p = c * d[i] - s * g;
          d[i + 1] = h + s * (c * g + s * d[i]);
          for (let k = 0; k < n; k++) {
            const vk = V[k];
            h = vk[i + 1];
            vk[i + 1] = s * vk[i] + c * h;
            vk[i] = c * vk[i] - s * h;
          }
        }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1 && iter < 60);
    }
    d[l] = d[l] + f;
    e[l] = 0;
  }
  // orden creciente
  for (let i = 0; i < n - 1; i++) {
    let k = i;
    let p = d[i];
    for (let j = i + 1; j < n; j++)
      if (d[j] < p) {
        k = j;
        p = d[j];
      }
    if (k !== i) {
      d[k] = d[i];
      d[i] = p;
      for (let j = 0; j < n; j++) {
        const t = V[j][i];
        V[j][i] = V[j][k];
        V[j][k] = t;
      }
    }
  }
  return { values: d, V };
}

/** Columna j de V como vector. */
export function column(V: Float64Array[], j: number): Float64Array {
  const out = new Float64Array(V.length);
  for (let i = 0; i < V.length; i++) out[i] = V[i][j];
  return out;
}

/** Signo determinista: la componente de mayor valor absoluto queda positiva (como hace scikit-learn). */
export function fixSign(v: Float64Array): Float64Array {
  let best = 0;
  for (let i = 1; i < v.length; i++) if (Math.abs(v[i]) > Math.abs(v[best])) best = i;
  if (v[best] < 0) for (let i = 0; i < v.length; i++) v[i] = -v[i];
  return v;
}

/* ------------------------------------------------------------------ */
/* Grafos de similitud                                                  */
/* ------------------------------------------------------------------ */

export function sqDists(pts: Pt[]): Float64Array {
  const n = pts.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const dx = pts[i][0] - pts[j][0];
      const dy = pts[i][1] - pts[j][1];
      D[i * n + j] = D[j * n + i] = dx * dx + dy * dy;
    }
  return D;
}

/** Índices de los k vecinos más cercanos de cada punto (sin contarse a sí mismo). */
export function knnLists(D2: Float64Array, n: number, k: number): number[][] {
  const out: number[][] = [];
  const idx = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    const others = idx.filter((j) => j !== i).sort((a, b) => D2[i * n + a] - D2[i * n + b] || a - b);
    out.push(others.slice(0, k));
  }
  return out;
}

export type GraphKind = 'knn' | 'mutual' | 'eps' | 'full';

export interface Graph {
  n: number;
  /** pesos densos, fila a fila (simétrica, diagonal nula) */
  W: Float64Array;
  /** aristas con peso positivo, i < j */
  edges: [number, number, number][];
  /** pares (i, j) con j entre los k vecinos de i pero i no entre los de j (solo para k vecinos) */
  asymmetric: number;
}

/**
 * Grafo de similitud con pesos gaussianos exp(-d^2 / (2 sigma^2)) sobre las aristas que conserva cada construcción:
 * k vecinos simétrico (i en kNN(j) o j en kNN(i)), k vecinos mutuo (y), epsilon-vecindad (d <= eps) o completo.
 */
export function buildGraph(D2: Float64Array, n: number, kind: GraphKind, opts: { k: number; eps: number; sigma: number }): Graph {
  const W = new Float64Array(n * n);
  const s2 = 2 * opts.sigma * opts.sigma;
  const edges: [number, number, number][] = [];
  let asymmetric = 0;
  const keep = new Uint8Array(n * n);
  if (kind === 'knn' || kind === 'mutual') {
    const L = knnLists(D2, n, Math.min(opts.k, n - 1));
    const inList = new Uint8Array(n * n);
    L.forEach((list, i) => list.forEach((j) => (inList[i * n + j] = 1)));
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const a = inList[i * n + j];
        const b = inList[j * n + i];
        if (a !== b) asymmetric++;
        if (kind === 'knn' ? a || b : a && b) keep[i * n + j] = 1;
      }
  } else if (kind === 'eps') {
    const e2 = opts.eps * opts.eps;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (D2[i * n + j] <= e2) keep[i * n + j] = 1;
  } else {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) keep[i * n + j] = 1;
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (keep[i * n + j]) {
        const w = Math.exp(-D2[i * n + j] / s2);
        if (w <= 0) continue;
        W[i * n + j] = W[j * n + i] = w;
        edges.push([i, j, w]);
      }
  return { n, W, edges, asymmetric };
}

/** Componentes conexas de un grafo con pesos positivos (búsqueda en anchura). */
export function components(W: Float64Array, n: number, tol = 0): { count: number; labels: number[] } {
  const labels = new Array<number>(n).fill(-1);
  let count = 0;
  for (let s = 0; s < n; s++) {
    if (labels[s] >= 0) continue;
    const q = [s];
    labels[s] = count;
    while (q.length) {
      const u = q.pop()!;
      for (let v = 0; v < n; v++)
        if (labels[v] < 0 && W[u * n + v] > tol) {
          labels[v] = count;
          q.push(v);
        }
    }
    count++;
  }
  return { count, labels };
}

/* ------------------------------------------------------------------ */
/* Laplacianos y espectro                                               */
/* ------------------------------------------------------------------ */

export interface Spectrum {
  degree: Float64Array;
  /** autovalores de L_sym = I - D^{-1/2} W D^{-1/2}, crecientes */
  values: Float64Array;
  /** los m primeros autovectores de L_sym (u_1, ..., u_m), signo fijado */
  U: Float64Array[];
  /** los mismos pasados a L_rw: v = D^{-1/2} u, normalizados a norma 1 */
  Vrw: Float64Array[];
}

/**
 * Espectro del Laplaciano simétrico normalizado. Un vértice aislado (grado 0) es una componente por sí solo: su fila de
 * L_sym se deja a cero, de modo que aporta un autovalor nulo con su indicadora como autovector.
 */
export function normalizedSpectrum(W: Float64Array, n: number, m: number): Spectrum {
  const degree = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += W[i * n + j];
    degree[i] = s;
  }
  const dih = Array.from(degree, (d) => (d > 0 ? 1 / Math.sqrt(d) : 0));
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = -dih[i] * W[i * n + j] * dih[j];
      L[i * n + j] = i === j ? (degree[i] > 0 ? 1 : 0) + v : v;
    }
  const { values, V } = eigSym(L, n);
  const U: Float64Array[] = [];
  const Vrw: Float64Array[] = [];
  for (let j = 0; j < Math.min(m, n); j++) {
    const u = fixSign(column(V, j));
    U.push(u);
    const v = new Float64Array(n);
    let nr = 0;
    for (let i = 0; i < n; i++) {
      v[i] = degree[i] > 0 ? u[i] * dih[i] : u[i];
      nr += v[i] * v[i];
    }
    nr = Math.sqrt(nr) || 1;
    for (let i = 0; i < n; i++) v[i] /= nr;
    Vrw.push(fixSign(v));
  }
  return { degree, values, U, Vrw };
}

/** Filas de [u_1 ... u_k] normalizadas a norma 1 (paso de Ng, Jordan y Weiss). Las filas nulas se dejan nulas. */
export function njwRows(U: Float64Array[], k: number): number[][] {
  const n = U[0].length;
  const rows: number[][] = [];
  for (let i = 0; i < n; i++) {
    const r = Array.from({ length: k }, (_, j) => U[j][i]);
    const nr = Math.hypot(...r);
    rows.push(nr > 1e-14 ? r.map((x) => x / nr) : r.map(() => 0));
  }
  return rows;
}

/* ------------------------------------------------------------------ */
/* k-means y validación                                                 */
/* ------------------------------------------------------------------ */

const sq = (a: number[], b: number[]) => {
  let s = 0;
  for (let t = 0; t < a.length; t++) s += (a[t] - b[t]) ** 2;
  return s;
};

/** k-means de Lloyd con siembra k-means++; se queda con la menor inercia de `restarts` arranques. */
export function kmeans(X: number[][], k: number, uniform: () => number, restarts = 6, maxIter = 100): { labels: number[]; inertia: number } {
  const n = X.length;
  let best: { labels: number[]; inertia: number } = { labels: new Array(n).fill(0), inertia: Infinity };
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
    const labels = new Array<number>(n).fill(0);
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
        if (labels[i] !== bj || it === 0) {
          if (labels[i] !== bj) changed = true;
          labels[i] = bj;
        }
      }
      const dim = X[0].length;
      const S = Array.from({ length: k }, () => new Array<number>(dim).fill(0));
      const cnt = new Array<number>(k).fill(0);
      for (let i = 0; i < n; i++) {
        cnt[labels[i]]++;
        for (let t = 0; t < dim; t++) S[labels[i]][t] += X[i][t];
      }
      for (let j = 0; j < k; j++) if (cnt[j] > 0) C[j] = S[j].map((s) => s / cnt[j]);
      if (!changed && it > 0) break;
    }
    let inertia = 0;
    for (let i = 0; i < n; i++) inertia += sq(X[i], C[labels[i]]);
    if (inertia < best.inertia - 1e-12) best = { labels, inertia };
  }
  return best;
}

/** Índice de Rand ajustado (Hubert y Arabie). */
export function ari(a: number[], b: number[]): number {
  const n = a.length;
  const ka = new Map<number, number>();
  const kb = new Map<number, number>();
  a.forEach((x) => ka.has(x) || ka.set(x, ka.size));
  b.forEach((x) => kb.has(x) || kb.set(x, kb.size));
  const M = Array.from({ length: ka.size }, () => new Array<number>(kb.size).fill(0));
  for (let i = 0; i < n; i++) M[ka.get(a[i])!][kb.get(b[i])!]++;
  const c2 = (x: number) => (x * (x - 1)) / 2;
  let sij = 0;
  M.forEach((row) => row.forEach((x) => (sij += c2(x))));
  const sa = M.reduce((s, row) => s + c2(row.reduce((p, q) => p + q, 0)), 0);
  let sb = 0;
  for (let j = 0; j < kb.size; j++) sb += c2(M.reduce((s, row) => s + row[j], 0));
  const expct = (sa * sb) / c2(n);
  const mx = (sa + sb) / 2;
  if (mx === expct) return 1;
  return (sij - expct) / (mx - expct);
}

/* ------------------------------------------------------------------ */
/* Cortes                                                               */
/* ------------------------------------------------------------------ */

export interface CutValues {
  cut: number;
  ratio: number;
  ncut: number;
  sizeA: number;
  volA: number;
}

/** cut(A, Ā), RatioCut y Ncut de la bipartición dada por `side` (true = A). Infinito si un lado queda vacío. */
export function cutValues(W: Float64Array, n: number, side: boolean[]): CutValues {
  let cut = 0;
  let volA = 0;
  let volB = 0;
  let sizeA = 0;
  for (let i = 0; i < n; i++) {
    let d = 0;
    for (let j = 0; j < n; j++) {
      d += W[i * n + j];
      if (side[i] && !side[j]) cut += W[i * n + j];
    }
    if (side[i]) {
      volA += d;
      sizeA++;
    } else volB += d;
  }
  const sizeB = n - sizeA;
  if (sizeA === 0 || sizeB === 0) return { cut: 0, ratio: Infinity, ncut: Infinity, sizeA, volA };
  return { cut, ratio: cut / sizeA + cut / sizeB, ncut: cut / volA + cut / volB, sizeA, volA };
}

/* ------------------------------------------------------------------ */
/* Álgebra pequeña                                                      */
/* ------------------------------------------------------------------ */

/** Norma de operador (espectral) de una matriz simétrica. */
export function opNormSym(A: Float64Array, n: number): number {
  const { values } = eigSym(A, n);
  return Math.max(Math.abs(values[0]), Math.abs(values[n - 1]));
}

/** ||sin Θ(U, Û)||_F para dos bases ortonormales de k columnas: sqrt(k - ||U^T Û||_F^2). */
export function sinThetaF(U: Float64Array[], Uh: Float64Array[]): number {
  const k = U.length;
  let s = 0;
  for (let a = 0; a < k; a++)
    for (let b = 0; b < k; b++) {
      let dot = 0;
      for (let i = 0; i < U[a].length; i++) dot += U[a][i] * Uh[b][i];
      s += dot * dot;
    }
  return Math.sqrt(Math.max(0, k - s));
}

/**
 * Rotación ortogonal Q (k × k) que minimiza ||Y Q - T||_F (Procrustes ortogonal): Q = A B^T con Y^T T = A Σ B^T.
 * Se obtiene de la autodescomposición de M^T M, con M = Y^T T.
 */
export function procrustes(Y: number[][], T: number[][]): number[][] {
  const k = Y[0].length;
  const M = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < Y.length; i++) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) M[a][b] += Y[i][a] * T[i][b];
  const MtM = new Float64Array(k * k);
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) for (let c = 0; c < k; c++) MtM[a * k + b] += M[c][a] * M[c][b];
  const { values, V } = eigSym(MtM, k);
  // columnas de B (autovectores de M^T M) y de A = M b / sigma, de mayor a menor valor singular
  const B: number[][] = [];
  const A: number[][] = [];
  for (let j = k - 1; j >= 0; j--) {
    const b = Array.from({ length: k }, (_, i) => V[i][j]);
    const s = Math.sqrt(Math.max(0, values[j]));
    const a = M.map((row) => row.reduce((acc, x, t) => acc + x * b[t], 0) / (s > 1e-12 ? s : 1));
    B.push(b);
    A.push(a);
  }
  // Gram-Schmidt sobre A por si algún valor singular es casi nulo
  for (let j = 0; j < k; j++) {
    for (let p = 0; p < j; p++) {
      const dot = A[j].reduce((acc, x, t) => acc + x * A[p][t], 0);
      A[j] = A[j].map((x, t) => x - dot * A[p][t]);
    }
    let nr = Math.hypot(...A[j]);
    if (nr < 1e-10) {
      A[j] = Array.from({ length: k }, (_, t) => (t === j ? 1 : 0));
      for (let p = 0; p < j; p++) {
        const dot = A[j].reduce((acc, x, t) => acc + x * A[p][t], 0);
        A[j] = A[j].map((x, t) => x - dot * A[p][t]);
      }
      nr = Math.hypot(...A[j]);
    }
    A[j] = A[j].map((x) => x / nr);
  }
  const Q = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) for (let j = 0; j < k; j++) Q[a][b] += A[j][a] * B[j][b];
  return Q;
}
