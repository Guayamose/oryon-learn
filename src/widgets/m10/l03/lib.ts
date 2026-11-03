// Utilidades de m10-l03: el árbol de juguete de IDA*, y bases de datos de patrones e IDA* para el 15-puzzle.
// Todo se calcula en el navegador a partir de modelos explícitos; los únicos datos precalculados (wastarData.ts)
// los genera gen_wastar.py, en esta misma carpeta.

/* ------------------------------------------------------------------ */
/* Árbol de juguete para IDA*                                          */
/* ------------------------------------------------------------------ */

export interface TreeNode {
  id: number;
  name: string;
  parent: number;
  children: number[];
  /** coste entero de la arista que llega desde el padre */
  cost: number;
  h: number;
  goal: boolean;
  depth: number;
}

/*
  Especificación: [nombre, coste de la arista desde el padre, h, hijos]. Las metas empiezan por G.
  h es admisible: en los caminos que llevan a una meta nunca supera el coste real que falta, y en las ramas sin
  meta (coste real infinito) cualquier valor lo es. C* = 9 por S-C-C2-C2a-G*; la meta G' cuesta 10 y está más a
  la izquierda, de modo que una búsqueda en profundidad la encuentra antes.
*/
type Spec = [string, number, number, Spec[]];
const SPEC: Spec = ['S', 0, 4, [
  ['A', 2, 4, [
    ['A1', 3, 3, [
      ['A1a', 2, 2, [['G′', 3, 0, []]]],
      ['A1b', 3, 1, []],
    ]],
    ['A2', 2, 4, [
      ['A2a', 3, 3, []],
      ['A2b', 4, 2, []],
    ]],
  ]],
  ['B', 1, 5, [
    ['B1', 2, 4, [
      ['B1a', 2, 4, []],
      ['B1b', 3, 3, []],
    ]],
    ['B2', 1, 6, [['B2a', 3, 5, []]]],
  ]],
  ['C', 2, 3, [
    ['C1', 2, 4, [['C1a', 4, 2, []]]],
    ['C2', 3, 2, [
      ['C2a', 2, 2, [['G∗', 2, 0, []]]],
      ['C2b', 1, 3, []],
    ]],
  ]],
]];

export const TREE: TreeNode[] = (() => {
  const out: TreeNode[] = [];
  const walk = (s: Spec, parent: number, depth: number): number => {
    const id = out.length;
    out.push({ id, name: s[0], parent, children: [], cost: s[1], h: s[2], goal: s[0].startsWith('G'), depth });
    for (const c of s[3]) out[id].children.push(walk(c, id, depth + 1));
    return id;
  };
  walk(SPEC, -1, 0);
  return out;
})();

/** Perturbación de la arista que llega al nodo i: 0.02 + 0.22·frac(i·φ), en [0.02, 0.24). Sucesión de Weyl, sin azar. */
export const perturb = (i: number) => 0.02 + 0.22 * ((i * 0.6180339887498949) % 1);

/** costes de arista según el modo; con costes reales cada arista se encarece un poco: h sigue siendo admisible */
export function edgeCosts(real: boolean): number[] {
  return TREE.map((n) => (n.parent < 0 ? 0 : real ? n.cost + perturb(n.id) : n.cost));
}

export function gValues(costs: number[]): number[] {
  const g = new Array(TREE.length).fill(0);
  for (const n of TREE) if (n.parent >= 0) g[n.id] = g[n.parent] + costs[n.id];
  return g;
}

export interface IdaIteration {
  /** umbral de la iteración */
  t: number;
  /** nodos con f ≤ umbral, en el orden en que la búsqueda en profundidad los visita */
  expanded: number[];
  /** nodos generados con f > umbral: se podan */
  pruned: number[];
  /** menor f podado (∞ si no hay) */
  nextMin: number;
  found: number;
}

/**
 * IDA* sobre el árbol. Umbral inicial h(raíz); el siguiente es max(menor f podado, umbral + delta).
 * Con delta = 0 es IDA* exacto. La meta se comprueba al visitar un nodo con f ≤ umbral.
 */
export function idaTrace(g: number[], delta: number): IdaIteration[] {
  const iters: IdaIteration[] = [];
  let t = TREE[0].h;
  for (let guard = 0; guard < 200; guard++) {
    const it: IdaIteration = { t, expanded: [], pruned: [], nextMin: Infinity, found: -1 };
    const visit = (id: number): boolean => {
      const f = g[id] + TREE[id].h;
      if (f > t + 1e-9) {
        it.pruned.push(id);
        it.nextMin = Math.min(it.nextMin, f);
        return false;
      }
      it.expanded.push(id);
      if (TREE[id].goal) {
        it.found = id;
        return true;
      }
      for (const c of TREE[id].children) if (visit(c)) return true;
      return false;
    };
    visit(0);
    iters.push(it);
    if (it.found >= 0 || !Number.isFinite(it.nextMin)) break;
    t = Math.max(it.nextMin, t + delta);
  }
  return iters;
}

/** coste óptimo del árbol (menor g de una meta) */
export function optimalCost(g: number[]): number {
  let best = Infinity;
  for (const n of TREE) if (n.goal) best = Math.min(best, g[n.id]);
  return best;
}

/** posiciones (x en [0, 1], profundidad) con las hojas equiespaciadas y cada padre centrado sobre sus hijos */
export function treeLayout(): { x: number[]; leaves: number; depth: number } {
  const x = new Array(TREE.length).fill(0);
  let leaf = 0;
  const place = (id: number): number => {
    const n = TREE[id];
    if (!n.children.length) {
      x[id] = leaf++;
      return x[id];
    }
    const xs = n.children.map(place);
    x[id] = (xs[0] + xs[xs.length - 1]) / 2;
    return x[id];
  };
  place(0);
  const depth = Math.max(...TREE.map((n) => n.depth));
  return { x: x.map((v) => (leaf > 1 ? v / (leaf - 1) : 0.5)), leaves: leaf, depth };
}

/* ------------------------------------------------------------------ */
/* 15-puzzle: bases de datos de patrones e IDA*                        */
/* ------------------------------------------------------------------ */

/** casillas vecinas de cada casilla del tablero 4×4 (0..15, fila a fila) */
export const NBRS: number[][] = Array.from({ length: 16 }, (_, p) => {
  const r = p >> 2;
  const c = p & 3;
  const out: number[] = [];
  if (r > 0) out.push(p - 4);
  if (r < 3) out.push(p + 4);
  if (c > 0) out.push(p - 1);
  if (c < 3) out.push(p + 1);
  return out;
});

/** distancia Manhattan de la casilla p a la casilla meta de la ficha t (la meta de t es la casilla t) */
export const MD: number[][] = Array.from({ length: 16 }, (_, p) => Array.from({ length: 16 }, (_, t) => Math.abs((p >> 2) - (t >> 2)) + Math.abs((p & 3) - (t & 3))));

/** P(n, k) = n!/(n − k)! */
export const falling = (n: number, k: number) => {
  let r = 1;
  for (let i = 0; i < k; i++) r *= n - i;
  return r;
};

export interface Pdb {
  pattern: number[];
  /** tabla con índice disperso sum(p_i · 16^i) sobre las posiciones de las fichas del patrón; 127 = posición imposible */
  table: Int8Array;
  ms: number;
  mean: number;
  max: number;
  /** estados del espacio abstracto (fichas del patrón y hueco) que recorrió la búsqueda */
  states: number;
}

/**
 * Búsqueda hacia atrás en anchura desde la meta en el espacio abstracto: fichas del patrón y hueco; las demás fichas
 * son indistinguibles. Si additive, solo cuesta 1 mover una ficha del patrón (mover el hueco sobre una casilla libre
 * cuesta 0: búsqueda 0-1 por niveles); si no, cuesta 1 cualquier movimiento. Se guarda el mínimo sobre las 16
 * posiciones del hueco, como en Felner, Korf y Hanan (2004).
 */
export function buildPdb(pattern: number[], additive: boolean): Pdb {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const k = pattern.length;
  const SH = 4 * k;
  const size = 16 * 2 ** SH;
  const dist = new Int8Array(size).fill(-1);
  const total = falling(16, k + 1);
  let level = new Int32Array(total);
  let next = new Int32Array(total);
  let start = 0;
  pattern.forEach((t, i) => (start += t * 2 ** (4 * i)));
  dist[start] = 0;
  level[0] = start;
  let nLevel = 1;
  let L = 0;
  let states = 1;
  const HB = 1 << SH; // el hueco ocupa los 4 bits altos del índice: s = hueco·16^k + sum(p_i·16^i)
  // vecinos en un array plano: NB[4p .. 4p+3], −1 si no existe
  const NB = new Int8Array(64).fill(-1);
  NBRS.forEach((ns, p) => ns.forEach((q, j) => (NB[4 * p + j] = q)));
  while (nLevel > 0) {
    if (additive) {
      // cierre a coste 0: el hueco recorre las casillas libres (la lista del nivel crece mientras se recorre)
      for (let j = 0; j < nLevel; j++) {
        const s = level[j];
        const b = s >>> SH;
        let occ = 0;
        for (let i = 0; i < k; i++) occ |= 1 << ((s >>> (4 * i)) & 15);
        for (let m = 4 * b; m < 4 * b + 4; m++) {
          const q = NB[m];
          if (q < 0 || (occ >>> q) & 1) continue;
          const ns = s + (q - b) * HB;
          if (dist[ns] < 0) {
            dist[ns] = L;
            level[nLevel++] = ns;
            states++;
          }
        }
      }
    }
    let nNext = 0;
    for (let j = 0; j < nLevel; j++) {
      const s = level[j];
      const b = s >>> SH;
      for (let m = 4 * b; m < 4 * b + 4; m++) {
        const q = NB[m];
        if (q < 0) continue;
        let ns = -1;
        for (let i = 0; i < k; i++) {
          if (((s >>> (4 * i)) & 15) === q) {
            ns = s + (q - b) * HB - (q - b) * (1 << (4 * i)); // la ficha i pasa de q a b
            break;
          }
        }
        if (ns < 0) {
          if (additive) continue;
          ns = s + (q - b) * HB; // sin aditividad, mover el hueco también cuesta 1
        }
        if (dist[ns] < 0) {
          dist[ns] = L + 1;
          next[nNext++] = ns;
          states++;
        }
      }
    }
    [level, next] = [next, level];
    nLevel = nNext;
    L++;
  }
  const S = HB;
  const table = new Int8Array(S).fill(127);
  for (let b = 0; b < 16; b++) {
    const off = b * S;
    for (let key = 0; key < S; key++) {
      const d = dist[off + key];
      if (d >= 0 && d < table[key]) table[key] = d;
    }
  }
  let sum = 0;
  let cnt = 0;
  let max = 0;
  for (let key = 0; key < S; key++) {
    const m = table[key];
    if (m < 127) {
      sum += m;
      cnt++;
      if (m > max) max = m;
    }
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { pattern: [...pattern], table, ms: t1 - t0, mean: cnt ? sum / cnt : 0, max, states };
}

export type HeuristicKind = 'manhattan' | 'one' | 'max' | 'sum';

export interface IdaResult {
  cost: number;
  nodes: number;
  h0: number;
  complete: boolean;
}

/**
 * IDA* para el 15-puzzle con la heurística indicada. Las fichas que no están en ningún patrón contribuyen con su
 * distancia Manhattan a la suma (una base de una sola ficha). Corta al pasar de maxNodes nodos generados.
 */
export function idaPuzzle(board: number[], pdbs: Pdb[], kind: HeuristicKind, maxNodes = 3e7): IdaResult {
  const b = [...board];
  const group = new Int32Array(16).fill(-1);
  const slot = new Int32Array(16);
  pdbs.forEach((p, gi) => p.pattern.forEach((t, s) => ((group[t] = gi), (slot[t] = s))));
  const key = pdbs.map((p) => p.pattern.reduce((acc, t, s) => acc + b.indexOf(t) * 2 ** (4 * s), 0));
  const hp = pdbs.map((p, gi) => p.table[key[gi]]);
  // md: Manhattan total; mdFree: de las fichas sin patrón; md0: de las fichas del primer patrón
  let md = 0;
  let mdFree = 0;
  let md0 = 0;
  for (let p = 0; p < 16; p++) {
    const t = b[p];
    if (!t) continue;
    md += MD[p][t];
    if (group[t] < 0) mdFree += MD[p][t];
    if (group[t] === 0) md0 += MD[p][t];
  }
  const heur = () => {
    if (kind === 'manhattan' || !pdbs.length) return md;
    if (kind === 'one') return hp[0] + md - md0;
    let s = 0;
    let m = 0;
    for (const v of hp) {
      s += v;
      if (v > m) m = v;
    }
    return kind === 'sum' ? s + mdFree : Math.max(m, md);
  };
  let nodes = 0;
  let aborted = false;
  let found = NaN;
  const dfs = (blank: number, g: number, bound: number, prev: number): number => {
    const h = heur();
    if (g + h > bound) return g + h;
    if (md === 0) {
      found = g;
      return -1;
    }
    let best = Infinity;
    for (const q of NBRS[blank]) {
      if (q === prev) continue;
      if (++nodes > maxNodes) {
        aborted = true;
        return Infinity;
      }
      const t = b[q];
      const gi = group[t];
      b[blank] = t;
      b[q] = 0;
      const dm = MD[blank][t] - MD[q][t];
      md += dm;
      if (gi < 0) mdFree += dm;
      if (gi === 0) md0 += dm;
      let oldKey = 0;
      let oldH = 0;
      if (gi >= 0) {
        oldKey = key[gi];
        oldH = hp[gi];
        key[gi] += (blank - q) * 2 ** (4 * slot[t]);
        hp[gi] = pdbs[gi].table[key[gi]];
      }
      const r = dfs(q, g + 1, bound, blank);
      b[q] = t;
      b[blank] = 0;
      md -= dm;
      if (gi < 0) mdFree -= dm;
      if (gi === 0) md0 -= dm;
      if (gi >= 0) {
        key[gi] = oldKey;
        hp[gi] = oldH;
      }
      if (r === -1) return -1;
      if (aborted) return Infinity;
      if (r < best) best = r;
    }
    return best;
  };
  const h0 = heur();
  let bound = h0;
  const blank0 = b.indexOf(0);
  for (;;) {
    const r = dfs(blank0, 0, bound, -1);
    if (r === -1) return { cost: found, nodes, h0, complete: true };
    if (aborted || !Number.isFinite(r)) return { cost: NaN, nodes, h0, complete: false };
    bound = r;
  }
}
