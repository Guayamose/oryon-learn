// Utilidades compartidas por los interactivos de m01-l17 (álgebra booleana, minimización y ROBDDs).
//
// Convenio de índices: con variables x1, ..., xn (en los widgets a, b, c, d), el mintérmino de la asignación
// (x1, ..., xn) es m = x1·2^(n−1) + ... + xn·2^0: la primera variable es el bit más significativo.

export const popcount = (x: number) => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

/** Bits de m con n variables, de la primera a la última: bitsOf(5, 3) = "101". */
export const bitsOf = (m: number, n: number) => m.toString(2).padStart(n, '0');

/* ------------------------------------------------------------------ */
/* Subcubos (términos producto) e implicantes                          */
/* ------------------------------------------------------------------ */

/** Subcubo del hipercubo: `m` marca las variables libres y `v` el valor de las fijas (con los bits libres a 0). */
export interface Cube {
  v: number;
  m: number;
}

export const cubeKey = (c: Cube) => `${c.v}/${c.m}`;
export const sameCube = (a: Cube, b: Cube) => a.v === b.v && a.m === b.m;
export const covers = (c: Cube, x: number) => (x & ~c.m) === c.v;
export const contains = (big: Cube, small: Cube) => (small.m & ~big.m) === 0 && (small.v & ~big.m) === big.v;
/** número de literales del término */
export const cubeLits = (c: Cube, n: number) => n - popcount(c.m);
/** dimensión del subcubo (número de variables libres) */
export const cubeDim = (c: Cube) => popcount(c.m);

/** Vértices (mintérminos) del subcubo. */
export function cubeVertices(c: Cube, n: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < 1 << n; x++) if (covers(c, x)) out.push(x);
  return out;
}

/**
 * Si el conjunto de celdas es exactamente un subcubo, lo devuelve; si no, null.
 * Las variables que cambian dentro del conjunto quedan libres; el resto, fijas. Es subcubo si tiene 2^(libres) elementos.
 */
export function asCube(cells: number[]): Cube | null {
  if (cells.length === 0) return null;
  let and = ~0;
  let or = 0;
  for (const x of cells) {
    and &= x;
    or |= x;
  }
  const m = and ^ or;
  const uniq = new Set(cells).size;
  if (uniq !== cells.length || uniq !== 1 << popcount(m)) return null;
  return { v: and & ~m, m };
}

/** Implicantes primos por Quine-McCluskey: se combinan términos que difieren en una sola variable fija. */
export function primeImplicants(n: number, ones: number[], dc: number[] = []): Cube[] {
  let terms = new Map<string, Cube>();
  for (const x of [...ones, ...dc]) terms.set(`${x}/0`, { v: x, m: 0 });
  const primes = new Map<string, Cube>();
  while (terms.size) {
    const list = [...terms.values()];
    const used = new Set<string>();
    const next = new Map<string, Cube>();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const p = list[i];
        const q = list[j];
        if (p.m !== q.m) continue;
        const d = p.v ^ q.v;
        if (d === 0 || (d & (d - 1)) !== 0) continue;
        const c = { v: p.v & ~d, m: p.m | d };
        next.set(cubeKey(c), c);
        used.add(cubeKey(p));
        used.add(cubeKey(q));
      }
    }
    for (const t of list) if (!used.has(cubeKey(t))) primes.set(cubeKey(t), t);
    terms = next;
  }
  // los primos que solo cubren indiferencias no hacen falta nunca
  return [...primes.values()].filter((c) => ones.some((x) => covers(c, x))).sort((a, b) => cubeDim(b) - cubeDim(a) || a.v - b.v || a.m - b.m);
}

/** Primos esenciales: los únicos que cubren algún 1. */
export function essentialPrimes(ones: number[], primes: Cube[]): Cube[] {
  const out: Cube[] = [];
  for (const x of ones) {
    const cs = primes.filter((c) => covers(c, x));
    if (cs.length === 1 && !out.some((c) => sameCube(c, cs[0]))) out.push(cs[0]);
  }
  return out;
}

function* combinations<T>(arr: T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) {
    yield acc.slice();
    return;
  }
  for (let i = start; i <= arr.length - (k - acc.length); i++) {
    acc.push(arr[i]);
    yield* combinations(arr, k, i + 1, acc);
    acc.pop();
  }
}

/**
 * Coberturas mínimas exactas de los unos con implicantes primos: primero el menor número de términos y,
 * a igualdad, el menor número de literales. Devuelve todas las óptimas (pensado para n ≤ 4).
 */
export function minimalCovers(n: number, ones: number[], primes: Cube[]): Cube[][] {
  if (ones.length === 0) return [[]];
  const ess = essentialPrimes(ones, primes);
  const rest = ones.filter((x) => !ess.some((c) => covers(c, x)));
  if (rest.length === 0) return [ess];
  const cand = primes.filter((c) => !ess.some((e) => sameCube(e, c)));
  for (let k = 1; k <= cand.length; k++) {
    let best: Cube[][] = [];
    let bestCost = Infinity;
    for (const S of combinations(cand, k)) {
      if (!rest.every((x) => S.some((c) => covers(c, x)))) continue;
      const cost = S.reduce((s, c) => s + cubeLits(c, n), 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = [S];
      } else if (cost === bestCost) best.push(S);
    }
    if (best.length) return best.map((S) => [...ess, ...S]);
  }
  return [primes];
}

/* ------------------------------------------------------------------ */
/* Escritura de términos y sumas de productos                          */
/* ------------------------------------------------------------------ */

export const VARS = ['a', 'b', 'c', 'd'];

/** Término en TeX: \bar{a}\,c\,d. El término sin literales es 1. */
export function cubeTex(c: Cube, n: number, names = VARS): string {
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const bit = 1 << (n - 1 - i);
    if (c.m & bit) continue;
    parts.push(c.v & bit ? names[i] : `\\bar{${names[i]}}`);
  }
  return parts.length ? parts.join('') : '1';
}

/** Suma de productos en TeX con ∨; la suma vacía es 0. */
export function sopTex(cs: Cube[], n: number, names = VARS): string {
  return cs.length ? cs.map((c) => cubeTex(c, n, names)).join(' \\lor ') : '0';
}

export const sopCost = (cs: Cube[], n: number) => ({ terms: cs.length, lits: cs.reduce((s, c) => s + cubeLits(c, n), 0) });

/* ------------------------------------------------------------------ */
/* Mapas de Karnaugh                                                   */
/* ------------------------------------------------------------------ */

/** Código Gray de 2 bits: 00, 01, 11, 10. */
export const GRAY2 = [0, 1, 3, 2];

export interface KLayout {
  rows: number;
  cols: number;
  rowVars: number; // número de variables en las filas (las primeras)
  colVars: number;
  /** celda (fila, columna) del mintérmino */
  cell: (x: number) => [number, number];
  /** mintérmino de la celda */
  at: (r: number, c: number) => number;
  rowLabel: (r: number) => string;
  colLabel: (c: number) => string;
}

/** Mapa de Karnaugh: las primeras variables van en las filas y las últimas en las columnas, ambas en código Gray. */
export function kLayout(n: number): KLayout {
  const rowVars = Math.floor(n / 2);
  const colVars = n - rowVars;
  const order = (k: number) => (k === 1 ? [0, 1] : k === 2 ? GRAY2 : [0]);
  const ro = order(rowVars);
  const co = order(colVars);
  return {
    rows: ro.length,
    cols: co.length,
    rowVars,
    colVars,
    cell: (x) => [ro.indexOf(x >> colVars), co.indexOf(x & ((1 << colVars) - 1))],
    at: (r, c) => (ro[r] << colVars) | co[c],
    rowLabel: (r) => bitsOf(ro[r], rowVars),
    colLabel: (c) => bitsOf(co[c], colVars),
  };
}

/** Intervalos contiguos (sin dar la vuelta) de un conjunto de índices de 0..len−1. */
function runs(idx: number[]): [number, number][] {
  const s = [...new Set(idx)].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (const i of s) {
    const last = out[out.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else out.push([i, i]);
  }
  return out;
}

export interface Piece {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
  /** el trozo continúa al otro lado del borde por la izquierda, derecha, arriba o abajo */
  wrapL: boolean;
  wrapR: boolean;
  wrapT: boolean;
  wrapB: boolean;
}

/** Trozos rectangulares con que se dibuja un subcubo en el mapa (hasta 4 si da la vuelta por los dos bordes). */
export function cubePieces(c: Cube, n: number, L: KLayout = kLayout(n)): Piece[] {
  const cells = cubeVertices(c, n).map(L.cell);
  const rr = runs(cells.map((p) => p[0]));
  const cc = runs(cells.map((p) => p[1]));
  const rWrap = rr.length > 1;
  const cWrap = cc.length > 1;
  const out: Piece[] = [];
  for (const [r0, r1] of rr)
    for (const [c0, c1] of cc)
      out.push({
        r0,
        r1,
        c0,
        c1,
        wrapL: cWrap && c0 === 0,
        wrapR: cWrap && c1 === L.cols - 1,
        wrapT: rWrap && r0 === 0,
        wrapB: rWrap && r1 === L.rows - 1,
      });
  return out;
}

/* ------------------------------------------------------------------ */
/* ROBDD mínimo                                                        */
/* ------------------------------------------------------------------ */

export interface BddNode {
  level: number; // posición en el orden (los terminales tienen level = nvars)
  lo: number;
  hi: number;
}

/** ROBDD con tabla única y apply memoizado. Los nodos 0 y 1 son los terminales. */
export class Robdd {
  nodes: BddNode[];
  private unique = new Map<string, number>();
  private memo = new Map<string, number>();
  constructor(public nvars: number) {
    this.nodes = [
      { level: nvars, lo: -1, hi: -1 },
      { level: nvars, lo: -1, hi: -1 },
    ];
  }
  mk(level: number, lo: number, hi: number): number {
    if (lo === hi) return lo; // regla de eliminación
    const k = `${level},${lo},${hi}`;
    const u = this.unique.get(k);
    if (u !== undefined) return u; // regla de fusión
    this.nodes.push({ level, lo, hi });
    this.unique.set(k, this.nodes.length - 1);
    return this.nodes.length - 1;
  }
  variable(level: number) {
    return this.mk(level, 0, 1);
  }
  apply(op: 'and' | 'or', u: number, v: number): number {
    if (u < 2 && v < 2) return op === 'and' ? u & v : u | v;
    if (op === 'and' && (u === 0 || v === 0)) return 0;
    if (op === 'or' && (u === 1 || v === 1)) return 1;
    const k = `${op},${u},${v}`;
    const r0 = this.memo.get(k);
    if (r0 !== undefined) return r0;
    const lu = this.nodes[u].level;
    const lv = this.nodes[v].level;
    const l = Math.min(lu, lv);
    const [u0, u1] = lu === l ? [this.nodes[u].lo, this.nodes[u].hi] : [u, u];
    const [v0, v1] = lv === l ? [this.nodes[v].lo, this.nodes[v].hi] : [v, v];
    const r = this.mk(l, this.apply(op, u0, v0), this.apply(op, u1, v1));
    this.memo.set(k, r);
    return r;
  }
  /** nodos alcanzables desde la raíz (incluidos los terminales que aparezcan) */
  reachable(root: number): number[] {
    const seen = new Set<number>();
    const st = [root];
    while (st.length) {
      const u = st.pop()!;
      if (seen.has(u)) continue;
      seen.add(u);
      if (u > 1) st.push(this.nodes[u].lo, this.nodes[u].hi);
    }
    return [...seen];
  }
}

/** Variable de la familia x1y1 ∨ ... ∨ xnyn: tipo e índice (desde 0). */
export interface FamVar {
  kind: 'x' | 'y';
  i: number;
}
export const famName = (v: FamVar) => `${v.kind}_${v.i + 1}`;
export const interleaved = (n: number): FamVar[] => Array.from({ length: n }, (_, i) => [{ kind: 'x', i } as FamVar, { kind: 'y', i } as FamVar]).flat();
export const separated = (n: number): FamVar[] => [...Array.from({ length: n }, (_, i) => ({ kind: 'x', i }) as FamVar), ...Array.from({ length: n }, (_, i) => ({ kind: 'y', i }) as FamVar)];

/** Construye el ROBDD de x1y1 ∨ ... ∨ xnyn con el orden dado. */
export function buildFamily(order: FamVar[]): { bdd: Robdd; root: number } {
  const n = order.length / 2;
  const pos = (kind: 'x' | 'y', i: number) => order.findIndex((v) => v.kind === kind && v.i === i);
  const bdd = new Robdd(order.length);
  let f = 0;
  for (let i = 0; i < n; i++) f = bdd.apply('or', f, bdd.apply('and', bdd.variable(pos('x', i)), bdd.variable(pos('y', i))));
  return { bdd, root: f };
}

/** Número de nodos (con terminales) del ROBDD de la familia con cada orden. */
export const familySize = (order: FamVar[]) => {
  const { bdd, root } = buildFamily(order);
  return bdd.reachable(root).length;
};
