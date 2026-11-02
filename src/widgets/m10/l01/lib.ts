// Utilidades de m10-l01: motores de búsqueda instrumentados sobre rejillas y el espacio de estados del 8-puzzle.
// Todo se calcula aquí, en el navegador, a partir de modelos explícitos: no hay datos precalculados.

/* ------------------------------------------------------------------ */
/* Rejillas con terreno                                                 */
/* ------------------------------------------------------------------ */

export const FREE = 0;
export const WALL = 1;
export const MUD = 2;
/** coste de entrar en una casilla de barro (las libres cuestan 1) */
export const MUD_COST = 5;

export interface Grid {
  w: number;
  h: number;
  /** terreno por casilla, fila a fila: FREE, WALL o MUD */
  cells: number[];
  start: number;
  goal: number;
}

export const idx = (g: { w: number }, x: number, y: number) => y * g.w + x;
export const xy = (g: { w: number }, i: number): [number, number] => [i % g.w, Math.floor(i / g.w)];
export const stepCost = (g: Grid, j: number) => (g.cells[j] === MUD ? MUD_COST : 1);

/** vecinos transitables en orden fijo: arriba, derecha, abajo, izquierda */
export function neighbors(g: Grid, i: number): number[] {
  const [x, y] = xy(g, i);
  const out: number[] = [];
  if (y > 0 && g.cells[i - g.w] !== WALL) out.push(i - g.w);
  if (x < g.w - 1 && g.cells[i + 1] !== WALL) out.push(i + 1);
  if (y < g.h - 1 && g.cells[i + g.w] !== WALL) out.push(i + g.w);
  if (x > 0 && g.cells[i - 1] !== WALL) out.push(i - 1);
  return out;
}

export function pathCost(g: Grid, path: number[]): number {
  let c = 0;
  for (let k = 1; k < path.length; k++) c += stepCost(g, path[k]);
  return c;
}

/** Montículo binario mínimo con desempate FIFO (clave, orden de inserción). */
export class MinHeap<T> {
  private a: { k: number; s: number; v: T }[] = [];
  private seq = 0;
  get size() {
    return this.a.length;
  }
  peekKey() {
    return this.a.length ? this.a[0].k : Infinity;
  }
  peek(): { k: number; v: T } | undefined {
    return this.a.length ? { k: this.a[0].k, v: this.a[0].v } : undefined;
  }
  push(k: number, v: T) {
    const a = this.a;
    a.push({ k, s: this.seq++, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.less(a[i], a[p])) {
        [a[i], a[p]] = [a[p], a[i]];
        i = p;
      } else break;
    }
  }
  pop(): { k: number; v: T } | undefined {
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
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return { k: top.k, v: top.v };
  }
  private less(x: { k: number; s: number }, y: { k: number; s: number }) {
    return x.k < y.k || (x.k === y.k && x.s < y.s);
  }
}

/**
 * Traza de una búsqueda en grafo sobre la rejilla. El reloj t cuenta nodos generados (la raíz es el nodo 1).
 * gen[c] y exp[c]: valor del reloj cuando la casilla c se generó por primera vez y cuando se expandió (−1 si nunca).
 * mem[t] y nexp[t]: nodos en memoria y nodos expandidos cuando el reloj marca t.
 */
export interface Trace {
  total: number;
  gen: Int32Array;
  exp: Int32Array;
  mem: number[];
  nexp: number[];
  peak: number;
  found: boolean;
  aborted: boolean;
  path: number[];
  cost: number;
}

function newTrace(n: number): Trace {
  return { total: 0, gen: new Int32Array(n).fill(-1), exp: new Int32Array(n).fill(-1), mem: [0], nexp: [0], peak: 0, found: false, aborted: false, path: [], cost: 0 };
}

function walkBack(parent: Int32Array, c: number): number[] {
  const p: number[] = [];
  for (let u = c; u >= 0; u = parent[u]) p.push(u);
  return p.reverse();
}

/** BFS en grafo con test de objetivo al generar; DFS igual pero con pila (lifo = true). */
export function bfsDfs(g: Grid, lifo: boolean): Trace {
  const n = g.w * g.h;
  const tr = newTrace(n);
  const parent = new Int32Array(n).fill(-1);
  let t = 0;
  let expanded = 0;
  let reached = 0;
  const tick = () => {
    tr.mem.push(reached);
    tr.nexp.push(expanded);
    tr.peak = Math.max(tr.peak, reached);
  };
  t++;
  reached++;
  tr.gen[g.start] = t;
  tick();
  const finish = (c: number) => {
    tr.found = true;
    tr.path = walkBack(parent, c);
    tr.cost = pathCost(g, tr.path);
  };
  if (g.start === g.goal) finish(g.start);
  const fr: number[] = [g.start];
  let head = 0;
  while (!tr.found && head < fr.length) {
    const u = lifo ? fr.pop()! : fr[head++];
    if (lifo && head > fr.length) head = fr.length;
    tr.exp[u] = t;
    expanded++;
    // DFS: se apilan al revés para que el primer vecino (arriba) sea el primero en salir
    const nb = neighbors(g, u);
    const order = lifo ? nb.slice().reverse() : nb;
    for (const v of order) {
      if (tr.gen[v] >= 0) continue;
      t++;
      reached++;
      tr.gen[v] = t;
      parent[v] = u;
      tick();
      if (v === g.goal) {
        finish(v);
        break;
      }
      fr.push(v);
    }
  }
  tr.total = t;
  return tr;
}

/** Coste uniforme en grafo: test de objetivo al expandir, tabla de mejores g y entradas obsoletas en el montículo. */
export function ucs(g: Grid, testOnGenerate = false): Trace {
  const n = g.w * g.h;
  const tr = newTrace(n);
  const parent = new Int32Array(n).fill(-1);
  const best = new Float64Array(n).fill(Infinity);
  const closed = new Uint8Array(n);
  const heap = new MinHeap<number>();
  let t = 1;
  let expanded = 0;
  let reached = 1;
  let stale = 0;
  best[g.start] = 0;
  tr.gen[g.start] = 1;
  heap.push(0, g.start);
  const tick = () => {
    tr.mem.push(reached + stale);
    tr.nexp.push(expanded);
    tr.peak = Math.max(tr.peak, reached + stale);
  };
  tick();
  const finish = (c: number) => {
    tr.found = true;
    tr.path = walkBack(parent, c);
    tr.cost = pathCost(g, tr.path);
  };
  while (heap.size && !tr.found) {
    const { k, v: u } = heap.pop()!;
    if (k > best[u] || closed[u]) {
      stale--;
      continue;
    }
    if (u === g.goal) {
      finish(u);
      break;
    }
    closed[u] = 1;
    tr.exp[u] = t;
    expanded++;
    for (const v of neighbors(g, u)) {
      const g2 = k + stepCost(g, v);
      if (closed[v] || g2 >= best[v]) continue;
      t++;
      if (best[v] < Infinity) stale++;
      else reached++;
      best[v] = g2;
      parent[v] = u;
      if (tr.gen[v] < 0) tr.gen[v] = t;
      tick();
      if (testOnGenerate && v === g.goal) {
        finish(v);
        break;
      }
      heap.push(g2, v);
    }
  }
  tr.total = t;
  return tr;
}

/** Nodo del árbol de la profundización iterativa. */
export interface IdNode {
  cell: number;
  parent: number; // índice en nodes, −1 la raíz
  iter: number;
  gen: number;
  exp: number;
}

export interface IdTrace {
  total: number;
  nodes: IdNode[];
  /** índice en nodes del primer nodo de cada iteración */
  iterFirst: number[];
  /** reloj al empezar cada iteración */
  iterStart: number[];
  mem: number[];
  nexp: number[];
  peak: number;
  found: boolean;
  aborted: boolean;
  /** true si la última iteración terminó sin cortes: no hay solución */
  exhausted: boolean;
  path: number[];
  cost: number;
}

/**
 * Profundización iterativa con comprobación de ciclos en el camino actual (búsqueda en árbol, sin explorados).
 * Test de objetivo al visitar el nodo. Al expandir un nodo se generan todos sus hijos a la vez (memoria O(bd)).
 * Se corta al superar `cap` nodos generados.
 */
export function iddfs(g: Grid, cap = 120000): IdTrace {
  const tr: IdTrace = { total: 0, nodes: [], iterFirst: [], iterStart: [], mem: [0], nexp: [0], peak: 0, found: false, aborted: false, exhausted: false, path: [], cost: 0 };
  let t = 0;
  let expanded = 0;
  let alive = 0;
  const tick = () => {
    tr.mem.push(alive);
    tr.nexp.push(expanded);
    tr.peak = Math.max(tr.peak, alive);
  };
  const onPath = new Uint8Array(g.w * g.h);
  for (let limit = 0; ; limit++) {
    tr.iterFirst.push(tr.nodes.length);
    tr.iterStart.push(t + 1);
    t++;
    alive = 1;
    tr.nodes.push({ cell: g.start, parent: -1, iter: limit, gen: t, exp: -1 });
    tick();
    // pila de marcos: nodo, hijos pendientes
    const stack: { node: number; kids: number[] }[] = [];
    let pending: number[] = [tr.nodes.length - 1];
    let cutoff = false;
    let found = -1;
    onPath.fill(0);
    outer: for (;;) {
      if (!pending.length) {
        // retrocede: el nodo de este marco ha terminado
        const fr = stack.pop();
        if (!fr) break;
        onPath[tr.nodes[fr.node].cell] = 0;
        alive--;
        pending = stack.length ? stack[stack.length - 1].kids : [];
        continue;
      }
      const id = pending.shift()!;
      const nd = tr.nodes[id];
      if (nd.cell === g.goal) {
        found = id;
        break;
      }
      const depth = stack.length;
      if (depth >= limit) {
        // en el límite: si tendría hijos, hubo un corte
        if (neighbors(g, nd.cell).some((v) => !onPath[v] && v !== nd.cell)) cutoff = true;
        alive--;
        continue;
      }
      nd.exp = t;
      expanded++;
      onPath[nd.cell] = 1;
      const kids: number[] = [];
      for (const v of neighbors(g, nd.cell)) {
        if (onPath[v]) continue;
        t++;
        alive++;
        tr.nodes.push({ cell: v, parent: id, iter: limit, gen: t, exp: -1 });
        kids.push(tr.nodes.length - 1);
        tick();
        if (t >= cap) break outer;
      }
      stack.push({ node: id, kids });
      pending = kids;
    }
    if (found >= 0) {
      tr.found = true;
      const p: number[] = [];
      for (let u = found; u >= 0; u = tr.nodes[u].parent) p.push(tr.nodes[u].cell);
      tr.path = p.reverse();
      tr.cost = pathCost(g, tr.path);
      break;
    }
    if (t >= cap) {
      tr.aborted = true;
      break;
    }
    if (!cutoff) {
      tr.exhausted = true;
      break;
    }
  }
  tr.total = t;
  return tr;
}

/* ------------------------------------------------------------------ */
/* Búsqueda bidireccional de coste uniforme sobre la rejilla             */
/* ------------------------------------------------------------------ */

export type StopRule = 'first-meet' | 'mu';

export interface BiFrame {
  side: 0 | 1;
  cell: number;
  mu: number;
  topF: number;
  topB: number;
}

export interface BiTrace {
  /** en qué paso (número de expansiones) se expandió cada casilla por cada lado; −1 si nunca */
  expF: Int32Array;
  expB: Int32Array;
  frames: BiFrame[];
  stopAt: number;
  cost: number;
  path: number[];
  meet: number;
}

/**
 * Coste uniforme bidireccional. Expande cada vez el lado cuyo mínimo es menor. En la rejilla las acciones son
 * reversibles; el coste de la arista u→v es el del terreno de v, así que hacia atrás la arista v←u cuesta el de v.
 * Regla 'first-meet': para en cuanto un lado extrae una casilla ya expandida por el otro y devuelve el camino por
 * ella. Regla 'mu': mantiene μ, el mejor camino completo visto, y para cuando topF + topB ≥ μ.
 */
export function biUcs(g: Grid, rule: StopRule): BiTrace {
  const n = g.w * g.h;
  const dist = [new Float64Array(n).fill(Infinity), new Float64Array(n).fill(Infinity)];
  const par = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
  const closed = [new Uint8Array(n), new Uint8Array(n)];
  const expAt = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
  const heaps = [new MinHeap<number>(), new MinHeap<number>()];
  const ends = [g.start, g.goal];
  for (const s of [0, 1]) {
    dist[s][ends[s]] = 0;
    heaps[s].push(0, ends[s]);
  }
  let mu = Infinity;
  let meet = -1;
  const frames: BiFrame[] = [];
  const clean = (s: number) => {
    // descarta las entradas obsoletas de la cima sin alterar el orden de desempate de las demás
    const h = heaps[s];
    for (let top = h.peek(); top && (closed[s][top.v] || top.k > dist[s][top.v]); top = h.peek()) h.pop();
  };
  for (let step = 1; step < 4 * n; step++) {
    clean(0);
    clean(1);
    const topF = heaps[0].peekKey();
    const topB = heaps[1].peekKey();
    if (!Number.isFinite(topF) || !Number.isFinite(topB)) break;
    if (rule === 'mu' && topF + topB >= mu) break;
    const s = topF <= topB ? 0 : 1;
    const o = 1 - s;
    const { k, v: u } = heaps[s].pop()!;
    closed[s][u] = 1;
    expAt[s][u] = step;
    if (rule === 'first-meet' && closed[o][u]) {
      // la regla incorrecta: devuelve el camino por u aunque μ (el mejor camino visto) sea menor
      meet = u;
      frames.push({ side: s as 0 | 1, cell: u, mu, topF, topB });
      break;
    }
    for (const v of neighbors(g, u)) {
      // hacia delante, entrar en v cuesta el terreno de v; hacia atrás (de u a v en el grafo inverso), la arista real
      // es v → u y cuesta el terreno de u
      const c = s === 0 ? stepCost(g, v) : stepCost(g, u);
      const d2 = k + c;
      if (d2 < dist[s][v]) {
        dist[s][v] = d2;
        par[s][v] = u;
        heaps[s].push(d2, v);
      }
      // μ se mantiene con las dos reglas; solo la correcta lo usa para parar y para elegir el camino
      if (Number.isFinite(dist[o][v]) && dist[s][v] + dist[o][v] < mu) {
        mu = dist[s][v] + dist[o][v];
        if (rule === 'mu') meet = v;
      }
    }
    frames.push({ side: s as 0 | 1, cell: u, mu, topF, topB });
  }
  let path: number[] = [];
  if (meet >= 0) {
    const a: number[] = [];
    for (let u = meet; u >= 0; u = par[0][u]) a.push(u);
    a.reverse();
    for (let u = par[1][meet]; u >= 0; u = par[1][u]) a.push(u);
    path = a;
  }
  return { expF: expAt[0], expB: expAt[1], frames, stopAt: frames.length, cost: path.length ? pathCost(g, path) : Infinity, path, meet };
}

/* ------------------------------------------------------------------ */
/* Rejillas predefinidas                                               */
/* ------------------------------------------------------------------ */

/** Rejilla a partir de un dibujo: '#' muro, '~' barro, 'S' inicio, 'G' meta, '.' libre. */
export function parseGrid(rows: string[]): Grid {
  const h = rows.length;
  const w = rows[0].length;
  const cells: number[] = [];
  let start = 0;
  let goal = w * h - 1;
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      cells.push(ch === '#' ? WALL : ch === '~' ? MUD : FREE);
      if (ch === 'S') start = y * w + x;
      if (ch === 'G') goal = y * w + x;
    }),
  );
  return { w, h, cells, start, goal };
}

/* ------------------------------------------------------------------ */
/* El 8-puzzle                                                           */
/* ------------------------------------------------------------------ */

/** Estado: cadena de 9 dígitos, fila a fila, con '0' para el hueco. */
export type Board = string;
/** movimientos del hueco: arriba, derecha, abajo, izquierda */
export const DIRS = [-3, 1, 3, -1] as const;
export const OPP = [2, 3, 0, 1] as const;

export function blankMoves(z: number): number[] {
  const out: number[] = [];
  if (z >= 3) out.push(0);
  if (z % 3 < 2) out.push(1);
  if (z < 6) out.push(2);
  if (z % 3 > 0) out.push(3);
  return out;
}

export function applyMove(s: Board, dir: number): Board {
  const z = s.indexOf('0');
  const j = z + DIRS[dir];
  const a = s.split('');
  a[z] = a[j];
  a[j] = '0';
  return a.join('');
}

export interface PNode {
  state: Board;
  depth: number;
  parent: number;
  move: number; // dirección del hueco que lo generó (−1 la raíz)
  kind: 'new' | 'cycle' | 'transposition';
  /** primer nodo (en orden de anchura) con el mismo estado */
  first: number;
  /** ángulos de inicio y fin en el diagrama radial, en vueltas [0, 1] */
  a0: number;
  a1: number;
}

export type TreeMode = 'tree' | 'noundo' | 'graph';

/**
 * Árbol de búsqueda del 8-puzzle hasta profundidad D, en orden de anchura.
 * 'tree': todas las acciones; 'noundo': prohíbe deshacer el último movimiento; 'graph': descarta los estados ya
 * alcanzados (conjunto de explorados). Cada nodo se clasifica como estado nuevo, repetición de uno menos profundo
 * (ciclo) o de uno de la misma profundidad alcanzado por otro camino (transposición).
 */
export function puzzleTree(root: Board, D: number, mode: TreeMode): PNode[] {
  const nodes: PNode[] = [{ state: root, depth: 0, parent: -1, move: -1, kind: 'new', first: 0, a0: 0, a1: 1 }];
  const firstOf = new Map<Board, number>([[root, 0]]);
  let level = [0];
  for (let d = 1; d <= D; d++) {
    const next: number[] = [];
    for (const p of level) {
      const pn = nodes[p];
      const z = pn.state.indexOf('0');
      for (const m of blankMoves(z)) {
        if (mode !== 'tree' && pn.move >= 0 && m === OPP[pn.move]) continue;
        const s = applyMove(pn.state, m);
        const f = firstOf.get(s);
        if (f !== undefined && mode === 'graph') continue;
        const kind: PNode['kind'] = f === undefined ? 'new' : nodes[f].depth < d ? 'cycle' : 'transposition';
        nodes.push({ state: s, depth: d, parent: p, move: m, kind, first: f ?? nodes.length, a0: 0, a1: 0 });
        if (f === undefined) firstOf.set(s, nodes.length - 1);
        next.push(nodes.length - 1);
      }
    }
    level = next;
  }
  // ángulos: cada nodo recibe un trozo proporcional al número de hojas de su subárbol (las ramas que se acaban
  // antes de D cuentan como una hoja)
  const leaves = new Array(nodes.length).fill(0);
  const kids: number[][] = nodes.map(() => []);
  for (let i = 1; i < nodes.length; i++) kids[nodes[i].parent].push(i);
  for (let i = nodes.length - 1; i >= 0; i--) leaves[i] = kids[i].length ? kids[i].reduce((s, k) => s + leaves[k], 0) : 1;
  for (let i = 0; i < nodes.length; i++) {
    let a = nodes[i].a0;
    const span = nodes[i].a1 - nodes[i].a0;
    for (const k of kids[i]) {
      const w = (span * leaves[k]) / leaves[i];
      nodes[k].a0 = a;
      nodes[k].a1 = a + w;
      a += w;
    }
  }
  return nodes;
}

/**
 * Recuentos exactos por profundidad k = 0..K del número de nodos del árbol de búsqueda. Como cada movimiento lo
 * determina el hueco, el número de caminos de longitud k es el de paseos del hueco por la rejilla 3×3: se calcula
 * con programación dinámica sobre 9 posiciones (36 con la última dirección, para «sin deshacer»).
 */
export function walkCounts(z0: number, K: number, noUndo: boolean): number[] {
  const out: number[] = [1];
  if (!noUndo) {
    let c = new Array(9).fill(0);
    c[z0] = 1;
    for (let k = 1; k <= K; k++) {
      const nc = new Array(9).fill(0);
      for (let z = 0; z < 9; z++) if (c[z]) for (const m of blankMoves(z)) nc[z + DIRS[m]] += c[z];
      c = nc;
      out.push(c.reduce((s, x) => s + x, 0));
    }
    return out;
  }
  // estado (posición, última dirección); dirección 4 = ninguna
  let c = new Array(45).fill(0);
  c[z0 * 5 + 4] = 1;
  for (let k = 1; k <= K; k++) {
    const nc = new Array(45).fill(0);
    for (let z = 0; z < 9; z++)
      for (let last = 0; last < 5; last++) {
        const v = c[z * 5 + last];
        if (!v) continue;
        for (const m of blankMoves(z)) {
          if (last < 4 && m === OPP[last]) continue;
          nc[(z + DIRS[m]) * 5 + m] += v;
        }
      }
    c = nc;
    out.push(c.reduce((s, x) => s + x, 0));
  }
  return out;
}

/** Estados distintos a cada distancia del inicial: anchura sobre todo el espacio alcanzable (181 440 estados). */
export function bfsLayers(root: Board): number[] {
  const enc = (s: Board) => parseInt(s, 9);
  const seen = new Set<number>([enc(root)]);
  let level: Board[] = [root];
  const layers: number[] = [1];
  while (level.length) {
    const next: Board[] = [];
    for (const s of level) {
      const z = s.indexOf('0');
      for (const m of blankMoves(z)) {
        const t = applyMove(s, m);
        const e = enc(t);
        if (!seen.has(e)) {
          seen.add(e);
          next.push(t);
        }
      }
    }
    if (next.length) layers.push(next.length);
    level = next;
  }
  return layers;
}

/* ------------------------------------------------------------------ */
/* Profundización iterativa: recuentos exactos                          */
/* ------------------------------------------------------------------ */

/** Nodos generados (sin contar la raíz) por una búsqueda completa hasta profundidad ℓ en un árbol uniforme. */
export function levelSum(b: number, l: number): number {
  let s = 0;
  let p = 1;
  for (let k = 1; k <= l; k++) {
    p *= b;
    s += p;
  }
  return s;
}

/** IDDFS hasta profundidad d: la iteración ℓ regenera el árbol entero hasta ℓ. */
export function iddfsCount(b: number, d: number): number {
  let s = 0;
  for (let l = 1; l <= d; l++) s += levelSum(b, l);
  return s;
}

/** SVG: arco anular entre radios r0 y r1 y ángulos a0, a1 (en vueltas, 0 arriba, sentido horario). */
export function annulus(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const P = (r: number, a: number) => `${r2(cx + r * Math.sin(2 * Math.PI * a))} ${r2(cy - r * Math.cos(2 * Math.PI * a))}`;
  if (a1 - a0 >= 0.9999) {
    // anillo completo: dos medias vueltas
    return `M ${P(r1, 0)} A ${r1} ${r1} 0 1 1 ${P(r1, 0.5)} A ${r1} ${r1} 0 1 1 ${P(r1, 0)} M ${P(r0, 0)} A ${r0} ${r0} 0 1 0 ${P(r0, 0.5)} A ${r0} ${r0} 0 1 0 ${P(r0, 0)} Z`;
  }
  const large = a1 - a0 > 0.5 ? 1 : 0;
  return `M ${P(r0, a0)} L ${P(r1, a0)} A ${r1} ${r1} 0 ${large} 1 ${P(r1, a1)} L ${P(r0, a1)} A ${r0} ${r0} 0 ${large} 0 ${P(r0, a0)} Z`;
}
