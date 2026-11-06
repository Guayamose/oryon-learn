/*
  Cálculo de los interactivos de m12-l16 (LLE, mapas propios del Laplaciano y diffusion maps). Sin React ni DOM, para
  poder comprobarlo contra NumPy y scikit-learn. La autodescomposición simétrica densa es la de m12-l06 (tred2/tql2 de
  EISPACK en la versión de JAMA), copiada aquí para que la lección no dependa de otra carpeta.
*/

export type Pt = [number, number];

/** Generador con semilla (se pasa el `rng` del kit). */
export interface Rand {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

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

/* ------------------------------------------------------------------------------------------------------------------ */
/* Álgebra pequeña                                                                                                      */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Resuelve A x = b (A k × k, fila a fila) por eliminación gaussiana con pivoteo parcial. Devuelve null si es singular. */
export function solve(A: number[][], b: number[]): number[] | null {
  const k = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < k; r++) {
      const f = M[r][c] / M[c][c];
      if (f !== 0) for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j];
    }
  }
  const x = new Array<number>(k).fill(0);
  for (let r = k - 1; r >= 0; r--) {
    let s = M[r][k];
    for (let j = r + 1; j < k; j++) s -= M[r][j] * x[j];
    x[r] = s / M[r][r];
  }
  return x;
}

/** Matriz de distancias al cuadrado (n × n, fila a fila). */
export function sqDists(X: ArrayLike<number>[]): Float64Array {
  const n = X.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      const a = X[i];
      const b = X[j];
      for (let c = 0; c < a.length; c++) s += (a[c] - b[c]) ** 2;
      D[i * n + j] = s;
      D[j * n + i] = s;
    }
  return D;
}

/** Índices de los k vecinos más cercanos de cada punto (sin él mismo), de más cerca a más lejos. */
export function knn(D2: Float64Array, n: number, k: number): Int32Array[] {
  const out: Int32Array[] = [];
  const idx = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    const row = idx.filter((j) => j !== i).sort((a, b) => D2[i * n + a] - D2[i * n + b]);
    out.push(Int32Array.from(row.slice(0, k)));
  }
  return out;
}

/** Componentes conexas del grafo de vecinos simetrizado. */
export function components(nb: Int32Array[]): { label: Int32Array; count: number } {
  const n = nb.length;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  nb.forEach((row, i) => row.forEach((j) => (parent[find(i)] = find(j))));
  const label = new Int32Array(n);
  const map = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!map.has(r)) map.set(r, map.size);
    label[i] = map.get(r)!;
  }
  return { label, count: map.size };
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* LLE                                                                                                                  */
/* ------------------------------------------------------------------------------------------------------------------ */

export interface LocalWeights {
  w: number[];
  /** error de reconstrucción ‖x − Σ w_j x_j‖² */
  err: number;
  /** reconstrucción Σ w_j x_j */
  rec: number[];
  /** autovalores de la matriz de Gram local C (sin regularizar), en orden creciente */
  gramEig: number[];
}

/**
  Pesos de reconstrucción de `x` a partir de sus vecinos `nb`.
  Con `sumOne` (LLE): minimiza ‖x − Σ w_j x_j‖² con Σ w_j = 1 resolviendo (C + r I) w = 1 y normalizando, con
  C_jl = (x − x_j)·(x − x_l) y r = reg · tr(C), como sklearn.manifold.LocallyLinearEmbedding.
  Sin `sumOne` (para comparar): mínimos cuadrados sin restricción con la misma regularización relativa,
  w = (G + r I)^{-1} N^T x con G = N^T N la Gram de los vecinos.
*/
export function localWeights(x: number[], nb: number[][], reg: number, sumOne = true): LocalWeights {
  const k = nb.length;
  const D = x.length;
  const Z = nb.map((v) => v.map((c, a) => (sumOne ? c - x[a] : c)));
  const C = Z.map((a) => Z.map((b) => a.reduce((s, ac, c) => s + ac * b[c], 0)));
  const tr = C.reduce((s, r, i) => s + r[i], 0);
  const r = tr > 0 ? reg * tr : reg;
  const Cr = C.map((row, i) => row.map((v, j) => (i === j ? v + r : v)));
  const rhs = sumOne ? new Array<number>(k).fill(1) : Z.map((a) => a.reduce((s, ac, c) => s + ac * x[c], 0));
  let w = solve(Cr, rhs) ?? new Array<number>(k).fill(1 / k);
  if (sumOne) {
    const s = w.reduce((a, b) => a + b, 0);
    w = w.map((v) => v / s);
  }
  const rec = new Array<number>(D).fill(0);
  nb.forEach((v, j) => v.forEach((c, a) => (rec[a] += w[j] * c)));
  const err = rec.reduce((s, c, a) => s + (x[a] - c) ** 2, 0);
  const flat = new Float64Array(k * k);
  C.forEach((row, i) => row.forEach((v, j) => (flat[i * k + j] = v)));
  const gramEig = Array.from(eigSym(flat, k).values);
  return { w, err, rec, gramEig };
}

/** Matriz W de LLE (fila i: pesos de i sobre sus vecinos), como filas dispersas. */
export function lleWeightRows(X: number[][], nb: Int32Array[], reg: number): { j: Int32Array; w: number[] }[] {
  return X.map((x, i) => ({ j: nb[i], w: localWeights(x, Array.from(nb[i], (j) => X[j]), reg).w }));
}

/** Incrustación LLE: autovectores 2..d+1 de M = (I − W)^T (I − W) (densa). Coordenadas √n · v. */
export function lleEmbed(X: number[][], k: number, reg: number, d: number, D2?: Float64Array): number[][] {
  const n = X.length;
  const nb = knn(D2 ?? sqDists(X), n, k);
  const rows = lleWeightRows(X, nb, reg);
  // A = I − W (densa)
  const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    A[i * n + i] += 1;
    rows[i].j.forEach((j, a) => (A[i * n + j] -= rows[i].w[a]));
  }
  const M = new Float64Array(n * n);
  for (let r = 0; r < n; r++) {
    // M += a_r^T a_r, con a_r la fila r de A (solo sus k + 1 entradas no nulas)
    const nz: [number, number][] = [[r, A[r * n + r]]];
    rows[r].j.forEach((j) => nz.push([j, A[r * n + j]]));
    for (const [i, ai] of nz) for (const [j, aj] of nz) M[i * n + j] += ai * aj;
  }
  const { V } = eigSym(M, n);
  const s = Math.sqrt(n);
  return Array.from({ length: n }, (_, i) => Array.from({ length: d }, (_, c) => s * V[i][c + 1]));
}

/** Extensión de LLE a un punto nuevo: pesos de reconstrucción sobre sus k vecinos del entrenamiento. */
export function lleExtend(z: number[], X: number[][], Y: number[][], k: number, reg: number): number[] {
  const d2 = X.map((x) => x.reduce((s, c, a) => s + (c - z[a]) ** 2, 0));
  const idx = d2.map((v, j) => [v, j] as [number, number]).sort((a, b) => a[0] - b[0]).slice(0, k).map((p) => p[1]);
  const { w } = localWeights(z, idx.map((j) => X[j]), reg);
  const out = new Array<number>(Y[0].length).fill(0);
  idx.forEach((j, a) => Y[j].forEach((c, q) => (out[q] += w[a] * c)));
  return out;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Mapas propios del Laplaciano                                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
  Mapas propios del Laplaciano con el grafo de k vecinos simetrizado y pesos binarios W = (A + A^T)/2 (sklearn hace lo
  mismo, pero cuenta el propio punto entre los k vecinos y descarta el lazo): autovectores u de L_sym = I − D^{-1/2} W D^{-1/2} y coordenadas y = D^{-1/2} u
  (soluciones de L y = λ D y), descartando la primera.
*/
export function laplacianEigenmap(nb: Int32Array[], d: number): { Y: number[][]; values: number[] } {
  const n = nb.length;
  const W = new Float64Array(n * n);
  nb.forEach((row, i) =>
    row.forEach((j) => {
      W[i * n + j] += 0.5;
      W[j * n + i] += 0.5;
    }),
  );
  const deg = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) deg[i] += W[i * n + j];
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) L[i * n + j] = (i === j ? 1 : 0) - W[i * n + j] / Math.sqrt(deg[i] * deg[j]);
  const { values, V } = eigSym(L, n);
  const Y = Array.from({ length: n }, (_, i) => Array.from({ length: d }, (_, c) => V[i][c + 1] / Math.sqrt(deg[i])));
  return { Y, values: Array.from(values.slice(0, d + 3)) };
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Diffusion maps                                                                                                       */
/* ------------------------------------------------------------------------------------------------------------------ */

export interface DiffusionModel {
  X: number[][];
  eps: number;
  alpha: number;
  /** q_i = Σ_j k(x_i, x_j), la estimación de densidad sin normalizar */
  q: Float64Array;
  /** autovalores de P en orden decreciente (el primero es 1) */
  lam: number[];
  /** psi[i][l]: autovector derecho l de P en el punto i, normalizado en L²(π); psi[i][0] = 1 */
  psi: number[][];
  /** distribución estacionaria */
  pi: Float64Array;
}

/**
  Diffusion maps de Coifman y Lafon: k = exp(−‖x − y‖²/ε), k_α = k / (q^α q^α), P = D_α^{-1} K_α. Se diagonaliza la
  matriz simétrica S = D_α^{-1/2} K_α D_α^{-1/2} = Σ λ_l v_l v_l^T y ψ_l = v_l / v_0 (así ψ_0 = 1 y ⟨ψ_l, ψ_m⟩_π = δ_lm).
  Se guardan los `m` primeros pares.
*/
export function diffusionFit(X: number[][], eps: number, alpha: number, m: number, D2?: Float64Array): DiffusionModel {
  const n = X.length;
  const d2 = D2 ?? sqDists(X);
  const K = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) K[i] = Math.exp(-d2[i] / eps);
  const q = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) q[i] += K[i * n + j];
  const qa = Array.from(q, (v) => Math.pow(v, alpha));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) K[i * n + j] /= qa[i] * qa[j];
  const dd = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) dd[i] += K[i * n + j];
  const S = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) S[i * n + j] = K[i * n + j] / Math.sqrt(dd[i] * dd[j]);
  const { values, V } = eigSym(S, n);
  const mm = Math.min(m, n);
  const cols = Array.from({ length: mm }, (_, l) => n - 1 - l);
  const v0 = cols[0];
  const sgn0 = V[0][v0] >= 0 ? 1 : -1;
  const psi = Array.from({ length: n }, (_, i) => cols.map((c) => V[i][c] / (sgn0 * V[i][v0])));
  const vol = dd.reduce((a, b) => a + b, 0);
  return { X, eps, alpha, q, lam: cols.map((c) => values[c]), psi, pi: dd.map((v) => v / vol) };
}

/** Coordenadas de difusión λ_l^t ψ_l, l = 1..d. */
export function diffusionCoords(M: DiffusionModel, t: number, d: number): number[][] {
  return M.psi.map((row) => Array.from({ length: d }, (_, c) => Math.pow(M.lam[c + 1], t) * row[c + 1]));
}

/**
  Extensión de Nyström de diffusion maps a un punto nuevo z: fila de transición p(z, ·) con la misma normalización α
  (la densidad del punto nuevo, q(z) = Σ_j k(z, x_j), se cancela al normalizar la fila) y
  λ_l^t ψ_l(z) = λ_l^{t−1} Σ_j p(z, x_j) ψ_l(x_j). Devuelve también el mayor peso de kernel, exp(−d_min²/ε).
*/
export function diffusionExtend(M: DiffusionModel, z: number[], t: number, d: number): { y: number[]; kmax: number } {
  const n = M.X.length;
  const d2 = M.X.map((x) => x.reduce((s, c, a) => s + (c - z[a]) ** 2, 0));
  const dmin = Math.min(...d2);
  // se resta dmin en el exponente para no desbordar lejos de los datos (la constante se cancela al normalizar)
  const k = d2.map((v) => Math.exp(-(v - dmin) / M.eps));
  const ka = k.map((v, j) => v / Math.pow(M.q[j], M.alpha));
  const s = ka.reduce((a, b) => a + b, 0);
  const y = new Array<number>(d).fill(0);
  for (let j = 0; j < n; j++) {
    const p = ka[j] / s;
    for (let c = 0; c < d; c++) y[c] += p * M.psi[j][c + 1];
  }
  return { y: y.map((v, c) => v * Math.pow(M.lam[c + 1], t - 1)), kmax: Math.exp(-dmin / M.eps) };
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* PCA e Isomap                                                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

export function pcaEmbed(X: number[][], d: number): number[][] {
  const n = X.length;
  const D = X[0].length;
  const mu = new Array<number>(D).fill(0);
  X.forEach((x) => x.forEach((c, a) => (mu[a] += c / n)));
  const C = new Float64Array(D * D);
  X.forEach((x) => {
    for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) C[a * D + b] += (x[a] - mu[a]) * (x[b] - mu[b]);
  });
  const { V } = eigSym(C, D);
  return X.map((x) => Array.from({ length: d }, (_, c) => x.reduce((s, v, a) => s + (v - mu[a]) * V[a][D - 1 - c], 0)));
}

/** Isomap: grafo de k vecinos simetrizado, Dijkstra desde cada nodo, doble centrado y MDS clásico. */
export function isomapEmbed(D2: Float64Array, nb: Int32Array[], d: number): number[][] | null {
  const n = nb.length;
  const adj: { j: number; w: number }[][] = Array.from({ length: n }, () => []);
  nb.forEach((row, i) =>
    row.forEach((j) => {
      const w = Math.sqrt(D2[i * n + j]);
      adj[i].push({ j, w });
      adj[j].push({ j: i, w });
    }),
  );
  const G = new Float64Array(n * n);
  for (let s = 0; s < n; s++) {
    // Dijkstra con montículo binario
    const dist = new Float64Array(n).fill(Infinity);
    dist[s] = 0;
    const heap: [number, number][] = [[0, s]];
    const push = (e: [number, number]) => {
      heap.push(e);
      let c = heap.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (heap[p][0] <= heap[c][0]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        c = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let c = 0;
        for (;;) {
          const l = 2 * c + 1;
          const r = l + 1;
          let m = c;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === c) break;
          [heap[m], heap[c]] = [heap[c], heap[m]];
          c = m;
        }
      }
      return top;
    };
    while (heap.length) {
      const [du, u] = pop();
      if (du > dist[u]) continue;
      for (const e of adj[u]) {
        const nd = du + e.w;
        if (nd < dist[e.j]) {
          dist[e.j] = nd;
          push([nd, e.j]);
        }
      }
    }
    for (let j = 0; j < n; j++) {
      if (!isFinite(dist[j])) return null;
      G[s * n + j] = dist[j];
    }
  }
  // simetriza y doble centra −½ G²
  const B = new Float64Array(n * n);
  const rowMean = new Float64Array(n);
  let all = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const g = 0.5 * (G[i * n + j] + G[j * n + i]);
      const v = g * g;
      B[i * n + j] = v;
      rowMean[i] += v / n;
      all += v / (n * n);
    }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) B[i * n + j] = -0.5 * (B[i * n + j] - rowMean[i] - rowMean[j] + all);
  const { values, V } = eigSym(B, n);
  return Array.from({ length: n }, (_, i) => Array.from({ length: d }, (_, c) => V[i][n - 1 - c] * Math.sqrt(Math.max(0, values[n - 1 - c]))));
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Calidad de una incrustación y alineación                                                                            */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Rangos: rank[i*n + j] = posición de j entre los vecinos de i (1 = el más cercano; i mismo, 0). */
export function ranks(D2: Float64Array, n: number): Int32Array {
  const R = new Int32Array(n * n);
  const idx = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    const o = idx.filter((j) => j !== i).sort((a, b) => D2[i * n + a] - D2[i * n + b]);
    o.forEach((j, r) => (R[i * n + j] = r + 1));
  }
  return R;
}

/**
  Trustworthiness T(k) y continuidad C(k) de Venna y Kaski, como sklearn.manifold.trustworthiness:
  T = 1 − 2/(n k (2n − 3k − 1)) Σ_i Σ_{j ∈ U_k(i)} (r_X(i, j) − k), con U_k(i) los vecinos de i en la incrustación que
  no lo son en el original; C es lo mismo con los papeles cambiados.
*/
export function trustCont(RX: Int32Array, RY: Int32Array, n: number, k: number): { T: number; C: number } {
  let st = 0;
  let sc = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const rx = RX[i * n + j];
      const ry = RY[i * n + j];
      if (ry <= k && rx > k) st += rx - k;
      if (rx <= k && ry > k) sc += ry - k;
    }
  const z = 2 / (n * k * (2 * n - 3 * k - 1));
  return { T: 1 - z * st, C: 1 - z * sc };
}

/** Procrustes ortogonal en 2D: la rotación o reflexión R que minimiza Σ ‖R a_i − b_i‖² (sin escala ni traslación). */
export function procrustes2(A: number[][], B: number[][]): (p: number[]) => number[] {
  let s00 = 0;
  let s01 = 0;
  let s10 = 0;
  let s11 = 0;
  A.forEach((a, i) => {
    s00 += a[0] * B[i][0];
    s01 += a[0] * B[i][1];
    s10 += a[1] * B[i][0];
    s11 += a[1] * B[i][1];
  });
  // rotación: maximiza tr(R^T M^T) con M = Σ b a^T; se prueban rotación y reflexión
  const rot = Math.atan2(s01 - s10, s00 + s11);
  const ref = Math.atan2(s01 + s10, s00 - s11);
  const scRot = Math.hypot(s00 + s11, s01 - s10);
  const scRef = Math.hypot(s00 - s11, s01 + s10);
  if (scRot >= scRef) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    return (p) => [c * p[0] - s * p[1], s * p[0] + c * p[1]];
  }
  const c = Math.cos(ref);
  const s = Math.sin(ref);
  return (p) => [c * p[0] + s * p[1], s * p[0] - c * p[1]];
}

