/*
  Utilidades de m10-l05 (minimax y poda alfa-beta).
  - Árboles uniformes explícitos (b, d, hojas): valores minimax, reordenación y traza de alfa-beta paso a paso.
  - Árboles uniformes implícitos con hojas pseudoaleatorias (hash de su índice): para medir alfa-beta con orden
    aleatorio sin guardar b^d hojas.
  - Tres en raya: negamax con y sin poda, contando nodos.
  Convenciones: la raíz es MAX (profundidad 0); el nodo i de la profundidad k tiene hijos i·b + j, j = 0..b−1.
*/

import { rng } from '@/widgets/kit';

export const INF = Number.POSITIVE_INFINITY;

export interface UTree {
  b: number;
  d: number;
  /** hojas de izquierda a derecha: b^d valores */
  leaves: number[];
}

export const isMax = (k: number) => k % 2 === 0;

/** Valores minimax de todos los nodos, por niveles: vals[k][i]. */
export function levelValues(t: UTree): number[][] {
  const vals: number[][] = new Array(t.d + 1);
  vals[t.d] = t.leaves.slice();
  for (let k = t.d - 1; k >= 0; k--) {
    const below = vals[k + 1];
    const n = below.length / t.b;
    const cur = new Array(n);
    for (let i = 0; i < n; i++) {
      let v = isMax(k) ? -INF : INF;
      for (let j = 0; j < t.b; j++) {
        const c = below[i * t.b + j];
        v = isMax(k) ? Math.max(v, c) : Math.min(v, c);
      }
      cur[i] = v;
    }
    vals[k] = cur;
  }
  return vals;
}

/**
 * Permutación de las hojas que reordena los hijos de cada nodo.
 * mode 'best': el mejor hijo para el jugador al turno primero (MAX descendente, MIN ascendente); 'worst': al revés;
 * 'shuffle': permutación aleatoria con semilla en cada nodo. Devuelve perm con hojaNueva[p] = hojaOriginal[perm[p]].
 * El orden de los empates es estable (respeta el orden original).
 */
export function reorderPerm(t: UTree, mode: 'original' | 'best' | 'worst' | 'shuffle', seed = 1): number[] {
  const { b, d } = t;
  const vals = levelValues(t);
  const R = rng(seed);
  // subárbol del nodo (k, i) como lista de índices de hojas originales, en el nuevo orden
  const rec = (k: number, i: number): number[] => {
    if (k === d) return [i];
    const kids = Array.from({ length: b }, (_, j) => j);
    if (mode === 'best' || mode === 'worst') {
      const desc = isMax(k) === (mode === 'best');
      kids.sort((p, q) => {
        const vp = vals[k + 1][i * b + p];
        const vq = vals[k + 1][i * b + q];
        return desc ? vq - vp || p - q : vp - vq || p - q;
      });
    } else if (mode === 'shuffle') {
      for (let a = b - 1; a > 0; a--) {
        const r = Math.floor(R.uniform() * (a + 1));
        [kids[a], kids[r]] = [kids[r], kids[a]];
      }
    }
    const out: number[] = [];
    for (const j of kids) out.push(...rec(k + 1, i * b + j));
    return out;
  };
  return rec(0, 0);
}

export type Bound = 'exact' | 'upper' | 'lower';

export interface ABEvent {
  kind: 'enter' | 'leaf' | 'cut' | 'return';
  k: number;
  i: number;
  /** ventana con la que se entra (enter) o ventana actual del nodo (cut, return) */
  alpha: number;
  beta: number;
  v?: number;
  bound?: Bound;
  /** en 'cut': primer hijo podado (los hijos j >= child no se exploran) */
  child?: number;
  /** en 'cut': profundidad del nodo que fijó la cota que provoca el corte */
  fromK?: number;
  /** en 'cut' y 'return': valor que corta o mejor valor del nodo */
  best?: number;
}

export interface ABTrace {
  events: ABEvent[];
  value: number;
  leaves: number;
}

/**
 * Alfa-beta en forma minimax (MAX y MIN) sobre un árbol uniforme, registrando cada evento.
 * soft = true: fail-soft (devuelve el mejor valor encontrado); false: fail-hard (lo recorta a [α, β]).
 * Los cortes usan α >= β, como en el texto.
 */
export function traceAlphaBeta(t: UTree, soft: boolean, alpha0 = -INF, beta0 = INF): ABTrace {
  const { b, d } = t;
  const events: ABEvent[] = [];
  let leaves = 0;
  const rec = (k: number, i: number, a: number, bt: number, aK: number, bK: number): number => {
    events.push({ kind: 'enter', k, i, alpha: a, beta: bt });
    const a0 = a;
    const b0 = bt;
    if (k === d) {
      leaves++;
      const v = t.leaves[i];
      events.push({ kind: 'leaf', k, i, alpha: a, beta: bt, v });
      return v;
    }
    let best = isMax(k) ? -INF : INF;
    for (let j = 0; j < b; j++) {
      const c = rec(k + 1, i * b + j, a, bt, aK, bK);
      if (isMax(k)) {
        if (c > best) best = c;
        if (best > a) {
          a = best;
          aK = k;
        }
      } else {
        if (c < best) best = c;
        if (best < bt) {
          bt = best;
          bK = k;
        }
      }
      if (a >= bt) {
        if (j < b - 1) events.push({ kind: 'cut', k, i, alpha: a, beta: bt, child: j + 1, fromK: isMax(k) ? bK : aK, best });
        break;
      }
    }
    const v = soft ? best : Math.max(a0, Math.min(b0, best));
    const bound: Bound = v <= a0 ? 'upper' : v >= b0 ? 'lower' : 'exact';
    events.push({ kind: 'return', k, i, alpha: a, beta: bt, v, bound, best });
    return v;
  };
  const value = rec(0, 0, alpha0, beta0, -1, -1);
  return { events, value, leaves };
}

/** Hojas mínimas de Knuth y Moore: b^⌈d/2⌉ + b^⌊d/2⌋ − 1. */
export const kmLeaves = (b: number, d: number) => Math.pow(b, Math.ceil(d / 2)) + Math.pow(b, Math.floor(d / 2)) - 1;

/** Factor de ramificación asintótico de alfa-beta con hojas iid continuas (Pearl, 1982): ξ/(1 − ξ), ξ^b + ξ − 1 = 0. */
export function pearlR(b: number): number {
  let lo = 0;
  let hi = 1;
  for (let it = 0; it < 80; it++) {
    const m = (lo + hi) / 2;
    if (Math.pow(m, b) + m - 1 < 0) lo = m;
    else hi = m;
  }
  const xi = (lo + hi) / 2;
  return xi / (1 - xi);
}

/** Valor pseudoaleatorio en [0, 1) de la hoja idx (idx < 2^52) para la semilla seed: mezcla tipo murmur. */
export function hash01(seed: number, idx: number): number {
  const lo = idx % 4294967296 >>> 0;
  const hi = Math.floor(idx / 4294967296) >>> 0;
  let h = (Math.imul(seed + 0x9e3779b9, 0x85ebca6b) ^ lo) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = (h ^ Math.imul(hi + 0x632be5ab, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Hojas que evalúa alfa-beta (orden fijo) en el árbol uniforme implícito de hojas hash01(seed, ·). */
export function alphaBetaImplicit(b: number, d: number, seed: number): { value: number; leaves: number } {
  let leaves = 0;
  const rec = (k: number, idx: number, a: number, bt: number): number => {
    if (k === d) {
      leaves++;
      return hash01(seed, idx);
    }
    if (isMax(k)) {
      let v = -INF;
      for (let j = 0; j < b; j++) {
        v = Math.max(v, rec(k + 1, idx * b + j, a, bt));
        if (v > a) a = v;
        if (a >= bt) break;
      }
      return v;
    }
    let v = INF;
    for (let j = 0; j < b; j++) {
      v = Math.min(v, rec(k + 1, idx * b + j, a, bt));
      if (v < bt) bt = v;
      if (a >= bt) break;
    }
    return v;
  };
  const value = rec(0, 0, -INF, INF);
  return { value, leaves };
}

/** Alfa-beta en forma negamax sobre un árbol explícito con ventana (α, β); devuelve valor (para MAX) y hojas. */
export function alphaBetaWindow(t: UTree, alpha: number, beta: number, soft: boolean): { v: number; leaves: number } {
  const tr = traceAlphaBeta(t, soft, alpha, beta);
  return { v: tr.value, leaves: tr.leaves };
}

/* ---------------- Tres en raya ---------------- */

export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** 1 si gana X, 2 si gana O, 0 si no hay tres en raya. */
export function winner(bd: number[]): 0 | 1 | 2 {
  for (const [p, q, r] of LINES) if (bd[p] && bd[p] === bd[q] && bd[q] === bd[r]) return bd[p] as 1 | 2;
  return 0;
}

/** Jugador al turno (1 = X, 2 = O) o 0 si la posición no es legal por el número de fichas. */
export function toMove(bd: number[]): 0 | 1 | 2 {
  let x = 0;
  let o = 0;
  for (const c of bd) {
    if (c === 1) x++;
    else if (c === 2) o++;
  }
  if (x === o) return 1;
  if (x === o + 1) return 2;
  return 0;
}

/**
 * Negamax del tres en raya desde la perspectiva del jugador al turno p: +1 gana, 0 tablas, −1 pierde.
 * Cuenta los nodos visitados (incluido el de partida). Con prune = true, alfa-beta fail-soft con ventana (α, β).
 * Orden de las jugadas: casillas 0..8.
 */
export function tttSearch(bd: number[], p: 1 | 2, prune: boolean, alpha = -INF, beta = INF): { v: number; nodes: number } {
  let nodes = 0;
  const b = bd.slice();
  const rec = (pl: 1 | 2, a: number, bt: number): number => {
    nodes++;
    const w = winner(b);
    if (w) return w === pl ? 1 : -1; // en la práctica, el que acaba de jugar es el rival: −1
    let any = false;
    let best = -INF;
    for (let c = 0; c < 9; c++) {
      if (b[c]) continue;
      any = true;
      b[c] = pl;
      const v = -rec(pl === 1 ? 2 : 1, -bt, -a);
      b[c] = 0;
      if (v > best) best = v;
      if (prune) {
        if (best > a) a = best;
        if (a >= bt) break;
      }
    }
    return any ? best : 0;
  };
  const v = rec(p, alpha, beta);
  return { v, nodes };
}
