/*
  Utilidades de los interactivos de m08-l15 (programación dinámica): contadores y árboles de subproblemas,
  tabla de la distancia de edición, patience sorting y fotogramas de Hirschberg.
  Todo es determinista (sin Math.random) para que el servidor y el navegador dibujen lo mismo.
*/

export const px = (v: number) => Math.round(v * 100) / 100;

/** Entero con separador de miles estrecho (no depende de la localización del navegador). */
export const fmtInt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Semilla determinista barata (mulberry32). */
export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ===================================================================================================================
   1. Subproblemas: árbol de recursión frente a DAG
   =================================================================================================================== */

export type ProblemKind = 'fib' | 'rod' | 'lis';

export interface DagSpec {
  kind: ProblemKind;
  /** nodos 0..root; el root es la respuesta */
  root: number;
  children: (k: number) => number[];
  label: (k: number) => string;
  /** etiqueta de la arista k -> c (por ejemplo, la longitud del primer trozo en el corte de varillas) */
  edgeLabel: (k: number, c: number) => string;
}

/** Precios del corte de varillas (CLRS, capítulo 15): p[i] es el precio de un trozo de longitud i. */
export const ROD_PRICES = [0, 1, 5, 8, 9, 10, 17, 17, 20, 24, 30, 31, 32, 35, 37, 40, 42, 45, 48, 50, 52];

export function makeSpec(kind: ProblemKind, n: number, seq: number[] = []): DagSpec {
  if (kind === 'fib') {
    return {
      kind,
      root: n,
      children: (k) => (k >= 2 ? [k - 1, k - 2] : []),
      label: (k) => `F(${k})`,
      edgeLabel: () => '',
    };
  }
  if (kind === 'rod') {
    return {
      kind,
      root: n,
      children: (k) => Array.from({ length: k }, (_, t) => k - 1 - t),
      label: (k) => `r(${k})`,
      edgeLabel: (k, c) => `${k - c}`,
    };
  }
  // LIS con centinelas: a_0 = -inf, a_(n+1) = +inf. L(i) = 1 + max L(j) con j < i y a_j < a_i; la respuesta es L(n+1) - 1.
  const m = seq.length;
  const val = (i: number) => (i === 0 ? -Infinity : i === m + 1 ? Infinity : seq[i - 1]);
  return {
    kind,
    root: m + 1,
    children: (i) => {
      const out: number[] = [];
      for (let j = i - 1; j >= 0; j--) if (val(j) < val(i)) out.push(j);
      return out;
    },
    label: (i) => (i === 0 ? '−∞' : i === m + 1 ? '+∞' : `L(${i})`),
    edgeLabel: () => '',
  };
}

export interface DagCounts {
  treeNodes: number;
  memoNodes: number;
  dagNodes: number;
  dagEdges: number;
}

/** Tamaños exactos de los tres objetos, sin construirlos. */
export function dagCounts(spec: DagSpec): DagCounts {
  const cnt = new Array<number>(spec.root + 1).fill(0);
  let edges = 0;
  for (let k = 0; k <= spec.root; k++) {
    const ch = spec.children(k);
    edges += ch.length;
    cnt[k] = 1 + ch.reduce((a, c) => a + cnt[c], 0);
  }
  return { treeNodes: cnt[spec.root], memoNodes: edges + 1, dagNodes: spec.root + 1, dagEdges: edges };
}

export interface TNode {
  id: number;
  key: number;
  parent: number;
  children: number[];
  depth: number;
  repeated: boolean;
  truncated: boolean;
  x: number;
  y: number;
}

function layoutTree(nodes: TNode[]): { leaves: number; depth: number } {
  let leaf = 0;
  let maxDepth = 0;
  const visit = (id: number) => {
    const n = nodes[id];
    maxDepth = Math.max(maxDepth, n.depth);
    n.y = n.depth;
    if (n.children.length === 0) {
      n.x = leaf++;
      return;
    }
    n.children.forEach(visit);
    n.x = (nodes[n.children[0]].x + nodes[n.children[n.children.length - 1]].x) / 2;
  };
  visit(0);
  return { leaves: leaf, depth: maxDepth };
}

function markRepeated(nodes: TNode[]) {
  const seen = new Set<number>();
  const visit = (id: number) => {
    const n = nodes[id];
    n.repeated = seen.has(n.key);
    seen.add(n.key);
    n.children.forEach(visit);
  };
  visit(0);
}

/**
 * Árbol de recursión (mode 'full') o árbol de recursión con memoización (mode 'memo'), recortado por niveles para que
 * quepa en `budget` nodos. Los nodos con hijos que no se dibujan quedan marcados como `truncated`.
 */
export function buildTree(spec: DagSpec, mode: 'full' | 'memo', budget: number, maxDepth = 11): { nodes: TNode[]; leaves: number; depth: number; complete: boolean } {
  const nodes: TNode[] = [];
  const make = (key: number, parent: number, depth: number): TNode => {
    const n: TNode = { id: nodes.length, key, parent, children: [], depth, repeated: false, truncated: false, x: 0, y: 0 };
    nodes.push(n);
    if (parent >= 0) nodes[parent].children.push(n.id);
    return n;
  };
  if (mode === 'memo') {
    // DFS completo con poda en las repeticiones (tamaño: aristas + 1, pequeño en los rangos del interactivo)
    const seen = new Set<number>();
    const rec = (key: number, parent: number, depth: number) => {
      const n = make(key, parent, depth);
      if (seen.has(key)) {
        n.repeated = true;
        return;
      }
      seen.add(key);
      for (const c of spec.children(key)) rec(c, n.id, depth + 1);
    };
    rec(spec.root, -1, 0);
    // recorte por niveles
    let level = [0];
    let used = 1;
    let keep = new Set<number>([0]);
    let complete = true;
    while (level.length > 0) {
      const next: number[] = [];
      for (const id of level) for (const c of nodes[id].children) next.push(c);
      if (next.length === 0) break;
      if (used + next.length > budget || nodes[next[0]].depth > maxDepth) {
        complete = false;
        for (const id of level) if (nodes[id].children.length > 0) nodes[id].truncated = true;
        break;
      }
      used += next.length;
      next.forEach((c) => keep.add(c));
      level = next;
    }
    if (!complete) {
      const remap = new Map<number, number>();
      const kept: TNode[] = [];
      nodes.forEach((n) => {
        if (keep.has(n.id)) {
          remap.set(n.id, kept.length);
          kept.push(n);
        }
      });
      kept.forEach((n) => {
        n.id = remap.get(n.id)!;
        n.parent = n.parent < 0 ? -1 : remap.get(n.parent)!;
        n.children = n.children.filter((c) => remap.has(c)).map((c) => remap.get(c)!);
      });
      nodes.length = 0;
      kept.forEach((n) => nodes.push(n));
    }
    const lay = layoutTree(nodes);
    return { nodes, ...lay, complete };
  }
  // árbol completo, nivel a nivel
  make(spec.root, -1, 0);
  let level = [0];
  let used = 1;
  let complete = true;
  for (;;) {
    const planned: { parent: number; key: number }[] = [];
    for (const id of level) for (const c of spec.children(nodes[id].key)) planned.push({ parent: id, key: c });
    if (planned.length === 0) break;
    if (used + planned.length > budget || nodes[level[0]].depth + 1 > maxDepth) {
      complete = false;
      for (const id of level) if (spec.children(nodes[id].key).length > 0) nodes[id].truncated = true;
      break;
    }
    used += planned.length;
    const next: number[] = [];
    for (const p of planned) next.push(make(p.key, p.parent, nodes[p.parent].depth + 1).id);
    level = next;
  }
  markRepeated(nodes);
  const lay = layoutTree(nodes);
  return { nodes, ...lay, complete };
}

/* ===================================================================================================================
   2. Distancia de edición
   =================================================================================================================== */

export interface Costs {
  ins: number;
  del: number;
  sub: number;
}

/** Bits de la procedencia de una celda: 1 = diagonal (igualar o sustituir), 2 = arriba (borrar de a), 4 = izquierda (insertar de b). */
export const DIAG = 1;
export const UP = 2;
export const LEFT = 4;

export interface EditTable {
  D: number[][];
  back: number[][];
  /** número de caminos óptimos desde (0,0) hasta cada celda */
  ways: number[][];
}

/** D[i][j] = coste mínimo de convertir a[0..i) en b[0..j). Borrar un carácter de a baja una fila; insertar uno de b avanza una columna. */
export function editTable(a: string, b: string, c: Costs): EditTable {
  const m = a.length;
  const n = b.length;
  const D: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const back: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const ways: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  ways[0][0] = 1;
  for (let i = 1; i <= m; i++) {
    D[i][0] = i * c.del;
    back[i][0] = UP;
    ways[i][0] = 1;
  }
  for (let j = 1; j <= n; j++) {
    D[0][j] = j * c.ins;
    back[0][j] = LEFT;
    ways[0][j] = 1;
  }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const d = D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : c.sub);
      const u = D[i - 1][j] + c.del;
      const l = D[i][j - 1] + c.ins;
      const best = Math.min(d, u, l);
      D[i][j] = best;
      let bits = 0;
      let w = 0;
      if (d === best) {
        bits |= DIAG;
        w += ways[i - 1][j - 1];
      }
      if (u === best) {
        bits |= UP;
        w += ways[i - 1][j];
      }
      if (l === best) {
        bits |= LEFT;
        w += ways[i][j - 1];
      }
      back[i][j] = bits;
      ways[i][j] = w;
    }
  }
  return { D, back, ways };
}

/** Candidatos de una celda interior (para la explicación paso a paso). */
export function candidates(a: string, b: string, t: EditTable, c: Costs, i: number, j: number) {
  const same = a[i - 1] === b[j - 1];
  return {
    diag: t.D[i - 1][j - 1] + (same ? 0 : c.sub),
    up: t.D[i - 1][j] + c.del,
    left: t.D[i][j - 1] + c.ins,
    same,
  };
}

/** Un camino óptimo, de (0,0) a (m,n), con preferencia diagonal > arriba > izquierda. */
export function tracePath(a: string, b: string, t: EditTable): [number, number][] {
  let i = a.length;
  let j = b.length;
  const rev: [number, number][] = [[i, j]];
  while (i > 0 || j > 0) {
    const bits = t.back[i][j];
    if (bits & DIAG) {
      i--;
      j--;
    } else if (bits & UP) i--;
    else j--;
    rev.push([i, j]);
  }
  return rev.reverse();
}

export interface Alignment {
  top: string[];
  mid: string[];
  bot: string[];
  /** operaciones por columna: 'M' iguala, 'S' sustituye, 'D' borra, 'I' inserta */
  ops: string[];
}

/** Alineamiento (tres filas) a partir de un camino. */
export function alignmentOf(a: string, b: string, path: [number, number][]): Alignment {
  const top: string[] = [];
  const mid: string[] = [];
  const bot: string[] = [];
  const ops: string[] = [];
  for (let s = 1; s < path.length; s++) {
    const [i0, j0] = path[s - 1];
    const [i1, j1] = path[s];
    if (i1 > i0 && j1 > j0) {
      const same = a[i0] === b[j0];
      top.push(a[i0]);
      bot.push(b[j0]);
      mid.push(same ? '|' : '·');
      ops.push(same ? 'M' : 'S');
    } else if (i1 > i0) {
      top.push(a[i0]);
      bot.push('−');
      mid.push(' ');
      ops.push('D');
    } else {
      top.push('−');
      bot.push(b[j0]);
      mid.push(' ');
      ops.push('I');
    }
  }
  return { top, mid, bot, ops };
}

/** Coste de un camino (para comprobar que coincide con la distancia). */
export function pathCost(a: string, b: string, path: [number, number][], c: Costs): number {
  let cost = 0;
  for (let s = 1; s < path.length; s++) {
    const [i0, j0] = path[s - 1];
    const [i1, j1] = path[s];
    if (i1 > i0 && j1 > j0) cost += a[i0] === b[j0] ? 0 : c.sub;
    else if (i1 > i0) cost += c.del;
    else cost += c.ins;
  }
  return cost;
}

/* ===================================================================================================================
   3. Patience sorting
   =================================================================================================================== */

export interface Probe {
  pile: number;
  top: number;
  /** true si la carta cabe en ese montón o a su izquierda (se sigue buscando a la izquierda) */
  goLeft: boolean;
}

export interface PatienceFrame {
  /** índice (0-based) de la carta repartida en este paso, -1 en el estado inicial */
  card: number;
  pile: number;
  probes: Probe[];
  /** montones tras este paso, cada uno con los índices de sus cartas (la última es la de arriba) */
  piles: number[][];
  /** comparaciones de la búsqueda binaria acumuladas y las de una búsqueda lineal desde la izquierda */
  binComps: number;
  linComps: number;
}

export interface Patience {
  frames: PatienceFrame[];
  /** puntero de cada carta: la carta que estaba arriba del montón anterior cuando se colocó (-1 si no hay) */
  back: number[];
  /** subsecuencia recuperada siguiendo punteros desde la carta de arriba del último montón (índices, de izquierda a derecha) */
  chain: number[];
}

export function patience(seq: number[], strict: boolean): Patience {
  const piles: number[][] = [];
  const back: number[] = new Array<number>(seq.length).fill(-1);
  const frames: PatienceFrame[] = [{ card: -1, pile: -1, probes: [], piles: [], binComps: 0, linComps: 0 }];
  let bin = 0;
  let lin = 0;
  seq.forEach((x, idx) => {
    let lo = 0;
    let hi = piles.length;
    const probes: Probe[] = [];
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const top = seq[piles[mid][piles[mid].length - 1]];
      const goLeft = strict ? top >= x : top > x;
      probes.push({ pile: mid, top, goLeft });
      bin++;
      if (goLeft) hi = mid;
      else lo = mid + 1;
    }
    lin += Math.min(lo + 1, piles.length);
    if (lo === piles.length) piles.push([]);
    back[idx] = lo > 0 ? piles[lo - 1][piles[lo - 1].length - 1] : -1;
    piles[lo].push(idx);
    frames.push({ card: idx, pile: lo, probes, piles: piles.map((p) => [...p]), binComps: bin, linComps: lin });
  });
  const chain: number[] = [];
  if (piles.length > 0) {
    let cur = piles[piles.length - 1][piles[piles.length - 1].length - 1];
    while (cur >= 0) {
      chain.push(cur);
      cur = back[cur];
    }
    chain.reverse();
  }
  return { frames, back, chain };
}

/** Longitud de la LIS por la recurrencia cuadrática (para contrastar con el número de montones). */
export function lisQuadratic(seq: number[], strict: boolean): number {
  const L: number[] = [];
  let best = 0;
  for (let i = 0; i < seq.length; i++) {
    let v = 1;
    for (let j = 0; j < i; j++) if (strict ? seq[j] < seq[i] : seq[j] <= seq[i]) v = Math.max(v, L[j] + 1);
    L.push(v);
    best = Math.max(best, v);
  }
  return best;
}

/* ===================================================================================================================
   4. Hirschberg
   =================================================================================================================== */

/** Última fila de la tabla de la distancia de edición unitaria entre x e y (memoria lineal). */
export function lastRow(x: string, y: string): number[] {
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = new Array<number>(y.length + 1);
    cur[0] = i;
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1), prev[j] + 1, cur[j - 1] + 1);
    }
    prev = cur;
  }
  return prev;
}

export const reverseStr = (s: string) => [...s].reverse().join('');

export type Rect = [number, number, number, number]; // i0, i1, j0, j1

export interface HFrame {
  kind: 'start' | 'call' | 'forward' | 'backward' | 'cut' | 'base' | 'done';
  rect: Rect;
  depth: number;
  mid: number;
  fwd: number[];
  bwd: number[];
  k: number;
  rects: { rect: Rect; depth: number }[];
  cuts: [number, number][];
  segs: [number, number][][];
  cells: number;
  mem: number;
  note: string;
}

export function hirschbergFrames(a: string, b: string): { frames: HFrame[]; path: [number, number][]; cells: number; peak: number } {
  const frames: HFrame[] = [];
  const rects: { rect: Rect; depth: number }[] = [];
  const cuts: [number, number][] = [];
  const segs: [number, number][][] = [];
  let cells = 0;
  let peak = 0;
  const push = (kind: HFrame['kind'], rect: Rect, depth: number, extra: Partial<HFrame>, note: string) => {
    frames.push({
      kind,
      rect,
      depth,
      mid: -1,
      fwd: [],
      bwd: [],
      k: -1,
      rects: rects.map((r) => ({ rect: r.rect, depth: r.depth })),
      cuts: cuts.map((c) => [c[0], c[1]] as [number, number]),
      segs: segs.map((s) => s.map((p) => [p[0], p[1]] as [number, number])),
      cells,
      mem: peak,
      note,
      ...extra,
    });
  };
  const m = a.length;
  const n = b.length;
  push('start', [0, m, 0, n], 0, {}, '');

  const rec = (i0: number, i1: number, j0: number, j1: number, depth: number) => {
    const rect: Rect = [i0, i1, j0, j1];
    rects.push({ rect, depth });
    const x = a.slice(i0, i1);
    const y = b.slice(j0, j1);
    const len = j1 - j0;
    if (i1 === i0 || len === 0 || i1 - i0 === 1) {
      // caso base: tabla de una sola fila (o vacía), memoria lineal
      let seg: [number, number][];
      if (i1 === i0) seg = Array.from({ length: len + 1 }, (_, t) => [i0, j0 + t] as [number, number]);
      else if (len === 0) seg = Array.from({ length: i1 - i0 + 1 }, (_, t) => [i0 + t, j0] as [number, number]);
      else {
        const t = editTable(x, y, { ins: 1, del: 1, sub: 1 });
        seg = tracePath(x, y, t).map(([p, q]) => [i0 + p, j0 + q] as [number, number]);
        cells += len;
        peak = Math.max(peak, 2 * (len + 1));
      }
      segs.push(seg);
      push('base', rect, depth, {}, i1 === i0 ? 'Rectángulo sin filas: solo quedan inserciones.' : len === 0 ? 'Rectángulo sin columnas: solo quedan borrados.' : 'Una sola fila: se resuelve directamente con una tabla de una fila.');
      return;
    }
    const mid = (i0 + i1) >> 1;
    push('call', rect, depth, { mid }, '');
    const f = lastRow(a.slice(i0, mid), y);
    cells += (mid - i0) * len;
    peak = Math.max(peak, 3 * (len + 1));
    push('forward', rect, depth, { mid, fwd: f }, '');
    const r = lastRow(reverseStr(a.slice(mid, i1)), reverseStr(y));
    const bw = r.map((_, j) => r[len - j]);
    cells += (i1 - mid) * len;
    push('backward', rect, depth, { mid, fwd: f, bwd: bw }, '');
    let k = 0;
    for (let j = 1; j <= len; j++) if (f[j] + bw[j] < f[k] + bw[k]) k = j;
    cuts.push([mid, j0 + k]);
    push('cut', rect, depth, { mid, fwd: f, bwd: bw, k }, '');
    rec(i0, mid, j0, j0 + k, depth + 1);
    rec(mid, i1, j0 + k, j1, depth + 1);
  };
  rec(0, m, 0, n, 0);
  const path: [number, number][] = [];
  segs.forEach((s) => s.forEach((p, t) => { if (path.length === 0 || t > 0) path.push(p); }));
  push('done', [0, m, 0, n], 0, {}, '');
  return { frames, path, cells, peak };
}
