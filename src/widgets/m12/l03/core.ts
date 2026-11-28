import type { Locale } from '@/lib/i18n';
/*
  Motor numérico de los interactivos de m12-l03 (clustering jerárquico). Sin dependencias.
  Todo se calcula aquí, en el navegador, y se puede comprobar contra scipy.cluster.hierarchy:
  - linkage(): aglomerativo ingenuo con la actualización de Lance-Williams (la misma que implementa la celda de la lección).
    Para ward y centroide opera con distancias euclídeas al cuadrado y devuelve alturas en la convención de SciPy:
    centroide: ||c_A - c_B||; Ward: sqrt(2 |A||B|/(|A|+|B|)) ||c_A - c_B|| = sqrt(2 * aumento de inercia).
  - primMST(): árbol de expansión mínimo de Prim en O(n^2) sobre la matriz densa.
*/

export type Method = 'single' | 'complete' | 'average' | 'ward' | 'centroid';

export interface Merge {
  /** ids de los dos clusters fusionados (hojas 0..n-1; la fusión número s crea el id n + s), con a < b */
  a: number;
  b: number;
  /** altura de la fusión */
  h: number;
  /** tamaño del cluster resultante */
  size: number;
}

export type Pt = [number, number];

/** Matriz n x n (fila por fila) de distancias euclídeas. */
export function euclid(pts: Pt[]): Float64Array {
  const n = pts.length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      D[i * n + j] = d;
      D[j * n + i] = d;
    }
  }
  return D;
}

export const ENGLISH_METHOD_LABEL: Record<Method, string> = {
  single: 'Single',
  complete: 'Complete',
  average: 'Average',
  ward: 'Ward',
  centroid: 'Centroid',
};

export const METHOD_LABEL: Record<Method, string> = {
  single: 'Simple',
  complete: 'Completo',
  average: 'Medio',
  ward: 'Ward',
  centroid: 'Centroide',
};

/** Aglomerativo ingenuo, O(n^3), con la fórmula de Lance-Williams. D son distancias euclídeas (no al cuadrado). */
export function linkage(D: Float64Array, n: number, method: Method): Merge[] {
  const sq = method === 'ward' || method === 'centroid';
  const W = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) W[i] = sq ? D[i] * D[i] : D[i];
  const id = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const active = new Array<boolean>(n).fill(true);
  const out: Merge[] = [];
  for (let s = 0; s < n - 1; s++) {
    let bi = -1;
    let bj = -1;
    let bv = Infinity;
    for (let i = 0; i < n; i++) {
      if (!active[i]) continue;
      for (let j = i + 1; j < n; j++) {
        if (active[j] && W[i * n + j] < bv) {
          bv = W[i * n + j];
          bi = i;
          bj = j;
        }
      }
    }
    const ni = size[bi];
    const nj = size[bj];
    const wij = bv;
    for (let k = 0; k < n; k++) {
      if (!active[k] || k === bi || k === bj) continue;
      const nk = size[k];
      const wik = W[bi * n + k];
      const wjk = W[bj * n + k];
      let w: number;
      if (method === 'single') w = Math.min(wik, wjk);
      else if (method === 'complete') w = Math.max(wik, wjk);
      else if (method === 'average') w = (ni * wik + nj * wjk) / (ni + nj);
      else if (method === 'ward') w = ((nk + ni) * wik + (nk + nj) * wjk - nk * wij) / (ni + nj + nk);
      else w = (ni * wik + nj * wjk) / (ni + nj) - (ni * nj * wij) / ((ni + nj) * (ni + nj));
      W[bi * n + k] = w;
      W[k * n + bi] = w;
    }
    const a = Math.min(id[bi], id[bj]);
    const b = Math.max(id[bi], id[bj]);
    out.push({ a, b, h: sq ? Math.sqrt(Math.max(0, wij)) : wij, size: ni + nj });
    id[bi] = n + s;
    size[bi] = ni + nj;
    active[bj] = false;
  }
  return out;
}

/** Miembros (índices de hoja) de cada nodo del árbol: hojas 0..n-1 y fusiones n..2n-2. */
export function members(merges: Merge[], n: number): number[][] {
  const m: number[][] = Array.from({ length: n }, (_, i) => [i]);
  for (const mg of merges) m.push(m[mg.a].concat(m[mg.b]));
  return m;
}

/** Etiquetas (0..c-1) de los puntos tras aplicar las primeras `steps` fusiones, en el orden de creación. */
export function labelsAfter(merges: Merge[], n: number, steps: number): { labels: number[]; count: number; nodeOf: number[] } {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const rep = Array.from({ length: n }, (_, i) => i); // una hoja de cada nodo del árbol
  const node = Array.from({ length: n }, (_, i) => i); // nodo del árbol que corresponde a cada raíz
  for (let s = 0; s < steps; s++) {
    const m = merges[s];
    rep.push(rep[m.a]);
    const ra = find(rep[m.a]);
    const rb = find(rep[m.b]);
    parent[rb] = ra;
    node[ra] = n + s;
  }
  const lab = new Map<number, number>();
  const labels = new Array<number>(n);
  const nodeOf = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!lab.has(r)) lab.set(r, lab.size);
    labels[i] = lab.get(r)!;
    nodeOf[i] = node[r];
  }
  return { labels, count: lab.size, nodeOf };
}

/** Partición en k clusters (cortando las k - 1 fusiones más altas; exige un enlace monótono). */
export function cutK(merges: Merge[], n: number, k: number): number[] {
  return labelsAfter(merges, n, n - Math.max(1, Math.min(n, k))).labels;
}

/** Partición con las fusiones de altura <= t (enlaces monótonos). */
export function cutHeight(merges: Merge[], n: number, t: number): { labels: number[]; count: number } {
  let s = 0;
  while (s < merges.length && merges[s].h <= t) s++;
  const r = labelsAfter(merges, n, s);
  return { labels: r.labels, count: r.count };
}

/** Orden de las hojas en el dendrograma y posición horizontal (en unidades de hoja) de cada nodo. */
export function layout(merges: Merge[], n: number): { order: number[]; x: number[] } {
  const order: number[] = [];
  const x = new Array<number>(2 * n - 1).fill(0);
  if (n === 1) return { order: [0], x: [0] };
  const root = 2 * n - 2;
  const stack: number[] = [root];
  while (stack.length) {
    const v = stack.pop()!;
    if (v < n) order.push(v);
    else {
      const m = merges[v - n];
      stack.push(m.b);
      stack.push(m.a);
    }
  }
  const pos = new Array<number>(n);
  order.forEach((leaf, i) => (pos[leaf] = i));
  for (let i = 0; i < n; i++) x[i] = pos[i];
  for (let s = 0; s < merges.length; s++) x[n + s] = (x[merges[s].a] + x[merges[s].b]) / 2;
  return { order, x };
}

/** Matriz cofenética (n x n): altura de la fusión que junta por primera vez cada par de hojas. */
export function cophenetic(merges: Merge[], n: number): Float64Array {
  const C = new Float64Array(n * n);
  const mem: number[][] = Array.from({ length: n }, (_, i) => [i]);
  for (const m of merges) {
    for (const i of mem[m.a]) {
      for (const j of mem[m.b]) {
        C[i * n + j] = m.h;
        C[j * n + i] = m.h;
      }
    }
    mem.push(mem[m.a].concat(mem[m.b]));
  }
  return C;
}

/** Correlación de Pearson entre las distancias originales y las cofenéticas (pares i < j). */
export function copheneticCorr(D: Float64Array, C: Float64Array, n: number): number {
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let m = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const x = D[i * n + j];
      const y = C[i * n + j];
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
      m++;
    }
  }
  const cov = sxy / m - (sx / m) * (sy / m);
  const vx = sxx / m - (sx / m) ** 2;
  const vy = syy / m - (sy / m) ** 2;
  return vx > 1e-12 && vy > 1e-12 ? cov / Math.sqrt(vx * vy) : NaN;
}

export interface Edge {
  u: number;
  v: number;
  w: number;
}

/** Árbol de expansión mínimo de Prim, O(n^2), sobre la matriz densa de distancias. Aristas ordenadas por peso. */
export function primMST(D: Float64Array, n: number): Edge[] {
  const inTree = new Array<boolean>(n).fill(false);
  const best = new Float64Array(n).fill(Infinity);
  const from = new Array<number>(n).fill(-1);
  best[0] = 0;
  const edges: Edge[] = [];
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i] < best[u])) u = i;
    inTree[u] = true;
    if (from[u] >= 0) edges.push({ u: from[u], v: u, w: best[u] });
    for (let v = 0; v < n; v++) {
      if (!inTree[v] && D[u * n + v] < best[v]) {
        best[v] = D[u * n + v];
        from[v] = u;
      }
    }
  }
  return edges.sort((p, q) => p.w - q.w);
}

/** Componentes conexas con aristas dadas (union-find). Etiquetas en el orden de aparición. */
export function components(n: number, edges: Iterable<[number, number]>): { labels: number[]; count: number } {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (const [u, v] of edges) {
    const a = find(u);
    const b = find(v);
    if (a !== b) parent[b] = a;
  }
  const lab = new Map<number, number>();
  const labels = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!lab.has(r)) lab.set(r, lab.size);
    labels[i] = lab.get(r)!;
  }
  return { labels, count: lab.size };
}

/** Pureza de una partición respecto a etiquetas verdaderas: fracción de puntos cuyo cluster tiene su misma clase mayoritaria. */
export function purity(labels: number[], truth: number[], use: boolean[]): number {
  const cnt = new Map<number, Map<number, number>>();
  let tot = 0;
  for (let i = 0; i < labels.length; i++) {
    if (!use[i]) continue;
    tot++;
    const m = cnt.get(labels[i]) ?? new Map<number, number>();
    m.set(truth[i], (m.get(truth[i]) ?? 0) + 1);
    cnt.set(labels[i], m);
  }
  let ok = 0;
  for (const m of cnt.values()) ok += Math.max(...m.values());
  return tot ? ok / tot : NaN;
}

/** Nombre del enlace dentro de una frase («el enlace simple», «el enlace de Ward»). */
export const methodName = (m: Method, locale: Locale = 'es'): string => {
  if (m === 'ward') return locale === 'en' ? 'Ward' : 'de Ward';
  const labels = locale === 'en' ? ENGLISH_METHOD_LABEL : METHOD_LABEL;
  return labels[m].toLowerCase();
};
