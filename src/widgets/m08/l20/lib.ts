/*
  Utilidades compartidas por los interactivos de m08-l20 (árboles generadores mínimos).
  Todo es puro (sin React ni alias de módulos) para poder ejecutarlo y contrastarlo con Python.

  Convenciones:
  - Los grafos de las figuras son geométricos: el peso de una arista es su longitud (en unidades de 0.1, con un decimal).
  - Las aristas se guardan ORDENADAS por peso y su `id` es su rango: así los pesos son distintos (se desempata con +0.1) y
    el árbol mínimo es único, como en el teorema de la lección.
*/

/** Coordenada de SVG redondeada a centésimas: servidor y navegador coinciden. */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con `digits` decimales y signo menos tipográfico. */
export function num(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function prng(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = uniform();
    while (v === 0) v = uniform();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return { uniform, normal };
}

/* ------------------------------------------------------------------ */
/* Grafos geométricos                                                   */
/* ------------------------------------------------------------------ */

export interface Pt {
  x: number;
  y: number;
}
export interface Edge {
  id: number;
  u: number;
  v: number;
  w: number;
}
export interface Graph {
  n: number;
  pts: Pt[];
  edges: Edge[];
  /** adj[v] = ids de las aristas incidentes a v */
  adj: number[][];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(a, b, c);
  const d2 = o(a, b, d);
  const d3 = o(c, d, a);
  const d4 = o(c, d, b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Puntos con distancia mínima entre ellos (muestreo por rechazo reproducible). */
export function scatterPoints(n: number, seed: number, box = { x0: 0.06, x1: 0.94, y0: 0.07, y1: 0.93 }): Pt[] {
  const r = prng(seed);
  const pts: Pt[] = [];
  let dmin = 0.78 / Math.sqrt(n);
  let tries = 0;
  while (pts.length < n) {
    const p = { x: box.x0 + (box.x1 - box.x0) * r.uniform(), y: box.y0 + (box.y1 - box.y0) * r.uniform() };
    if (pts.every((q) => dist(p, q) >= dmin)) {
      pts.push(p);
      tries = 0;
    } else if (++tries > 300) {
      dmin *= 0.93;
      tries = 0;
    }
  }
  return pts;
}

/** Construye un grafo a partir de puntos y pares (u, v): pesos geométricos distintos y aristas ordenadas por peso. */
export function buildGraph(pts: Pt[], pairs: [number, number][]): Graph {
  const n = pts.length;
  const raw = pairs.map(([u, v]) => ({ u: Math.min(u, v), v: Math.max(u, v), w: Math.round(dist(pts[u], pts[v]) * 1000) / 10 }));
  raw.sort((a, b) => a.w - b.w || a.u - b.u || a.v - b.v);
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].w <= raw[i - 1].w) raw[i].w = Math.round((raw[i - 1].w + 0.1) * 10) / 10;
  }
  const edges: Edge[] = raw.map((e, id) => ({ id, ...e }));
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const e of edges) {
    adj[e.u].push(e.id);
    adj[e.v].push(e.id);
  }
  return { n, pts, edges, adj };
}

/**
 * Grafo de Gabriel (contiene el árbol generador mínimo euclídeo, es plano y conexo) más las aristas a los
 * 3 vecinos más próximos que no cruzan ninguna otra: da ciclos de sobra sin dibujar cruces.
 */
export function geoGraph(n: number, seed: number): Graph {
  const pts = scatterPoints(n, seed);
  const has = new Set<string>();
  const pairs: [number, number][] = [];
  const key = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dij2 = (pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2;
      let ok = true;
      for (let k = 0; k < n && ok; k++) {
        if (k === i || k === j) continue;
        const dik2 = (pts[i].x - pts[k].x) ** 2 + (pts[i].y - pts[k].y) ** 2;
        const djk2 = (pts[j].x - pts[k].x) ** 2 + (pts[j].y - pts[k].y) ** 2;
        if (dik2 + djk2 < dij2) ok = false;
      }
      if (ok) {
        pairs.push([i, j]);
        has.add(key(i, j));
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const near = Array.from({ length: n }, (_, j) => j)
      .filter((j) => j !== i)
      .sort((a, b) => dist(pts[i], pts[a]) - dist(pts[i], pts[b]))
      .slice(0, 3);
    for (const j of near) {
      if (has.has(key(i, j))) continue;
      if (pairs.some(([a, b]) => a !== i && a !== j && b !== i && b !== j && segmentsCross(pts[i], pts[j], pts[a], pts[b]))) continue;
      pairs.push([i, j]);
      has.add(key(i, j));
    }
  }
  return buildGraph(pts, pairs);
}

/* ------------------------------------------------------------------ */
/* Union-find mínimo (con unión por tamaño y compresión)                */
/* ------------------------------------------------------------------ */

export class DSU {
  p: number[];
  s: number[];
  count: number;
  constructor(n: number) {
    this.p = Array.from({ length: n }, (_, i) => i);
    this.s = new Array(n).fill(1);
    this.count = n;
  }
  find(x: number): number {
    while (this.p[x] !== x) {
      this.p[x] = this.p[this.p[x]];
      x = this.p[x];
    }
    return x;
  }
  union(a: number, b: number): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if (this.s[ra] < this.s[rb]) [ra, rb] = [rb, ra];
    this.p[rb] = ra;
    this.s[ra] += this.s[rb];
    this.count--;
    return true;
  }
}

/* ------------------------------------------------------------------ */
/* Operaciones sobre árboles (listas de ids de aristas)                 */
/* ------------------------------------------------------------------ */

export function treeWeight(g: Graph, ids: number[]): number {
  let s = 0;
  for (const id of ids) s += g.edges[id].w;
  return Math.round(s * 10) / 10;
}

/** Camino (ids de aristas) entre a y b dentro del bosque `ids`, o null si no están conectados. */
export function forestPath(g: Graph, ids: number[], a: number, b: number): number[] | null {
  const adj: Map<number, [number, number][]> = new Map();
  for (const id of ids) {
    const e = g.edges[id];
    if (!adj.has(e.u)) adj.set(e.u, []);
    if (!adj.has(e.v)) adj.set(e.v, []);
    adj.get(e.u)!.push([e.v, id]);
    adj.get(e.v)!.push([e.u, id]);
  }
  const prev = new Map<number, [number, number]>();
  prev.set(a, [-1, -1]);
  const queue = [a];
  for (let h = 0; h < queue.length; h++) {
    const x = queue[h];
    if (x === b) break;
    for (const [y, id] of adj.get(x) ?? []) {
      if (!prev.has(y)) {
        prev.set(y, [x, id]);
        queue.push(y);
      }
    }
  }
  if (!prev.has(b)) return null;
  const path: number[] = [];
  let cur = b;
  while (cur !== a) {
    const [p, id] = prev.get(cur)!;
    path.push(id);
    cur = p;
  }
  return path.reverse();
}

/** Kruskal con aristas obligadas y prohibidas. Devuelve null si no existe ningún árbol generador así. */
export function constrainedTree(g: Graph, mustIn: number[] = [], mustOut: number[] = []): number[] | null {
  const dsu = new DSU(g.n);
  const out = new Set(mustOut);
  const tree: number[] = [];
  for (const id of mustIn) {
    const e = g.edges[id];
    if (!dsu.union(e.u, e.v)) return null;
    tree.push(id);
  }
  for (const e of g.edges) {
    if (out.has(e.id) || mustIn.includes(e.id)) continue;
    if (dsu.union(e.u, e.v)) tree.push(e.id);
  }
  return dsu.count === 1 ? tree.sort((a, b) => a - b) : null;
}

export const mstEdges = (g: Graph): number[] => constrainedTree(g) ?? [];

/* ------------------------------------------------------------------ */
/* Trazas de los tres algoritmos                                        */
/* ------------------------------------------------------------------ */

export interface KruskalStep {
  edge: number;
  accepted: boolean;
  /** si se rechaza: el camino del árbol que ya unía los extremos (el ciclo que se cerraría) */
  cycle: number[];
  tree: number[];
}

/** Kruskal: una entrada por arista examinada, hasta completar el árbol. */
export function kruskalTrace(g: Graph): KruskalStep[] {
  const dsu = new DSU(g.n);
  const tree: number[] = [];
  const steps: KruskalStep[] = [];
  for (const e of g.edges) {
    if (tree.length === g.n - 1) break;
    if (dsu.union(e.u, e.v)) {
      tree.push(e.id);
      steps.push({ edge: e.id, accepted: true, cycle: [], tree: tree.slice() });
    } else {
      steps.push({ edge: e.id, accepted: false, cycle: forestPath(g, tree, e.u, e.v) ?? [], tree: tree.slice() });
    }
  }
  return steps;
}

export interface PrimStep {
  vertex: number;
  via: number;
  tree: number[];
  inTree: boolean[];
}

/** Prim desde `root`: una entrada por vértice incorporado (la primera es la raíz). */
export function primTrace(g: Graph, root: number): PrimStep[] {
  const inTree = new Array(g.n).fill(false);
  inTree[root] = true;
  const tree: number[] = [];
  const steps: PrimStep[] = [{ vertex: root, via: -1, tree: [], inTree: inTree.slice() }];
  while (tree.length < g.n - 1) {
    let best = -1;
    for (const e of g.edges) {
      if (inTree[e.u] !== inTree[e.v]) {
        best = e.id;
        break; // las aristas están ordenadas por peso: la primera que cruza es la más ligera
      }
    }
    if (best < 0) break;
    const e = g.edges[best];
    const v = inTree[e.u] ? e.v : e.u;
    inTree[v] = true;
    tree.push(best);
    steps.push({ vertex: v, via: best, tree: tree.slice(), inTree: inTree.slice() });
  }
  return steps;
}

export interface BoruvkaFrame {
  kind: 'start' | 'select' | 'merge';
  phase: number;
  /** etiqueta de componente de cada vértice que se muestra en este fotograma */
  comp: number[];
  /** aristas elegidas en la fase (solo en 'select' y 'merge') */
  chosen: number[];
  /** componente que eligió cada arista elegida (para colorearla) */
  chosenBy: number[];
  /** aristas ya en el árbol al terminar la fase anterior (en 'select') o al terminar esta (en 'merge') */
  tree: number[];
}

function relabel(dsu: DSU, n: number): number[] {
  const label = new Map<number, number>();
  const comp: number[] = [];
  for (let v = 0; v < n; v++) {
    const r = dsu.find(v);
    if (!label.has(r)) label.set(r, label.size);
    comp.push(label.get(r)!);
  }
  return comp;
}

/** Borůvka con desempate por rango de arista (id): cada fase tiene dos fotogramas, selección y fusión. */
export function boruvkaTrace(g: Graph): BoruvkaFrame[] {
  const dsu = new DSU(g.n);
  const tree: number[] = [];
  const frames: BoruvkaFrame[] = [{ kind: 'start', phase: 0, comp: relabel(dsu, g.n), chosen: [], chosenBy: [], tree: [] }];
  let phase = 0;
  while (dsu.count > 1) {
    phase++;
    const comp = relabel(dsu, g.n);
    const best = new Map<number, number>();
    for (const e of g.edges) {
      const cu = comp[e.u];
      const cv = comp[e.v];
      if (cu === cv) continue;
      if (!best.has(cu)) best.set(cu, e.id);
      if (!best.has(cv)) best.set(cv, e.id);
    }
    const chosen: number[] = [];
    const chosenBy: number[] = [];
    const seen = new Set<number>();
    for (const [c, id] of [...best.entries()].sort((a, b) => a[0] - b[0])) {
      if (!seen.has(id)) {
        seen.add(id);
        chosen.push(id);
        chosenBy.push(c);
      }
    }
    frames.push({ kind: 'select', phase, comp, chosen, chosenBy, tree: tree.slice() });
    for (const id of chosen) {
      const e = g.edges[id];
      if (dsu.union(e.u, e.v)) tree.push(id);
    }
    frames.push({ kind: 'merge', phase, comp: relabel(dsu, g.n), chosen, chosenBy, tree: tree.slice() });
  }
  return frames;
}

/* ------------------------------------------------------------------ */
/* Crecer un árbol desde una raíz: regla de Prim o de Dijkstra          */
/* ------------------------------------------------------------------ */

export type GrowRule = 'prim' | 'dijkstra';

export interface GrowStep {
  vertex: number;
  via: number;
  /** claves de los vértices de la frontera (Infinity fuera de ella) justo antes de elegir este vértice */
  keys: number[];
  /** distancia a la raíz por el árbol hasta este vértice */
  dist: number;
  tree: number[];
  inTree: boolean[];
}

export function growTrace(g: Graph, root: number, rule: GrowRule): GrowStep[] {
  const key = new Array(g.n).fill(Infinity);
  const via = new Array(g.n).fill(-1);
  const d = new Array(g.n).fill(Infinity);
  const inTree = new Array(g.n).fill(false);
  const tree: number[] = [];
  const steps: GrowStep[] = [];
  key[root] = 0;
  d[root] = 0;
  for (let it = 0; it < g.n; it++) {
    let u = -1;
    for (let v = 0; v < g.n; v++) if (!inTree[v] && (u < 0 || key[v] < key[u])) u = v;
    if (u < 0 || key[u] === Infinity) break;
    const keysNow = key.map((k, v) => (inTree[v] ? Infinity : k));
    inTree[u] = true;
    if (via[u] >= 0) tree.push(via[u]);
    steps.push({ vertex: u, via: via[u], keys: keysNow, dist: d[u], tree: tree.slice(), inTree: inTree.slice() });
    for (const id of g.adj[u]) {
      const e = g.edges[id];
      const v = e.u === u ? e.v : e.u;
      if (inTree[v]) continue;
      const nk = rule === 'prim' ? e.w : d[u] + e.w;
      if (nk < key[v]) {
        key[v] = nk;
        via[v] = id;
        d[v] = d[u] + e.w;
      }
    }
  }
  return steps;
}

/** Distancias desde `root` dentro del árbol dado. */
export function treeDistances(g: Graph, ids: number[], root: number): number[] {
  const adj: [number, number][][] = Array.from({ length: g.n }, () => []);
  for (const id of ids) {
    const e = g.edges[id];
    adj[e.u].push([e.v, e.w]);
    adj[e.v].push([e.u, e.w]);
  }
  const d = new Array(g.n).fill(Infinity);
  d[root] = 0;
  const stack = [root];
  while (stack.length) {
    const x = stack.pop()!;
    for (const [y, w] of adj[x]) {
      if (d[y] === Infinity) {
        d[y] = d[x] + w;
        stack.push(y);
      }
    }
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Cortes                                                               */
/* ------------------------------------------------------------------ */

export function crossingEdges(g: Graph, inS: boolean[]): number[] {
  return g.edges.filter((e) => inS[e.u] !== inS[e.v]).map((e) => e.id);
}

/* ------------------------------------------------------------------ */
/* Enlace simple: puntos, árbol mínimo euclídeo y dendrograma           */
/* ------------------------------------------------------------------ */

export type SLKind = 'tres' | 'lunas' | 'puente';

export const SL_LABEL: Record<SLKind, string> = {
  tres: 'Tres grupos',
  lunas: 'Dos lunas',
  puente: 'Puente entre grupos',
};

export function slPoints(kind: SLKind, seed: number): Pt[] {
  const r = prng(seed * 7919 + 13);
  const pts: Pt[] = [];
  const blob = (cx: number, cy: number, s: number, k: number) => {
    for (let i = 0; i < k; i++) pts.push({ x: cx + s * r.normal(), y: cy + s * r.normal() });
  };
  if (kind === 'tres') {
    blob(0.24, 0.3, 0.05, 11);
    blob(0.72, 0.28, 0.055, 12);
    blob(0.5, 0.76, 0.05, 11);
  } else if (kind === 'lunas') {
    // dos lunas clásicas: la superior (cos t, sin t) y la inferior (1 - cos t, 0.5 - sin t), de radio 0.27
    const R = 0.27;
    for (let i = 0; i < 20; i++) {
      const t = (Math.PI * (i + 0.5)) / 20;
      pts.push({ x: 0.1 + R * (Math.cos(t) + 1) + 0.012 * r.normal(), y: 0.28 + R * (1 - Math.sin(t)) + 0.012 * r.normal() });
    }
    for (let i = 0; i < 20; i++) {
      const t = (Math.PI * (i + 0.5)) / 20;
      pts.push({ x: 0.1 + R * (2 - Math.cos(t)) + 0.012 * r.normal(), y: 0.28 + R * (1 - (0.5 - Math.sin(t))) + 0.012 * r.normal() });
    }
  } else {
    blob(0.2, 0.5, 0.055, 14);
    blob(0.8, 0.5, 0.055, 14);
    for (let i = 0; i < 6; i++) pts.push({ x: 0.31 + 0.38 * ((i + 0.5) / 6) + 0.006 * r.normal(), y: 0.5 + 0.012 * r.normal() });
  }
  return pts.map((p) => ({ x: Math.min(0.97, Math.max(0.03, p.x)), y: Math.min(0.97, Math.max(0.03, p.y)) }));
}

export interface MstEdge {
  u: number;
  v: number;
  w: number;
}

/** Árbol generador mínimo del grafo completo euclídeo (Prim con array, O(n²)). Aristas ordenadas por peso. */
export function euclideanMst(pts: Pt[]): MstEdge[] {
  const n = pts.length;
  const inT = new Array(n).fill(false);
  const key = new Array(n).fill(Infinity);
  const from = new Array(n).fill(-1);
  key[0] = 0;
  const out: MstEdge[] = [];
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let v = 0; v < n; v++) if (!inT[v] && (u < 0 || key[v] < key[u])) u = v;
    inT[u] = true;
    if (from[u] >= 0) out.push({ u: from[u], v: u, w: key[u] });
    for (let v = 0; v < n; v++) {
      if (inT[v]) continue;
      const d = dist(pts[u], pts[v]);
      if (d < key[v]) {
        key[v] = d;
        from[v] = u;
      }
    }
  }
  return out.sort((a, b) => a.w - b.w);
}

export interface DendroNode {
  /** índice de hoja si es hoja; en otro caso, índice de fusión */
  id: number;
  leaf: boolean;
  left?: DendroNode;
  right?: DendroNode;
  height: number;
  size: number;
  /** posición horizontal (en unidades de hoja) */
  pos: number;
}

/** Dendrograma de enlace simple a partir de las aristas del árbol mínimo ordenadas (Kruskal sobre el árbol). */
export function dendrogram(n: number, mst: MstEdge[]): { root: DendroNode; order: number[]; leafPos: number[] } {
  const dsu = new DSU(n);
  const top: DendroNode[] = Array.from({ length: n }, (_, i) => ({ id: i, leaf: true, height: 0, size: 1, pos: 0 }));
  let root = top[0];
  mst.forEach((e, k) => {
    const ra = dsu.find(e.u);
    const rb = dsu.find(e.v);
    dsu.union(e.u, e.v);
    const r = dsu.find(e.u);
    const a = top[ra];
    const b = top[rb];
    const node: DendroNode = { id: k, leaf: false, left: a.size >= b.size ? a : b, right: a.size >= b.size ? b : a, height: e.w, size: a.size + b.size, pos: 0 };
    top[r] = node;
    root = node;
  });
  const order: number[] = [];
  const leafPos = new Array(n).fill(0);
  const walk = (nd: DendroNode) => {
    if (nd.leaf) {
      nd.pos = order.length;
      leafPos[nd.id] = nd.pos;
      order.push(nd.id);
      return;
    }
    walk(nd.left!);
    walk(nd.right!);
    nd.pos = (nd.left!.pos + nd.right!.pos) / 2;
  };
  walk(root);
  return { root, order, leafPos };
}

/** Componentes del bosque de aristas del árbol con peso <= h. Devuelve etiqueta por punto y tamaños. */
export function clustersAt(n: number, mst: MstEdge[], h: number): { label: number[]; sizes: number[] } {
  const dsu = new DSU(n);
  for (const e of mst) if (e.w <= h) dsu.union(e.u, e.v);
  const roots = new Map<number, number>();
  const count = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const r = dsu.find(i);
    count.set(r, (count.get(r) ?? 0) + 1);
  }
  // etiquetas por tamaño decreciente (desempate por menor índice) para que los colores sean estables
  const order = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  order.forEach(([r], i) => roots.set(r, i));
  return { label: Array.from({ length: n }, (_, i) => roots.get(dsu.find(i))!), sizes: order.map(([, c]) => c) };
}
