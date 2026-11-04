/*
  Motor numérico de los interactivos de m12-l05 (clustering por densidad). Sin dependencias: todo se calcula en el navegador
  y se ha comprobado contra scikit-learn (DBSCAN, OPTICS y HDBSCAN) y contra las celdas de la lección.
  Convención de toda la lección: el vecindario N_eps(p) incluye a p, un punto es núcleo si |N_eps(p)| >= minPts, y la
  distancia núcleo c_k(p) es la distancia al k-ésimo vecino contando a p como el primero (c_1 = 0). Así, p es núcleo
  si y solo si c_minPts(p) <= eps. Es la convención de scikit-learn.
*/

export type Pt = [number, number];

/** Matriz n x n (fila por fila) de distancias euclídeas. */
export function distMatrix(pts: Pt[]): Float64Array {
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

/** Cada fila de D ordenada de menor a mayor (la entrada 0 es la distancia de cada punto a sí mismo). */
export function sortRows(D: Float64Array, n: number): Float64Array {
  const S = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    const row = Array.from(D.subarray(i * n, (i + 1) * n)).sort((a, b) => a - b);
    for (let j = 0; j < n; j++) S[i * n + j] = row[j];
  }
  return S;
}

/** Distancia núcleo c_k de todos los puntos (k = 1 da ceros). */
export function coreDist(S: Float64Array, n: number, k: number): Float64Array {
  const kk = Math.min(Math.max(1, Math.round(k)), n);
  const c = new Float64Array(n);
  for (let i = 0; i < n; i++) c[i] = S[i * n + kk - 1];
  return c;
}

export type Kind = 'core' | 'border' | 'noise';

export interface Clustering {
  /** etiqueta de cada punto: 0..count-1 o -1 para el ruido */
  labels: number[];
  kind: Kind[];
  count: number;
}

/** DBSCAN por expansión (BFS) con los puntos recorridos en orden de índice. */
export function dbscan(D: Float64Array, n: number, eps: number, minPts: number): Clustering {
  const nb: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i * n + j] <= eps) nb[i].push(j);
  const core = nb.map((a) => a.length >= minPts);
  const labels = new Array<number>(n).fill(-2); // -2: sin visitar; -1: ruido (provisional)
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (labels[i] !== -2) continue;
    if (!core[i]) {
      labels[i] = -1;
      continue;
    }
    labels[i] = c;
    const queue = [i];
    for (let h = 0; h < queue.length; h++) {
      const p = queue[h];
      for (const q of nb[p]) {
        if (labels[q] === -1) labels[q] = c; // frontera que antes se tomó por ruido
        if (labels[q] !== -2) continue;
        labels[q] = c;
        if (core[q]) queue.push(q);
      }
    }
    c++;
  }
  const kind: Kind[] = labels.map((l, i) => (l < 0 ? 'noise' : core[i] ? 'core' : 'border'));
  return { labels, kind, count: c };
}

/** Reetiqueta por tamaño decreciente (0 = el mayor), con -1 para el ruido. Devuelve también los tamaños. */
export function bySize(labels: number[]): { labels: number[]; sizes: number[] } {
  const cnt = new Map<number, number>();
  labels.forEach((l) => l >= 0 && cnt.set(l, (cnt.get(l) ?? 0) + 1));
  const order = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const m = new Map<number, number>();
  order.forEach(([l], i) => m.set(l, i));
  return { labels: labels.map((l) => (l < 0 ? -1 : m.get(l)!)), sizes: order.map((o) => o[1]) };
}

/** Misma partición (salvo renombrar clusters) restringida a los puntos con use[i]; -1 solo coincide con -1. */
export function samePartition(a: number[], b: number[], use?: boolean[]): boolean {
  const ab = new Map<number, number>();
  const ba = new Map<number, number>();
  for (let i = 0; i < a.length; i++) {
    if (use && !use[i]) continue;
    if (a[i] < 0 || b[i] < 0) {
      if (a[i] !== b[i]) return false;
      continue;
    }
    if ((ab.get(a[i]) ?? b[i]) !== b[i] || (ba.get(b[i]) ?? a[i]) !== a[i]) return false;
    ab.set(a[i], b[i]);
    ba.set(b[i], a[i]);
  }
  return true;
}

export interface OpticsResult {
  /** orden de visita: order[t] es el índice del punto t-ésimo */
  order: number[];
  /** alcanzabilidad en el orden (reach[t] es la del punto order[t]); Infinity para el primero */
  reach: number[];
  core: Float64Array;
}

/** OPTICS con eps_max = infinito: desde el punto 0, visita siempre el punto q no visitado de menor alcanzabilidad, el mínimo sobre los puntos p ya visitados de max(c(p), d(p, q)). Esa alcanzabilidad no es simétrica: solo cuenta la distancia núcleo del origen p. */
export function optics(D: Float64Array, n: number, S: Float64Array, minPts: number): OpticsResult {
  const core = coreDist(S, n, minPts);
  const r = new Float64Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  const order: number[] = [];
  const reach: number[] = [];
  for (let t = 0; t < n; t++) {
    let p = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (p < 0 || r[i] < r[p])) p = i;
    done[p] = 1;
    order.push(p);
    reach.push(r[p]);
    for (let q = 0; q < n; q++) {
      if (done[q]) continue;
      const v = Math.max(core[p], D[p * n + q]);
      if (v < r[q]) r[q] = v;
    }
  }
  return { order, reach, core };
}

/** Extracción tipo DBSCAN de un gráfico de alcanzabilidad con un corte eps' (la de scikit-learn, cluster_optics_dbscan). */
export function extractDbscan(o: OpticsResult, n: number, eps: number): number[] {
  const labels = new Array<number>(n).fill(-1);
  let c = -1;
  for (let t = 0; t < n; t++) {
    const p = o.order[t];
    const far = o.reach[t] > eps;
    const near = o.core[p] <= eps;
    if (far && near) c++;
    labels[p] = far && !near ? -1 : c;
  }
  return labels;
}

/** Distancia de alcanzabilidad mutua: max(c_a, c_b, d_ab), con ceros en la diagonal. */
export function mreach(D: Float64Array, n: number, core: Float64Array): Float64Array {
  const W = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) W[i * n + j] = Math.max(D[i * n + j], core[i], core[j]);
  return W;
}

export interface Edge {
  u: number;
  v: number;
  w: number;
}

/** Árbol de expansión mínimo (Prim, O(n^2)) sobre la matriz densa W; aristas ordenadas por peso (estable). */
export function primMST(W: Float64Array, n: number): Edge[] {
  const inT = new Uint8Array(n);
  const best = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const edges: Edge[] = [];
  best[0] = 0;
  for (let t = 0; t < n; t++) {
    let p = -1;
    for (let i = 0; i < n; i++) if (!inT[i] && (p < 0 || best[i] < best[p])) p = i;
    inT[p] = 1;
    if (from[p] >= 0) edges.push({ u: Math.min(p, from[p]), v: Math.max(p, from[p]), w: best[p] });
    for (let q = 0; q < n; q++) if (!inT[q] && W[p * n + q] < best[q]) {
      best[q] = W[p * n + q];
      from[q] = p;
    }
  }
  // orden estable: las aristas de igual peso conservan el orden de inserción de Prim (el desempate de scikit-learn)
  return edges.sort((a, b) => a.w - b.w);
}

export interface Merge {
  /** ids de los dos clusters fusionados (hojas 0..n-1; la fusión s crea el id n + s) */
  a: number;
  b: number;
  h: number;
  size: number;
}

/** Jerarquía de enlace simple a partir de las aristas del MST (ordenadas por peso), con union-find. */
export function singleLinkage(edges: Edge[], n: number): Merge[] {
  const parent = Array.from({ length: n }, (_, i) => i);
  const id = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const out: Merge[] = [];
  for (const e of edges) {
    const ru = find(e.u);
    const rv = find(e.v);
    const a = id[ru];
    const b = id[rv];
    parent[rv] = ru;
    size[ru] += size[rv];
    id[ru] = n + out.length;
    out.push({ a: Math.min(a, b), b: Math.max(a, b), h: e.w, size: size[ru] });
  }
  return out;
}

/** Altura del enlace simple a la que dos puntos quedan juntos por primera vez (distancia cofenética) entre los puntos i y j. */
export function mergeHeightBetween(merges: Merge[], n: number, i: number, j: number): number {
  const parent = Array.from({ length: n }, (_, k) => k);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const rep = new Map<number, number>();
  for (let k = 0; k < n; k++) rep.set(k, k);
  for (let s = 0; s < merges.length; s++) {
    const ra = find(rep.get(merges[s].a)!);
    const rb = find(rep.get(merges[s].b)!);
    parent[rb] = ra;
    rep.set(n + s, ra);
    if (find(i) === find(j)) return merges[s].h;
  }
  return Infinity;
}

/* ---------- Árbol condensado de HDBSCAN ---------- */

export interface CNode {
  id: number;
  parent: number;
  children: number[];
  /** lambda = 1/h en el que nace el cluster (0 para la raíz) */
  lamBirth: number;
  /** lambda en el que el cluster se divide en dos hijos o en el que caen sus últimos puntos */
  lamEnd: number;
  /** puntos del cluster en el instante de nacer */
  size: number;
  /** puntos que salen del cluster uno a uno (o en grupos pequeños) a un lambda dado; en el orden de lambda creciente */
  falls: { lam: number; pts: number[] }[];
  /** puntos que pasan a los hijos en la división (0 si no hay división) */
  splitSize: number;
  stability: number;
}

function leavesUnder(merges: Merge[], n: number, id: number, out: number[] = []): number[] {
  const stack = [id];
  while (stack.length) {
    const x = stack.pop()!;
    if (x < n) out.push(x);
    else stack.push(merges[x - n].a, merges[x - n].b);
  }
  return out;
}

/** Condensa la jerarquía de enlace simple con min_cluster_size = mcs y calcula la estabilidad de cada nodo. */
export function condense(merges: Merge[], n: number, mcs: number): CNode[] {
  const nodes: CNode[] = [];
  const sz = (id: number) => (id < n ? 1 : merges[id - n].size);
  const mk = (parent: number, lamBirth: number, size: number): CNode => {
    const nd: CNode = { id: nodes.length, parent, children: [], lamBirth, lamEnd: lamBirth, size, falls: [], splitSize: 0, stability: 0 };
    nodes.push(nd);
    if (parent >= 0) nodes[parent].children.push(nd.id);
    return nd;
  };
  const walk = (dn: number, cn: CNode) => {
    const m = merges[dn - n];
    const lam = m.h > 0 ? 1 / m.h : 1e9;
    const sa = sz(m.a);
    const sb = sz(m.b);
    if (sa >= mcs && sb >= mcs) {
      cn.lamEnd = lam;
      cn.splitSize = sa + sb;
      walk(m.a, mk(cn.id, lam, sa));
      walk(m.b, mk(cn.id, lam, sb));
    } else if (sa < mcs && sb < mcs) {
      cn.lamEnd = lam;
      cn.falls.push({ lam, pts: [...leavesUnder(merges, n, m.a), ...leavesUnder(merges, n, m.b)] });
    } else {
      const [small, big] = sa < mcs ? [m.a, m.b] : [m.b, m.a];
      cn.falls.push({ lam, pts: leavesUnder(merges, n, small) });
      walk(big, cn);
    }
  };
  if (merges.length === 0) return nodes;
  walk(n + merges.length - 1, mk(-1, 0, n));
  for (const nd of nodes) {
    nd.stability = nd.falls.reduce((s, f) => s + f.pts.length * (f.lam - nd.lamBirth), 0) + nd.splitSize * (nd.lamEnd - nd.lamBirth);
  }
  return nodes;
}

/** Puntos presentes en el cluster al nivel lambda (el ancho de la rama): size menos los que ya han salido. */
export function widthAt(nd: CNode, lam: number): number {
  let w = nd.size;
  for (const f of nd.falls) if (f.lam <= lam) w -= f.pts.length;
  return w;
}

export interface Selection {
  selected: boolean[];
  /** suma de las estabilidades óptimas de los hijos (solo en nodos con hijos) */
  childSum: number[];
  /** valor óptimo del subárbol de cada nodo */
  best: number[];
}

/** Selección de clusters: 'eom' (exceso de masa, por estabilidad) u 'leaf' (todas las hojas). La raíz nunca se elige salvo allowSingle. */
export function select(tree: CNode[], method: 'eom' | 'leaf', allowSingle = false): Selection {
  const m = tree.length;
  const selected = new Array<boolean>(m).fill(false);
  const childSum = new Array<number>(m).fill(0);
  const best = new Array<number>(m).fill(0);
  if (m === 0) return { selected, childSum, best };
  const isLeaf = (i: number) => tree[i].children.length === 0;
  if (method === 'leaf') {
    for (let i = 0; i < m; i++) if (isLeaf(i) && (i !== 0 || allowSingle)) selected[i] = true;
    for (let i = m - 1; i >= 0; i--) {
      childSum[i] = tree[i].children.reduce((s, c) => s + best[c], 0);
      best[i] = isLeaf(i) ? tree[i].stability : childSum[i];
    }
    return { selected, childSum, best };
  }
  // los hijos tienen siempre un id mayor que el padre: de abajo arriba
  const keep = new Array<boolean>(m).fill(false);
  for (let i = m - 1; i >= 0; i--) {
    const nd = tree[i];
    childSum[i] = nd.children.reduce((s, c) => s + best[c], 0);
    if (isLeaf(i)) {
      keep[i] = i !== 0 || allowSingle;
      best[i] = keep[i] ? nd.stability : 0;
    } else if (i === 0 && !allowSingle) {
      keep[i] = false;
      best[i] = childSum[i];
    } else if (nd.stability >= childSum[i]) {
      keep[i] = true;
      best[i] = nd.stability;
    } else {
      keep[i] = false;
      best[i] = childSum[i];
    }
  }
  // un nodo queda seleccionado si "keep" y ningún antecesor lo está
  const walk = (i: number, covered: boolean) => {
    if (keep[i] && !covered) selected[i] = true;
    for (const c of tree[i].children) walk(c, covered || selected[i]);
  };
  if (m) walk(0, false);
  return { selected, childSum, best };
}

/** Todos los puntos de un nodo del árbol condensado (los que caen en él y en sus descendientes). */
export function nodePoints(tree: CNode[], id: number, out: number[] = []): number[] {
  for (const f of tree[id].falls) out.push(...f.pts);
  for (const c of tree[id].children) nodePoints(tree, c, out);
  return out;
}

/** Etiqueta de cada punto: el id del nodo seleccionado que lo contiene, o -1 (ruido). */
export function labelPoints(tree: CNode[], sel: boolean[], n: number): number[] {
  const labels = new Array<number>(n).fill(-1);
  tree.forEach((nd, i) => {
    if (sel[i]) for (const p of nodePoints(tree, i)) labels[p] = i;
  });
  return labels;
}

/** HDBSCAN completo sobre una matriz de distancias: núcleo, alcanzabilidad mutua, MST, jerarquía, condensación y selección. */
export function hdbscan(D: Float64Array, n: number, S: Float64Array, minSamples: number, mcs: number, method: 'eom' | 'leaf', allowSingle = false) {
  const core = coreDist(S, n, minSamples);
  const W = mreach(D, n, core);
  const edges = primMST(W, n);
  const merges = singleLinkage(edges, n);
  const tree = condense(merges, n, mcs);
  const sel = select(tree, method, allowSingle);
  const raw = labelPoints(tree, sel.selected, n);
  return { core, edges, merges, tree, sel, labels: raw };
}

/** Punto de máxima distancia a la cuerda en una curva creciente (el «codo» de un gráfico de k-distancias ordenado). */
export function kneeIndex(y: number[]): number {
  const n = y.length;
  if (n < 3) return 0;
  const y0 = y[0];
  const y1 = y[n - 1];
  let best = 0;
  let bv = -Infinity;
  for (let i = 0; i < n; i++) {
    const chord = y0 + ((y1 - y0) * i) / (n - 1);
    const v = (chord - y[i]) / Math.max(1e-12, y1 - y0);
    if (v > bv) {
      bv = v;
      best = i;
    }
  }
  return best;
}
