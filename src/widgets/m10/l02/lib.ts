// Utilidades de m10-l02: A* instrumentado sobre rejillas y grafos pequeños, y las heurísticas del 8-puzzle.
// Todo se calcula en el navegador a partir de modelos explícitos; los únicos datos precalculados son los de
// ladder-data.json, que salen de las celdas de la lección (ver RelaxationLadder.tsx).

/* ------------------------------------------------------------------ */
/* Montículo con clave lexicográfica                                    */
/* ------------------------------------------------------------------ */

/** Montículo mínimo con claves numéricas comparadas en orden lexicográfico (f, desempate, orden de inserción). */
export class Heap<T> {
  private a: { k: number[]; v: T }[] = [];
  get size() {
    return this.a.length;
  }
  push(k: number[], v: T) {
    const a = this.a;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (less(a[i].k, a[p].k)) {
        [a[i], a[p]] = [a[p], a[i]];
        i = p;
      } else break;
    }
  }
  pop(): { k: number[]; v: T } | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && less(a[l].k, a[m].k)) m = l;
        if (r < a.length && less(a[r].k, a[m].k)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function less(x: number[], y: number[]) {
  for (let i = 0; i < x.length; i++) {
    if (x[i] < y[i]) return true;
    if (x[i] > y[i]) return false;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Rejilla 8-conexa con costes enteros 10 (recto) y 14 (diagonal)       */
/* ------------------------------------------------------------------ */

export const STRAIGHT = 10;
export const DIAG = 14;

export interface Grid {
  w: number;
  h: number;
  /** true = muro */
  wall: boolean[];
  start: number;
  goal: number;
}

export const xy = (g: { w: number }, i: number): [number, number] => [i % g.w, Math.floor(i / g.w)];

export function parseGrid(rows: string[]): Grid {
  const h = rows.length;
  const w = rows[0].length;
  const wall: boolean[] = [];
  let start = 0;
  let goal = w * h - 1;
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const i = y * w + x;
      wall[i] = ch === '#';
      if (ch === 'S') start = i;
      if (ch === 'G') goal = i;
    }),
  );
  return { w, h, wall, start, goal };
}

/** Vecinos 8-conexos sin cortar esquinas: un paso diagonal exige que las dos casillas rectas que rodea estén libres. */
export function gridNeighbors(g: Grid, i: number): [number, number][] {
  const [x, y] = xy(g, i);
  const out: [number, number][] = [];
  const free = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < g.w && cy < g.h && !g.wall[cy * g.w + cx];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!free(nx, ny)) continue;
      if (dx && dy && (!free(x + dx, y) || !free(x, y + dy))) continue;
      out.push([ny * g.w + nx, dx && dy ? DIAG : STRAIGHT]);
    }
  return out;
}

/** Distancia octil: el coste exacto en una rejilla 8-conexa sin obstáculos. Admisible y consistente. */
export function octile(g: Grid, i: number, j: number) {
  const [x1, y1] = xy(g, i);
  const [x2, y2] = xy(g, j);
  const dx = Math.abs(x1 - x2);
  const dy = Math.abs(y1 - y2);
  return STRAIGHT * Math.max(dx, dy) + (DIAG - STRAIGHT) * Math.min(dx, dy);
}

export type TieRule = 'high-g' | 'low-g';

export interface GridTrace {
  /** casillas en el orden en que se expanden (con repeticiones si hay reaperturas) */
  order: number[];
  /** f y g con las que se expandió cada entrada de order */
  fOrder: number[];
  /** paso (número de expansiones hechas) en que cada casilla entra por primera vez en la frontera; −1 si nunca */
  genStep: Int32Array;
  /** paso en que cada casilla se expande por primera vez; −1 si nunca */
  expStep: Int32Array;
  found: boolean;
  path: number[];
  cost: number;
  reopened: number;
}

/**
 * Búsqueda primero el mejor en grafo con f = g + w·h (o f = h si greedy), test de meta al extraer,
 * reapertura de cerrados y desempate configurable entre iguales f.
 */
export function gridSearch(g: Grid, wgt: number, greedy: boolean, tie: TieRule): GridTrace {
  const n = g.w * g.h;
  const best = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const genStep = new Int32Array(n).fill(-1);
  const expStep = new Int32Array(n).fill(-1);
  const heap = new Heap<number>();
  const order: number[] = [];
  const fOrder: number[] = [];
  let seq = 0;
  let reopened = 0;
  const hv = (i: number) => octile(g, i, g.goal);
  const fOf = (gi: number, i: number) => (greedy ? hv(i) : gi + wgt * hv(i));
  const key = (gi: number, i: number) => [fOf(gi, i), tie === 'high-g' ? -gi : gi, seq++];
  best[g.start] = 0;
  genStep[g.start] = 0;
  heap.push(key(0, g.start), g.start);
  let found = false;
  while (heap.size) {
    const top = heap.pop()!;
    const u = top.v;
    const gu = tie === 'high-g' ? -top.k[1] : top.k[1];
    if (gu > best[u]) continue;
    if (greedy && closed[u]) continue;
    if (u === g.goal) {
      found = true;
      break;
    }
    if (expStep[u] < 0) expStep[u] = order.length;
    order.push(u);
    fOrder.push(top.k[0]);
    closed[u] = 1;
    for (const [v, c] of gridNeighbors(g, u)) {
      const gv = gu + c;
      if (greedy && best[v] < Infinity) continue; // voraz: cada casilla entra una sola vez
      if (gv < best[v]) {
        if (closed[v]) {
          closed[v] = 0;
          reopened++;
        }
        best[v] = gv;
        parent[v] = u;
        if (genStep[v] < 0) genStep[v] = order.length;
        heap.push(key(gv, v), v);
      }
    }
  }
  const path: number[] = [];
  if (found) for (let u = g.goal; u >= 0; u = parent[u]) path.push(u);
  path.reverse();
  return { order, fOrder, genStep, expStep, found, path, cost: found ? best[g.goal] : Infinity, reopened };
}

/** Dijkstra completo desde el inicio: g*(n) para todas las casillas. */
export function dijkstraAll(g: Grid): Float64Array {
  const n = g.w * g.h;
  const d = new Float64Array(n).fill(Infinity);
  const heap = new Heap<number>();
  d[g.start] = 0;
  let seq = 0;
  heap.push([0, seq++], g.start);
  while (heap.size) {
    const { k, v: u } = heap.pop()!;
    if (k[0] > d[u]) continue;
    for (const [v, c] of gridNeighbors(g, u))
      if (d[u] + c < d[v]) {
        d[v] = d[u] + c;
        heap.push([d[v], seq++], v);
      }
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Grafos pequeños: A* paso a paso                                       */
/* ------------------------------------------------------------------ */

export interface GEdge {
  u: number;
  v: number;
  c: number;
}

export interface SmallGraph {
  names: string[];
  pos: [number, number][];
  edges: GEdge[];
  directed: boolean;
  start: number;
  goal: number;
}

export function adjacency(G: SmallGraph): [number, number][][] {
  const adj: [number, number][][] = G.names.map(() => []);
  for (const e of G.edges) {
    adj[e.u].push([e.v, e.c]);
    if (!G.directed) adj[e.v].push([e.u, e.c]);
  }
  return adj;
}

/** h*(n): coste mínimo de n a la meta (Dijkstra sobre el grafo invertido). */
export function hStar(G: SmallGraph): number[] {
  const n = G.names.length;
  const radj: [number, number][][] = G.names.map(() => []);
  for (const e of G.edges) {
    radj[e.v].push([e.u, e.c]);
    if (!G.directed) radj[e.u].push([e.v, e.c]);
  }
  const d = new Array(n).fill(Infinity);
  d[G.goal] = 0;
  const done = new Array(n).fill(false);
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0 || d[u] === Infinity) break;
    done[u] = true;
    for (const [v, c] of radj[u]) d[v] = Math.min(d[v], d[u] + c);
  }
  return d;
}

/** Aristas (en el sentido en que se recorren) que violan h(n) ≤ c(n, n') + h(n'). */
export function violations(G: SmallGraph, h: number[]): { from: number; to: number; edge: number }[] {
  const out: { from: number; to: number; edge: number }[] = [];
  G.edges.forEach((e, k) => {
    if (h[e.u] > e.c + h[e.v]) out.push({ from: e.u, to: e.v, edge: k });
    if (!G.directed && h[e.v] > e.c + h[e.u]) out.push({ from: e.v, to: e.u, edge: k });
  });
  return out;
}

export interface Step {
  /** nodo extraído en este paso (−1 en el estado inicial) */
  popped: number;
  /** true si el extraído es la meta (fin) */
  goal: boolean;
  /** g y f de cada nodo tras el paso (Infinity si no alcanzado) */
  g: number[];
  f: number[];
  open: boolean[];
  closed: boolean[];
  /** nodos cuya g mejoró en este paso, y cuáles de ellos estaban cerrados */
  improved: number[];
  reopened: number[];
  /** mejoras ignoradas por estar cerradas (sin reapertura) */
  ignored: number[];
  parent: number[];
}

export interface SmallTrace {
  steps: Step[];
  cost: number;
  path: number[];
  expansions: number;
  reopenings: number;
}

/** A* en grafo con test de meta al extraer, desempate por mayor g y reapertura opcional (idéntico a la celda de la lección). */
export function smallAstar(G: SmallGraph, h: number[], reopen: boolean, maxSteps = 4000): SmallTrace {
  const n = G.names.length;
  const adj = adjacency(G);
  const g = new Array(n).fill(Infinity);
  const parent = new Array(n).fill(-1);
  const open = new Array(n).fill(false);
  const closed = new Array(n).fill(false);
  const heap = new Heap<number>();
  let seq = 0;
  g[G.start] = 0;
  open[G.start] = true;
  heap.push([h[G.start], 0, seq++], G.start);
  const fOf = () => g.map((gi, i) => (gi === Infinity ? Infinity : gi + h[i]));
  const steps: Step[] = [{ popped: -1, goal: false, g: [...g], f: fOf(), open: [...open], closed: [...closed], improved: [G.start], reopened: [], ignored: [], parent: [...parent] }];
  let expansions = 0;
  let reopenings = 0;
  let cost = Infinity;
  while (heap.size && steps.length < maxSteps) {
    const { k, v: u } = heap.pop()!;
    const gu = -k[1];
    if (gu > g[u]) continue;
    open[u] = false;
    if (u === G.goal) {
      cost = gu;
      steps.push({ popped: u, goal: true, g: [...g], f: fOf(), open: [...open], closed: [...closed], improved: [], reopened: [], ignored: [], parent: [...parent] });
      break;
    }
    closed[u] = true;
    expansions++;
    const improved: number[] = [];
    const reopened: number[] = [];
    const ignored: number[] = [];
    for (const [v, c] of adj[u]) {
      const gv = gu + c;
      if (gv < g[v]) {
        if (closed[v]) {
          if (!reopen) {
            ignored.push(v);
            continue;
          }
          closed[v] = false;
          reopened.push(v);
          reopenings++;
        }
        g[v] = gv;
        parent[v] = u;
        open[v] = true;
        improved.push(v);
        heap.push([gv + h[v], -gv, seq++], v);
      }
    }
    steps.push({ popped: u, goal: false, g: [...g], f: fOf(), open: [...open], closed: [...closed], improved, reopened, ignored, parent: [...parent] });
  }
  const path: number[] = [];
  if (cost < Infinity) for (let u = G.goal; u >= 0; u = parent[u]) path.push(u);
  return { steps, cost, path: path.reverse(), expansions, reopenings };
}

/** Familia con reexpansiones exponenciales (idea de Martelli, 1977): nodos k..0, arista i → j si i > j. */
export function martelliFamily(k: number): { G: SmallGraph; h: number[] } {
  // índice del nodo j en el array: j (el nombre es n_j); inicio k, meta 0
  const A = (j: number) => (j === 0 ? 0 : 2 ** (k + 2) + j);
  const edges: GEdge[] = [];
  for (let i = 1; i <= k; i++)
    for (let j = 0; j < i; j++) {
      let skip = 0;
      for (let l = j + 1; l < i; l++) skip += 2 ** l;
      edges.push({ u: i, v: j, c: A(i) - A(j) + skip });
    }
  const names = Array.from({ length: k + 1 }, (_, j) => `n${j}`);
  const pos = names.map((_, j) => [k === 0 ? 0 : 1 - j / k, 0.5] as [number, number]);
  const h = names.map((_, j) => (j === 0 || j === k ? 0 : 2 ** (j + 2) + j));
  return { G: { names, pos, edges, directed: true, start: k, goal: 0 }, h };
}

/* ------------------------------------------------------------------ */
/* 8-puzzle: las heurísticas de la lección, idénticas a las de las celdas */
/* ------------------------------------------------------------------ */

export const GOAL = [1, 2, 3, 4, 5, 6, 7, 8, 0];
const DEST: Record<number, [number, number]> = {};
GOAL.forEach((t, i) => (DEST[t] = [Math.floor(i / 3), i % 3]));

export const parseBoard = (s: string) => [...s].map(Number);

export function misplacedTiles(s: number[]): number[] {
  return s.map((t, i) => (t && t !== GOAL[i] ? t : -1)).filter((t) => t > 0);
}

/** distancia Manhattan de cada ficha (índice = casilla actual) */
export function manhattanPerCell(s: number[]): number[] {
  return s.map((t, i) => {
    if (!t) return 0;
    const [f, c] = [Math.floor(i / 3), i % 3];
    const [fm, cm] = DEST[t];
    return Math.abs(f - fm) + Math.abs(c - cm);
  });
}

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Gaschnig: mínimo de intercambios con el hueco cuando el hueco puede saltar a cualquier casilla */
export function gaschnig(s0: number[]): number {
  const s = [...s0];
  let n = 0;
  const done = () => s.every((t, i) => t === GOAL[i]);
  while (!done()) {
    const b = s.indexOf(0);
    let j: number;
    if (GOAL[b]) j = s.indexOf(GOAL[b]);
    else j = s.findIndex((t, k) => t !== GOAL[k]);
    s[b] = s[j];
    s[j] = 0;
    n++;
  }
  return n;
}

/**
 * Ciclos de la permutación «casilla → casilla de destino de la ficha que la ocupa» con más de un elemento,
 * marcando si contienen el hueco. Gaschnig = fichas descolocadas + ciclos que no contienen el hueco.
 */
export function permutationCycles(s: number[]): { cells: number[]; blank: boolean }[] {
  const seen = new Array(9).fill(false);
  const out: { cells: number[]; blank: boolean }[] = [];
  for (let i = 0; i < 9; i++) {
    if (seen[i]) continue;
    const c: number[] = [];
    let j = i;
    while (!seen[j]) {
      seen[j] = true;
      c.push(j);
      j = GOAL.indexOf(s[j]);
    }
    if (c.length > 1) out.push({ cells: c, blank: c.some((k) => s[k] === 0) });
  }
  return out;
}

export interface Conflict {
  line: 'fila' | 'columna';
  index: number;
  /** casillas de las fichas en conflicto, por pares */
  pairs: [number, number][];
  /** fichas que hay que sacar de la línea (0, 1 o 2) */
  removed: number;
}

/** conflictos lineales: por cada fila y columna, pares de fichas que están en su línea de destino pero invertidas */
export function linearConflicts(s: number[]): { extra: number; conflicts: Conflict[] } {
  let extra = 0;
  const conflicts: Conflict[] = [];
  for (const eje of [0, 1] as const)
    for (let linea = 0; linea < 3; linea++) {
      const cells = [0, 1, 2].map((k) => (eje === 0 ? linea * 3 + k : k * 3 + linea));
      const inLine = cells.filter((i) => s[i] && DEST[s[i]][eje] === linea);
      const pairs: [number, number][] = [];
      for (let a = 0; a < inLine.length; a++)
        for (let b = a + 1; b < inLine.length; b++) if (DEST[s[inLine[a]]][1 - eje] > DEST[s[inLine[b]]][1 - eje]) pairs.push([inLine[a], inLine[b]]);
      const removed = [0, 1, 1, 2][pairs.length];
      extra += 2 * removed;
      if (pairs.length) conflicts.push({ line: eje === 0 ? 'fila' : 'columna', index: linea, pairs, removed });
    }
  return { extra, conflicts };
}

/* ------------------------------------------------------------------ */
/* Factor de ramificación efectivo                                       */
/* ------------------------------------------------------------------ */

/** raíz b* de N + 1 = 1 + b + ... + b^d (bisección, como la celda de la lección) */
export function bStar(N: number, d: number): number {
  let lo = 0;
  let hi = Math.max(1, N);
  for (let it = 0; it < 200 && hi - lo > 1e-10; it++) {
    const m = (lo + hi) / 2;
    let s = 0;
    let p = 1;
    for (let i = 0; i <= d; i++) {
      s += p;
      p *= m;
    }
    if (s < N + 1) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
