import { r2 } from '@/widgets/kit';

/*
  Biblioteca de m08-l18: grafos pequeños, recorridos con registro paso a paso y utilidades de representación.
  Todo es determinista y no usa nada del navegador, de modo que el servidor y el cliente calculan lo mismo.
*/

export const px = r2;

export type Edge = [number, number];

export const edgeKey = (u: number, v: number) => `${u}>${v}`;

/* ------------------------------------------------------------------ */
/* Grafos de ejemplo                                                    */
/* ------------------------------------------------------------------ */

export interface Preset {
  id: string;
  label: string;
  n: number;
  labels: string[];
  /** posiciones normalizadas en [0, 1] */
  pos: [number, number][];
  edges: Edge[];
}

const L8 = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

/** Cuadrícula de dos filas de cuatro (a b c d / e f g h). */
const GRID8: [number, number][] = [
  [0.1, 0.24],
  [0.37, 0.24],
  [0.63, 0.24],
  [0.9, 0.24],
  [0.1, 0.76],
  [0.37, 0.76],
  [0.63, 0.76],
  [0.9, 0.76],
];

export const DFS_PRESETS: Preset[] = [
  {
    id: 'cuatro',
    label: 'Cuatro tipos',
    n: 6,
    labels: ['u', 'v', 'w', 'x', 'y', 'z'],
    pos: [
      [0.12, 0.24],
      [0.46, 0.24],
      [0.82, 0.24],
      [0.12, 0.76],
      [0.46, 0.76],
      [0.82, 0.76],
    ],
    edges: [
      [0, 1],
      [0, 3],
      [1, 4],
      [2, 4],
      [2, 5],
      [3, 1],
      [4, 3],
      [5, 5],
    ],
  },
  {
    id: 'dag',
    label: 'Sin ciclos',
    n: 8,
    labels: L8,
    pos: [
      [0.08, 0.5],
      [0.3, 0.2],
      [0.3, 0.8],
      [0.52, 0.2],
      [0.52, 0.8],
      [0.72, 0.5],
      [0.74, 0.88],
      [0.93, 0.5],
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [2, 4],
      [3, 5],
      [4, 5],
      [4, 6],
      [5, 7],
      [6, 7],
    ],
  },
  {
    id: 'scc',
    label: 'Cuatro componentes',
    n: 8,
    labels: L8,
    pos: GRID8,
    edges: [
      [0, 1],
      [1, 2],
      [1, 4],
      [1, 5],
      [2, 3],
      [2, 6],
      [3, 2],
      [3, 7],
      [4, 0],
      [4, 5],
      [5, 6],
      [6, 5],
      [6, 7],
      [7, 7],
    ],
  },
];

/** Los dos grafos extra del interactivo de Tarjan. */
export const TARJAN_PRESETS: Preset[] = [
  DFS_PRESETS[2],
  {
    id: 'anillos',
    label: 'Dos anillos y un puente',
    n: 8,
    labels: L8,
    pos: [
      [0.12, 0.3],
      [0.34, 0.12],
      [0.34, 0.88],
      [0.55, 0.5],
      [0.7, 0.2],
      [0.92, 0.3],
      [0.92, 0.72],
      [0.7, 0.85],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [3, 0],
      [5, 3],
    ],
  },
  {
    id: 'dag',
    label: 'Sin ciclos',
    n: 8,
    labels: L8,
    pos: DFS_PRESETS[1].pos,
    edges: DFS_PRESETS[1].edges,
  },
];

export const BRIDGE_PRESET: Preset = {
  id: 'comunidades',
  label: 'Dos comunidades',
  n: 9,
  labels: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
  pos: [
    [0.08, 0.28],
    [0.08, 0.78],
    [0.27, 0.52],
    [0.46, 0.52],
    [0.58, 0.14],
    [0.78, 0.14],
    [0.78, 0.62],
    [0.9, 0.9],
    [0.58, 0.9],
  ],
  edges: [
    [0, 1],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 3],
    [6, 7],
    [7, 8],
  ],
};

export const BRIDGE_PRESETS: Preset[] = [
  BRIDGE_PRESET,
  {
    id: 'anillo',
    label: 'Un anillo',
    n: 9,
    labels: BRIDGE_PRESET.labels,
    pos: [
      [0.5, 0.1],
      [0.76, 0.2],
      [0.9, 0.5],
      [0.76, 0.8],
      [0.5, 0.9],
      [0.24, 0.8],
      [0.1, 0.5],
      [0.24, 0.2],
      [0.5, 0.5],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 0],
      [8, 4],
    ],
  },
  {
    id: 'arbol',
    label: 'Un árbol',
    n: 9,
    labels: BRIDGE_PRESET.labels,
    pos: [
      [0.5, 0.1],
      [0.25, 0.38],
      [0.75, 0.38],
      [0.12, 0.7],
      [0.38, 0.7],
      [0.62, 0.7],
      [0.88, 0.7],
      [0.12, 0.93],
      [0.88, 0.93],
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 4],
      [2, 5],
      [2, 6],
      [3, 7],
      [6, 8],
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Utilidades de aristas                                                */
/* ------------------------------------------------------------------ */

export function dedupe(edges: Edge[]): Edge[] {
  const seen = new Set<string>();
  const out: Edge[] = [];
  for (const [u, v] of edges) {
    const k = edgeKey(u, v);
    if (!seen.has(k)) {
      seen.add(k);
      out.push([u, v]);
    }
  }
  return out;
}

/** Vecinos de salida de cada vértice, sin repetidos, en orden creciente o decreciente de índice. */
export function adjacency(n: number, edges: Edge[], order: 'asc' | 'desc' = 'asc'): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of dedupe(edges)) adj[u].push(v);
  for (const a of adj) a.sort((x, y) => (order === 'asc' ? x - y : y - x));
  return adj;
}

/** Añade la arista u→v si no está y la quita si está. */
export function toggleEdge(edges: Edge[], u: number, v: number): Edge[] {
  const has = edges.some(([a, b]) => a === u && b === v);
  return has ? edges.filter(([a, b]) => !(a === u && b === v)) : [...edges, [u, v]];
}

/** Igual que toggleEdge, pero en un grafo no dirigido y sin bucles. */
export function toggleUndirected(edges: Edge[], u: number, v: number): Edge[] {
  if (u === v) return edges;
  const has = edges.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
  return has ? edges.filter(([a, b]) => !((a === u && b === v) || (a === v && b === u))) : [...edges, [Math.min(u, v), Math.max(u, v)]];
}

/* ------------------------------------------------------------------ */
/* DFS con registro paso a paso                                          */
/* ------------------------------------------------------------------ */

export type EKind = 'tree' | 'back' | 'forward' | 'cross';

export const EKIND_LABEL: Record<EKind, string> = {
  tree: 'árbol',
  back: 'retroceso',
  forward: 'avance',
  cross: 'cruzada',
};

export const EKIND_LETTER: Record<EKind, string> = { tree: 'T', back: 'R', forward: 'A', cross: 'C' };

export interface DfsState {
  /** 0 blanco, 1 gris, 2 negro */
  color: number[];
  d: number[];
  f: number[];
  clock: number;
  /** vértices abiertos (grises), del más antiguo al más reciente */
  stack: number[];
  kinds: Record<string, EKind>;
  cur: number;
  edge: Edge | null;
  msg: string;
}

export interface DfsRun {
  steps: DfsState[];
  parent: number[];
  d: number[];
  f: number[];
  adj: number[][];
}

export function dfsSteps(n: number, edges: Edge[], labels: string[], order: 'asc' | 'desc' = 'asc', locale: 'es' | 'en' = 'es'): DfsRun {
  const adj = adjacency(n, edges, order);
  const color = new Array<number>(n).fill(0);
  const d = new Array<number>(n).fill(0);
  const f = new Array<number>(n).fill(0);
  const parent = new Array<number>(n).fill(-1);
  const ptr = new Array<number>(n).fill(0);
  const stack: number[] = [];
  const kinds: Record<string, EKind> = {};
  const steps: DfsState[] = [];
  let clock = 0;
  const L = (v: number) => labels[v];
  const snap = (msg: string, cur: number, edge: Edge | null) =>
    steps.push({ color: color.slice(), d: d.slice(), f: f.slice(), clock, stack: stack.slice(), kinds: { ...kinds }, cur, edge, msg });
  const discover = (v: number, from: number) => {
    color[v] = 1;
    d[v] = ++clock;
    parent[v] = from;
    stack.push(v);
  };

  snap((locale === 'en' ? 'All vertices are white and the clock reads 0. Search visits vertices in order, starting a tree at each one still white.' : 'Todos los vértices son blancos y el reloj marca 0. La búsqueda recorre los vértices por orden y arranca un árbol en cada uno que siga blanco.'), -1, null);
  for (let s = 0; s < n; s++) {
    if (color[s] !== 0) continue;
    discover(s, -1);
    snap((locale === 'en' ? `New tree: discover ${L(s)} with d = ${d[s]}. It turns gray and is pushed onto the stack.` : `Nuevo árbol: se descubre ${L(s)} con d = ${d[s]}. Pasa a gris y se apila.`), s, null);
    while (stack.length) {
      const u = stack[stack.length - 1];
      if (ptr[u] < adj[u].length) {
        const v = adj[u][ptr[u]++];
        const k = edgeKey(u, v);
        if (color[v] === 0) {
          kinds[k] = 'tree';
          discover(v, u);
          snap((locale === 'en' ? `Edge ${L(u)}→${L(v)}: ${L(v)} is white, so this is a tree edge. Descend and discover ${L(v)} with d = ${d[v]}.` : `Arista ${L(u)}→${L(v)}: ${L(v)} es blanco, luego es una arista de árbol. Se desciende y se descubre ${L(v)} con d = ${d[v]}.`), v, [u, v]);
        } else if (color[v] === 1) {
          kinds[k] = 'back';
          snap((locale === 'en' ? `Edge ${L(u)}→${L(v)}: ${L(v)} is gray, still open and an ancestor of ${L(u)} (or ${L(u)} itself). This back edge closes a cycle.` : `Arista ${L(u)}→${L(v)}: ${L(v)} es gris, o sea que sigue abierto y es un ascendiente de ${L(u)} (o ${L(u)} mismo). Es una arista de retroceso y cierra un ciclo.`), u, [u, v]);
        } else if (d[u] < d[v]) {
          kinds[k] = 'forward';
          snap((locale === 'en' ? `Edge ${L(u)}→${L(v)}: ${L(v)} is black and was discovered after ${L(u)} (d = ${d[v]} versus ${d[u]}): it is a finished descendant, so this is a forward edge.` : `Arista ${L(u)}→${L(v)}: ${L(v)} es negro y se descubrió después que ${L(u)} (d = ${d[v]} frente a ${d[u]}): es un descendiente ya terminado, así que es una arista de avance.`), u, [u, v]);
        } else {
          kinds[k] = 'cross';
          snap((locale === 'en' ? `Edge ${L(u)}→${L(v)}: ${L(v)} is black and was discovered before ${L(u)} (d = ${d[v]} versus ${d[u]}): it is neither an ancestor nor descendant. This is a cross edge.` : `Arista ${L(u)}→${L(v)}: ${L(v)} es negro y se descubrió antes que ${L(u)} (d = ${d[v]} frente a ${d[u]}): no es ascendiente ni descendiente. Es una arista cruzada.`), u, [u, v]);
        }
      } else {
        color[u] = 2;
        f[u] = ++clock;
        stack.pop();
        snap((locale === 'en' ? `${L(u)} exhausts its edges: f = ${f[u]}. It turns black and is popped${stack.length ? `; search returns to ${L(stack[stack.length - 1])}` : ""}.` : `${L(u)} agota sus aristas: f = ${f[u]}. Pasa a negro y se desapila${stack.length ? `; la búsqueda vuelve a ${L(stack[stack.length - 1])}` : ''}.`), u, null);
      }
    }
  }
  snap((locale === 'en' ? `Done: every vertex has its [d, f] interval. The search forest contains ${parent.filter((p) => p < 0).length} tree(s), and the clock reached ${clock} = 2n.` : `Fin: cada vértice tiene su intervalo [d, f]. Hay ${parent.filter((p) => p < 0).length} árbol(es) en el bosque de la búsqueda, y el reloj marcó ${clock} = 2n.`), -1, null);
  return { steps, parent, d, f, adj };
}

/* ------------------------------------------------------------------ */
/* Orden topológico: Kahn                                               */
/* ------------------------------------------------------------------ */

export interface KahnResult {
  order: number[];
  /** olas: cada ola son los vértices que quedan libres a la vez */
  layers: number[][];
  /** vértices que no se pudieron colocar (vacío si y solo si es acíclico) */
  rest: number[];
}

export function kahn(n: number, edges: Edge[]): KahnResult {
  const es = dedupe(edges);
  const indeg = new Array<number>(n).fill(0);
  const out: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of es) {
    indeg[v]++;
    out[u].push(v);
  }
  let wave: number[] = [];
  for (let v = 0; v < n; v++) if (indeg[v] === 0) wave.push(v);
  const order: number[] = [];
  const layers: number[][] = [];
  while (wave.length) {
    layers.push(wave);
    const next: number[] = [];
    for (const u of wave) {
      order.push(u);
      for (const v of out[u]) if (--indeg[v] === 0) next.push(v);
    }
    next.sort((a, b) => a - b);
    wave = next;
  }
  const placed = new Set(order);
  return { order, layers, rest: Array.from({ length: n }, (_, v) => v).filter((v) => !placed.has(v)) };
}

export const isDag = (n: number, edges: Edge[]) => kahn(n, edges).rest.length === 0;

/* ------------------------------------------------------------------ */
/* Tarjan con registro paso a paso                                      */
/* ------------------------------------------------------------------ */

export interface TarjanState {
  idx: number[];
  low: number[];
  onStack: boolean[];
  /** pila de Tarjan, del fondo a la cima */
  stack: number[];
  comp: number[];
  ncomp: number;
  cur: number;
  edge: Edge | null;
  /** aristas de árbol ya recorridas */
  tree: Record<string, boolean>;
  /** componente recién extraída en este paso */
  popped: number[];
  tone: 'visit' | 'tree' | 'low' | 'skip' | 'ret' | 'pop' | 'info';
  msg: string;
}

export interface TarjanRun {
  steps: TarjanState[];
  comp: number[];
  ncomp: number;
  adj: number[][];
}

export function tarjanSteps(n: number, edges: Edge[], labels: string[], order: 'asc' | 'desc' = 'asc', locale: 'es' | 'en' = 'es'): TarjanRun {
  const adj = adjacency(n, edges, order);
  const idx = new Array<number>(n).fill(-1);
  const low = new Array<number>(n).fill(0);
  const onStack = new Array<boolean>(n).fill(false);
  const comp = new Array<number>(n).fill(-1);
  const ptr = new Array<number>(n).fill(0);
  const stack: number[] = [];
  const call: number[] = [];
  const tree: Record<string, boolean> = {};
  const steps: TarjanState[] = [];
  let counter = 0;
  let ncomp = 0;
  const L = (v: number) => labels[v];
  const snap = (tone: TarjanState['tone'], msg: string, cur: number, edge: Edge | null, popped: number[] = []) =>
    steps.push({ idx: idx.slice(), low: low.slice(), onStack: onStack.slice(), stack: stack.slice(), comp: comp.slice(), ncomp, cur, edge, tree: { ...tree }, popped, tone, msg });
  const visit = (v: number) => {
    idx[v] = low[v] = counter++;
    stack.push(v);
    onStack[v] = true;
    call.push(v);
  };

  snap('info', (locale === 'en' ? 'No vertex has an index yet. The Tarjan stack is empty.' : 'Ningún vértice tiene índice todavía. La pila de Tarjan está vacía.'), -1, null);
  for (let s = 0; s < n; s++) {
    if (idx[s] >= 0) continue;
    visit(s);
    snap('visit', (locale === 'en' ? `Visit ${L(s)}: index = low = ${idx[s]}. Push it onto the stack.` : `Se visita ${L(s)}: índice = low = ${idx[s]}. Se apila.`), s, null);
    while (call.length) {
      const u = call[call.length - 1];
      if (ptr[u] < adj[u].length) {
        const v = adj[u][ptr[u]++];
        if (idx[v] < 0) {
          tree[edgeKey(u, v)] = true;
          visit(v);
          snap('tree', (locale === 'en' ? `Edge ${L(u)}→${L(v)} to a new vertex: descend. ${L(v)} receives index = low = ${idx[v]} and is pushed.` : `Arista ${L(u)}→${L(v)} a un vértice nuevo: se desciende. ${L(v)} recibe índice = low = ${idx[v]} y se apila.`), v, [u, v]);
        } else if (onStack[v]) {
          const before = low[u];
          low[u] = Math.min(low[u], idx[v]);
          snap(
            'low',
            (locale === 'en' ? `Edge ${L(u)}→${L(v)}: ${L(v)} remains on the stack (index ${idx[v]}), so ${L(u)} can return to it. low[${L(u)}] = min(${before}, ${idx[v]}) = ${low[u]}.` : `Arista ${L(u)}→${L(v)}: ${L(v)} sigue en la pila (índice ${idx[v]}), así que ${L(u)} puede volver a él. low[${L(u)}] = min(${before}, ${idx[v]}) = ${low[u]}.`),
            u,
            [u, v],
          );
        } else {
          snap('skip', (locale === 'en' ? `Edge ${L(u)}→${L(v)}: ${L(v)} has left the stack and belongs to component ${comp[v] + 1}, which is closed. It cannot be reached back from ${L(u)} and is ignored.` : `Arista ${L(u)}→${L(v)}: ${L(v)} ya salió de la pila, está en la componente ${comp[v] + 1}, que ya está cerrada. No se puede volver a ella desde ${L(u)}: se ignora.`), u, [u, v]);
        }
      } else {
        if (low[u] === idx[u]) {
          const popped: number[] = [];
          let w = -1;
          do {
            w = stack.pop() as number;
            onStack[w] = false;
            comp[w] = ncomp;
            popped.push(w);
          } while (w !== u);
          ncomp++;
          snap('pop', (locale === 'en' ? `${L(u)} has low = index = ${idx[u]}: it is a component root. Pop through ${L(u)}: {${popped.map(L).join(", ")}} is component ${ncomp}.` : `${L(u)} cumple low = índice = ${idx[u]}: es la raíz de una componente. Se desapila hasta ${L(u)}: {${popped.map(L).join(', ')}} es la componente ${ncomp}.`), u, null, popped);
        }
        call.pop();
        if (call.length) {
          const p = call[call.length - 1];
          const before = low[p];
          low[p] = Math.min(low[p], low[u]);
          snap('ret', (locale === 'en' ? `${L(u)} finishes and returns to ${L(p)}: low[${L(p)}] = min(${before}, low[${L(u)}] = ${low[u]}) = ${low[p]}.` : `${L(u)} termina y se vuelve a ${L(p)}: low[${L(p)}] = min(${before}, low[${L(u)}] = ${low[u]}) = ${low[p]}.`), p, [p, u]);
        }
      }
    }
  }
  snap('info', (locale === 'en' ? `Done: ${ncomp} components. They were popped in reverse topological order: the first is a sink in the condensation graph.` : `Fin: ${ncomp} componentes. Se extrajeron de la pila en orden inverso al topológico: la primera es un sumidero del grafo de condensación.`), -1, null);
  return { steps, comp, ncomp, adj };
}

export interface Condensation {
  /** aristas entre componentes, sin repetidos */
  edges: Edge[];
  /** nivel de cada componente: longitud del camino más largo que llega a ella desde una fuente */
  layer: number[];
}

/** Condensación a partir de la numeración de Tarjan (las aristas van de número mayor a menor). */
export function condensation(edges: Edge[], comp: number[], ncomp: number): Condensation {
  const seen = new Set<string>();
  const ce: Edge[] = [];
  for (const [u, v] of edges) {
    const a = comp[u];
    const b = comp[v];
    if (a !== b && !seen.has(edgeKey(a, b))) {
      seen.add(edgeKey(a, b));
      ce.push([a, b]);
    }
  }
  const layer = new Array<number>(ncomp).fill(0);
  for (let c = ncomp - 1; c >= 0; c--) {
    for (const [a, b] of ce) if (a === c) layer[b] = Math.max(layer[b], layer[a] + 1);
  }
  return { edges: ce, layer };
}

/** Ciclo más corto que pasa por algún vértice del conjunto `members`, usando solo aristas internas. Devuelve la lista de vértices (el último vuelve al primero). */
export function shortestCycleIn(adj: number[][], members: number[]): number[] {
  const inSet = new Set(members);
  let best: number[] = [];
  for (const s of members) {
    const prev = new Map<number, number>([[s, -1]]);
    const q = [s];
    let found = -1;
    for (let h = 0; h < q.length && found < 0; h++) {
      const u = q[h];
      for (const v of adj[u]) {
        if (!inSet.has(v)) continue;
        if (v === s) {
          found = u;
          break;
        }
        if (!prev.has(v)) {
          prev.set(v, u);
          q.push(v);
        }
      }
    }
    if (found >= 0) {
      const cyc: number[] = [];
      for (let x = found; x !== -1; x = prev.get(x) as number) cyc.push(x);
      cyc.reverse();
      if (!best.length || cyc.length < best.length) best = cyc;
    }
  }
  return best;
}

/** Aristas que, quitadas una a una, dejan el grafo sin ciclos. */
export function singleBreakers(n: number, edges: Edge[]): Edge[] {
  return edges.filter((_, i) => isDag(n, edges.filter((__, j) => j !== i)));
}

/* ------------------------------------------------------------------ */
/* Puentes y puntos de articulación                                     */
/* ------------------------------------------------------------------ */

export interface BridgeState {
  d: number[];
  low: number[];
  /** vértices abiertos, del más antiguo al más reciente */
  stack: number[];
  /** 'tree' | 'back' por índice de arista, vacío si no se ha examinado */
  kind: ('tree' | 'back' | '')[];
  bridges: number[];
  isAp: boolean[];
  cur: number;
  /** índice de la arista examinada */
  edge: number;
  tone: 'visit' | 'tree' | 'back' | 'skip' | 'ret' | 'bridge' | 'ap' | 'info';
  msg: string;
}

export interface BridgeRun {
  steps: BridgeState[];
  d: number[];
  low: number[];
  parent: number[];
  bridges: number[];
  isAp: boolean[];
}

export function bridgeSteps(n: number, edges: Edge[], labels: string[], locale: 'es' | 'en' = 'es'): BridgeRun {
  const inc: { to: number; id: number }[][] = Array.from({ length: n }, () => []);
  edges.forEach(([u, v], id) => {
    inc[u].push({ to: v, id });
    inc[v].push({ to: u, id });
  });
  for (const a of inc) a.sort((x, y) => x.to - y.to || x.id - y.id);
  const d = new Array<number>(n).fill(0);
  const low = new Array<number>(n).fill(0);
  const parent = new Array<number>(n).fill(-1);
  const parentEdge = new Array<number>(n).fill(-1);
  const ptr = new Array<number>(n).fill(0);
  const rootKids = new Array<number>(n).fill(0);
  const stack: number[] = [];
  const kind: ('tree' | 'back' | '')[] = new Array(edges.length).fill('');
  const bridges: number[] = [];
  const isAp = new Array<boolean>(n).fill(false);
  const steps: BridgeState[] = [];
  let clock = 0;
  const L = (v: number) => labels[v];
  const snap = (tone: BridgeState['tone'], msg: string, cur: number, edge: number) =>
    steps.push({ d: d.slice(), low: low.slice(), stack: stack.slice(), kind: kind.slice(), bridges: bridges.slice(), isAp: isAp.slice(), cur, edge, tone, msg });
  const visit = (v: number) => {
    d[v] = low[v] = ++clock;
    stack.push(v);
  };

  snap('info', (locale === 'en' ? 'No vertex is discovered. The search is ordinary DFS; each vertex retains its d and low.' : 'Ningún vértice está descubierto. La búsqueda es una DFS ordinaria; para cada vértice se guardan su d y su low.'), -1, -1);
  for (let s = 0; s < n; s++) {
    if (d[s]) continue;
    visit(s);
    snap('visit', (locale === 'en' ? `Discover ${L(s)} (tree root): d = low = ${d[s]}.` : `Se descubre ${L(s)} (raíz de un árbol): d = low = ${d[s]}.`), s, -1);
    while (stack.length) {
      const u = stack[stack.length - 1];
      if (ptr[u] < inc[u].length) {
        const { to: v, id } = inc[u][ptr[u]++];
        if (id === parentEdge[u]) continue;
        if (!d[v]) {
          kind[id] = 'tree';
          parent[v] = u;
          parentEdge[v] = id;
          if (u === s) rootKids[s]++;
          visit(v);
          snap('tree', (locale === 'en' ? `Edge ${L(u)}-${L(v)}: ${L(v)} is new, so this is a tree edge. d = low = ${d[v]}.` : `Arista ${L(u)}-${L(v)}: ${L(v)} es nuevo, así que es una arista de árbol. d = low = ${d[v]}.`), v, id);
        } else if (d[v] < d[u]) {
          kind[id] = 'back';
          const before = low[u];
          low[u] = Math.min(low[u], d[v]);
          snap('back', (locale === 'en' ? `Edge ${L(u)}-${L(v)}: ${L(v)} was already discovered and is an ancestor of ${L(u)}: back edge. low[${L(u)}] = min(${before}, d[${L(v)}] = ${d[v]}) = ${low[u]}.` : `Arista ${L(u)}-${L(v)}: ${L(v)} ya estaba descubierto y es un ascendiente de ${L(u)}: arista de retroceso. low[${L(u)}] = min(${before}, d[${L(v)}] = ${d[v]}) = ${low[u]}.`), u, id);
        } else {
          snap('skip', (locale === 'en' ? `Edge ${L(u)}-${L(v)}: this is the same back edge ${L(v)} already counted from its lower endpoint. It adds nothing new.` : `Arista ${L(u)}-${L(v)}: es la misma arista de retroceso que ${L(v)} ya contó desde su extremo inferior. No aporta nada nuevo.`), u, id);
        }
      } else {
        stack.pop();
        if (stack.length) {
          const p = stack[stack.length - 1];
          const before = low[p];
          low[p] = Math.min(low[p], low[u]);
          const e = parentEdge[u];
          if (low[u] > d[p]) {
            bridges.push(e);
            snap('bridge', (locale === 'en' ? `${L(u)} finishes with low = ${low[u]} > d[${L(p)}] = ${d[p]}: nothing in ${L(u)}’s subtree reaches ${L(p)} or above. Edge ${L(p)}-${L(u)} is a bridge.` : `${L(u)} termina con low = ${low[u]} > d[${L(p)}] = ${d[p]}: nada del subárbol de ${L(u)} llega a ${L(p)} ni por encima. La arista ${L(p)}-${L(u)} es un puente.`), p, e);
          } else {
            snap('ret', (locale === 'en' ? `${L(u)} finishes with low = ${low[u]} ≤ d[${L(p)}] = ${d[p]}: ${L(u)}’s subtree has a return to ${L(p)} or above. low[${L(p)}] = min(${before}, ${low[u]}) = ${low[p]}.` : `${L(u)} termina con low = ${low[u]} ≤ d[${L(p)}] = ${d[p]}: el subárbol de ${L(u)} sí tiene una vuelta a ${L(p)} o más arriba. low[${L(p)}] = min(${before}, ${low[u]}) = ${low[p]}.`), p, e);
          }
          if (p !== s && low[u] >= d[p] && !isAp[p]) {
            isAp[p] = true;
            snap('ap', (locale === 'en' ? `Because low[${L(u)}] = ${low[u]} ≥ d[${L(p)}] = ${d[p]}, ${L(p)} is an articulation point: removing it separates ${L(u)}’s subtree from the rest.` : `Como low[${L(u)}] = ${low[u]} ≥ d[${L(p)}] = ${d[p]}, ${L(p)} es punto de articulación: quitarlo separa el subárbol de ${L(u)} del resto.`), p, e);
          }
        }
      }
    }
    if (rootKids[s] >= 2) {
      isAp[s] = true;
      snap('ap', (locale === 'en' ? `Root ${L(s)} had ${rootKids[s]} children in the tree: it is an articulation point (its children communicate only through it).` : `La raíz ${L(s)} tuvo ${rootKids[s]} hijos en el árbol: es punto de articulación (sus hijos solo se comunican a través de ella).`), s, -1);
    }
  }
  snap('info', (locale === 'en' ? `Done: ${bridges.length} bridge(s) and ${isAp.filter(Boolean).length} articulation point(s).` : `Fin: ${bridges.length} puente(s) y ${isAp.filter(Boolean).length} punto(s) de articulación.`), -1, -1);
  return { steps, d, low, parent, bridges, isAp };
}

/** Componentes conexas de un grafo no dirigido, ignorando una arista o un vértice (y sus aristas). */
export function countComps(n: number, edges: Edge[], skipEdge = -1, skipVertex = -1): number {
  const p = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (p[x] !== x) {
      p[x] = p[p[x]];
      x = p[x];
    }
    return x;
  };
  let c = n - (skipVertex >= 0 ? 1 : 0);
  edges.forEach(([u, v], i) => {
    if (i === skipEdge || u === skipVertex || v === skipVertex) return;
    const a = find(u);
    const b = find(v);
    if (a !== b) {
      p[a] = b;
      c--;
    }
  });
  return c;
}

/* ------------------------------------------------------------------ */
/* Disposición por niveles                                              */
/* ------------------------------------------------------------------ */

/** Coloca cada vértice en una columna según su nivel; dentro de la columna reparte por orden de índice. */
export function layeredPositions(levels: number[]): [number, number][] {
  const L = Math.max(0, ...levels) + 1;
  const cols: number[][] = Array.from({ length: L }, () => []);
  levels.forEach((l, v) => cols[l].push(v));
  const pos: [number, number][] = levels.map(() => [0.5, 0.5]);
  cols.forEach((vs, l) => {
    vs.forEach((v, i) => {
      pos[v] = [px(L === 1 ? 0.5 : 0.08 + (0.84 * l) / (L - 1)), px((i + 1) / (vs.length + 1))];
    });
  });
  return pos;
}

/* ------------------------------------------------------------------ */
/* Representaciones                                                     */
/* ------------------------------------------------------------------ */

export interface Csr {
  indptr: number[];
  indices: number[];
}

/** CSR por ordenación por conteo: grados, suma de prefijos y colocación. Las filas quedan ordenadas por destino. */
export function buildCsr(n: number, edges: Edge[]): Csr {
  const es = dedupe(edges).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const indptr = new Array<number>(n + 1).fill(0);
  for (const [u] of es) indptr[u + 1]++;
  for (let i = 0; i < n; i++) indptr[i + 1] += indptr[i];
  return { indptr, indices: es.map(([, v]) => v) };
}

/** Bytes por representación, con las convenciones de la lección. */
export const MEM = {
  /** matriz de NumPy de uint8 o bool: un byte por celda */
  matrix: (n: number) => n * n,
  /** matriz de bits */
  bitMatrix: (n: number) => Math.ceil((n * n) / 8),
  /** listas de Python: modelo de 64 B por vértice y 36 B por arista (puntero de 8 B y entero de 28 B) */
  pyLists: (n: number, m: number) => 64 * n + 36 * m,
  /** CSR con índices de 32 bits */
  csr32: (n: number, m: number) => 4 * (n + 1 + m),
  /** CSR con índices de 64 bits */
  csr64: (n: number, m: number) => 8 * (n + 1 + m),
};

export function fmtBytesShort(b: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let x = b;
  while (x >= 1000 && i < units.length - 1) {
    x /= 1000;
    i++;
  }
  const s = x >= 100 || i === 0 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2);
  return `${s} ${units[i]}`;
}

export const minus = (s: string) => s.replace(/-/g, '−');

/** Entero con espacios como separador de miles (sin depender de la localización del navegador). */
export const fmtInt = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Cantidad en palabras: «250 000», «4.1 millones», «16 mil millones». */
export function fmtCountEs(x: number): string {
  const t = (v: number) => String(Number(v.toFixed(1)));
  if (x < 1e6) return fmtInt(x);
  if (x < 1e9) return `${t(x / 1e6)} millones`;
  if (x < 1e12) return `${t(x / 1e9)} mil millones`;
  return `${t(x / 1e12)} billones`;
}
