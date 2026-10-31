/*
  Utilidades compartidas por los interactivos de m08-l11 (union-find y la función inversa de Ackermann).
  Todo es puro (sin React) para poder contrastarlo con Python. Modelo de coste de la lección: el coste de una operación
  es el número de punteros padre que se siguen en las búsquedas (la compresión reescribe punteros del mismo camino,
  lo que no se cuenta aparte).
*/

import { rng } from '@/widgets/kit/math';

/** Coordenada de SVG redondeada a centésimas: servidor y navegador coinciden. */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con `digits` decimales y signo menos tipográfico. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Bosque de union-find                                                 */
/* ------------------------------------------------------------------ */

export type Compression = 'none' | 'full' | 'halving' | 'splitting';

export const COMPRESSION_LABEL: Record<Compression, string> = {
  none: 'sin compresión',
  full: 'compresión completa',
  halving: 'reducción a la mitad',
  splitting: 'división de caminos',
};

export interface Forest {
  p: number[];
  r: number[];
}

export const newForest = (n: number): Forest => ({ p: Array.from({ length: n }, (_, i) => i), r: new Array(n).fill(0) });
export const cloneForest = (f: Forest): Forest => ({ p: f.p.slice(), r: f.r.slice() });

export interface FindResult {
  root: number;
  /** nodos visitados desde x hasta la raíz, antes de comprimir */
  path: number[];
  /** punteros seguidos = aristas del camino */
  steps: number;
}

/** Búsqueda iterativa con la compresión elegida. Modifica `f`. */
export function find(f: Forest, x: number, comp: Compression): FindResult {
  const p = f.p;
  const path = [x];
  let u = x;
  while (p[u] !== u) {
    u = p[u];
    path.push(u);
  }
  const root = u;
  const steps = path.length - 1;
  if (comp === 'full') {
    for (const v of path) p[v] = root;
  } else if (comp === 'halving') {
    // cada nodo visitado se salta a su abuelo
    let v = x;
    while (p[v] !== v) {
      p[v] = p[p[v]];
      v = p[v];
    }
  } else if (comp === 'splitting') {
    // cada nodo del camino apunta a su abuelo
    let v = x;
    while (p[v] !== v) {
      const nx = p[v];
      p[v] = p[nx];
      v = nx;
    }
  }
  return { root, path, steps };
}

export interface UnionResult {
  merged: boolean;
  ra: number;
  rb: number;
  /** raíz que queda arriba */
  top: number;
  cost: number;
  pathA: number[];
  pathB: number[];
}

/** union(x, y): busca las dos raíces y las enlaza. Sin rango, la raíz de x pasa a colgar de la de y. */
export function union(f: Forest, x: number, y: number, byRank: boolean, comp: Compression): UnionResult {
  const A = find(f, x, comp);
  const B = find(f, y, comp);
  const cost = A.steps + B.steps;
  if (A.root === B.root) return { merged: false, ra: A.root, rb: B.root, top: A.root, cost, pathA: A.path, pathB: B.path };
  let a = A.root;
  let b = B.root;
  if (byRank) {
    if (f.r[a] < f.r[b]) [a, b] = [b, a];
    f.p[b] = a;
    if (f.r[a] === f.r[b]) f.r[a] += 1;
    return { merged: true, ra: A.root, rb: B.root, top: a, cost, pathA: A.path, pathB: B.path };
  }
  f.p[a] = b;
  return { merged: true, ra: A.root, rb: B.root, top: b, cost, pathA: A.path, pathB: B.path };
}

export type Op = { t: 'u'; a: number; b: number } | { t: 'f'; a: number };

export function depthOf(f: Forest, x: number): number {
  let d = 0;
  let u = x;
  while (f.p[u] !== u) {
    u = f.p[u];
    d++;
  }
  return d;
}

export function heightOf(f: Forest): number {
  let h = 0;
  for (let i = 0; i < f.p.length; i++) h = Math.max(h, depthOf(f, i));
  return h;
}

export function countComponents(f: Forest): number {
  let c = 0;
  for (let i = 0; i < f.p.length; i++) if (f.p[i] === i) c++;
  return c;
}

export interface ReplayResult {
  steps: number;
  height: number;
  maxOp: number;
  forest: Forest;
}

/** Ejecuta una secuencia de operaciones con una configuración y devuelve el coste acumulado. */
export function replay(n: number, ops: Op[], byRank: boolean, comp: Compression): ReplayResult {
  const f = newForest(n);
  let steps = 0;
  let maxOp = 0;
  for (const o of ops) {
    const c = applyOp(f, o, byRank, comp).cost;
    steps += c;
    if (c > maxOp) maxOp = c;
  }
  return { steps, height: heightOf(f), maxOp, forest: f };
}

export function applyOp(f: Forest, o: Op, byRank: boolean, comp: Compression): { cost: number; merged: boolean; path: number[] } {
  if (o.t === 'f') {
    const r = find(f, o.a, comp);
    return { cost: r.steps, merged: false, path: r.path };
  }
  const r = union(f, o.a, o.b, byRank, comp);
  return { cost: r.cost, merged: r.merged, path: [...r.pathA, ...r.pathB] };
}

/* ------------------------------------------------------------------ */
/* Secuencias de ejemplo                                                */
/* ------------------------------------------------------------------ */

export function randomOps(n: number, count: number, seed: number): Op[] {
  const g = rng(seed);
  const ops: Op[] = [];
  for (let i = 0; i < count; i++) {
    if (g.uniform() < 0.7) {
      const a = g.int(0, n - 1);
      let b = g.int(0, n - 1);
      if (b === a) b = (b + 1) % n;
      ops.push({ t: 'u', a, b });
    } else ops.push({ t: 'f', a: g.int(0, n - 1) });
  }
  return ops;
}

/** union(0,1), union(1,2), ...: con enlace ingenuo (raíz de x bajo raíz de y) construye una cadena; luego se busca desde la hoja. */
export function chainOps(n: number): Op[] {
  const ops: Op[] = [];
  for (let i = 0; i + 1 < n; i++) ops.push({ t: 'u', a: i, b: i + 1 });
  ops.push({ t: 'f', a: 0 });
  ops.push({ t: 'f', a: 0 });
  return ops;
}

/**
  Secuencia de Fischer / Tarjan y van Leeuwen para la compresión sin rango: se construye un árbol binomial B_k con
  enlace ingenuo y después se repite «poner una raíz nueva encima de la vieja y buscar desde la hoja más profunda».
  Cada ronda cuesta k + 1 punteros, con la compresión completa, y deja el árbol casi igual que estaba.
*/
export function binomialOps(n: number): Op[] {
  const k = Math.max(1, Math.floor(Math.log2(n)) - 1);
  const size = 2 ** k;
  const ops: Op[] = [];
  const f = newForest(n);
  let lvl = Array.from({ length: size }, (_, i) => i);
  while (lvl.length > 1) {
    const next: number[] = [];
    for (let i = 0; i < lvl.length; i += 2) {
      const o: Op = { t: 'u', a: lvl[i], b: lvl[i + 1] };
      ops.push(o);
      applyOp(f, o, false, 'full');
      next.push(lvl[i + 1]);
    }
    lvl = next;
  }
  let root = lvl[0];
  for (let x = size; x < n; x++) {
    const o: Op = { t: 'u', a: root, b: x };
    ops.push(o);
    applyOp(f, o, false, 'full');
    root = x;
    let best = 0;
    let bd = -1;
    for (let v = 0; v <= x; v++) {
      const d = depthOf(f, v);
      if (d > bd) {
        bd = d;
        best = v;
      }
    }
    const q: Op = { t: 'f', a: best };
    ops.push(q);
    applyOp(f, q, false, 'full');
  }
  return ops;
}

/* ------------------------------------------------------------------ */
/* Percolación                                                          */
/* ------------------------------------------------------------------ */

export type Heur = 'none' | 'rank' | 'comp' | 'both';
export const HEUR: Record<Heur, { rank: boolean; comp: Compression; label: string }> = {
  none: { rank: false, comp: 'none', label: 'ninguna' },
  rank: { rank: true, comp: 'none', label: 'solo rango' },
  comp: { rank: false, comp: 'full', label: 'solo compresión' },
  both: { rank: true, comp: 'full', label: 'rango y compresión' },
};

/** Orden aleatorio (Fisher-Yates con semilla) en el que se abren las n² celdas. */
export function percOrder(n: number, seed: number): number[] {
  const g = rng(seed);
  const a = Array.from({ length: n * n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = g.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface PercSim {
  forest: Forest;
  open: boolean[];
  /** pasos de puntero acumulados tras cada apertura */
  steps: number[];
  /** número de celdas abiertas en el instante en que la parte superior conecta con la inferior; null si aún no */
  percolatedAt: number | null;
}

/** Abre las k primeras celdas del orden. Nodos virtuales: n² es el techo y n² + 1 el suelo. */
export function percRun(n: number, order: number[], heur: Heur, k: number): PercSim {
  const { rank, comp } = HEUR[heur];
  const N = n * n;
  const f = newForest(N + 2);
  const open: boolean[] = new Array(N).fill(false);
  const steps: number[] = [];
  let total = 0;
  let percolatedAt: number | null = null;
  for (let t = 0; t < k; t++) {
    const c = order[t];
    open[c] = true;
    const i = Math.floor(c / n);
    const j = c % n;
    let cost = 0;
    if (i === 0) cost += union(f, c, N, rank, comp).cost;
    if (i === n - 1) cost += union(f, c, N + 1, rank, comp).cost;
    if (i > 0 && open[c - n]) cost += union(f, c, c - n, rank, comp).cost;
    if (i < n - 1 && open[c + n]) cost += union(f, c, c + n, rank, comp).cost;
    if (j > 0 && open[c - 1]) cost += union(f, c, c - 1, rank, comp).cost;
    if (j < n - 1 && open[c + 1]) cost += union(f, c, c + 1, rank, comp).cost;
    // la consulta «¿percola?» tras cada apertura también cuesta: dos búsquedas con las mismas heurísticas
    const qa = find(f, N, comp);
    const qb = find(f, N + 1, comp);
    cost += qa.steps + qb.steps;
    total += cost;
    steps.push(total);
    if (percolatedAt === null && qa.root === qb.root) percolatedAt = t + 1;
  }
  return { forest: f, open, steps, percolatedAt };
}

/** Fracción de celdas abiertas en el instante en que la rejilla percola. */
export function percThreshold(n: number, seed: number): number {
  const order = percOrder(n, seed);
  const N = n * n;
  const f = newForest(N + 2);
  const open: boolean[] = new Array(N).fill(false);
  for (let t = 0; t < N; t++) {
    const c = order[t];
    open[c] = true;
    const i = Math.floor(c / n);
    const j = c % n;
    if (i === 0) union(f, c, N, true, 'full');
    if (i === n - 1) union(f, c, N + 1, true, 'full');
    if (i > 0 && open[c - n]) union(f, c, c - n, true, 'full');
    if (i < n - 1 && open[c + n]) union(f, c, c + n, true, 'full');
    if (j > 0 && open[c - 1]) union(f, c, c - 1, true, 'full');
    if (j < n - 1 && open[c + 1]) union(f, c, c + 1, true, 'full');
    if (find(f, N, 'full').root === find(f, N + 1, 'full').root) return (t + 1) / N;
  }
  return 1;
}

/* ------------------------------------------------------------------ */
/* Disposición de un bosque                                             */
/* ------------------------------------------------------------------ */

export interface NodePos {
  id: number;
  /** posición horizontal en unidades de hoja (0 es el borde izquierdo) */
  x: number;
  depth: number;
  root: number;
}

export interface ForestLayout {
  nodes: NodePos[];
  slots: number;
  maxDepth: number;
  /** [x, depth] de cada raíz, en orden de aparición */
  roots: number[];
}

/** Disposición por huecos de hoja: cada hoja ocupa una unidad, el padre se centra sobre sus hijos. */
export function layoutForest(f: Forest): ForestLayout {
  const n = f.p.length;
  const kids: number[][] = Array.from({ length: n }, () => []);
  const roots: number[] = [];
  for (let i = 0; i < n; i++) {
    if (f.p[i] === i) roots.push(i);
    else kids[f.p[i]].push(i);
  }
  const nodes: NodePos[] = [];
  let slot = 0;
  let maxDepth = 0;
  const place = (v: number, depth: number, root: number): number => {
    maxDepth = Math.max(maxDepth, depth);
    if (kids[v].length === 0) {
      const x = slot + 0.5;
      slot += 1;
      nodes.push({ id: v, x, depth, root });
      return x;
    }
    const xs = kids[v].map((c) => place(c, depth + 1, root));
    const x = (xs[0] + xs[xs.length - 1]) / 2;
    nodes.push({ id: v, x, depth, root });
    return x;
  };
  for (const r of roots) {
    place(r, 0, r);
    slot += 0.35; // separación entre árboles
  }
  return { nodes, slots: Math.max(1, slot - 0.35), maxDepth, roots };
}

/* ------------------------------------------------------------------ */
/* Función de Ackermann y su inversa                                    */
/* ------------------------------------------------------------------ */

/** A_2(j) = 2^(j+1) (j+1) - 1 (variante de Tarjan y de CLRS: A_0(j) = j + 1, A_k(j) = A_{k-1}^{(j+1)}(j)). */
export const A2 = (j: bigint): bigint => (1n << (j + 1n)) * (j + 1n) - 1n;

/** A_k(j) exacto para k = 0, 1, 2 y para (k = 3, j = 1). Fuera de ahí el valor no cabe en memoria. */
export function ackermannExact(k: number, j: bigint): bigint | null {
  if (k === 0) return j + 1n;
  if (k === 1) return 2n * j + 1n;
  if (k === 2) return A2(j);
  if (k === 3 && j === 0n) return 7n;
  if (k === 3 && j === 1n) return A2(A2(1n));
  return null;
}

/** log2 de A_k(1) para k = 0..3. A_4(1) es mayor que una torre de 2048 doses y se trata aparte. */
export const LOG2_A_K1 = [Math.log2(2), Math.log2(3), Math.log2(7), Math.log2(2047)];

/** Valores de A_k(1): 2, 3, 7, 2047. */
export const A_K1 = [2, 3, 7, 2047] as const;

/** α(n) con n dado por y = log2 n, válido para n < A_4(1) (de sobra para cualquier n que quepa en este mundo). */
export function alphaFromLog2(y: number): number {
  if (y <= LOG2_A_K1[0]) return 0;
  if (y <= LOG2_A_K1[1]) return 1;
  if (y <= LOG2_A_K1[2]) return 2;
  if (y <= LOG2_A_K1[3]) return 3;
  return 4;
}

/** log* n con n dado por y = log2 n: número de veces que hay que aplicar log2 para bajar a 1 o menos. */
export function logStarFromLog2(y: number): number {
  if (y <= 0) return 0;
  let c = 1;
  let v = y;
  while (v > 1) {
    v = Math.log2(v);
    c++;
  }
  return c;
}

/** log2 de 10^L. */
export const log2OfPow10 = (L: number) => L * Math.log2(10);

/* ------------------------------------------------------------------ */
/* Bloques de rango (cota O(m log* n))                                  */
/* ------------------------------------------------------------------ */

/** Torre de doses: t(0) = 1, t(j+1) = 2^t(j). */
export const TOWER = [1, 2, 4, 16, 65536];

/** Bloque del rango r: {0, 1} es el bloque 0 y el bloque j >= 1 es (t(j-1), t(j)]. */
export function blockOfRank(r: number): number {
  if (r <= 1) return 0;
  let j = 1;
  while (TOWER[j] < r) j++;
  return j;
}

/** Rangos [lo, hi] del bloque j. */
export function blockRange(j: number): [number, number] {
  if (j === 0) return [0, 1];
  return [TOWER[j - 1] + 1, TOWER[j]];
}

export interface ChargeStats {
  n: number;
  finds: number;
  /** búsquedas totales, incluidas las dos de cada unión */
  allFinds: number;
  /** punteros seguidos en total */
  steps: number;
  /** nodos con cada rango final */
  rankCount: number[];
  /** cargos de tipo A (el padre está en un bloque superior), por búsqueda */
  chargeA: number;
  /** cargos de tipo B (el padre está en el mismo bloque), por bloque del nodo cargado */
  chargeB: number[];
  /** último puntero de cada camino (el hijo de la raíz) */
  chargeC: number;
  /** nodos por bloque */
  blockNodes: number[];
  /** número de bloques que ocupan los rangos presentes */
  blocks: number;
}

/**
  Contabilidad de la demostración de O(m log* n). Unión por rango y compresión completa; cada puntero de cada camino
  de búsqueda se clasifica: A (el padre está en un bloque de rango superior: se carga a la búsqueda), B (mismo bloque:
  se carga al nodo, cuyo padre sube de rango) o C (el hijo de la raíz: se carga a la búsqueda).
  mode: 'torneo' = uniones equilibradas (árboles binomiales, el caso extremo del lema de rangos); 'aleatoria' = pares al azar.
*/
export function chargeRun(n: number, mode: 'torneo' | 'aleatoria', finds: number, seed: number): ChargeStats {
  const p = new Int32Array(n);
  const rk = new Int32Array(n);
  for (let i = 0; i < n; i++) p[i] = i;
  const path = new Int32Array(64);
  const g = rng(seed);
  const blockOf = new Int32Array(40).map((_, r) => blockOfRank(r));
  const chargeB = new Array(6).fill(0) as number[];
  let chargeA = 0;
  let chargeC = 0;
  let steps = 0;
  let allFinds = 0;

  const doFind = (x: number): number => {
    let len = 0;
    let u = x;
    path[len++] = u;
    while (p[u] !== u) {
      u = p[u];
      path[len++] = u;
    }
    const root = u;
    const edges = len - 1;
    steps += edges;
    allFinds++;
    if (edges >= 1) {
      chargeC++;
      for (let i = 0; i < edges - 1; i++) {
        const v = path[i];
        const par = path[i + 1];
        if (blockOf[rk[par]] > blockOf[rk[v]]) chargeA++;
        else chargeB[blockOf[rk[v]]]++;
      }
      for (let i = 0; i < edges; i++) p[path[i]] = root;
    }
    return root;
  };
  const doUnion = (x: number, y: number) => {
    let a = doFind(x);
    let b = doFind(y);
    if (a === b) return;
    if (rk[a] < rk[b]) [a, b] = [b, a];
    p[b] = a;
    if (rk[a] === rk[b]) rk[a]++;
  };

  if (mode === 'torneo') {
    for (let s = 1; s < n; s *= 2) for (let i = 0; i + s < n; i += 2 * s) doUnion(i, i + s);
  } else {
    for (let i = 0; i < n; i++) doUnion(g.int(0, n - 1), g.int(0, n - 1));
  }
  for (let i = 0; i < finds; i++) doFind(g.int(0, n - 1));

  const maxRank = Math.max(...Array.from(rk));
  const rankCount = new Array(maxRank + 1).fill(0) as number[];
  for (let i = 0; i < n; i++) rankCount[rk[i]]++;
  const blocks = blockOfRank(maxRank) + 1;
  const blockNodes = new Array(blocks).fill(0) as number[];
  rankCount.forEach((c, r) => (blockNodes[blockOfRank(r)] += c));
  return { n, finds, allFinds, steps, rankCount, chargeA, chargeB: chargeB.slice(0, blocks), chargeC, blockNodes, blocks };
}
