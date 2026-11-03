/*
  Utilidades de los interactivos de m10-l10 (estructura y programación con restricciones).
  Todo es cálculo exacto y en vivo: los widgets no llevan números elegidos a mano, salvo el
  calendario óptimo de ft06, que es la salida de la celda local de CP-SAT de la lección.
  Sin dependencias del kit para poder probar este fichero con node; la aleatoriedad llega
  como una función uniform() (en los widgets, rng(seed).uniform del kit).
*/

export type Uniform = () => number;

/* ------------------------------------------------------------------ */
/* 1. CSP binarios pequeños: consistencia direccional y asignación      */
/* ------------------------------------------------------------------ */

export type RelKey = 'lt' | 'gt' | 'ne' | 'adj' | 'far' | 'par' | 'sum5' | 'le';

export const REL: Record<RelKey, { label: string; tex: string; ok: (a: number, b: number) => boolean }> = {
  lt: { label: '<', tex: 'a < b', ok: (a, b) => a < b },
  gt: { label: '>', tex: 'a > b', ok: (a, b) => a > b },
  le: { label: '≤', tex: 'a \\le b', ok: (a, b) => a <= b },
  ne: { label: '≠', tex: 'a \\ne b', ok: (a, b) => a !== b },
  adj: { label: '|a−b|=1', tex: '|a - b| = 1', ok: (a, b) => Math.abs(a - b) === 1 },
  far: { label: '|a−b|≥2', tex: '|a - b| \\ge 2', ok: (a, b) => Math.abs(a - b) >= 2 },
  par: { label: '≡ mód 2', tex: 'a \\equiv b \\pmod 2', ok: (a, b) => (a - b) % 2 === 0 },
  sum5: { label: 'a+b=5', tex: 'a + b = 5', ok: (a, b) => a + b === 5 },
};

/** Restricción binaria R(x_a, x_b) leída de a hacia b. */
export interface BinCon {
  a: number;
  b: number;
  rel: RelKey;
}

export interface SmallCsp {
  n: number;
  domains: number[][];
  cons: BinCon[];
}

function holds(c: BinCon, x: number, va: number, vb: number): boolean {
  // x es la variable cuyo valor es va; la otra toma vb
  return x === c.a ? REL[c.rel].ok(va, vb) : REL[c.rel].ok(vb, va);
}

export type TwoPassEvent =
  | { kind: 'revise'; i: number; j: number; removed: number[]; con: number }
  | { kind: 'wipe'; i: number }
  | { kind: 'try'; x: number; v: number; ok: boolean; blocker?: number }
  | { kind: 'assign'; x: number; v: number }
  | { kind: 'deadend'; x: number }
  | { kind: 'back'; x: number }
  | { kind: 'solved' }
  | { kind: 'unsat' };

export interface TwoPassResult {
  events: TwoPassEvent[];
  domainsAfter: number[][];
  pruned: number;
  deadEnds: number;
  checks: number;
  solved: boolean;
  width: number;
}

/**
 * Pasada 1: consistencia de arco direccional a lo largo de `order` (de la última variable a la primera,
 * se revisa cada vecino anterior contra la posterior). Pasada 2: asignación en `order` con retroceso
 * cronológico, valores en orden creciente, comprobando las restricciones con los vecinos ya asignados.
 */
export function twoPass(csp: SmallCsp, order: number[], maxEvents = 4000): TwoPassResult {
  const pos = new Array(csp.n).fill(0);
  order.forEach((x, k) => (pos[x] = k));
  const D = csp.domains.map((d) => d.slice());
  const events: TwoPassEvent[] = [];
  let pruned = 0;
  // anchura del orden: máximo número de vecinos anteriores
  let width = 0;
  for (const x of order) {
    const earlier = new Set<number>();
    csp.cons.forEach((c) => {
      const y = c.a === x ? c.b : c.b === x ? c.a : -1;
      if (y >= 0 && pos[y] < pos[x]) earlier.add(y);
    });
    width = Math.max(width, earlier.size);
  }
  let wiped = false;
  for (let k = order.length - 1; k >= 1 && !wiped; k--) {
    const j = order[k];
    csp.cons.forEach((c, ci) => {
      if (wiped) return;
      const i = c.a === j ? c.b : c.b === j ? c.a : -1;
      if (i < 0 || pos[i] >= k) return;
      const removed = D[i].filter((vi) => !D[j].some((vj) => holds(c, i, vi, vj)));
      if (removed.length) {
        D[i] = D[i].filter((v) => !removed.includes(v));
        pruned += removed.length;
      }
      events.push({ kind: 'revise', i, j, removed, con: ci });
      if (D[i].length === 0) {
        events.push({ kind: 'wipe', i });
        wiped = true;
      }
    });
  }
  const domainsAfter = D.map((d) => d.slice());
  if (wiped) {
    events.push({ kind: 'unsat' });
    return { events, domainsAfter, pruned, deadEnds: 0, checks: 0, solved: false, width };
  }
  // pasada 2
  const val = new Array(csp.n).fill(-1);
  const idx = new Array(csp.n).fill(0);
  let k = 0;
  let deadEnds = 0;
  let checks = 0;
  while (k >= 0 && k < order.length && events.length < maxEvents) {
    const x = order[k];
    let placed = false;
    while (idx[x] < D[x].length) {
      const v = D[x][idx[x]++];
      let blocker: number | undefined;
      for (const c of csp.cons) {
        const y = c.a === x ? c.b : c.b === x ? c.a : -1;
        if (y < 0 || pos[y] > k || val[y] < 0) continue;
        checks++;
        if (!holds(c, x, v, val[y])) {
          blocker = y;
          break;
        }
      }
      events.push({ kind: 'try', x, v, ok: blocker === undefined, blocker });
      if (blocker === undefined) {
        val[x] = v;
        events.push({ kind: 'assign', x, v });
        placed = true;
        break;
      }
    }
    if (placed) {
      k++;
    } else {
      deadEnds++;
      events.push({ kind: 'deadend', x });
      idx[x] = 0;
      val[x] = -1;
      k--;
      if (k >= 0) {
        events.push({ kind: 'back', x: order[k] });
        val[order[k]] = -1;
      }
    }
  }
  const solved = k === order.length;
  events.push({ kind: solved ? 'solved' : 'unsat' });
  return { events, domainsAfter, pruned, deadEnds, checks, solved, width };
}

/* ------------------------------------------------------------------ */
/* 2. Alldifferent: emparejamiento, SCC y filtrado de Régin            */
/* ------------------------------------------------------------------ */

/** Emparejamiento máximo por caminos de aumento (Kuhn). match[x] = valor o −1. */
export function maxMatching(dom: boolean[][], nVals: number): number[] {
  const n = dom.length;
  const matchX = new Array(n).fill(-1);
  const matchV = new Array(nVals).fill(-1);
  const tryAug = (x: number, seen: boolean[]): boolean => {
    for (let v = 0; v < nVals; v++) {
      if (!dom[x][v] || seen[v]) continue;
      seen[v] = true;
      if (matchV[v] < 0 || tryAug(matchV[v], seen)) {
        matchX[x] = v;
        matchV[v] = x;
        return true;
      }
    }
    return false;
  };
  for (let x = 0; x < n; x++) tryAug(x, new Array(nVals).fill(false));
  return matchX;
}

export type EdgeClass = 'matched' | 'cycle' | 'path' | 'pruned';

export interface ReginResult {
  match: number[];
  size: number;
  feasible: boolean;
  /** clase de cada arista (x, v) presente en el dominio */
  cls: (EdgeClass | null)[][];
  /** componente fuertemente conexa de cada vértice: variables 0..n−1, valores n..n+m−1 */
  comp: number[];
  freeVals: number[];
  prunedCount: number;
  /** conjunto de Hall violado (si no hay emparejamiento que cubra las variables) */
  hall: number[] | null;
}

/**
 * Filtrado de Régin. Grafo dirigido: aristas del emparejamiento de variable a valor y el resto de valor a
 * variable. Una arista libre (x, v) sobrevive si x y v están en la misma componente fuertemente conexa
 * (ciclo alternante par) o si v es alcanzable desde un valor libre (camino alternante par desde un vértice libre).
 */
export function regin(dom: boolean[][], nVals: number): ReginResult {
  const n = dom.length;
  const match = maxMatching(dom, nVals);
  const size = match.filter((v) => v >= 0).length;
  const N = n + nVals;
  const adj: number[][] = Array.from({ length: N }, () => []);
  for (let x = 0; x < n; x++)
    for (let v = 0; v < nVals; v++) {
      if (!dom[x][v]) continue;
      if (match[x] === v) adj[x].push(n + v);
      else adj[n + v].push(x);
    }
  // Tarjan iterativo
  const index = new Array(N).fill(-1);
  const low = new Array(N).fill(0);
  const onStack = new Array(N).fill(false);
  const comp = new Array(N).fill(-1);
  const stack: number[] = [];
  let counter = 0;
  let nComp = 0;
  for (let s = 0; s < N; s++) {
    if (index[s] >= 0) continue;
    const work: [number, number][] = [[s, 0]];
    index[s] = low[s] = counter++;
    stack.push(s);
    onStack[s] = true;
    while (work.length) {
      const top = work[work.length - 1];
      const [u, i] = top;
      if (i < adj[u].length) {
        top[1]++;
        const w = adj[u][i];
        if (index[w] < 0) {
          index[w] = low[w] = counter++;
          stack.push(w);
          onStack[w] = true;
          work.push([w, 0]);
        } else if (onStack[w]) low[u] = Math.min(low[u], index[w]);
      } else {
        work.pop();
        if (work.length) {
          const p = work[work.length - 1][0];
          low[p] = Math.min(low[p], low[u]);
        }
        if (low[u] === index[u]) {
          let w: number;
          do {
            w = stack.pop()!;
            onStack[w] = false;
            comp[w] = nComp;
          } while (w !== u);
          nComp++;
        }
      }
    }
  }
  const matchedVal = new Array(nVals).fill(false);
  match.forEach((v) => v >= 0 && (matchedVal[v] = true));
  const freeVals: number[] = [];
  for (let v = 0; v < nVals; v++) if (!matchedVal[v] && dom.some((d) => d[v])) freeVals.push(v);
  // alcanzables desde valores libres
  const reach = new Array(N).fill(false);
  const q = freeVals.map((v) => n + v);
  q.forEach((u) => (reach[u] = true));
  while (q.length) {
    const u = q.pop()!;
    for (const w of adj[u])
      if (!reach[w]) {
        reach[w] = true;
        q.push(w);
      }
  }
  const cls: (EdgeClass | null)[][] = dom.map((row) => row.map(() => null));
  let prunedCount = 0;
  const feasible = size === n;
  for (let x = 0; x < n; x++)
    for (let v = 0; v < nVals; v++) {
      if (!dom[x][v]) continue;
      if (match[x] === v) cls[x][v] = 'matched';
      else if (!feasible) cls[x][v] = 'pruned';
      else if (comp[x] === comp[n + v]) cls[x][v] = 'cycle';
      else if (reach[n + v]) cls[x][v] = 'path';
      else cls[x][v] = 'pruned';
      if (cls[x][v] === 'pruned') prunedCount++;
    }
  let hall: number[] | null = null;
  if (!feasible) {
    // conjunto de Hall violado: variables alcanzables por caminos alternantes desde una variable libre
    const xFree = match.findIndex((v) => v < 0);
    const seenX = new Set<number>([xFree]);
    const seenV = new Set<number>();
    const stackX = [xFree];
    const matchV = new Array(nVals).fill(-1);
    match.forEach((v, x) => v >= 0 && (matchV[v] = x));
    while (stackX.length) {
      const x = stackX.pop()!;
      for (let v = 0; v < nVals; v++)
        if (dom[x][v] && !seenV.has(v)) {
          seenV.add(v);
          const y = matchV[v];
          if (y >= 0 && !seenX.has(y)) {
            seenX.add(y);
            stackX.push(y);
          }
        }
    }
    hall = [...seenX].sort((a, b) => a - b);
  }
  return { match, size, feasible, cls, comp, freeVals, prunedCount, hall };
}

/** Lo que poda la consistencia de arco sobre las ≠ binarias (hasta el punto fijo): solo valores de dominios unitarios. */
export function binaryNeqAC(dom: boolean[][]): { dom: boolean[][]; removed: number; wipe: boolean } {
  const D = dom.map((r) => r.slice());
  let removed = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (let x = 0; x < D.length; x++) {
      const vals = D[x].map((b, v) => (b ? v : -1)).filter((v) => v >= 0);
      if (vals.length !== 1) continue;
      const v = vals[0];
      for (let y = 0; y < D.length; y++)
        if (y !== x && D[y][v]) {
          D[y][v] = false;
          removed++;
          changed = true;
        }
    }
  }
  return { dom: D, removed, wipe: D.some((r) => !r.some(Boolean)) };
}

/* ------------------------------------------------------------------ */
/* 3. Min-conflicts                                                     */
/* ------------------------------------------------------------------ */

export interface McEngine {
  n: number;
  steps: number;
  /** variables en conflicto ahora */
  conflicted(): number;
  /** un paso de reparación; devuelve false si ya no hay conflictos */
  step(noise: number): boolean;
  /** true si es un mínimo local estricto: ninguna variable en conflicto puede cambiar de valor sin empeorar */
  strictMinimum(): boolean;
}

/**
 * n-reinas, una reina por columna i en la fila q[i]. Contadores incrementales por fila y diagonales:
 * los conflictos de poner la reina i en la fila r son rows[r] + d1[r+i] + d2[r−i+n−1] (menos ella misma).
 */
export class QueensMC implements McEngine {
  n: number;
  q: Int32Array;
  rows: Int32Array;
  d1: Int32Array;
  d2: Int32Array;
  steps = 0;
  initConflicted = 0;
  /** columnas cuya inicialización voraz necesitó recorrer todas las filas */
  fullScans = 0;
  private u: Uniform;
  private bad: Int32Array;
  private nBad = 0;
  private dirty = true;

  constructor(n: number, init: 'greedy' | 'random', u: Uniform) {
    this.n = n;
    this.u = u;
    this.q = new Int32Array(n);
    this.rows = new Int32Array(n);
    this.d1 = new Int32Array(2 * n);
    this.d2 = new Int32Array(2 * n);
    this.bad = new Int32Array(n);
    if (init === 'random') {
      for (let i = 0; i < n; i++) this.place(i, Math.floor(u() * n));
    } else this.greedy();
    this.refresh();
    this.initConflicted = this.nBad;
  }

  private place(i: number, r: number) {
    this.q[i] = r;
    this.rows[r]++;
    this.d1[r + i]++;
    this.d2[r - i + this.n - 1]++;
  }
  private lift(i: number) {
    const r = this.q[i];
    this.rows[r]--;
    this.d1[r + i]--;
    this.d2[r - i + this.n - 1]--;
  }
  /** Voraz de Minton et al.: cada reina, en orden, en una fila de mínimos conflictos con las ya colocadas
   *  (empates al azar). Se muestrean hasta 256 filas al azar y se toma la primera sin conflictos, que es
   *  uniforme entre las filas con 0 conflictos; si no aparece ninguna, se recorren todas las filas. */
  private greedy() {
    const { n, u } = this;
    for (let i = 0; i < n; i++) {
      let r = -1;
      for (let t = 0; t < 256; t++) {
        const x = Math.floor(u() * n);
        if (this.rows[x] + this.d1[x + i] + this.d2[x - i + n - 1] === 0) {
          r = x;
          break;
        }
      }
      if (r < 0) {
        this.fullScans++;
        r = this.argminRow(i, -1);
      }
      this.place(i, r);
    }
  }
  /** fila de mínimos conflictos para la columna i (la reina i ya levantada), empates al azar (muestreo de embalse) */
  private argminRow(i: number, _cur: number): number {
    const { n } = this;
    let best = Infinity;
    let pick = 0;
    let ties = 0;
    const off = n - 1 - i;
    for (let r = 0; r < n; r++) {
      const c = this.rows[r] + this.d1[r + i] + this.d2[r + off];
      if (c < best) {
        best = c;
        pick = r;
        ties = 1;
      } else if (c === best) {
        ties++;
        if (this.u() * ties < 1) pick = r;
      }
    }
    return pick;
  }
  conflictsOf(i: number): number {
    const r = this.q[i];
    return this.rows[r] + this.d1[r + i] + this.d2[r - i + this.n - 1] - 3;
  }
  private refresh() {
    let m = 0;
    for (let i = 0; i < this.n; i++) if (this.conflictsOf(i) > 0) this.bad[m++] = i;
    this.nBad = m;
    this.dirty = false;
  }
  conflicted(): number {
    if (this.dirty) this.refresh();
    return this.nBad;
  }
  isConflicted(i: number): boolean {
    return this.conflictsOf(i) > 0;
  }
  step(noise: number): boolean {
    if (this.dirty) this.refresh();
    if (this.nBad === 0) return false;
    const i = this.bad[Math.floor(this.u() * this.nBad)];
    this.lift(i);
    const r = this.u() < noise ? Math.floor(this.u() * this.n) : this.argminRow(i, this.q[i]);
    this.place(i, r);
    this.steps++;
    this.dirty = true;
    return true;
  }
  strictMinimum(): boolean {
    // en n-reinas casi nunca ocurre con n grande; se comprueba igual
    if (this.dirty) this.refresh();
    for (let t = 0; t < this.nBad; t++) {
      const i = this.bad[t];
      const cur = this.conflictsOf(i);
      this.lift(i);
      const r0 = this.q[i];
      let alt = false;
      for (let r = 0; r < this.n && !alt; r++) {
        if (r === r0) continue;
        const c = this.rows[r] + this.d1[r + i] + this.d2[r - i + this.n - 1];
        if (c <= cur) alt = true;
      }
      this.place(i, r0);
      if (alt) return false;
    }
    return this.nBad > 0;
  }
}

/** Grafo aleatorio con una 3-coloración plantada: solo hay aristas entre clases de color distintas. */
export function plantedGraph(n: number, avgDeg: number, u: Uniform): { adj: number[][]; planted: number[]; m: number } {
  const planted = Array.from({ length: n }, () => Math.floor(u() * 3));
  const m = Math.round((avgDeg * n) / 2);
  const seen = new Set<number>();
  const adj: number[][] = Array.from({ length: n }, () => []);
  let guard = 0;
  while (seen.size < m && guard++ < m * 50) {
    const a = Math.floor(u() * n);
    const b = Math.floor(u() * n);
    if (a === b || planted[a] === planted[b]) continue;
    const key = Math.min(a, b) * n + Math.max(a, b);
    if (seen.has(key)) continue;
    seen.add(key);
    adj[a].push(b);
    adj[b].push(a);
  }
  return { adj, planted, m: seen.size };
}

export class ColoringMC implements McEngine {
  n: number;
  k = 3;
  adj: number[][];
  x: Int32Array;
  conf: Int32Array;
  steps = 0;
  initConflicted = 0;
  private u: Uniform;

  constructor(adj: number[][], init: 'greedy' | 'random', u: Uniform) {
    this.adj = adj;
    this.n = adj.length;
    this.u = u;
    this.x = new Int32Array(this.n).fill(-1);
    for (let v = 0; v < this.n; v++) {
      if (init === 'random') this.x[v] = Math.floor(u() * 3);
      else {
        const cnt = [0, 0, 0];
        for (const w of adj[v]) if (this.x[w] >= 0) cnt[this.x[w]]++;
        this.x[v] = this.pickMin(cnt);
      }
    }
    this.conf = new Int32Array(this.n);
    for (let v = 0; v < this.n; v++) for (const w of adj[v]) if (this.x[w] === this.x[v]) this.conf[v]++;
    this.initConflicted = this.conflicted();
  }
  private pickMin(cnt: number[]): number {
    const m = Math.min(...cnt);
    const c = [0, 1, 2].filter((k) => cnt[k] === m);
    return c[Math.floor(this.u() * c.length)];
  }
  conflicted(): number {
    let s = 0;
    for (let v = 0; v < this.n; v++) if (this.conf[v] > 0) s++;
    return s;
  }
  conflictEdges(): number {
    let s = 0;
    for (let v = 0; v < this.n; v++) s += this.conf[v];
    return s / 2;
  }
  step(noise: number): boolean {
    const bad: number[] = [];
    for (let v = 0; v < this.n; v++) if (this.conf[v] > 0) bad.push(v);
    if (!bad.length) return false;
    const v = bad[Math.floor(this.u() * bad.length)];
    let c: number;
    if (this.u() < noise) c = Math.floor(this.u() * 3);
    else {
      const cnt = [0, 0, 0];
      for (const w of this.adj[v]) cnt[this.x[w]]++;
      c = this.pickMin(cnt);
    }
    const old = this.x[v];
    this.steps++;
    if (c === old) return true;
    for (const w of this.adj[v]) {
      if (this.x[w] === old) {
        this.conf[w]--;
        this.conf[v]--;
      } else if (this.x[w] === c) {
        this.conf[w]++;
        this.conf[v]++;
      }
    }
    this.x[v] = c;
    return true;
  }
  strictMinimum(): boolean {
    let any = false;
    for (let v = 0; v < this.n; v++) {
      if (this.conf[v] === 0) continue;
      any = true;
      const cnt = [0, 0, 0];
      for (const w of this.adj[v]) cnt[this.x[w]]++;
      const cur = cnt[this.x[v]];
      for (let k = 0; k < 3; k++) if (k !== this.x[v] && cnt[k] <= cur) return false;
    }
    return any;
  }
}

/* ------------------------------------------------------------------ */
/* 4. Órdenes de eliminación, relleno y anchura de árbol exacta         */
/* ------------------------------------------------------------------ */

export type Edge = [number, number];

export function adjSets(n: number, edges: Edge[]): Set<number>[] {
  const A = Array.from({ length: n }, () => new Set<number>());
  for (const [a, b] of edges) {
    A[a].add(b);
    A[b].add(a);
  }
  return A;
}

export interface ElimResult {
  /** grado (vecinos no eliminados) de cada vértice al eliminarlo, en el orden dado */
  degrees: number[];
  /** aristas de relleno creadas, con el paso que las crea */
  fill: { e: Edge; step: number }[];
  width: number;
}

/** Elimina en el orden dado: al eliminar v se unen todos sus vecinos aún presentes. */
export function eliminate(n: number, edges: Edge[], order: number[]): ElimResult {
  const A = adjSets(n, edges);
  const gone = new Array(n).fill(false);
  const degrees: number[] = [];
  const fill: { e: Edge; step: number }[] = [];
  order.forEach((v, step) => {
    const nb = [...A[v]].filter((w) => !gone[w]);
    degrees.push(nb.length);
    for (let i = 0; i < nb.length; i++)
      for (let j = i + 1; j < nb.length; j++) {
        const a = nb[i];
        const b = nb[j];
        if (!A[a].has(b)) {
          A[a].add(b);
          A[b].add(a);
          fill.push({ e: [Math.min(a, b), Math.max(a, b)], step });
        }
      }
    gone[v] = true;
  });
  return { degrees, fill, width: degrees.length ? Math.max(...degrees) : 0 };
}

/** Órdenes voraces: min-degree o min-fill, empates por el menor índice. */
export function greedyOrder(n: number, edges: Edge[], rule: 'degree' | 'fill'): number[] {
  const A = adjSets(n, edges);
  const gone = new Array(n).fill(false);
  const order: number[] = [];
  for (let s = 0; s < n; s++) {
    let best = -1;
    let bestScore = Infinity;
    for (let v = 0; v < n; v++) {
      if (gone[v]) continue;
      const nb = [...A[v]].filter((w) => !gone[w]);
      let score = nb.length;
      if (rule === 'fill') {
        score = 0;
        for (let i = 0; i < nb.length; i++) for (let j = i + 1; j < nb.length; j++) if (!A[nb[i]].has(nb[j])) score++;
      }
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    const nb = [...A[best]].filter((w) => !gone[w]);
    for (let i = 0; i < nb.length; i++)
      for (let j = i + 1; j < nb.length; j++) {
        A[nb[i]].add(nb[j]);
        A[nb[j]].add(nb[i]);
      }
    gone[best] = true;
    order.push(best);
  }
  return order;
}

/**
 * Anchura de árbol exacta por programación dinámica sobre subconjuntos (Bodlaender et al., 2006):
 * TW(S) = min_{v∈S} max(TW(S∖v), |Q(S∖v, v)|), con Q(S, v) los vértices fuera de S ∪ {v} alcanzables
 * desde v por caminos cuyos vértices interiores están en S. Para n ≤ 14.
 */
export function exactTreewidth(n: number, edges: Edge[]): { tw: number; order: number[] } {
  const A = adjSets(n, edges).map((s) => [...s]);
  const full = (1 << n) - 1;
  const TW = new Int8Array(1 << n).fill(127);
  const arg = new Int8Array(1 << n).fill(-1);
  TW[0] = -1;
  const Q = (S: number, v: number): number => {
    // vértices fuera de S∪{v} alcanzables desde v pasando solo por S
    const seen = new Uint8Array(n);
    seen[v] = 1;
    const st = [v];
    let count = 0;
    while (st.length) {
      const u = st.pop()!;
      for (const w of A[u]) {
        if (seen[w]) continue;
        seen[w] = 1;
        if (S & (1 << w)) st.push(w);
        else count++;
      }
    }
    return count;
  };
  for (let S = 1; S <= full; S++) {
    let best = 127;
    let bv = -1;
    for (let v = 0; v < n; v++) {
      if (!(S & (1 << v))) continue;
      const R = S & ~(1 << v);
      const val = Math.max(TW[R], Q(R, v));
      if (val < best) {
        best = val;
        bv = v;
      }
    }
    TW[S] = best;
    arg[S] = bv;
  }
  const order: number[] = [];
  let S = full;
  while (S) {
    const v = arg[S];
    order.unshift(v);
    S &= ~(1 << v);
  }
  return { tw: TW[full], order };
}

/* ------------------------------------------------------------------ */
/* 5. Job-shop ft06                                                     */
/* ------------------------------------------------------------------ */

/** ft06 de Fisher y Thompson (1963) en el formato de la OR-Library: (máquina, duración) por operación. */
export const FT06: [number, number][][] = [
  [[2, 1], [0, 3], [1, 6], [3, 7], [5, 3], [4, 6]],
  [[1, 8], [2, 5], [4, 10], [5, 10], [0, 10], [3, 4]],
  [[2, 5], [3, 4], [5, 8], [0, 9], [1, 1], [4, 7]],
  [[1, 5], [0, 5], [2, 5], [3, 3], [4, 8], [5, 9]],
  [[2, 9], [1, 3], [4, 5], [5, 4], [0, 3], [3, 1]],
  [[1, 3], [3, 3], [5, 9], [0, 10], [4, 4], [2, 1]],
];

/**
 * Inicios del calendario óptimo (makespan 55) que imprime la celda local «ft06 con variables de intervalo»
 * de la lección (CP-SAT, un hilo, semilla 0). Fila = trabajo, columna = operación.
 */
export const FT06_OPT_STARTS: number[][] = [
  [5, 6, 16, 30, 42, 49],
  [0, 8, 13, 28, 38, 48],
  [0, 5, 9, 18, 27, 42],
  [8, 13, 22, 27, 30, 45],
  [13, 22, 25, 38, 48, 52],
  [13, 16, 19, 28, 38, 42],
];

export type Rule = 'spt' | 'lpt' | 'mwkr' | 'lwkr' | 'fifo';

/**
 * Generación de calendarios activos de Giffler y Thompson (1960) con una regla de prioridad:
 * entre las operaciones disponibles se toma la de menor fin posible c*, y en su máquina se elige,
 * entre las que pueden empezar antes de c*, la de mayor prioridad.
 */
export function gifflerThompson(jobs: [number, number][][], rule: Rule): number[][] {
  const nJ = jobs.length;
  const next = new Array(nJ).fill(0);
  const jobReady = new Array(nJ).fill(0);
  const machReady = new Map<number, number>();
  const starts = jobs.map((o) => o.map(() => -1));
  const remaining = jobs.map((o) => o.reduce((s, [, p]) => s + p, 0));
  let left = jobs.reduce((s, o) => s + o.length, 0);
  while (left > 0) {
    let cStar = Infinity;
    let mStar = -1;
    for (let j = 0; j < nJ; j++) {
      if (next[j] >= jobs[j].length) continue;
      const [m, p] = jobs[j][next[j]];
      const est = Math.max(jobReady[j], machReady.get(m) ?? 0);
      if (est + p < cStar || (est + p === cStar && m < mStar)) {
        cStar = est + p;
        mStar = m;
      }
    }
    const cand: number[] = [];
    for (let j = 0; j < nJ; j++) {
      if (next[j] >= jobs[j].length) continue;
      const [m] = jobs[j][next[j]];
      if (m !== mStar) continue;
      const est = Math.max(jobReady[j], machReady.get(m) ?? 0);
      if (est < cStar) cand.push(j);
    }
    const prio = (j: number) => {
      const p = jobs[j][next[j]][1];
      const est = Math.max(jobReady[j], machReady.get(mStar) ?? 0);
      if (rule === 'spt') return -p;
      if (rule === 'lpt') return p;
      if (rule === 'mwkr') return remaining[j];
      if (rule === 'lwkr') return -remaining[j];
      return -est; // fifo: el que está listo antes
    };
    cand.sort((a, b) => prio(b) - prio(a) || a - b);
    const j = cand[0];
    const [m, p] = jobs[j][next[j]];
    const s = Math.max(jobReady[j], machReady.get(m) ?? 0);
    starts[j][next[j]] = s;
    jobReady[j] = s + p;
    machReady.set(m, s + p);
    remaining[j] -= p;
    next[j]++;
    left--;
  }
  return starts;
}

export function makespan(jobs: [number, number][][], starts: number[][]): number {
  let mk = 0;
  jobs.forEach((o, j) => o.forEach(([, p], k) => (mk = Math.max(mk, starts[j][k] + p))));
  return mk;
}

/** Comprueba precedencias y no solapamiento. */
export function feasibleSchedule(jobs: [number, number][][], starts: number[][]): boolean {
  for (let j = 0; j < jobs.length; j++)
    for (let k = 1; k < jobs[j].length; k++) if (starts[j][k] < starts[j][k - 1] + jobs[j][k - 1][1]) return false;
  const byM = new Map<number, [number, number][]>();
  jobs.forEach((o, j) => o.forEach(([m, p], k) => byM.set(m, [...(byM.get(m) ?? []), [starts[j][k], starts[j][k] + p]])));
  for (const L of byM.values()) {
    L.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < L.length; i++) if (L[i][0] < L[i - 1][1]) return false;
  }
  return true;
}

/**
 * Operaciones críticas: las que están en algún camino más largo del grafo del calendario
 * (precedencias de trabajo y orden de cada máquina). Holgura nula en ese grafo.
 */
export function criticalOps(jobs: [number, number][][], starts: number[][]): boolean[][] {
  type Op = [number, number];
  const ops: Op[] = [];
  jobs.forEach((o, j) => o.forEach((_, k) => ops.push([j, k])));
  const id = (j: number, k: number) => jobs.slice(0, j).reduce((s, o) => s + o.length, 0) + k;
  const succ: number[][] = ops.map(() => []);
  jobs.forEach((o, j) => o.forEach((_, k) => k + 1 < o.length && succ[id(j, k)].push(id(j, k + 1))));
  const byM = new Map<number, Op[]>();
  jobs.forEach((o, j) => o.forEach(([m], k) => byM.set(m, [...(byM.get(m) ?? []), [j, k]])));
  for (const L of byM.values()) {
    L.sort((a, b) => starts[a[0]][a[1]] - starts[b[0]][b[1]]);
    for (let i = 1; i < L.length; i++) succ[id(L[i - 1][0], L[i - 1][1])].push(id(L[i][0], L[i][1]));
  }
  const dur = ops.map(([j, k]) => jobs[j][k][1]);
  const order = ops.map((_, i) => i).sort((a, b) => starts[ops[a][0]][ops[a][1]] - starts[ops[b][0]][ops[b][1]]);
  const head = new Array(ops.length).fill(0); // camino más largo hasta el inicio
  for (const u of order) for (const w of succ[u]) head[w] = Math.max(head[w], head[u] + dur[u]);
  const tail = new Array(ops.length).fill(0); // camino más largo desde el fin
  for (const u of [...order].reverse()) for (const w of succ[u]) tail[u] = Math.max(tail[u], dur[w] + tail[w]);
  const L = Math.max(...ops.map((_, i) => head[i] + dur[i] + tail[i]));
  const crit = jobs.map((o) => o.map(() => false));
  ops.forEach(([j, k], i) => (crit[j][k] = head[i] + dur[i] + tail[i] === L));
  return crit;
}
