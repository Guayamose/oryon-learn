/*
  Motores de los interactivos de m10-l13 (SMT y DPLL(T)). Todo se calcula en vivo sobre instancias pequeñas y
  explícitas; las celdas de la lección reproducen los mismos algoritmos en Python.
    1. Bucle perezoso (SAT + teoría de diferencias) para el diálogo DPLL(T).
    2. Cierre por congruencia con union-find y bosque de pruebas (explicaciones).
    3. Lógica de diferencias: Bellman-Ford con fuente virtual y extracción de ciclos negativos.
    4. Símplex general de Dutertre y de Moura con aritmética racional exacta.
*/

/* ------------------------------------------------------------------ */
/* 1. Diálogo DPLL(T): planificación de tareas en una máquina           */
/* ------------------------------------------------------------------ */

export interface Task {
  name: string;
  d: number;
}

/** Átomo de diferencias x − y ≤ c. kind 'unit': siempre cierto; 'pair': una de las dos órdenes de un par. */
export interface DAtom {
  x: string;
  y: string;
  c: number;
  label: string;
  kind: 'unit' | 'pair';
}

export interface SchedInstance {
  tasks: Task[];
  H: number;
  atoms: DAtom[];
  /** índices (desde 0) de los átomos de los pares, en orden: [a antes que b, b antes que a] */
  pairs: [number, number][];
  /** átomos libres (los de los pares), en el orden de decisión */
  free: number[];
}

export function buildSchedule(tasks: Task[], H: number, prec: [string, string][]): SchedInstance {
  const atoms: DAtom[] = [];
  const pairs: [number, number][] = [];
  const add = (a: DAtom) => {
    atoms.push(a);
    return atoms.length - 1;
  };
  for (const t of tasks) {
    add({ x: 'z', y: t.name, c: 0, label: `${t.name} ≥ 0`, kind: 'unit' });
    add({ x: t.name, y: 'z', c: H - t.d, label: `${t.name} ≤ ${H - t.d}`, kind: 'unit' });
  }
  const dur = Object.fromEntries(tasks.map((t) => [t.name, t.d]));
  for (const [a, b] of prec) add({ x: a, y: b, c: -dur[a], label: `${a} → ${b}`, kind: 'unit' });
  for (let i = 0; i < tasks.length; i++)
    for (let j = i + 1; j < tasks.length; j++) {
      const a = tasks[i].name;
      const b = tasks[j].name;
      const p = add({ x: a, y: b, c: -dur[a], label: `${a} < ${b}`, kind: 'pair' });
      const q = add({ x: b, y: a, c: -dur[b], label: `${b} < ${a}`, kind: 'pair' });
      pairs.push([p, q]);
    }
  const free = atoms.map((a, i) => (a.kind === 'pair' ? i : -1)).filter((i) => i >= 0);
  return { tasks, H, atoms, pairs, free };
}

/** Literal: +(k+1) si el átomo k es cierto, −(k+1) si es falso (convención DIMACS). */
export function litEdge(atoms: DAtom[], l: number): { u: string; v: string; w: number } {
  const a = atoms[Math.abs(l) - 1];
  // x − y ≤ c  →  arista y → x de peso c.   ¬(x − y ≤ c)  ⇔  y − x ≤ −c − 1 (enteros)  →  arista x → y de peso −c − 1
  return l > 0 ? { u: a.y, v: a.x, w: a.c } : { u: a.x, v: a.y, w: -a.c - 1 };
}

export type TheoryVerdict = { ok: true; model: Record<string, number> } | { ok: false; cycle: number[] };

/** Bellman-Ford desde una fuente virtual (distancia inicial 0 en todos los nodos). Mismo orden que la celda de Python. */
export function theoryCheck(atoms: DAtom[], lits: number[]): TheoryVerdict {
  const edges = lits.map((l) => ({ ...litEdge(atoms, l), l }));
  const nodes = Array.from(new Set(edges.flatMap((e) => [e.u, e.v]))).sort();
  const dist: Record<string, number> = {};
  const pred: Record<string, { u: string; l: number } | null> = {};
  for (const v of nodes) {
    dist[v] = 0;
    pred[v] = null;
  }
  let last: string | null = null;
  for (let it = 0; it < nodes.length; it++) {
    last = null;
    for (const e of edges) {
      if (dist[e.u] + e.w < dist[e.v]) {
        dist[e.v] = dist[e.u] + e.w;
        pred[e.v] = { u: e.u, l: e.l };
        last = e.v;
      }
    }
    if (last === null) {
      const base = dist['z'] ?? 0;
      const model: Record<string, number> = {};
      for (const v of nodes) model[v] = dist[v] - base;
      return { ok: true, model };
    }
  }
  let v = last as string;
  for (let i = 0; i < nodes.length; i++) v = pred[v]!.u;
  const cycle: number[] = [];
  let u = v;
  do {
    const p = pred[u]!;
    cycle.push(p.l);
    u = p.u;
  } while (u !== v);
  return { ok: false, cycle };
}

export interface LazyStep {
  /** literales de la asignación completa que propone el SAT (solo átomos libres; las unidades son siempre ciertas) */
  lits: number[];
  verdict: TheoryVerdict;
  /** explicación devuelta (literales ciertos) y cláusula de bloqueo (sus negaciones) */
  expl?: number[];
}

export interface LazyRun {
  steps: LazyStep[];
  result: 'sat' | 'unsat';
}

/**
 * Bucle perezoso «offline»: el SAT devuelve el primer modelo (en orden lexicográfico, cierto antes que falso, en el
 * orden de los átomos) de la abstracción booleana más las cláusulas aprendidas; la teoría lo comprueba y, si es
 * inconsistente, devuelve una explicación: el ciclo negativo ('min') o todos los literales asignados ('full').
 * Como añadir cláusulas solo quita modelos, el primer modelo nunca retrocede y la enumeración se reanuda.
 */
export function lazyLoop(inst: SchedInstance, mode: 'min' | 'full', cap = 5000): LazyRun {
  const { atoms, free, pairs } = inst;
  const nf = free.length;
  const pos = new Map(free.map((a, i) => [a, nf - 1 - i])); // el primer libre es el bit más significativo
  const units = atoms.map((a, i) => (a.kind === 'unit' ? i + 1 : 0)).filter((x) => x);
  // cláusula aprendida como dos máscaras sobre los libres: alguno de needT cierto o alguno de needF falso
  const learned: { t: number; f: number }[] = [];
  const steps: LazyStep[] = [];
  let mask = 0; // bit = 1  ⇔  ese libre es falso: contar hacia arriba recorre los modelos en el orden de DPLL (cierto antes que falso)
  const total = 1 << nf;
  const satisfies = (m: number) => {
    for (const [p, q] of pairs) {
      const bp = 1 << pos.get(p)!;
      const bq = 1 << pos.get(q)!;
      if (m & bp && m & bq) return false;
    }
    for (const c of learned) if (!((~m & c.t) || (m & c.f))) return false;
    return true;
  };
  while (steps.length < cap) {
    while (mask < total && !satisfies(mask)) mask++;
    if (mask >= total) return { steps, result: 'unsat' };
    const lits = free.map((a, i) => (mask & (1 << (nf - 1 - i)) ? -(a + 1) : a + 1));
    const verdict = theoryCheck(atoms, [...units, ...lits]);
    if (verdict.ok) {
      steps.push({ lits, verdict });
      return { steps, result: 'sat' };
    }
    const expl = mode === 'min' ? verdict.cycle : [...units, ...lits];
    steps.push({ lits, verdict, expl });
    let t = 0;
    let f = 0;
    let always = false;
    for (const l of expl) {
      // la cláusula es la disyunción de las negaciones de expl
      const a = Math.abs(l) - 1;
      if (atoms[a].kind === 'unit') {
        if (l < 0) always = true; // ¬(¬unidad) = unidad, siempre cierta
        continue;
      }
      const b = 1 << pos.get(a)!;
      if (l > 0) f |= b; // ¬átomo: satisfecha si el átomo es falso
      else t |= b;
    }
    if (!always) learned.push({ t, f });
  }
  return { steps, result: 'unsat' };
}

/* ------------------------------------------------------------------ */
/* 2. Cierre por congruencia con explicaciones                          */
/* ------------------------------------------------------------------ */

export interface CTerm {
  label: string;
  fn: string;
  args: number[];
}

export type Reason = { kind: 'input'; eq: number } | { kind: 'cong'; a: number; b: number };

export interface MergeEvent {
  a: number;
  b: number;
  reason: Reason;
}

export class Congruence {
  terms: CTerm[];
  parent: number[];
  rank: number[];
  proofParent: number[];
  proofReason: (Reason | null)[];
  events: MergeEvent[] = [];
  constructor(terms: CTerm[]) {
    this.terms = terms;
    const n = terms.length;
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.rank = Array(n).fill(0);
    this.proofParent = Array(n).fill(-1);
    this.proofReason = Array(n).fill(null);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  /** Invierte el camino del bosque de pruebas desde x hasta su raíz, para que x pase a ser raíz. */
  private reroot(x: number) {
    let prev = -1;
    let prevReason: Reason | null = null;
    let cur = x;
    while (cur !== -1) {
      const next = this.proofParent[cur];
      const r = this.proofReason[cur];
      this.proofParent[cur] = prev;
      this.proofReason[cur] = prevReason;
      prev = cur;
      prevReason = r;
      cur = next;
    }
  }
  merge(a: number, b: number, eq: number) {
    const pending: MergeEvent[] = [{ a, b, reason: { kind: 'input', eq } }];
    while (pending.length) {
      const ev = pending.shift()!;
      const ra = this.find(ev.a);
      const rb = this.find(ev.b);
      if (ra === rb) continue;
      this.events.push(ev);
      // bosque de pruebas: arista entre ev.a y ev.b, etiquetada con su razón
      this.reroot(ev.a);
      this.proofParent[ev.a] = ev.b;
      this.proofReason[ev.a] = ev.reason;
      // unión por rango
      if (this.rank[ra] < this.rank[rb]) this.parent[ra] = rb;
      else if (this.rank[ra] > this.rank[rb]) this.parent[rb] = ra;
      else {
        this.parent[rb] = ra;
        this.rank[ra]++;
      }
      // congruencia: aplicaciones con el mismo símbolo y argumentos ya iguales
      const apps = this.terms.map((t, i) => i).filter((i) => this.terms[i].args.length > 0);
      for (let i = 0; i < apps.length; i++)
        for (let j = i + 1; j < apps.length; j++) {
          const p = apps[i];
          const q = apps[j];
          const tp = this.terms[p];
          const tq = this.terms[q];
          if (tp.fn !== tq.fn || tp.args.length !== tq.args.length) continue;
          if (this.find(p) === this.find(q)) continue;
          if (tp.args.every((x, k) => this.find(x) === this.find(tq.args[k])))
            if (!pending.some((e) => (e.a === p && e.b === q) || (e.a === q && e.b === p))) pending.push({ a: p, b: q, reason: { kind: 'cong', a: p, b: q } });
        }
    }
  }
  /** Ecuaciones de entrada (índices) que justifican a = b, recorriendo el bosque de pruebas. */
  explain(a: number, b: number): number[] {
    const out = new Set<number>();
    const todo: [number, number][] = [[a, b]];
    const seenEdges = new Set<number>();
    while (todo.length) {
      const [x, y] = todo.pop()!;
      if (x === y) continue;
      // antepasado común en el bosque de pruebas
      const anc = new Set<number>();
      for (let z = x; z !== -1; z = this.proofParent[z]) anc.add(z);
      let lca = y;
      while (lca !== -1 && !anc.has(lca)) lca = this.proofParent[lca];
      if (lca === -1) return []; // no están en la misma clase
      for (const s of [x, y])
        for (let z = s; z !== lca; z = this.proofParent[z]) {
          if (seenEdges.has(z)) continue;
          seenEdges.add(z);
          const r = this.proofReason[z]!;
          if (r.kind === 'input') out.add(r.eq);
          else this.terms[r.a].args.forEach((u, k) => todo.push([u, this.terms[r.b].args[k]]));
        }
    }
    return Array.from(out).sort((p, q) => p - q);
  }
}

/* ------------------------------------------------------------------ */
/* 3. Lógica de diferencias como grafo                                   */
/* ------------------------------------------------------------------ */

export interface DEdge {
  /** restricción x − y ≤ c: arista y → x de peso c */
  x: string;
  y: string;
  c: number;
}

export interface DLResult {
  ok: boolean;
  /** distancias desde la fuente virtual (si ok) */
  dist: Record<string, number>;
  /** índices de las aristas del ciclo negativo (si no ok), en el sentido del ciclo */
  cycle: number[];
  passes: number;
}

export function bellmanFordVirtual(nodes: string[], edges: DEdge[]): DLResult {
  const dist: Record<string, number> = {};
  const pred: Record<string, number> = {};
  for (const v of nodes) {
    dist[v] = 0;
    pred[v] = -1;
  }
  let last = '';
  for (let it = 0; it < nodes.length; it++) {
    last = '';
    edges.forEach((e, k) => {
      if (dist[e.y] + e.c < dist[e.x]) {
        dist[e.x] = dist[e.y] + e.c;
        pred[e.x] = k;
        last = e.x;
      }
    });
    if (!last) return { ok: true, dist, cycle: [], passes: it + 1 };
  }
  let v = last;
  for (let i = 0; i < nodes.length; i++) v = edges[pred[v]].y;
  const cycle: number[] = [];
  let u = v;
  do {
    const k = pred[u];
    cycle.push(k);
    u = edges[k].y;
  } while (u !== v);
  return { ok: false, dist, cycle: cycle.reverse(), passes: nodes.length };
}

/* ------------------------------------------------------------------ */
/* 4. Símplex general (Dutertre y de Moura, 2006) con racionales         */
/* ------------------------------------------------------------------ */

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};

export class Q {
  n: number;
  d: number;
  constructor(n: number, d = 1) {
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    this.n = n / g;
    this.d = d / g;
  }
  static of(x: number) {
    return new Q(x, 1);
  }
  add(o: Q) {
    return new Q(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Q) {
    return new Q(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Q) {
    return new Q(this.n * o.n, this.d * o.d);
  }
  div(o: Q) {
    return new Q(this.n * o.d, this.d * o.n);
  }
  neg() {
    return new Q(-this.n, this.d);
  }
  cmp(o: Q) {
    return Math.sign(this.n * o.d - o.n * this.d);
  }
  isZero() {
    return this.n === 0;
  }
  toNumber() {
    return this.n / this.d;
  }
  toString() {
    const s = this.d === 1 ? `${Math.abs(this.n)}` : `${Math.abs(this.n)}/${this.d}`;
    return this.n < 0 ? `−${s}` : s;
  }
}

export interface Bound {
  value: Q;
  /** etiqueta del átomo que impuso la cota (para las explicaciones) */
  atom: string;
}

export interface SimplexState {
  vars: string[];
  basic: string[];
  /** rows[b][n] = coeficiente de la no básica n en la fila de la básica b */
  rows: Record<string, Record<string, Q>>;
  val: Record<string, Q>;
  lo: Record<string, Bound | null>;
  hi: Record<string, Bound | null>;
}

/** Tableau inicial: las holguras son básicas y se definen como combinaciones de las variables originales. */
export function initSimplex(orig: string[], slacks: { name: string; coeffs: Record<string, number> }[]): SimplexState {
  const rows: Record<string, Record<string, Q>> = {};
  for (const s of slacks) {
    rows[s.name] = {};
    for (const x of orig) rows[s.name][x] = Q.of(s.coeffs[x] ?? 0);
  }
  const vars = [...orig, ...slacks.map((s) => s.name)];
  const val: Record<string, Q> = {};
  const lo: Record<string, Bound | null> = {};
  const hi: Record<string, Bound | null> = {};
  for (const v of vars) {
    val[v] = Q.of(0);
    lo[v] = null;
    hi[v] = null;
  }
  return { vars, basic: slacks.map((s) => s.name), rows, val, lo, hi };
}

export function cloneSimplex(s: SimplexState): SimplexState {
  const rows: Record<string, Record<string, Q>> = {};
  for (const b of Object.keys(s.rows)) rows[b] = { ...s.rows[b] };
  return { vars: [...s.vars], basic: [...s.basic], rows, val: { ...s.val }, lo: { ...s.lo }, hi: { ...s.hi } };
}

export const nonbasic = (s: SimplexState) => s.vars.filter((v) => !s.basic.includes(v));

const below = (s: SimplexState, x: string) => s.lo[x] !== null && s.val[x].cmp(s.lo[x]!.value) < 0;
const above = (s: SimplexState, x: string) => s.hi[x] !== null && s.val[x].cmp(s.hi[x]!.value) > 0;
export const violates = (s: SimplexState, x: string) => below(s, x) || above(s, x);

/** Cambia el valor de una no básica y arrastra las básicas para que las filas sigan cumpliéndose. */
function update(s: SimplexState, xj: string, v: Q) {
  const delta = v.sub(s.val[xj]);
  for (const b of s.basic) s.val[b] = s.val[b].add(s.rows[b][xj].mul(delta));
  s.val[xj] = v;
}

/** Pivota la básica xi con la no básica xj (xj entra en la base, xi sale). */
function pivot(s: SimplexState, xi: string, xj: string) {
  const row = s.rows[xi];
  const a = row[xj];
  // xi = a xj + Σ r_k x_k   ⇒   xj = (1/a) xi − Σ (r_k/a) x_k
  const newRow: Record<string, Q> = {};
  for (const k of Object.keys(row)) if (k !== xj) newRow[k] = row[k].neg().div(a);
  newRow[xi] = new Q(1).div(a);
  delete s.rows[xi];
  for (const b of Object.keys(s.rows)) {
    const r = s.rows[b];
    const c = r[xj];
    delete r[xj];
    r[xi] = Q.of(0);
    for (const k of Object.keys(newRow)) r[k] = (r[k] ?? Q.of(0)).add(c.mul(newRow[k]));
  }
  s.rows[xj] = newRow;
  s.basic = s.basic.map((b) => (b === xi ? xj : b));
}

/** Asigna una cota (como AssertUpper / AssertLower del artículo). Devuelve un conflicto inmediato si choca con la otra cota. */
export function assertBound(s: SimplexState, x: string, kind: 'lo' | 'hi', value: Q, atom: string): string[] | null {
  if (kind === 'hi') {
    if (s.hi[x] && value.cmp(s.hi[x]!.value) >= 0) return null;
    if (s.lo[x] && value.cmp(s.lo[x]!.value) < 0) return [s.lo[x]!.atom, atom];
    s.hi[x] = { value, atom };
    if (!s.basic.includes(x) && s.val[x].cmp(value) > 0) update(s, x, value);
  } else {
    if (s.lo[x] && value.cmp(s.lo[x]!.value) <= 0) return null;
    if (s.hi[x] && value.cmp(s.hi[x]!.value) > 0) return [s.hi[x]!.atom, atom];
    s.lo[x] = { value, atom };
    if (!s.basic.includes(x) && s.val[x].cmp(value) < 0) update(s, x, value);
  }
  return null;
}

export type CheckStep =
  | { kind: 'sat' }
  | { kind: 'pivot'; leave: string; enter: string; target: Q }
  | { kind: 'conflict'; row: string; explanation: string[] };

/** Un paso del procedimiento Check (regla de Bland: la menor variable en el orden de s.vars). Modifica s. */
export function checkStep(s: SimplexState): CheckStep {
  const order = (v: string) => s.vars.indexOf(v);
  const bad = s.basic.filter((b) => violates(s, b)).sort((p, q) => order(p) - order(q));
  if (!bad.length) return { kind: 'sat' };
  const xi = bad[0];
  const row = s.rows[xi];
  const nb = Object.keys(row)
    .filter((k) => !row[k].isZero())
    .sort((p, q) => order(p) - order(q));
  const low = below(s, xi);
  // si xi está por debajo, busca una no básica que pueda empujarlo hacia arriba (y al revés)
  const canUp = (xj: string) => (row[xj].cmp(Q.of(0)) > 0 ? !s.hi[xj] || s.val[xj].cmp(s.hi[xj]!.value) < 0 : !s.lo[xj] || s.val[xj].cmp(s.lo[xj]!.value) > 0);
  const canDown = (xj: string) => (row[xj].cmp(Q.of(0)) < 0 ? !s.hi[xj] || s.val[xj].cmp(s.hi[xj]!.value) < 0 : !s.lo[xj] || s.val[xj].cmp(s.lo[xj]!.value) > 0);
  const xj = nb.find((k) => (low ? canUp(k) : canDown(k)));
  if (!xj) {
    // explicación: la cota violada de xi y las cotas que bloquean cada no básica de su fila
    const ex = [low ? s.lo[xi]!.atom : s.hi[xi]!.atom];
    for (const k of nb) {
      const pos = row[k].cmp(Q.of(0)) > 0;
      const b = low === pos ? s.hi[k] : s.lo[k];
      if (b) ex.push(b.atom);
    }
    return { kind: 'conflict', row: xi, explanation: Array.from(new Set(ex)) };
  }
  const target = low ? s.lo[xi]!.value : s.hi[xi]!.value;
  // pivotAndUpdate(xi, xj, target)
  const theta = target.sub(s.val[xi]).div(row[xj]);
  s.val[xi] = target;
  s.val[xj] = s.val[xj].add(theta);
  for (const b of s.basic) if (b !== xi) s.val[b] = s.val[b].add(s.rows[b][xj].mul(theta));
  pivot(s, xi, xj);
  return { kind: 'pivot', leave: xi, enter: xj, target };
}

/** Recalcula los valores de las básicas a partir de las no básicas (para comprobar el invariante Ax = 0). */
export function basicValue(s: SimplexState, b: string): Q {
  let acc = Q.of(0);
  for (const [k, c] of Object.entries(s.rows[b])) acc = acc.add(c.mul(s.val[k]));
  return acc;
}

/* ------------------------------------------------------------------ */
/* utilidades de dibujo                                                 */
/* ------------------------------------------------------------------ */

/** Recorta el polígono convexo P con el semiplano a·p ≤ b (Sutherland-Hodgman). */
export function clipHalfPlane(P: [number, number][], a: [number, number], b: number): [number, number][] {
  const out: [number, number][] = [];
  const f = (p: [number, number]) => a[0] * p[0] + a[1] * p[1] - b;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    const q = P[(i + 1) % P.length];
    const fp = f(p);
    const fq = f(q);
    if (fp <= 1e-12) out.push(p);
    if ((fp < -1e-12 && fq > 1e-12) || (fp > 1e-12 && fq < -1e-12)) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

export const SUB = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
export const minus = (x: number) => (x < 0 ? `−${Math.abs(x)}` : `${x}`);
