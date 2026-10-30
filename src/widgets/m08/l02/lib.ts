// Utilidades puras de los interactivos de m08-l02 (sin React ni kit: se pueden probar con Node).

/* ------------------------------------------------------------------ */
/* 1. Búsqueda binaria con variantes: simulador                         */
/* ------------------------------------------------------------------ */

/** Array ordenado con duplicados: lower_bound y upper_bound difieren en 5, 8 y 14. */
export const SORTED_ARRAY = [2, 3, 5, 5, 7, 8, 8, 8, 11, 13, 14, 14, 17, 19, 20, 23];
export const X_MAX = 25;

export type BsKind = 'lower' | 'upper';

export interface BsVariant {
  /** punto medio: suelo o techo de (lo + hi) / 2 */
  mid: 'floor' | 'ceil';
  /** condición del bucle */
  cond: 'lt' | 'le';
  /** qué se asigna cuando el predicado dice «a la derecha» */
  right: 'mid1' | 'mid';
  /** qué se asigna cuando dice «a la izquierda» */
  left: 'mid' | 'midm1';
}

export const CORRECT: BsVariant = { mid: 'floor', cond: 'lt', right: 'mid1', left: 'mid' };

export interface BsState {
  lo: number;
  hi: number;
}

export interface BsStep {
  lo: number;
  hi: number;
  mid: number;
  /** a[mid] < x (lower) o a[mid] <= x (upper): el candidato está a la derecha de mid */
  goRight: boolean;
  value: number;
}

export type BsEnd = 'done' | 'loop' | 'oob' | 'cap';

export interface BsRun {
  /** estados[0] es el inicial; estados[k + 1] es el estado tras el paso k */
  states: BsState[];
  steps: BsStep[];
  end: BsEnd;
  /** índice leído fuera del array cuando end = 'oob' */
  badMid: number | null;
  result: number;
}

export const lowerBound = (a: number[], x: number) => a.filter((v) => v < x).length;
export const upperBound = (a: number[], x: number) => a.filter((v) => v <= x).length;
export const expectedIndex = (a: number[], x: number, kind: BsKind) => (kind === 'lower' ? lowerBound(a, x) : upperBound(a, x));

/** Cierto si el elemento a[i] cae del lado «izquierdo» (< x en lower, <= x en upper), con centinelas -inf y +inf. */
function leftSide(a: number[], x: number, kind: BsKind, i: number): boolean {
  if (i < 0) return true;
  if (i >= a.length) return false;
  return kind === 'lower' ? a[i] < x : a[i] <= x;
}

/** Invariante con centinelas: a[lo-1] a la izquierda y a[hi] a la derecha del umbral. */
export function invariantParts(a: number[], x: number, kind: BsKind, lo: number, hi: number) {
  const leftOk = leftSide(a, x, kind, lo - 1);
  const rightOk = hi < 0 ? false : hi >= a.length ? true : !leftSide(a, x, kind, hi);
  return { leftOk, rightOk, ok: leftOk && rightOk && lo <= hi };
}

export function simulate(a: number[], x: number, kind: BsKind, v: BsVariant, lo0: number, hi0: number, cap = 40): BsRun {
  const n = a.length;
  let lo = lo0;
  let hi = hi0;
  const states: BsState[] = [{ lo, hi }];
  const steps: BsStep[] = [];
  const seen = new Set<string>([`${lo},${hi}`]);
  let end: BsEnd = 'done';
  let badMid: number | null = null;
  for (let it = 0; it < cap; it++) {
    const go = v.cond === 'lt' ? lo < hi : lo <= hi;
    if (!go) {
      end = 'done';
      break;
    }
    const half = (hi - lo) / 2;
    const mid = v.mid === 'floor' ? lo + Math.floor(half) : lo + Math.ceil(half);
    if (mid < 0 || mid >= n) {
      end = 'oob';
      badMid = mid;
      break;
    }
    const goRight = leftSide(a, x, kind, mid);
    steps.push({ lo, hi, mid, goRight, value: a[mid] });
    if (goRight) lo = v.right === 'mid1' ? mid + 1 : mid;
    else hi = v.left === 'mid' ? mid : mid - 1;
    states.push({ lo, hi });
    const key = `${lo},${hi}`;
    if (seen.has(key)) {
      end = 'loop';
      break;
    }
    seen.add(key);
    if (it === cap - 1) end = 'cap';
  }
  return { states, steps, end, badMid, result: lo };
}

export type Verdict = 'ok' | 'wrong' | 'loop' | 'oob';

export function verdictOf(a: number[], x: number, kind: BsKind, v: BsVariant, lo0: number, hi0: number): Verdict {
  const run = simulate(a, x, kind, v, lo0, hi0);
  if (run.end === 'oob') return 'oob';
  if (run.end === 'loop' || run.end === 'cap') return 'loop';
  return run.result === expectedIndex(a, x, kind) ? 'ok' : 'wrong';
}

/* ------------------------------------------------------------------ */
/* 2. Árboles de decisión de ordenaciones por comparaciones             */
/* ------------------------------------------------------------------ */

export type Query = [number, number];
/** El algoritmo cede una pregunta «¿a < b?» sobre los elementos (por su identificador) y recibe la respuesta. */
type SortGen = Generator<Query, number[], boolean>;
export type AlgoName = 'insertion' | 'binary' | 'merge' | 'selection';

function* insertionGen(n: number): SortGen {
  const arr: number[] = [0];
  for (let i = 1; i < n; i++) {
    const x = i;
    arr.push(x);
    let pos = i;
    while (pos > 0) {
      const less: boolean = yield [x, arr[pos - 1]];
      if (!less) break;
      arr[pos] = arr[pos - 1];
      pos--;
    }
    arr[pos] = x;
  }
  return arr;
}

function* binaryInsertionGen(n: number): SortGen {
  const arr: number[] = [0];
  for (let i = 1; i < n; i++) {
    const x = i;
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const less: boolean = yield [x, arr[mid]];
      if (less) hi = mid;
      else lo = mid + 1;
    }
    arr.splice(lo, 0, x);
  }
  return arr;
}

function* selectionGen(n: number): SortGen {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n - 1; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) {
      const less: boolean = yield [a[j], a[m]];
      if (less) m = j;
    }
    [a[i], a[m]] = [a[m], a[i]];
  }
  return a;
}

function* mergeRec(a: number[]): SortGen {
  if (a.length <= 1) return a.slice();
  const m = a.length >> 1;
  const l: number[] = yield* mergeRec(a.slice(0, m));
  const r: number[] = yield* mergeRec(a.slice(m));
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < l.length && j < r.length) {
    const less: boolean = yield [r[j], l[i]];
    if (less) out.push(r[j++]);
    else out.push(l[i++]);
  }
  while (i < l.length) out.push(l[i++]);
  while (j < r.length) out.push(r[j++]);
  return out;
}

function* mergeGen(n: number): SortGen {
  return yield* mergeRec(Array.from({ length: n }, (_, i) => i));
}

const GENS: Record<AlgoName, (n: number) => SortGen> = {
  insertion: insertionGen,
  binary: binaryInsertionGen,
  selection: selectionGen,
  merge: mergeGen,
};

/* Conocimiento: relación «menor que» cerrada transitivamente, una máscara de bits por elemento. */
export type Know = number[];
export const emptyKnow = (n: number): Know => Array.from({ length: n }, () => 0);

/** 1 si se sabe a < b, -1 si se sabe b < a, 0 si no se sabe. */
export function known(K: Know, a: number, b: number): -1 | 0 | 1 {
  if ((K[a] >> b) & 1) return 1;
  if ((K[b] >> a) & 1) return -1;
  return 0;
}

export function addLess(K: Know, a: number, b: number): Know {
  const n = K.length;
  const out = K.slice();
  const below: number[] = [a];
  for (let x = 0; x < n; x++) if ((K[x] >> a) & 1) below.push(x);
  let above = 1 << b;
  above |= K[b];
  for (const x of below) out[x] |= above;
  return out;
}

export function isTotal(K: Know): boolean {
  const n = K.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (known(K, i, j) === 0) return false;
  return true;
}

/** Elementos ordenados de menor a mayor cuando el orden es total. */
export function totalOrder(K: Know): number[] {
  const n = K.length;
  const cnt = (i: number) => {
    let c = 0;
    for (let j = 0; j < n; j++) if ((K[j] >> i) & 1) c++;
    return c;
  };
  return Array.from({ length: n }, (_, i) => i).sort((p, q) => cnt(p) - cnt(q));
}

export function unknownPairs(K: Know): Query[] {
  const out: Query[] = [];
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) if (known(K, i, j) === 0) out.push([i, j]);
  return out;
}

export interface TNode {
  id: string;
  /** cmp: comparación; leaf: orden total; open: hoja pendiente de un algoritmo manual */
  kind: 'cmp' | 'leaf' | 'open';
  q?: Query;
  /** comparación cuya respuesta ya se sabía: no aporta información */
  forced?: boolean;
  yes?: TNode;
  no?: TNode;
  depth: number;
  /** elementos de menor a mayor (hojas) */
  order?: number[];
  /** conocimiento acumulado al llegar al nodo (para los nodos abiertos) */
  K?: Know;
}

/** Árbol de decisión completo de un algoritmo, para n elementos distintos. Cada respuesta posible es una rama. */
export function buildAlgoTree(n: number, algo: AlgoName): TNode {
  const make = GENS[algo];
  function go(answers: boolean[]): TNode {
    const it = make(n);
    let K = emptyKnow(n);
    let r = it.next();
    for (const ans of answers) {
      const [a, b] = r.value as Query;
      K = ans ? addLess(K, a, b) : addLess(K, b, a);
      r = it.next(ans);
    }
    const id = answers.map((x) => (x ? 'y' : 'n')).join('');
    if (r.done) return { id, kind: 'leaf', depth: answers.length, order: r.value as number[] };
    const q = r.value as Query;
    const kn = known(K, q[0], q[1]);
    if (kn !== 0) {
      const node: TNode = { id, kind: 'cmp', q, forced: true, depth: answers.length };
      if (kn === 1) node.yes = go([...answers, true]);
      else node.no = go([...answers, false]);
      return node;
    }
    return { id, kind: 'cmp', q, depth: answers.length, yes: go([...answers, true]), no: go([...answers, false]) };
  }
  return go([]);
}

/** Árbol del algoritmo manual: `choice[id]` es la pregunta elegida en el nodo con ese camino. */
export function buildManualTree(n: number, choice: Record<string, Query>): TNode {
  function go(id: string, K: Know, depth: number): TNode {
    if (isTotal(K)) return { id, kind: 'leaf', depth, order: totalOrder(K) };
    const q = choice[id];
    if (!q) return { id, kind: 'open', depth, K };
    return {
      id,
      kind: 'cmp',
      q,
      depth,
      yes: go(id + 'y', addLess(K, q[0], q[1]), depth + 1),
      no: go(id + 'n', addLess(K, q[1], q[0]), depth + 1),
    };
  }
  return go('', emptyKnow(n), 0);
}

const optMemo = new Map<string, { h: number; s: number; q: Query | null }>();
/** Mejor jugada por minimax: menor altura y, a igualdad, menor suma de profundidades. */
export function optimalFrom(K: Know): { h: number; s: number; q: Query | null } {
  const key = K.join(',');
  const hit = optMemo.get(key);
  if (hit) return hit;
  let res: { h: number; s: number; q: Query | null };
  if (isTotal(K)) res = { h: 0, s: 0, q: null };
  else {
    let best: { h: number; s: number; q: Query | null } = { h: 1e9, s: 1e9, q: null };
    for (const q of unknownPairs(K)) {
      const y = optimalFrom(addLess(K, q[0], q[1]));
      const no = optimalFrom(addLess(K, q[1], q[0]));
      const h = 1 + Math.max(y.h, no.h);
      const s = y.s + no.s + leavesOf(addLess(K, q[0], q[1])) + leavesOf(addLess(K, q[1], q[0]));
      if (h < best.h || (h === best.h && s < best.s)) best = { h, s, q };
    }
    res = best;
  }
  optMemo.set(key, res);
  return res;
}

const leafMemo = new Map<string, number>();
/** Número de órdenes totales compatibles con el conocimiento K (extensiones lineales). */
export function leavesOf(K: Know): number {
  const n = K.length;
  const key = K.join(',');
  const hit = leafMemo.get(key);
  if (hit !== undefined) return hit;
  // cuenta permutaciones compatibles por programación dinámica sobre subconjuntos
  const pred = Array.from({ length: n }, () => 0);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((K[i] >> j) & 1) pred[j] |= 1 << i;
  const dp = new Array(1 << n).fill(0);
  dp[0] = 1;
  for (let mask = 0; mask < 1 << n; mask++) {
    if (!dp[mask]) continue;
    for (let j = 0; j < n; j++) if (!((mask >> j) & 1) && (pred[j] & ~mask) === 0) dp[mask | (1 << j)] += dp[mask];
  }
  leafMemo.set(key, dp[(1 << n) - 1]);
  return dp[(1 << n) - 1];
}

/** Completa todos los nodos abiertos con la jugada óptima o con la primera pregunta posible. */
export function autoComplete(n: number, choice: Record<string, Query>, mode: 'optimal' | 'first'): Record<string, Query> {
  const out = { ...choice };
  function go(id: string, K: Know) {
    if (isTotal(K)) return;
    let q = out[id];
    if (!q) {
      q = mode === 'optimal' ? (optimalFrom(K).q as Query) : unknownPairs(K)[0];
      out[id] = q;
    }
    go(id + 'y', addLess(K, q[0], q[1]));
    go(id + 'n', addLess(K, q[1], q[0]));
  }
  go('', emptyKnow(n));
  return out;
}

export interface TreeStats {
  leaves: number;
  height: number;
  avg: number;
  forced: number;
  open: number;
}

export function treeStats(t: TNode): TreeStats {
  let leaves = 0;
  let sum = 0;
  let height = 0;
  let forced = 0;
  let open = 0;
  const walk = (x: TNode) => {
    if (x.kind === 'leaf') {
      leaves++;
      sum += x.depth;
      height = Math.max(height, x.depth);
    } else if (x.kind === 'open') {
      open++;
      height = Math.max(height, x.depth);
    } else {
      if (x.forced) forced++;
      if (x.yes) walk(x.yes);
      if (x.no) walk(x.no);
    }
  };
  walk(t);
  return { leaves, height, avg: leaves ? sum / leaves : 0, forced, open };
}

export interface Placed {
  node: TNode;
  /** columna (profundidad) y fila (posición vertical fraccionaria) */
  col: number;
  row: number;
  parent: Placed | null;
}

/** Coloca el árbol de izquierda a derecha: las hojas y los nodos abiertos ocupan filas consecutivas. */
export function layoutTree(root: TNode): { nodes: Placed[]; rows: number; maxDepth: number } {
  const nodes: Placed[] = [];
  let next = 0;
  let maxDepth = 0;
  const go = (x: TNode, parent: Placed | null): Placed => {
    const p: Placed = { node: x, col: x.depth, row: 0, parent };
    maxDepth = Math.max(maxDepth, x.depth);
    nodes.push(p);
    if (x.kind !== 'cmp') {
      p.row = next++;
      return p;
    }
    const kids: Placed[] = [];
    if (x.yes) kids.push(go(x.yes, p));
    if (x.no) kids.push(go(x.no, p));
    p.row = kids.reduce((s, k) => s + k.row, 0) / kids.length;
    return p;
  };
  go(root, null);
  return { nodes, rows: next, maxDepth };
}

export const LETTERS = 'abcdefgh';
export const orderLabel = (order: number[]) => order.map((i) => LETTERS[i]).join('');

/** Camino (ids de nodos) que sigue una entrada: ranks[i] es el rango (0 = menor) del elemento i. */
export function pathFor(root: TNode, ranks: number[]): string[] {
  const ids: string[] = [];
  let x: TNode | undefined = root;
  while (x) {
    ids.push(x.id);
    if (x.kind !== 'cmp' || !x.q) break;
    const less: boolean = ranks[x.q[0]] < ranks[x.q[1]];
    const next: TNode | undefined = less ? x.yes : x.no;
    x = next;
  }
  return ids;
}

/** Rango de cada elemento a partir del orden de las hojas (menor a mayor). */
export function ranksFromOrder(order: number[]): number[] {
  const r = new Array(order.length).fill(0);
  order.forEach((item, k) => (r[item] = k));
  return r;
}

export const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
export const ceilLog2 = (x: number) => {
  let k = 0;
  while (2 ** k < x) k++;
  return k;
};

/* ------------------------------------------------------------------ */
/* 3. Carrera de ordenaciones: trazas con contadores                    */
/* ------------------------------------------------------------------ */

export interface Frame {
  /** valores del array principal */
  a: number[];
  /** buffer auxiliar (null = sin buffer; los huecos son -1) */
  b: number[] | null;
  /** índices destacados del array principal y del auxiliar */
  ha: number[];
  hb: number[];
  /** tipo de destacado: comparación, escritura o lectura */
  mode: 'cmp' | 'write' | 'read' | 'none';
  /** tramo activo [lo, hi) del array principal */
  seg: [number, number] | null;
  /** hueco y valor «en la mano» de la inserción */
  gap: number;
  hand: number | null;
  note: string;
  cmp: number;
  mov: number;
  acc: number;
}

export interface Trace {
  frames: Frame[];
  total: { cmp: number; mov: number; acc: number };
  sorted: boolean;
}

class Recorder {
  frames: Frame[] = [];
  cmp = 0;
  mov = 0;
  acc = 0;
  constructor(public a: number[], public b: number[] | null) {}
  push(p: Partial<Frame> & { mode?: Frame['mode'] }) {
    this.frames.push({
      a: this.a.slice(),
      b: this.b ? this.b.slice() : null,
      ha: [],
      hb: [],
      mode: 'none',
      seg: null,
      gap: -1,
      hand: null,
      note: '',
      cmp: this.cmp,
      mov: this.mov,
      acc: this.acc,
      ...p,
    });
  }
  done(): Trace {
    const a = this.a;
    let sorted = true;
    for (let i = 1; i < a.length; i++) if (a[i - 1] > a[i]) sorted = false;
    this.push({ note: 'fin' });
    return { frames: this.frames, total: { cmp: this.cmp, mov: this.mov, acc: this.acc }, sorted };
  }
}

/** Inserción: la clave en curso vive en un registro (se lee una vez); cada paso del bucle lee a[j] y, si desplaza, escribe. */
export function traceInsertion(input: number[]): Trace {
  const a = input.slice();
  const n = a.length;
  const R = new Recorder(a, null);
  R.push({ note: 'inicio' });
  for (let i = 1; i < n; i++) {
    const x = a[i];
    R.acc++;
    R.push({ mode: 'read', ha: [i], gap: i, hand: x, seg: [0, i + 1], note: `coge a[${i}]` });
    let j = i - 1;
    while (j >= 0) {
      R.acc++;
      R.cmp++;
      const shift = a[j] > x;
      R.push({ mode: 'cmp', ha: [j], gap: j + 1, hand: x, seg: [0, i + 1], note: 'compara' });
      if (!shift) break;
      a[j + 1] = a[j];
      R.acc++;
      R.mov++;
      R.push({ mode: 'write', ha: [j + 1], gap: j, hand: x, seg: [0, i + 1], note: 'desplaza' });
      j--;
    }
    a[j + 1] = x;
    R.acc++;
    R.mov++;
    R.push({ mode: 'write', ha: [j + 1], seg: [0, i + 1], note: 'inserta' });
  }
  return R.done();
}

/** Mergesort descendente: mezcla hacia un buffer y copia de vuelta; las cabezas de cada mitad se leen una vez. */
export function traceMerge(input: number[]): Trace {
  const a = input.slice();
  const n = a.length;
  const b = new Array(n).fill(-1);
  const R = new Recorder(a, b);
  R.push({ note: 'inicio' });
  const merge = (lo: number, mid: number, hi: number) => {
    for (let k = lo; k < hi; k++) b[k] = -1;
    let i = lo;
    let j = mid;
    let k = lo;
    R.acc += 2;
    R.push({ mode: 'read', ha: [i, j], seg: [lo, hi], note: 'lee las cabezas' });
    while (i < mid && j < hi) {
      R.cmp++;
      const takeRight = a[j] < a[i];
      R.push({ mode: 'cmp', ha: [i, j], seg: [lo, hi], note: 'compara las cabezas' });
      if (takeRight) {
        b[k] = a[j];
        j++;
        if (j < hi) R.acc++;
      } else {
        b[k] = a[i];
        i++;
        if (i < mid) R.acc++;
      }
      R.acc++;
      R.mov++;
      R.push({ mode: 'write', ha: [], hb: [k], seg: [lo, hi], note: 'escribe en el buffer' });
      k++;
    }
    while (i < mid) {
      b[k] = a[i];
      i++;
      if (i < mid) R.acc++;
      R.acc++;
      R.mov++;
      R.push({ mode: 'write', hb: [k], seg: [lo, hi], note: 'vuelca el resto' });
      k++;
    }
    while (j < hi) {
      b[k] = a[j];
      j++;
      if (j < hi) R.acc++;
      R.acc++;
      R.mov++;
      R.push({ mode: 'write', hb: [k], seg: [lo, hi], note: 'vuelca el resto' });
      k++;
    }
    for (let t = lo; t < hi; t++) {
      a[t] = b[t];
      R.acc += 2;
      R.mov++;
      R.push({ mode: 'write', ha: [t], hb: [t], seg: [lo, hi], note: 'copia de vuelta' });
    }
    for (let t = lo; t < hi; t++) b[t] = -1;
  };
  const sort = (lo: number, hi: number) => {
    if (hi - lo <= 1) return;
    const mid = (lo + hi) >> 1;
    sort(lo, mid);
    sort(mid, hi);
    merge(lo, mid, hi);
  };
  sort(0, n);
  return R.done();
}

export const KEY_RANGE = 1000;

export function radixPasses(base: number): number {
  let d = 1;
  while (base ** d < KEY_RANGE) d++;
  return d;
}

/**
 * Radix LSD con una pasada de counting sort por dígito en base `base`.
 * Estable: reparte con posiciones iniciales recorriendo hacia delante. Inestable: posiciones finales y `--pos`, lo que invierte los empates.
 */
export function traceRadix(input: number[], base: number, unstable: boolean): Trace {
  let a = input.slice();
  const n = a.length;
  const R = new Recorder(a, new Array(n).fill(-1));
  const passes = radixPasses(base);
  R.push({ note: 'inicio' });
  for (let p = 0; p < passes; p++) {
    const div = base ** p;
    const dig = (v: number) => Math.floor(v / div) % base;
    const count = new Array(base).fill(0);
    const label = `pasada ${p + 1} de ${passes}`;
    R.acc += base;
    R.push({ mode: 'none', seg: [0, n], note: `${label}: pone a 0 los ${base} contadores` });
    for (let i = 0; i < n; i++) {
      count[dig(a[i])]++;
      R.acc += 3;
      R.push({ mode: 'read', ha: [i], seg: [0, n], note: `${label}: cuenta el dígito` });
    }
    const pos = new Array(base).fill(0);
    let s = 0;
    for (let d = 0; d < base; d++) {
      pos[d] = unstable ? s + count[d] : s;
      s += count[d];
    }
    R.acc += 2 * base;
    R.push({ mode: 'none', seg: [0, n], note: `${label}: sumas de prefijos` });
    const out = new Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const d = dig(a[i]);
      const k = unstable ? --pos[d] : pos[d]++;
      out[k] = a[i];
      R.b![k] = a[i];
      R.acc += 4;
      R.mov++;
      R.push({ mode: 'write', ha: [i], hb: [k], seg: [0, n], note: `${label}: reparte` });
    }
    a = out;
    R.a = a;
    R.b = new Array(n).fill(-1);
    R.push({ mode: 'none', seg: [0, n], note: `${label}: el buffer pasa a ser el array` });
  }
  return R.done();
}

export type InputKind = 'random' | 'nearly' | 'reversed' | 'sorted' | 'few';

export function makeInput(kind: InputKind, n: number, uniform: () => number): number[] {
  const rand = () => Math.floor(uniform() * KEY_RANGE);
  if (kind === 'random') return Array.from({ length: n }, rand);
  if (kind === 'sorted') return Array.from({ length: n }, rand).sort((p, q) => p - q);
  if (kind === 'reversed') return Array.from({ length: n }, rand).sort((p, q) => q - p);
  if (kind === 'few') {
    const keys = [rand(), rand(), rand(), rand()];
    return Array.from({ length: n }, () => keys[Math.floor(uniform() * 4)]);
  }
  const a = Array.from({ length: n }, rand).sort((p, q) => p - q);
  const swaps = Math.max(2, Math.round(n / 10));
  for (let s = 0; s < swaps; s++) {
    const i = Math.floor(uniform() * (n - 1));
    [a[i], a[i + 1]] = [a[i + 1], a[i]];
  }
  return a;
}

export function inversions(a: number[]): number {
  let c = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) c++;
  return c;
}

/** Último fotograma con acc <= t (búsqueda binaria: lower_bound sobre un predicado monótono). */
export function frameAt(frames: Frame[], t: number): number {
  let lo = 0;
  let hi = frames.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].acc <= t) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

/* ------------------------------------------------------------------ */
/* 4. Búsqueda sobre un predicado: binaria frente a exponencial         */
/* ------------------------------------------------------------------ */

export interface Probe {
  at: number;
  value: boolean;
  phase: 'gallop' | 'bisect';
  /** antes de preguntar, la transición está en [lo, hi] (hi = N significa «puede no haber ninguna») */
  lo: number;
  hi: number;
}

export interface AnswerRun {
  probes: Probe[];
  /** índice devuelto: un i con P(i - 1) falso y P(i) cierto (o N si nunca es cierto) */
  result: number;
}

/** Candidatos 0..N-1. P(i) cierto a partir del primer índice p, salvo en los huecos (predicado no monótono). */
export function makePredicate(p: number, N: number, valley: [number, number] | null): (i: number) => boolean {
  return (i) => i >= p && !(valley && i >= valley[0] && i < valley[1]);
}

export function binaryOnAnswer(P: (i: number) => boolean, N: number): AnswerRun {
  const probes: Probe[] = [];
  let lo = 0;
  let hi = N;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    const v = P(mid);
    probes.push({ at: mid, value: v, phase: 'bisect', lo, hi });
    if (v) hi = mid;
    else lo = mid + 1;
  }
  return { probes, result: lo };
}

/** Búsqueda exponencial: duplica el paso hasta encontrar un cierto y después bisecta en el último tramo. */
export function exponentialOnAnswer(P: (i: number) => boolean, N: number): AnswerRun {
  const probes: Probe[] = [];
  const ask = (i: number, phase: Probe['phase'], lo: number, hi: number) => {
    const v = P(i);
    probes.push({ at: i, value: v, phase, lo, hi });
    return v;
  };
  if (ask(0, 'gallop', 0, N)) return { probes, result: 0 };
  let step = 1;
  let prev = 0;
  let hit = -1;
  while (true) {
    const at = Math.min(step, N - 1);
    if (ask(at, 'gallop', prev + 1, N)) {
      hit = at;
      break;
    }
    if (at >= N - 1) return { probes, result: N };
    prev = at;
    step *= 2;
  }
  // P(prev) falso y P(hit) cierto: la transición está en (prev, hit]
  let lo = prev + 1;
  let hi = hit;
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    if (ask(mid, 'bisect', lo, hi)) hi = mid;
    else lo = mid + 1;
  }
  return { probes, result: lo };
}
