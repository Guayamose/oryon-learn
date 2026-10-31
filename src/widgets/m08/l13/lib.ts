// Utilidades de cadenas de m08-l13: array de sufijos por duplicación de prefijos (con fotogramas para la animación),
// LCP de Kasai, BWT, búsqueda hacia atrás y árbol de sufijos a partir de SA + LCP.
// Convención: índices desde 0 y centinela '$' al final, estrictamente menor que cualquier otro carácter.

export const SENT = '$';

/** Limpia una entrada corta del usuario: sin '$' ni caracteres de control, recortada a maxLen, con el centinela añadido. */
export function prepText(raw: string, maxLen: number): string {
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[$\u0000-\u001f\u007f]/g, '').slice(0, maxLen);
  return clean + SENT;
}

/** Códigos de orden: el centinela vale 0 y el resto, su código UTF-16 más 1 (así '$' es el mínimo aunque haya espacios). */
export function codesOf(t: string): number[] {
  const out: number[] = new Array(t.length);
  for (let i = 0; i < t.length; i++) out[i] = i === t.length - 1 && t[i] === SENT ? 0 : t.charCodeAt(i) + 1;
  return out;
}

/** Comparación de caracteres coherente con codesOf (para ordenar alfabetos). */
export function charKey(t: string, i: number): number {
  return i === t.length - 1 && t[i] === SENT ? 0 : t.charCodeAt(i) + 1;
}

/** Ordenación por recuento estable de `order` según key(i) ∈ [−1, K). */
function countingSortBy(order: number[], key: (i: number) => number, K: number): number[] {
  const cnt = new Int32Array(K + 2);
  for (const i of order) cnt[key(i) + 2]++;
  for (let k = 1; k < cnt.length; k++) cnt[k] += cnt[k - 1];
  const out = new Array<number>(order.length);
  for (const i of order) out[cnt[key(i) + 1]++] = i;
  return out;
}

/** Rangos densos (0, 1, 2...) de los sufijos en `order` según una clave ya ordenada. */
function denseRanks(order: number[], same: (a: number, b: number) => boolean, n: number): number[] {
  const rank = new Array<number>(n).fill(0);
  let r = 0;
  for (let k = 0; k < order.length; k++) {
    if (k > 0 && !same(order[k - 1], order[k])) r++;
    rank[order[k]] = r;
  }
  return rank;
}

export interface DoublingRound {
  /** longitud de prefijo antes de la ronda */
  L: number;
  /** rangos de longitud L, por posición */
  rank: number[];
  /** orden de partida (por rango de longitud L) */
  order: number[];
  /** clave secundaria rank[i + L] (−1 si se sale) */
  second: number[];
  /** orden tras la pasada por la clave secundaria */
  pass1: number[];
  /** orden tras la pasada por la clave primaria: ordenado por pares */
  pass2: number[];
  /** rangos de longitud 2L */
  next: number[];
}

export interface DoublingTrace {
  /** orden por el primer carácter y rangos de longitud 1 */
  order0: number[];
  rank0: number[];
  rounds: DoublingRound[];
  sa: number[];
}

/** Duplicación de prefijos con dos pasadas de counting sort por ronda, guardando cada paso. */
export function doublingTrace(t: string): DoublingTrace {
  const n = t.length;
  const codes = codesOf(t);
  const alphabet = Array.from(new Set(codes)).sort((a, b) => a - b);
  const idx = new Map(alphabet.map((c, k) => [c, k]));
  const c0 = codes.map((c) => idx.get(c)!);
  const order0 = countingSortBy(
    Array.from({ length: n }, (_, i) => i),
    (i) => c0[i],
    alphabet.length,
  );
  const rank0 = denseRanks(order0, (a, b) => c0[a] === c0[b], n);
  const rounds: DoublingRound[] = [];
  let rank = rank0;
  let order = order0;
  let L = 1;
  let distinct = Math.max(...rank) + 1;
  while (distinct < n) {
    const r = rank;
    const second = Array.from({ length: n }, (_, i) => (i + L < n ? r[i + L] : -1));
    const K = distinct;
    const pass1 = countingSortBy(Array.from({ length: n }, (_, i) => i), (i) => second[i], K);
    const pass2 = countingSortBy(pass1, (i) => r[i], K);
    const next = denseRanks(pass2, (a, b) => r[a] === r[b] && second[a] === second[b], n);
    rounds.push({ L, rank: r, order, second, pass1, pass2, next });
    rank = next;
    order = pass2;
    L *= 2;
    distinct = Math.max(...rank) + 1;
  }
  return { order0, rank0, rounds, sa: order };
}

/** Array de sufijos (duplicación de prefijos con radix sort, O(n log n)). */
export function suffixArray(t: string): number[] {
  const n = t.length;
  const codes = codesOf(t);
  let order = Array.from({ length: n }, (_, i) => i).sort((a, b) => codes[a] - codes[b]);
  let rank = denseRanks(order, (a, b) => codes[a] === codes[b], n);
  let distinct = rank[order[n - 1]] + 1;
  for (let L = 1; distinct < n; L *= 2) {
    const r = rank;
    const sec = (i: number) => (i + L < n ? r[i + L] : -1);
    const pass1 = countingSortBy(Array.from({ length: n }, (_, i) => i), sec, distinct);
    order = countingSortBy(pass1, (i) => r[i], distinct);
    rank = denseRanks(order, (a, b) => r[a] === r[b] && sec(a) === sec(b), n);
    distinct = rank[order[n - 1]] + 1;
  }
  return order;
}

/** Kasai: lcp[r] = LCP de los sufijos sa[r − 1] y sa[r]; lcp[0] = 0. Devuelve también las comparaciones hechas. */
export function kasai(t: string, sa: number[]): { lcp: number[]; comparisons: number } {
  const n = t.length;
  const rank = new Array<number>(n);
  for (let r = 0; r < n; r++) rank[sa[r]] = r;
  const lcp = new Array<number>(n).fill(0);
  let h = 0;
  let comparisons = 0;
  for (let i = 0; i < n; i++) {
    const r = rank[i];
    if (r === 0) {
      h = 0;
      continue;
    }
    const j = sa[r - 1];
    while (i + h < n && j + h < n && t[i + h] === t[j + h]) {
      h++;
      comparisons++;
    }
    comparisons++;
    lcp[r] = h;
    if (h > 0) h--;
  }
  return { lcp, comparisons };
}

/** BWT: L[r] = T[sa[r] − 1], con T[−1] = T[n − 1] = '$'. */
export function bwtOf(t: string, sa: number[]): string {
  const n = t.length;
  let s = '';
  for (let r = 0; r < n; r++) s += t[(sa[r] + n - 1) % n];
  return s;
}

/** Alfabeto ordenado de t (con el centinela primero). */
export function alphabetOf(t: string): string[] {
  const set = Array.from(new Set(t.split('')));
  return set.sort((a, b) => keyOfChar(a) - keyOfChar(b));
}
const keyOfChar = (c: string) => (c === SENT ? 0 : c.charCodeAt(0) + 1);

/** C[c] = número de caracteres de t estrictamente menores que c. */
export function cTable(t: string): Map<string, number> {
  const alpha = alphabetOf(t);
  const counts = new Map<string, number>();
  for (const ch of t) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const C = new Map<string, number>();
  let acc = 0;
  for (const c of alpha) {
    C.set(c, acc);
    acc += counts.get(c)!;
  }
  return C;
}

/** rank_c(L, i): apariciones de c en L[0, i). */
export function occ(L: string, c: string, i: number): number {
  let k = 0;
  for (let j = 0; j < i; j++) if (L[j] === c) k++;
  return k;
}

/** LF(r) = C[L[r]] + rank_{L[r]}(L, r). */
export function lf(L: string, C: Map<string, number>, r: number): number {
  const c = L[r];
  return C.get(c)! + occ(L, c, r);
}

export interface BackStep {
  /** índice del carácter del patrón que se procesa */
  i: number;
  c: string;
  sp: number;
  ep: number;
  rsp: number;
  rep: number;
  nsp: number;
  nep: number;
}

/** Búsqueda hacia atrás: intervalos [sp, ep) tras cada carácter, de derecha a izquierda. */
export function backwardSearch(L: string, C: Map<string, number>, P: string): BackStep[] {
  let sp = 0;
  let ep = L.length;
  const steps: BackStep[] = [];
  for (let i = P.length - 1; i >= 0; i--) {
    const c = P[i];
    const base = C.get(c);
    const rsp = base === undefined ? 0 : occ(L, c, sp);
    const rep = base === undefined ? 0 : occ(L, c, ep);
    const nsp = base === undefined ? 0 : base + rsp;
    const nep = base === undefined ? 0 : base + rep;
    steps.push({ i, c, sp, ep, rsp, rep, nsp, nep });
    sp = nsp;
    ep = nep;
    if (sp >= ep) break;
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* Árbol de sufijos desde SA + LCP                                     */
/* ------------------------------------------------------------------ */

export interface STNode {
  id: number;
  /** profundidad de cadena (longitud de la etiqueta de camino) */
  depth: number;
  /** intervalo [lo, hi] de filas del SA bajo este nodo */
  lo: number;
  hi: number;
  leaf: boolean;
  children: STNode[];
  parent: STNode | null;
}

/** Recorrido ascendente de los intervalos LCP con una pila: O(n). Los hijos quedan en orden lexicográfico. */
export function suffixTree(t: string, sa: number[], lcp: number[]): { root: STNode; nodes: STNode[]; leaves: STNode[] } {
  const n = t.length;
  let id = 0;
  const mk = (depth: number, lo: number, leaf: boolean): STNode => ({ id: id++, depth, lo, hi: lo, leaf, children: [], parent: null });
  const root = mk(0, 0, false);
  const nodes: STNode[] = [root];
  const leaves: STNode[] = [];
  const stack: STNode[] = [root];
  const attach = (p: STNode, ch: STNode) => {
    p.children.push(ch);
    ch.parent = p;
  };
  for (let r = 0; r <= n; r++) {
    const h = r === 0 || r === n ? 0 : lcp[r];
    while (stack[stack.length - 1].depth > h) {
      const last = stack.pop()!;
      last.hi = r - 1;
      const top = stack[stack.length - 1];
      if (top.depth >= h) attach(top, last);
      else {
        const v = mk(h, last.lo, false);
        nodes.push(v);
        attach(v, last);
        stack.push(v);
      }
    }
    if (r < n) {
      const leaf = mk(n - sa[r], r, true);
      nodes.push(leaf);
      leaves.push(leaf);
      stack.push(leaf);
    }
  }
  root.hi = n - 1;
  return { root, nodes, leaves };
}

/** Coordenada redondeada a centésimas (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Entero con los miles separados por un espacio fino (igual en servidor y navegador). */
export function fmtInt(x: number): string {
  const s = String(Math.round(Math.abs(x)));
  const g = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (x < 0 ? '−' : '') + g;
}

/** Muestra un carácter de forma visible: salto de línea, tabulador y espacio. */
export function visible(c: string, showSpace = false): string {
  if (c === '\n') return '↵';
  if (c === '\t') return '→';
  if (c === ' ' && showSpace) return '·';
  return c;
}
