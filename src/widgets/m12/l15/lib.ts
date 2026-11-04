/*
  Núcleo numérico de los interactivos de m12-l15 (MDS, kernel PCA, Isomap y métricas de calidad).
  Todo se calcula en el navegador con datos que construye este fichero con semilla (rng del kit) o con coordenadas
  geográficas aproximadas de capitales (las distancias salen de la fórmula del haversine, no de una tabla).
*/
import { rng, svd2, type Mat2 } from '@/widgets/kit';

export type Pt = [number, number];
export type Pt3 = [number, number, number];

/* ------------------------------------------------------------------ */
/* Álgebra: matrices simétricas                                         */
/* ------------------------------------------------------------------ */

/** Autovalores (decreciente) y autovectores de una matriz simétrica n x n; vecs[j][i] es la componente i del autovector j. */
export function descEig(A: ArrayLike<number>, n: number): { values: number[]; vecs: Float64Array[] } {
  const e = eigSym(A, n);
  const values: number[] = [];
  const vecs: Float64Array[] = [];
  for (let j = n - 1; j >= 0; j--) {
    values.push(e.values[j]);
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = e.V[i][j];
    vecs.push(v);
  }
  return { values, vecs };
}

/** Los m mayores autovalores (algebraicos, en la práctica los de mayor módulo) por iteración de subespacio y Rayleigh-Ritz. */
export function topEig(A: Float64Array, n: number, m: number, iters = 60, seed = 5): { values: number[]; vecs: Float64Array[] } {
  const g = rng(seed);
  const p = Math.min(n, m + 3);
  let Q: Float64Array[] = Array.from({ length: p }, () => Float64Array.from({ length: n }, () => g.normal()));
  const orth = (V: Float64Array[]) => {
    for (let a = 0; a < V.length; a++) {
      for (let b = 0; b < a; b++) {
        let d = 0;
        for (let i = 0; i < n; i++) d += V[a][i] * V[b][i];
        for (let i = 0; i < n; i++) V[a][i] -= d * V[b][i];
      }
      let nr = 0;
      for (let i = 0; i < n; i++) nr += V[a][i] * V[a][i];
      nr = Math.sqrt(nr) || 1;
      for (let i = 0; i < n; i++) V[a][i] /= nr;
    }
    return V;
  };
  const mul = (V: Float64Array[]) =>
    V.map((v) => {
      const out = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        const row = i * n;
        for (let j = 0; j < n; j++) s += A[row + j] * v[j];
        out[i] = s;
      }
      return out;
    });
  Q = orth(Q);
  for (let it = 0; it < iters; it++) Q = orth(mul(Q));
  const AQ = mul(Q);
  const T = new Float64Array(p * p);
  for (let a = 0; a < p; a++)
    for (let b = 0; b < p; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += Q[a][i] * AQ[b][i];
      T[a * p + b] = s;
    }
  const e = descEig(T, p);
  const vecs: Float64Array[] = [];
  for (let j = 0; j < m; j++) {
    const v = new Float64Array(n);
    for (let a = 0; a < p; a++) {
      const c = e.vecs[j][a];
      for (let i = 0; i < n; i++) v[i] += c * Q[a][i];
    }
    vecs.push(v);
  }
  return { values: e.values.slice(0, m), vecs };
}

/** B = -1/2 J D2 J para una matriz de distancias al cuadrado (n x n, fila a fila). */
export function doubleCenter(D2: Float64Array, n: number): Float64Array {
  const r = new Float64Array(n);
  let g = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) r[i] += D2[i * n + j];
    g += r[i];
    r[i] /= n;
  }
  g /= n * n;
  const B = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) B[i * n + j] = -0.5 * (D2[i * n + j] - r[i] - r[j] + g);
  return B;
}

/** K~ = J K J para un núcleo simétrico. */
export function centerKernel(K: Float64Array, n: number): Float64Array {
  const r = new Float64Array(n);
  let g = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) r[i] += K[i * n + j];
    g += r[i];
    r[i] /= n;
  }
  g /= n * n;
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out[i * n + j] = K[i * n + j] - r[i] - r[j] + g;
  return out;
}

/** Coordenadas del MDS clásico con las d primeras componentes: columnas v_j sqrt(max(lambda_j, 0)). */
export function mdsCoords(values: number[], vecs: Float64Array[], d: number): number[][] {
  const n = vecs[0].length;
  return Array.from({ length: n }, (_, i) => Array.from({ length: d }, (_, j) => vecs[j][i] * Math.sqrt(Math.max(values[j], 0))));
}

export function sqDistMat(P: ArrayLike<number>[]): Float64Array {
  const n = P.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let c = 0; c < P[i].length; c++) {
        const d = P[i][c] - P[j][c];
        s += d * d;
      }
      D[i * n + j] = s;
      D[j * n + i] = s;
    }
  return D;
}

export function distMat(P: ArrayLike<number>[]): Float64Array {
  const D = sqDistMat(P);
  for (let i = 0; i < D.length; i++) D[i] = Math.sqrt(D[i]);
  return D;
}

/** Alinea Y con X por una isometría (giro o reflexión y traslación), para dibujar un MDS comparable con una referencia. */
export function procrustes2(Y: Pt[], X: Pt[]): Pt[] {
  const n = Y.length;
  const my: Pt = [0, 0];
  const mx: Pt = [0, 0];
  for (let i = 0; i < n; i++) {
    my[0] += Y[i][0] / n;
    my[1] += Y[i][1] / n;
    mx[0] += X[i][0] / n;
    mx[1] += X[i][1] / n;
  }
  const M: Mat2 = [
    [0, 0],
    [0, 0],
  ];
  for (let i = 0; i < n; i++)
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) M[a][b] += (Y[i][a] - my[a]) * (X[i][b] - mx[b]);
  const { U, V } = svd2(M);
  // Q = U V^T
  const Q = [
    [U[0][0] * V[0][0] + U[0][1] * V[0][1], U[0][0] * V[1][0] + U[0][1] * V[1][1]],
    [U[1][0] * V[0][0] + U[1][1] * V[0][1], U[1][0] * V[1][0] + U[1][1] * V[1][1]],
  ];
  return Y.map((y) => {
    const a = y[0] - my[0];
    const b = y[1] - my[1];
    return [a * Q[0][0] + b * Q[1][0] + mx[0], a * Q[0][1] + b * Q[1][1] + mx[1]] as Pt;
  });
}

/** Stress-1 de Kruskal con pesos unitarios: raíz de la suma (d_ij(Z) - delta_ij)^2 entre la suma de delta_ij^2. */
export function stress1(D: Float64Array, Z: ArrayLike<number>[]): number {
  const n = Z.length;
  const Dz = distMat(Z);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d = Dz[i * n + j] - D[i * n + j];
      num += d * d;
      den += D[i * n + j] * D[i * n + j];
    }
  return Math.sqrt(num / (den || 1));
}

/** Stress bruto sum_{i<j} (d_ij(Z) - delta_ij)^2. */
export function rawStress(D: Float64Array, Z: ArrayLike<number>[]): number {
  const n = Z.length;
  const Dz = distMat(Z);
  let s = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d = Dz[i * n + j] - D[i * n + j];
      s += d * d;
    }
  return s;
}

/** Correlación de Pearson entre las distancias por pares (i<j) de dos matrices n x n. */
export function distCorr(A: Float64Array, B: Float64Array, n: number): number {
  let sa = 0;
  let sb = 0;
  let m = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      sa += A[i * n + j];
      sb += B[i * n + j];
      m++;
    }
  sa /= m;
  sb /= m;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = A[i * n + j] - sa;
      const b = B[i * n + j] - sb;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
    }
  return sab / Math.sqrt(saa * sbb || 1);
}

/* ------------------------------------------------------------------ */
/* Geografía: distancias entre ciudades                                 */
/* ------------------------------------------------------------------ */

export interface City {
  name: string;
  short: string;
  lat: number;
  lon: number;
}

/** Coordenadas aproximadas (grados) de capitales europeas. */
export const EUROPE: City[] = [
  { name: 'Madrid', short: 'Mad', lat: 40.4168, lon: -3.7038 },
  { name: 'Lisboa', short: 'Lis', lat: 38.7223, lon: -9.1393 },
  { name: 'París', short: 'Par', lat: 48.8566, lon: 2.3522 },
  { name: 'Londres', short: 'Lon', lat: 51.5074, lon: -0.1278 },
  { name: 'Dublín', short: 'Dub', lat: 53.3498, lon: -6.2603 },
  { name: 'Ámsterdam', short: 'Ams', lat: 52.3676, lon: 4.9041 },
  { name: 'Berlín', short: 'Ber', lat: 52.52, lon: 13.405 },
  { name: 'Roma', short: 'Rom', lat: 41.9028, lon: 12.4964 },
  { name: 'Viena', short: 'Vie', lat: 48.2082, lon: 16.3738 },
  { name: 'Varsovia', short: 'Var', lat: 52.2297, lon: 21.0122 },
  { name: 'Estocolmo', short: 'Est', lat: 59.3293, lon: 18.0686 },
  { name: 'Atenas', short: 'Ate', lat: 37.9838, lon: 23.7275 },
  { name: 'Oslo', short: 'Osl', lat: 59.9139, lon: 10.7522 },
  { name: 'Helsinki', short: 'Hel', lat: 60.1699, lon: 24.9384 },
];

/** Coordenadas aproximadas (grados) de catorce ciudades repartidas por el planeta. */
export const WORLD: City[] = [
  { name: 'Madrid', short: 'Mad', lat: 40.42, lon: -3.7 },
  { name: 'Nueva York', short: 'NYC', lat: 40.71, lon: -74.01 },
  { name: 'São Paulo', short: 'SPa', lat: -23.55, lon: -46.63 },
  { name: 'Tokio', short: 'Tok', lat: 35.68, lon: 139.65 },
  { name: 'Sídney', short: 'Syd', lat: -33.87, lon: 151.21 },
  { name: 'El Cabo', short: 'Cab', lat: -33.92, lon: 18.42 },
  { name: 'Moscú', short: 'Mos', lat: 55.76, lon: 37.62 },
  { name: 'Bombay', short: 'Bom', lat: 19.08, lon: 72.88 },
  { name: 'Los Ángeles', short: 'LA', lat: 34.05, lon: -118.24 },
  { name: 'Ciudad de México', short: 'CDMX', lat: 19.43, lon: -99.13 },
  { name: 'El Cairo', short: 'Cai', lat: 30.04, lon: 31.24 },
  { name: 'Pekín', short: 'Pek', lat: 39.9, lon: 116.41 },
  { name: 'Buenos Aires', short: 'BsAs', lat: -34.6, lon: -58.38 },
  { name: 'Lagos', short: 'Lag', lat: 6.52, lon: 3.38 },
];

const RAD = Math.PI / 180;
export const EARTH_R = 6371;

/** Distancia de círculo máximo (km) con la fórmula del haversine, en una matriz n x n. */
export function greatCircle(cs: City[]): Float64Array {
  const n = cs.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const la1 = cs[i].lat * RAD;
      const la2 = cs[j].lat * RAD;
      const dl = (cs[j].lon - cs[i].lon) * RAD;
      const a = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dl / 2) ** 2;
      D[i * n + j] = 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
    }
  return D;
}

/** Posiciones en 3D sobre la esfera (km) y distancias euclídeas (cuerdas) entre ellas. */
export function chordDist(cs: City[]): Float64Array {
  const P = cs.map((c) => [EARTH_R * Math.cos(c.lat * RAD) * Math.cos(c.lon * RAD), EARTH_R * Math.cos(c.lat * RAD) * Math.sin(c.lon * RAD), EARTH_R * Math.sin(c.lat * RAD)]);
  return distMat(P);
}

/** Proyección plana (longitud por coseno de la latitud media, latitud): un mapa en el que las distancias sí son euclídeas. */
export function planarPoints(cs: City[]): Pt[] {
  const lat0 = cs.reduce((s, c) => s + c.lat, 0) / cs.length;
  const k = Math.cos(lat0 * RAD) * RAD * EARTH_R;
  return cs.map((c) => [c.lon * k, c.lat * RAD * EARTH_R] as Pt);
}

/* ------------------------------------------------------------------ */
/* Grafos y caminos mínimos                                             */
/* ------------------------------------------------------------------ */

export interface Adj {
  to: number[][];
  w: number[][];
}

export interface KnnGraph {
  edges: [number, number, number][];
  adj: Adj;
}

/** Grafo de k vecinos (simétrico por unión) con pesos iguales a la distancia. D es n x n. */
export function knnGraph(D: Float64Array, n: number, k: number): KnnGraph {
  const seen = new Set<number>();
  const edges: [number, number, number][] = [];
  const to: number[][] = Array.from({ length: n }, () => []);
  const w: number[][] = Array.from({ length: n }, () => []);
  const idx = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) idx[j] = j;
    idx.sort((a, b) => D[i * n + a] - D[i * n + b]);
    let taken = 0;
    for (let r = 0; r < n && taken < k; r++) {
      const j = idx[r];
      if (j === i) continue;
      taken++;
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const key = a * n + b;
      if (seen.has(key)) continue;
      seen.add(key);
      const d = D[i * n + j];
      edges.push([a, b, d]);
      to[i].push(j);
      w[i].push(d);
      to[j].push(i);
      w[j].push(d);
    }
  }
  return { edges, adj: { to, w } };
}

/** Dijkstra desde src con montículo binario. pred[i] = -1 en el origen y en los inalcanzables. */
export function dijkstra(adj: Adj, n: number, src: number): { dist: Float64Array; pred: Int32Array } {
  const dist = new Float64Array(n).fill(Infinity);
  const pred = new Int32Array(n).fill(-1);
  const hd: number[] = [];
  const hn: number[] = [];
  const push = (d: number, v: number) => {
    let i = hd.length;
    hd.push(d);
    hn.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= hd[i]) break;
      [hd[p], hd[i]] = [hd[i], hd[p]];
      [hn[p], hn[i]] = [hn[i], hn[p]];
      i = p;
    }
  };
  const pop = () => {
    const d = hd[0];
    const v = hn[0];
    const ld = hd.pop() as number;
    const lv = hn.pop() as number;
    if (hd.length > 0) {
      hd[0] = ld;
      hn[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < hd.length && hd[l] < hd[m]) m = l;
        if (r < hd.length && hd[r] < hd[m]) m = r;
        if (m === i) break;
        [hd[m], hd[i]] = [hd[i], hd[m]];
        [hn[m], hn[i]] = [hn[i], hn[m]];
        i = m;
      }
    }
    return [d, v] as const;
  };
  dist[src] = 0;
  push(0, src);
  while (hd.length) {
    const [d, v] = pop();
    if (d > dist[v]) continue;
    for (let e = 0; e < adj.to[v].length; e++) {
      const u = adj.to[v][e];
      const nd = d + adj.w[v][e];
      if (nd < dist[u]) {
        dist[u] = nd;
        pred[u] = v;
        push(nd, u);
      }
    }
  }
  return { dist, pred };
}

export function allPairs(adj: Adj, n: number): Float64Array {
  const D = new Float64Array(n * n);
  for (let s = 0; s < n; s++) D.set(dijkstra(adj, n, s).dist, s * n);
  return D;
}

/** Componentes conexas: etiqueta por nodo y tamaños. */
export function components(adj: Adj, n: number): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  for (let s = 0; s < n; s++) {
    if (label[s] >= 0) continue;
    const c = sizes.length;
    let size = 0;
    const stack = [s];
    label[s] = c;
    while (stack.length) {
      const v = stack.pop() as number;
      size++;
      for (const u of adj.to[v])
        if (label[u] < 0) {
          label[u] = c;
          stack.push(u);
        }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

/* ------------------------------------------------------------------ */
/* Datos: Swiss roll y anillos                                          */
/* ------------------------------------------------------------------ */

const T0 = 1.5 * Math.PI;
const T1 = 4.5 * Math.PI;
const arc = (t: number) => 0.5 * (t * Math.sqrt(1 + t * t) + Math.asinh(t));
export const ROLL_LENGTH = arc(T1) - arc(T0);
export const ROLL_HEIGHT = 21;

function tOfS(s: number): number {
  let lo = T0;
  let hi = T1;
  const target = arc(T0) + s;
  for (let it = 0; it < 60; it++) {
    const mid = 0.5 * (lo + hi);
    if (arc(mid) < target) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export interface Roll {
  /** puntos en R^3 con la altura h como segunda coordenada: (t cos t, h, t sin t) */
  X: Pt3[];
  /** coordenadas de la hoja desenrollada: longitud de arco s y altura h */
  S: Pt[];
  hole: boolean;
}

/** Swiss roll con una malla 40 x 10 con jitter (reproducible). Con hole = true se quita un rectángulo central de la hoja. */
export function swissRoll(hole: boolean, nx = 40, ny = 10, seed = 3): Roll {
  const g = rng(seed);
  const X: Pt3[] = [];
  const S: Pt[] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const s = ((i + 0.5 + (g.uniform() - 0.5) * 0.8) / nx) * ROLL_LENGTH;
      const h = ((j + 0.5 + (g.uniform() - 0.5) * 0.8) / ny) * ROLL_HEIGHT;
      if (hole && s > 30 && s < 60 && h > 5 && h < 16) continue;
      const t = tOfS(s);
      X.push([t * Math.cos(t), h, t * Math.sin(t)]);
      S.push([s, h]);
    }
  return { X, S, hole };
}

export function circles(m = 80, inner = 0.35, noise = 0.04, seed = 5): { pts: Pt[]; y: number[] } {
  const g = rng(seed);
  const pts: Pt[] = [];
  const y: number[] = [];
  for (let c = 0; c < 2; c++)
    for (let i = 0; i < m; i++) {
      const a = (2 * Math.PI * (i + (c ? 0.5 : 0) + 0.3 * (g.uniform() - 0.5))) / m;
      const r = (c ? inner : 1) + noise * g.normal();
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
      y.push(c);
    }
  return { pts, y };
}

/* ------------------------------------------------------------------ */
/* Kernel PCA                                                           */
/* ------------------------------------------------------------------ */

export interface KernelPcaFit {
  values: number[];
  /** puntuaciones de entrenamiento: scores[j][i] = componente j del punto i */
  scores: Float64Array[];
  project: (x: ArrayLike<number>) => number[];
}

export function kernelPca(P: ArrayLike<number>[], gamma: number, center: boolean, m: number): KernelPcaFit {
  const n = P.length;
  const dim = P[0].length;
  const D2 = sqDistMat(P);
  const K = new Float64Array(n * n);
  for (let i = 0; i < K.length; i++) K[i] = Math.exp(-gamma * D2[i]);
  const rowMean = new Float64Array(n);
  let grand = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) rowMean[i] += K[i * n + j];
    grand += rowMean[i];
    rowMean[i] /= n;
  }
  grand /= n * n;
  const Kc = center ? centerKernel(K, n) : K;
  const e = n > 220 ? topEig(Kc, n, m) : descEig(Kc, n);
  const values = e.values.slice(0, m);
  const alphas = e.vecs.slice(0, m).map((v, j) => {
    const a = new Float64Array(n);
    const lam = values[j];
    if (lam > 1e-12) for (let i = 0; i < n; i++) a[i] = v[i] / Math.sqrt(lam);
    return a;
  });
  const scores = e.vecs.slice(0, m).map((v, j) => Float64Array.from(v, (x) => x * Math.sqrt(Math.max(values[j], 0))));
  const project = (x: ArrayLike<number>) => {
    const k = new Float64Array(n);
    let mk = 0;
    for (let i = 0; i < n; i++) {
      let d2 = 0;
      for (let c = 0; c < dim; c++) {
        const t = x[c] - P[i][c];
        d2 += t * t;
      }
      k[i] = Math.exp(-gamma * d2);
      mk += k[i];
    }
    mk /= n;
    const out: number[] = [];
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += alphas[j][i] * (center ? k[i] - mk - rowMean[i] + grand : k[i]);
      out.push(s);
    }
    return out;
  };
  return { values, scores, project };
}

/** Mejor precisión de un umbral sobre una sola componente (etiquetas 0 y 1). */
export function thresholdAccuracy(z: ArrayLike<number>, y: number[]): number {
  const n = y.length;
  const ord = Array.from({ length: n }, (_, i) => i).sort((a, b) => z[a] - z[b]);
  const total1 = y.reduce((s, v) => s + v, 0);
  let left1 = 0;
  let best = 0;
  for (let t = 0; t <= n; t++) {
    const left0 = t - left1;
    const right1 = total1 - left1;
    const acc = (left0 + right1) / n;
    best = Math.max(best, acc, 1 - acc);
    if (t < n) left1 += y[ord[t]];
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Métricas de calidad de una incrustación                              */
/* ------------------------------------------------------------------ */

/** order[i*n + r] = índice del r-ésimo punto más cercano a i (r = 0 es el propio i). */
export function neighborOrder(D: Float64Array, n: number): Int32Array {
  const out = new Int32Array(n * n);
  const idx = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) idx[j] = j;
    idx.sort((a, b) => (a === i ? -1 : b === i ? 1 : D[i * n + a] - D[i * n + b]));
    for (let r = 0; r < n; r++) out[i * n + r] = idx[r];
  }
  return out;
}

/** rank[i*n + j] = posición de j entre los vecinos de i (1 = el más cercano, 0 = él mismo). */
export function rankFromOrder(order: Int32Array, n: number): Int32Array {
  const rk = new Int32Array(n * n);
  for (let i = 0; i < n; i++) for (let r = 0; r < n; r++) rk[i * n + order[i * n + r]] = r;
  return rk;
}

export interface QualityCurves {
  k: number[];
  trust: number[];
  cont: number[];
  keep: number[];
}

/** Trustworthiness, continuidad y preservación de k vecinos para k = 1..kmax (la normalización exige k < n/2). */
export function qualityCurves(ordX: Int32Array, rkX: Int32Array, ordZ: Int32Array, rkZ: Int32Array, n: number, kmax: number): QualityCurves {
  const out: QualityCurves = { k: [], trust: [], cont: [], keep: [] };
  for (let k = 1; k <= kmax; k++) {
    let pt = 0;
    let pc = 0;
    let common = 0;
    for (let i = 0; i < n; i++)
      for (let r = 1; r <= k; r++) {
        const jz = ordZ[i * n + r];
        const jx = ordX[i * n + r];
        pt += Math.max(0, rkX[i * n + jz] - k);
        pc += Math.max(0, rkZ[i * n + jx] - k);
        if (rkX[i * n + jz] <= k) common++;
      }
    const norm = 2 / (n * k * (2 * n - 3 * k - 1));
    out.k.push(k);
    out.trust.push(1 - norm * pt);
    out.cont.push(1 - norm * pc);
    out.keep.push(common / (n * k));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Isomap completo sobre un conjunto de puntos                          */
/* ------------------------------------------------------------------ */

export interface IsomapFit {
  /** índices de los puntos de la componente conexa mayor, en el orden de las filas de Y y DG */
  keep: number[];
  dropped: number;
  graph: KnnGraph;
  /** distancias geodésicas del grafo entre los puntos de keep (m x m) */
  DG: Float64Array;
  /** autovalores principales de B (decreciente) */
  values: number[];
  /** incrustación en 2D de los puntos de keep */
  Y: Pt[];
}

export function isomap(X: ArrayLike<number>[], k: number, big = true): IsomapFit {
  const n = X.length;
  const D = distMat(X);
  const graph = knnGraph(D, n, k);
  const comp = components(graph.adj, n);
  let best = 0;
  comp.sizes.forEach((s, c) => {
    if (s > comp.sizes[best]) best = c;
  });
  const keep: number[] = [];
  for (let i = 0; i < n; i++) if (comp.label[i] === best) keep.push(i);
  const m = keep.length;
  const pos = new Int32Array(n).fill(-1);
  keep.forEach((v, i) => (pos[v] = i));
  const adj: Adj = { to: keep.map((v) => graph.adj.to[v].map((u) => pos[u])), w: keep.map((v) => graph.adj.w[v].slice()) };
  const DG = allPairs(adj, m);
  const D2 = new Float64Array(m * m);
  for (let i = 0; i < D2.length; i++) D2[i] = DG[i] * DG[i];
  const B = doubleCenter(D2, m);
  const e = big ? topEig(B, m, 4) : descEig(B, m);
  const co = mdsCoords(e.values, e.vecs, 2);
  return { keep, dropped: n - m, graph, DG, values: e.values.slice(0, 4), Y: co.map((r) => [r[0], r[1]] as Pt) };
}

/* ------------------------------------------------------------------ */
/* SMACOF: mayorización del stress                                      */
/* ------------------------------------------------------------------ */

export function centerRows(Z: number[][]): number[][] {
  const n = Z.length;
  const d = Z[0].length;
  const mu = new Array(d).fill(0);
  for (const z of Z) for (let c = 0; c < d; c++) mu[c] += z[c] / n;
  return Z.map((z) => z.map((v, c) => v - mu[c]));
}

/** Paso de Guttman con pesos unitarios: Z+ = (1/n) B(Z) Z, con B(Z)_ij = -delta_ij / d_ij(Z) fuera de la diagonal y filas de suma cero. */
export function guttman(D: Float64Array, Z: number[][]): number[][] {
  const n = Z.length;
  const d = Z[0].length;
  const Dz = distMat(Z);
  const out = Array.from({ length: n }, () => new Array(d).fill(0));
  for (let i = 0; i < n; i++) {
    let diag = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dz = Dz[i * n + j];
      const b = dz > 1e-12 ? -D[i * n + j] / dz : 0;
      diag -= b;
      for (let c = 0; c < d; c++) out[i][c] += b * Z[j][c];
    }
    for (let c = 0; c < d; c++) out[i][c] = (out[i][c] + diag * Z[i][c]) / n;
  }
  return out;
}

/** Mayorante tau(Z, Y) = sum delta^2 + n ||Z||^2 - 2 tr(Z^T B(Y) Y) para configuraciones centradas Z, Y. */
export function majorizer(D: Float64Array, Z: number[][], Y: number[][]): number {
  const n = Y.length;
  const d = Y[0].length;
  let eta = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) eta += D[i * n + j] * D[i * n + j];
  let zz = 0;
  for (const z of Z) for (let c = 0; c < d; c++) zz += z[c] * z[c];
  const BY = guttman(D, Y).map((r) => r.map((v) => v * n)); // B(Y) Y
  let cross = 0;
  for (let i = 0; i < n; i++) for (let c = 0; c < d; c++) cross += Z[i][c] * BY[i][c];
  return eta + n * zz - 2 * cross;
}

/* ------------------------------------------------------------------ */
/* Swiss roll con caché (compartida por los interactivos de la página)  */
/* ------------------------------------------------------------------ */

const ROLL_CACHE = new Map<boolean, Roll>();
export function getRoll(hole: boolean): Roll {
  let r = ROLL_CACHE.get(hole);
  if (!r) {
    r = swissRoll(hole, 50, 12, 3);
    ROLL_CACHE.set(hole, r);
  }
  return r;
}

const ISO_CACHE = new Map<string, IsomapFit>();
export function getIsomap(hole: boolean, k: number): IsomapFit {
  const key = `${hole}-${k}`;
  let f = ISO_CACHE.get(key);
  if (!f) {
    f = isomap(getRoll(hole).X, k, true);
    ISO_CACHE.set(key, f);
  }
  return f;
}

/** Aristas del grafo cuya longitud euclídea es mucho menor que la distancia sobre la hoja: atajos entre capas. */
export function bridgeEdges(roll: Roll, edges: [number, number, number][]): number[] {
  const out: number[] = [];
  edges.forEach(([a, b, d], idx) => {
    const sd = Math.hypot(roll.S[a][0] - roll.S[b][0], roll.S[a][1] - roll.S[b][1]);
    if (sd > 2.2 * d && sd > 5) out.push(idx);
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Autovalores de una matriz simétrica (Householder + QL)               */
/* ------------------------------------------------------------------ */

/** Autovalores (ascendentes) y autovectores (columnas de V, V[i][j]) de una matriz simétrica n x n; método de Householder más QL implícito (EISPACK, vía JAMA). */
export function eigSym(A: ArrayLike<number>, n: number): { values: Float64Array; V: Float64Array[] } {
  const V = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => A[i * n + j]));
  const d = new Float64Array(n);
  const e = new Float64Array(n);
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
  // QL implícito
  for (let i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0;
  let f = 0;
  let tst1 = 0;
  const eps = 2 ** -52;
  for (let l = 0; l < n; l++) {
    tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
    let m = l;
    while (m < n - 1) {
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
            h = V[k][i + 1];
            V[k][i + 1] = s * V[k][i] + c * h;
            V[k][i] = c * V[k][i] - s * h;
          }
        }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (Math.abs(e[l]) > eps * tst1 && iter < 80);
    }
    d[l] += f;
    e[l] = 0;
  }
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

/* ------------------------------------------------------------------ */
/* Marco con escala igual en x e y                                      */
/* ------------------------------------------------------------------ */

export function fitBox(pts: ArrayLike<number>[], W: number, H: number, pad = 18) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  const rx = Math.max(x1 - x0, 1e-9);
  const ry = Math.max(y1 - y0, 1e-9);
  const s = Math.min((W - 2 * pad) / rx, (H - 2 * pad) / ry);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const r = (v: number) => Math.round(v * 100) / 100;
  return { s, sx: (x: number) => r(W / 2 + (x - cx) * s), sy: (y: number) => r(H / 2 - (y - cy) * s) };
}

/** Escala simétrica logarítmica para dibujar autovalores de ambos signos: sign(v) log10(1 + |v|/c). */
export const slog = (v: number, c: number) => Math.sign(v) * Math.log10(1 + Math.abs(v) / c);
export const slogInv = (u: number, c: number) => Math.sign(u) * c * (10 ** Math.abs(u) - 1);
