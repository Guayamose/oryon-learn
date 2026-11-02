/*
  Utilidades de los interactivos de m08-l31 (algoritmos de aproximación).
  - Recubrimiento por vértices: grafos de ejemplo, óptimo de la relajación lineal (semientero), redondeo y óptimo entero.
  - Cobertura de conjuntos: instancias geométricas, voraz con precios y óptimo por fuerza bruta.
  - Viajante euclídeo: árbol generador mínimo, emparejamiento perfecto mínimo, circuito euleriano, atajos y óptimo (Held-Karp).
  Todo es determinista y no depende del kit: el servidor y el navegador calculan lo mismo.
*/

export const px = (x: number) => Math.round(x * 100) / 100;

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Recubrimiento por vértices y su relajación lineal                    */
/* ------------------------------------------------------------------ */

export type Edge = [number, number];
export type Pt = [number, number];

export interface VCGraph {
  n: number;
  edges: Edge[];
  w: number[];
  /** posiciones en [0, 1] x [0, 1] */
  pos: Pt[];
}

const ring = (n: number, cx = 0.5, cy = 0.5, r = 0.4, start = -Math.PI / 2): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => [px(cx + r * Math.cos(start + (2 * Math.PI * i) / n)), px(cy + r * Math.sin(start + (2 * Math.PI * i) / n))]);

export function completeVC(n: number): VCGraph {
  const edges: Edge[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push([i, j]);
  return { n, edges, w: Array(n).fill(1), pos: ring(n, 0.5, 0.5, 0.4, -Math.PI / 2) };
}

export function cycleVC(n: number): VCGraph {
  const edges: Edge[] = Array.from({ length: n }, (_, i): Edge => [i, (i + 1) % n]);
  return { n, edges, w: Array(n).fill(1), pos: ring(n) };
}

/** Bipartito con 4 + 4 vértices: la relajación es entera (König). */
export function bipartiteVC(): VCGraph {
  const edges: Edge[] = [
    [0, 4], [0, 5], [1, 4], [1, 6], [2, 5], [2, 6], [2, 7], [3, 7],
  ];
  const pos: Pt[] = [];
  for (let i = 0; i < 4; i++) pos.push([0.24, px(0.12 + (0.76 * i) / 3)]);
  for (let i = 0; i < 4; i++) pos.push([0.76, px(0.12 + (0.76 * i) / 3)]);
  return { n: 8, edges, w: Array(8).fill(1), pos };
}

/** Un triángulo, un pentágono y un concentrador con una hoja: aparecen los tres valores 0, 1/2 y 1. */
export function mixVC(): VCGraph {
  const edges: Edge[] = [
    [0, 1], [1, 2], [0, 2],
    [3, 4], [4, 5], [5, 6], [6, 7], [7, 3],
    [8, 9], [8, 2], [8, 3],
  ];
  const pos: Pt[] = [
    [0.1, 0.22], [0.1, 0.78], [0.27, 0.5],
    [0.7, 0.14], [0.92, 0.32], [0.84, 0.82], [0.58, 0.82], [0.5, 0.32],
    [0.46, 0.64], [0.4, 0.9],
  ];
  return { n: 10, edges, w: Array(10).fill(1), pos };
}

/** Dos triángulos unidos por un puente, con pesos: el vértice pesado se queda fuera de la solución fraccionaria. */
export function weightedVC(): VCGraph {
  const edges: Edge[] = [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [4, 5], [3, 5]];
  const pos: Pt[] = [[0.1, 0.2], [0.1, 0.8], [0.34, 0.5], [0.62, 0.5], [0.88, 0.2], [0.88, 0.8]];
  return { n: 6, edges, w: [1, 1, 1, 1, 3, 2], pos };
}

export function randomVC(seed: number, n = 9, p = 0.28): VCGraph {
  const r = seeded(seed);
  const edges: Edge[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < p) edges.push([i, j]);
  if (edges.length === 0) edges.push([0, 1]);
  return { n, edges, w: Array(n).fill(1), pos: ring(n) };
}

export const hasEdge = (g: VCGraph, a: number, b: number) => g.edges.some(([u, v]) => (u === a && v === b) || (u === b && v === a));

export function toggleVCEdge(g: VCGraph, a: number, b: number): VCGraph {
  if (a === b) return g;
  const edges = hasEdge(g, a, b) ? g.edges.filter(([u, v]) => !((u === a && v === b) || (u === b && v === a))) : [...g.edges, (a < b ? [a, b] : [b, a]) as Edge];
  return { ...g, edges };
}

export interface VCSol {
  /** doble del valor fraccionario de cada vértice: 0, 1 o 2 (es decir, 0, 1/2 o 1) */
  x2: number[];
  /** valor óptimo de la relajación lineal */
  lp: number;
  optSet: boolean[];
  opt: number;
  /** redondeo: vértices con x >= 1/2 */
  round: boolean[];
  roundCost: number;
  /** vértices con valor 1/2 */
  halves: number;
  /** vértices aislados en la relajación */
  integral: boolean;
}

/** Óptimo semientero de la relajación (entre los óptimos, el de menos mitades) y óptimo entero. n <= 12. */
export function solveVC(g: VCGraph): VCSol {
  const { n, edges, w } = g;
  const byMax: Edge[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) byMax[Math.max(u, v)].push([u, v]);

  // relajación: x en {0, 1, 2} (doble del valor)
  let bestC = Infinity;
  let bestH = Infinity;
  let bestX: number[] = Array(n).fill(2);
  const x = Array(n).fill(0);
  const rec = (i: number, cost: number, halves: number) => {
    if (cost > bestC || (cost === bestC && halves >= bestH)) return;
    if (i === n) {
      bestC = cost;
      bestH = halves;
      bestX = x.slice();
      return;
    }
    for (const val of [0, 2, 1]) {
      x[i] = val;
      let ok = true;
      for (const [u, v] of byMax[i]) if (x[u] + x[v] < 2) { ok = false; break; }
      if (ok) rec(i + 1, cost + w[i] * val, halves + (val === 1 ? 1 : 0));
    }
    x[i] = 0;
  };
  rec(0, 0, 0);

  // óptimo entero
  let optC = Infinity;
  let optX: boolean[] = Array(n).fill(true);
  const y = Array(n).fill(0);
  const rec2 = (i: number, cost: number) => {
    if (cost >= optC) return;
    if (i === n) {
      optC = cost;
      optX = y.map((t) => t === 1);
      return;
    }
    for (const val of [0, 1]) {
      y[i] = val;
      let ok = true;
      for (const [u, v] of byMax[i]) if (y[u] + y[v] < 1) { ok = false; break; }
      if (ok) rec2(i + 1, cost + w[i] * val);
    }
    y[i] = 0;
  };
  rec2(0, 0);

  const round = bestX.map((t) => t >= 1);
  const roundCost = round.reduce((s, t, i) => s + (t ? w[i] : 0), 0);
  return { x2: bestX, lp: bestC / 2, optSet: optX, opt: optC, round, roundCost, halves: bestH, integral: bestH === 0 };
}

/* ------------------------------------------------------------------ */
/* Cobertura de conjuntos                                               */
/* ------------------------------------------------------------------ */

export type Shape = { kind: 'circle'; cx: number; cy: number; r: number } | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number };

export interface SCSet {
  elems: number[];
  cost: number;
  label: string;
  shape: Shape;
}

export interface SCInstance {
  name: string;
  /** espacio de dibujo de 100 x 60 */
  pts: Pt[];
  sets: SCSet[];
}

export const SC_W = 100;
export const SC_H = 60;

/** Sensores: discos con coste fijo (o proporcional al radio) que cubren puntos. */
export function sensorInstance(seed: number, variableCost: boolean, nPts = 24, nSets = 10): SCInstance {
  const r = seeded(seed);
  const pts: Pt[] = [];
  let guard = 0;
  while (pts.length < nPts && guard++ < 4000) {
    const p: Pt = [px(6 + r() * 88), px(6 + r() * 48)];
    if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 6)) pts.push(p);
  }
  const sets: SCSet[] = [];
  const mk = (cx: number, cy: number, rad: number, cost: number) => {
    const elems = pts.map((p, i) => (Math.hypot(p[0] - cx, p[1] - cy) <= rad ? i : -1)).filter((i) => i >= 0);
    return { elems, cost, label: '', shape: { kind: 'circle', cx: px(cx), cy: px(cy), r: px(rad) } as Shape };
  };
  for (let s = 0; s < nSets; s++) {
    const rad = 11 + r() * 11;
    const cost = variableCost ? Math.round((1 + ((rad - 11) / 11) * 2.2) * 10) / 10 : 1;
    const c = mk(8 + r() * 84, 8 + r() * 44, rad, cost);
    if (c.elems.length >= 2) sets.push(c);
  }
  // los puntos que ningún disco cubre reciben un disco pequeño
  const covered = new Set(sets.flatMap((s) => s.elems));
  pts.forEach((p, i) => {
    if (!covered.has(i)) {
      const c = mk(p[0], p[1], 7, variableCost ? 1 : 1);
      sets.push(c);
      c.elems.forEach((e) => covered.add(e));
    }
  });
  sets.forEach((s, i) => (s.label = String.fromCharCode(65 + i)));
  return { name: variableCost ? 'Sensores con coste' : 'Sensores', pts, sets };
}

/** Instancia clásica en la que el voraz pierde un factor Theta(log n): dos filas A y B y k bloques S_j. */
export function badInstance(k: number): SCInstance {
  const len = 2 ** k - 1;
  const pts: Pt[] = [];
  const x0 = 5;
  const dx = (SC_W - 10) / (len - 1);
  for (let c = 0; c < len; c++) pts.push([px(x0 + c * dx), px(19)]); // fila A: 0..len-1
  for (let c = 0; c < len; c++) pts.push([px(x0 + c * dx), px(41)]); // fila B: len..2len-1
  const sets: SCSet[] = [];
  sets.push({ elems: Array.from({ length: len }, (_, c) => c), cost: 1, label: 'A', shape: { kind: 'rect', x0: 2, y0: 14, x1: 98, y1: 24 } });
  sets.push({ elems: Array.from({ length: len }, (_, c) => len + c), cost: 1, label: 'B', shape: { kind: 'rect', x0: 2, y0: 36, x1: 98, y1: 46 } });
  let start = 0;
  for (let j = 0; j < k; j++) {
    const size = 2 ** j;
    const cols = Array.from({ length: size }, (_, c) => start + c);
    const xa = x0 + start * dx - dx * 0.5;
    const xb = x0 + (start + size - 1) * dx + dx * 0.5;
    sets.push({
      elems: [...cols, ...cols.map((c) => len + c)],
      cost: 1,
      label: `S${j + 1}`,
      shape: { kind: 'rect', x0: px(xa + 0.25), y0: px(11.5), x1: px(xb - 0.25), y1: px(48.5) },
    });
    start += size;
  }
  return { name: `Instancia mala, k = ${k}`, pts, sets };
}

export interface GFrame {
  /** conjuntos elegidos hasta ahora, en orden */
  chosen: number[];
  /** elementos cubiertos en este paso (los del último conjunto elegido) */
  fresh: number[];
  covered: boolean[];
  /** elementos en el orden en que se cubrieron, con su precio */
  order: number[];
  prices: number[];
  cost: number;
  /** coste / elementos nuevos de cada conjunto en este estado (Infinity si no aporta nada) */
  ratio: number[];
  /** próximo conjunto que elige el voraz (null al terminar) */
  next: number | null;
}

export function greedySetCover(inst: SCInstance): GFrame[] {
  const n = inst.pts.length;
  const covered: boolean[] = Array(n).fill(false);
  const chosen: number[] = [];
  const order: number[] = [];
  const prices: number[] = [];
  let cost = 0;
  const frames: GFrame[] = [];
  let fresh: number[] = [];
  for (;;) {
    const ratio = inst.sets.map((s) => {
      const c = s.elems.filter((e) => !covered[e]).length;
      return c === 0 ? Infinity : s.cost / c;
    });
    let next: number | null = null;
    let bestR = Infinity;
    let bestNew = -1;
    ratio.forEach((rt, i) => {
      if (!isFinite(rt)) return;
      const c = inst.sets[i].elems.filter((e) => !covered[e]).length;
      if (rt < bestR - 1e-12 || (Math.abs(rt - bestR) <= 1e-12 && c > bestNew)) {
        bestR = rt;
        bestNew = c;
        next = i;
      }
    });
    frames.push({ chosen: chosen.slice(), fresh, covered: covered.slice(), order: order.slice(), prices: prices.slice(), cost, ratio, next });
    if (next === null) break;
    const s = inst.sets[next];
    const nw = s.elems.filter((e) => !covered[e]);
    const price = s.cost / nw.length;
    nw.forEach((e) => {
      covered[e] = true;
      order.push(e);
      prices.push(price);
    });
    chosen.push(next);
    cost += s.cost;
    fresh = nw;
  }
  return frames;
}

/** Óptimo por fuerza bruta (como mucho 14 conjuntos). Devuelve coste y conjuntos. */
export function optimalSetCover(inst: SCInstance): { cost: number; sets: number[] } {
  const m = inst.sets.length;
  const n = inst.pts.length;
  const masks = inst.sets.map((s) => s.elems.reduce((a, e) => a | (1n << BigInt(e)), 0n));
  const full = (1n << BigInt(n)) - 1n;
  let best = Infinity;
  let bestSets: number[] = [];
  for (let sub = 1; sub < 1 << m; sub++) {
    let cov = 0n;
    let c = 0;
    for (let i = 0; i < m; i++) {
      if (sub & (1 << i)) {
        cov |= masks[i];
        c += inst.sets[i].cost;
      }
    }
    if (c < best - 1e-12 && cov === full) {
      best = c;
      bestSets = Array.from({ length: m }, (_, i) => i).filter((i) => sub & (1 << i));
    }
  }
  return { cost: px(best), sets: bestSets };
}

export const harmonic = (n: number) => {
  let h = 0;
  for (let i = 1; i <= n; i++) h += 1 / i;
  return h;
};

/* ------------------------------------------------------------------ */
/* Viajante euclídeo y Christofides                                      */
/* ------------------------------------------------------------------ */

export const TSP_W = 100;
export const TSP_H = 62;

export function randomCities(seed: number, n: number): Pt[] {
  const r = seeded(seed);
  const pts: Pt[] = [];
  let guard = 0;
  while (pts.length < n && guard++ < 5000) {
    const p: Pt = [px(7 + r() * 86), px(7 + r() * 48)];
    if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 11)) pts.push(p);
  }
  return pts;
}

export const distMatrix = (pts: Pt[]): number[][] => pts.map((p) => pts.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));

/** Prim: devuelve las aristas del árbol generador mínimo. */
export function primMST(d: number[][]): Edge[] {
  const n = d.length;
  const inT = Array(n).fill(false);
  const best = Array(n).fill(Infinity);
  const from = Array(n).fill(-1);
  best[0] = 0;
  const edges: Edge[] = [];
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let v = 0; v < n; v++) if (!inT[v] && (u < 0 || best[v] < best[u])) u = v;
    inT[u] = true;
    if (from[u] >= 0) edges.push([from[u], u]);
    for (let v = 0; v < n; v++) if (!inT[v] && d[u][v] < best[v]) { best[v] = d[u][v]; from[v] = u; }
  }
  return edges;
}

export const edgesLength = (edges: Edge[], d: number[][]) => edges.reduce((s, [a, b]) => s + d[a][b], 0);

export function oddVertices(n: number, edges: Edge[]): number[] {
  const deg = Array(n).fill(0);
  edges.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  return deg.map((g, i) => (g % 2 === 1 ? i : -1)).filter((i) => i >= 0);
}

/** Emparejamiento perfecto de peso mínimo por recursión (como mucho 12 vértices). */
export function minPerfectMatching(vs: number[], d: number[][]): { pairs: Edge[]; cost: number } {
  let best = Infinity;
  let bestPairs: Edge[] = [];
  const cur: Edge[] = [];
  const rec = (rest: number[], cost: number) => {
    if (cost >= best) return;
    if (rest.length === 0) {
      best = cost;
      bestPairs = cur.slice();
      return;
    }
    const a = rest[0];
    for (let k = 1; k < rest.length; k++) {
      const b = rest[k];
      cur.push([a, b]);
      rec(rest.filter((_, i) => i !== 0 && i !== k), cost + d[a][b]);
      cur.pop();
    }
  };
  rec(vs, 0);
  return { pairs: bestPairs, cost: best === Infinity ? 0 : best };
}

/** Circuito euleriano de un multigrafo conexo con todos los grados pares (Hierholzer). Devuelve la sucesión de vértices. */
export function eulerCircuit(n: number, edges: Edge[], start = 0): number[] {
  const adj: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
  edges.forEach(([a, b], id) => {
    adj[a].push([b, id]);
    adj[b].push([a, id]);
  });
  const used = Array(edges.length).fill(false);
  const ptr = Array(n).fill(0);
  const stack = [start];
  const out: number[] = [];
  while (stack.length) {
    const v = stack[stack.length - 1];
    while (ptr[v] < adj[v].length && used[adj[v][ptr[v]][1]]) ptr[v]++;
    if (ptr[v] === adj[v].length) {
      out.push(stack.pop() as number);
    } else {
      const [w, id] = adj[v][ptr[v]];
      used[id] = true;
      stack.push(w);
    }
  }
  return out.reverse();
}

/** Atajos: se queda con la primera aparición de cada vértice. */
export function shortcut(seq: number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const v of seq) if (!seen.has(v)) { seen.add(v); out.push(v); }
  return out;
}

export const tourLength = (tour: number[], d: number[][]) => tour.reduce((s, v, i) => s + d[v][tour[(i + 1) % tour.length]], 0);

/** Recorrido en preorden del árbol desde el vértice 0: es el atajo del circuito del árbol doblado. */
export function preorder(n: number, tree: Edge[], start = 0): number[] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  tree.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  adj.forEach((l) => l.sort((a, b) => a - b));
  const out: number[] = [];
  const seen = Array(n).fill(false);
  const dfs = (v: number) => {
    seen[v] = true;
    out.push(v);
    adj[v].forEach((w) => { if (!seen[w]) dfs(w); });
  };
  dfs(start);
  return out;
}

/** Circuito euleriano del árbol doblado (cada arista dos veces), para mostrar los atajos. */
export function doubledTreeWalk(n: number, tree: Edge[]): number[] {
  return eulerCircuit(n, [...tree, ...tree], 0);
}

/** Held-Karp: longitud y ciclo óptimos (n <= 12). */
export function optimalTour(d: number[][]): { len: number; tour: number[] } {
  const n = d.length;
  if (n <= 2) return { len: n === 2 ? 2 * d[0][1] : 0, tour: Array.from({ length: n }, (_, i) => i) };
  const m = n - 1;
  const size = 1 << m;
  const dp = new Float64Array(size * m).fill(Infinity);
  const par = new Int8Array(size * m).fill(-1);
  for (let j = 0; j < m; j++) dp[(1 << j) * m + j] = d[0][j + 1];
  for (let s = 1; s < size; s++) {
    for (let j = 0; j < m; j++) {
      if (!(s & (1 << j))) continue;
      const cur = dp[s * m + j];
      if (cur === Infinity) continue;
      for (let k = 0; k < m; k++) {
        if (s & (1 << k)) continue;
        const ns = s | (1 << k);
        const val = cur + d[j + 1][k + 1];
        if (val < dp[ns * m + k]) { dp[ns * m + k] = val; par[ns * m + k] = j; }
      }
    }
  }
  let best = Infinity;
  let last = 0;
  for (let j = 0; j < m; j++) {
    const val = dp[(size - 1) * m + j] + d[j + 1][0];
    if (val < best) { best = val; last = j; }
  }
  const tour: number[] = [];
  let s = size - 1;
  let j = last;
  while (j >= 0) {
    tour.push(j + 1);
    const pj = par[s * m + j];
    s &= ~(1 << j);
    j = pj;
  }
  tour.push(0);
  return { len: best, tour: tour.reverse() };
}

export interface ChristofidesRun {
  d: number[][];
  tree: Edge[];
  treeLen: number;
  odd: number[];
  matching: Edge[];
  matchLen: number;
  /** multigrafo T + M */
  multi: Edge[];
  euler: number[];
  tour: number[];
  tourLen: number;
  doubledWalk: number[];
  doubledTour: number[];
  doubledLen: number;
  opt: number[];
  optLen: number;
}

export function christofides(pts: Pt[]): ChristofidesRun {
  const n = pts.length;
  const d = distMatrix(pts);
  const tree = primMST(d);
  const odd = oddVertices(n, tree);
  const { pairs, cost } = minPerfectMatching(odd, d);
  const multi: Edge[] = [...tree, ...pairs];
  const euler = eulerCircuit(n, multi, 0);
  const tour = shortcut(euler);
  const doubledWalk = doubledTreeWalk(n, tree);
  const doubledTour = preorder(n, tree);
  const o = optimalTour(d);
  return {
    d,
    tree,
    treeLen: edgesLength(tree, d),
    odd,
    matching: pairs,
    matchLen: cost,
    multi,
    euler,
    tour,
    tourLen: tourLength(tour, d),
    doubledWalk,
    doubledTour,
    doubledLen: tourLength(doubledTour, d),
    opt: o.tour,
    optLen: o.len,
  };
}

/* ------------------------------------------------------------------ */
/* k-centro: Gonzalez                                                   */
/* ------------------------------------------------------------------ */

export type KCKind = 'grupos' | 'uniforme' | 'atipico';

export function kcenterPoints(kind: KCKind, seed: number, n = 22): Pt[] {
  const r = seeded(seed);
  const pts: Pt[] = [];
  const gauss = () => {
    let s = 0;
    for (let i = 0; i < 6; i++) s += r();
    return (s - 3) / Math.sqrt(0.5);
  };
  const ok = (p: Pt, gap: number) => pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > gap);
  let guard = 0;
  if (kind === 'uniforme') {
    while (pts.length < n && guard++ < 5000) {
      const p: Pt = [px(5 + r() * 90), px(5 + r() * 52)];
      if (ok(p, 7)) pts.push(p);
    }
  } else {
    const centers: Pt[] = [[22, 18], [74, 20], [48, 46]];
    const m = kind === 'atipico' ? n - 1 : n;
    while (pts.length < m && guard++ < 5000) {
      const c = centers[pts.length % 3];
      const p: Pt = [px(c[0] + gauss() * 6), px(c[1] + gauss() * 5)];
      if (p[0] > 3 && p[0] < 97 && p[1] > 3 && p[1] < 59 && ok(p, 3.5)) pts.push(p);
    }
    if (kind === 'atipico') pts.push([94, 56]);
  }
  return pts;
}

export interface GonzalezRun {
  centers: number[];
  radius: number;
  /** distancia de cada punto al centro más cercano */
  dist: number[];
  /** centro más cercano de cada punto (posición en `centers`) */
  owner: number[];
  /** el punto más lejano: sería el centro k + 1 */
  next: number;
}

export function gonzalez(pts: Pt[], k: number, start: number): GonzalezRun {
  const n = pts.length;
  const dd = (a: number, b: number) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  const centers = [start];
  const dist = pts.map((_, i) => dd(i, start));
  const owner: number[] = Array(n).fill(0);
  const farthest = () => {
    let b = 0;
    for (let i = 1; i < n; i++) if (dist[i] > dist[b]) b = i;
    return b;
  };
  while (centers.length < Math.min(k, n)) {
    const c = farthest();
    centers.push(c);
    for (let i = 0; i < n; i++) {
      const v = dd(i, c);
      if (v < dist[i]) {
        dist[i] = v;
        owner[i] = centers.length - 1;
      }
    }
  }
  const next = farthest();
  return { centers, radius: dist[next], dist, owner, next };
}

/** Óptimo del k-centro discreto (centros entre los puntos) por enumeración; n <= 24 y k <= 6. */
export function kcenterOptimal(pts: Pt[], k: number): { radius: number; centers: number[] } {
  const n = pts.length;
  const d: number[][] = pts.map((p) => pts.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
  const level: Float64Array[] = Array.from({ length: k + 1 }, () => new Float64Array(n).fill(Infinity));
  const cur: number[] = [];
  let best = Infinity;
  let bestC: number[] = [];
  const rec = (start: number, depth: number) => {
    if (depth === k) {
      let m = 0;
      for (let i = 0; i < n; i++) if (level[depth][i] > m) m = level[depth][i];
      if (m < best) {
        best = m;
        bestC = cur.slice();
      }
      return;
    }
    for (let c = start; c <= n - (k - depth); c++) {
      for (let i = 0; i < n; i++) level[depth + 1][i] = Math.min(level[depth][i], d[i][c]);
      cur.push(c);
      rec(c + 1, depth + 1);
      cur.pop();
    }
  };
  rec(0, 0);
  return { radius: best, centers: bestC };
}

/* ------------------------------------------------------------------ */
/* Planificación en máquinas paralelas                                  */
/* ------------------------------------------------------------------ */

export interface Sched {
  /** máquina de cada trabajo (en el orden dado) */
  machine: number[];
  start: number[];
  loads: number[];
  makespan: number;
  /** trabajo que termina el último */
  critical: number;
}

/** Graham: cada trabajo, en el orden dado, a la máquina menos cargada (la de menor índice en los empates). Se detiene tras `upto` trabajos. */
export function listSchedule(jobs: number[], m: number, upto = jobs.length): Sched {
  const loads: number[] = Array(m).fill(0);
  const machine: number[] = [];
  const start: number[] = [];
  let critical = -1;
  for (let j = 0; j < Math.min(upto, jobs.length); j++) {
    let i = 0;
    for (let q = 1; q < m; q++) if (loads[q] < loads[i]) i = q;
    machine.push(i);
    start.push(loads[i]);
    loads[i] += jobs[j];
  }
  const makespan = Math.max(0, ...loads);
  for (let j = 0; j < machine.length; j++) if (start[j] + jobs[j] === makespan) critical = j;
  return { machine, start, loads, makespan, critical };
}

/** Makespan óptimo por ramificación y poda (máquinas simétricas, como mucho unos 16 trabajos). */
export function optimalMakespan(jobs: number[], m: number): number {
  const t = jobs.slice().sort((a, b) => b - a);
  let best = listSchedule(t, m).makespan;
  const lb = Math.max(t[0] ?? 0, Math.ceil(t.reduce((a, b) => a + b, 0) / m));
  const loads: number[] = Array(m).fill(0);
  let nodes = 0;
  const rec = (i: number) => {
    if (best === lb || ++nodes > 400000) return;
    if (i === t.length) {
      best = Math.min(best, Math.max(...loads));
      return;
    }
    const seen = new Set<number>();
    for (let j = 0; j < m; j++) {
      if (seen.has(loads[j]) || loads[j] + t[i] >= best) continue;
      seen.add(loads[j]);
      loads[j] += t[i];
      rec(i + 1);
      loads[j] -= t[i];
    }
  };
  rec(0);
  return best;
}
