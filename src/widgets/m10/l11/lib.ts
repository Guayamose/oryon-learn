/*
  Utilidades de m10-l11 (SAT en la práctica).
  Literales en convención DIMACS: la variable v (desde 1) es v y su negación, −v.
  Todo lo que dibujan los interactivos se calcula aquí, en vivo: codificaciones de CSP, propagación unitaria, AC-3,
  el totalizador, un motor de literales vigilados, 3-SAT aleatorio, un DPLL iterativo y WalkSAT.
*/
import { rng } from '@/widgets/kit';

export type Clause = number[];

/* ------------------------------------------------------------------ */
/* Propagación unitaria ingenua con razones (fórmulas pequeñas)        */
/* ------------------------------------------------------------------ */

export interface UpResult {
  /** valor por variable: 1 verdadera, −1 falsa, 0 libre (índice desde 1) */
  val: Int8Array;
  /** literales derivados en orden, con la cláusula que los forzó */
  trace: { lit: number; reason: number }[];
  /** índice de la cláusula falsificada, o −1 */
  conflict: number;
}

export function unitPropagate(nVars: number, clauses: Clause[]): UpResult {
  const val = new Int8Array(nVars + 1);
  const trace: { lit: number; reason: number }[] = [];
  const value = (l: number) => (l > 0 ? val[l] : -val[-l]);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < clauses.length; i++) {
      const c = clauses[i];
      let free = 0;
      let last = 0;
      let sat = false;
      for (const l of c) {
        const x = value(l);
        if (x === 1) {
          sat = true;
          break;
        }
        if (x === 0) {
          free++;
          last = l;
        }
      }
      if (sat) continue;
      if (free === 0) return { val, trace, conflict: i };
      if (free === 1) {
        val[Math.abs(last)] = last > 0 ? 1 : -1;
        trace.push({ lit: last, reason: i });
        changed = true;
      }
    }
  }
  return { val, trace, conflict: -1 };
}

/* ------------------------------------------------------------------ */
/* Interactivo 1: un CSP de dos variables y sus tres codificaciones    */
/* ------------------------------------------------------------------ */

export const DOM = [1, 2, 3, 4, 5, 6];
export type Var = 'x' | 'y';
export type Encoding = 'direct' | 'support' | 'order';
/** operaciones del lector: valores quitados y asignaciones */
export interface CspOps {
  removed: Record<Var, number[]>;
  assigned: Record<Var, number | null>;
}

/** las dos restricciones del ejemplo: x < y y x + y = 7 */
export const CONSTRAINTS: { name: string; ok: (a: number, b: number) => boolean }[] = [
  { name: 'x < y', ok: (a, b) => a < b },
  { name: 'x + y = 7', ok: (a, b) => a + b === 7 },
];

export interface EncodedClause {
  lits: number[];
  kind: 'alo' | 'amo' | 'conf' | 'sup' | 'axiom' | 'cons' | 'user';
}

export interface EncodedCsp {
  nVars: number;
  clauses: EncodedClause[];
  /** nombre legible de un literal */
  name: (l: number) => string;
  /** estado de cada valor tras la propagación: 'out' eliminado, 'fixed' fijado, 'in' posible */
  status: (val: Int8Array, v: Var, a: number) => 'out' | 'fixed' | 'in';
}

const SUB = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

export function encodeCsp(enc: Encoding, ops: CspOps): EncodedCsp {
  const d = DOM.length;
  const clauses: EncodedClause[] = [];
  const seen = new Set<string>();
  const add = (lits: number[], kind: EncodedClause['kind']) => {
    const key = [...lits].sort((p, q) => p - q).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    clauses.push({ lits, kind });
  };
  if (enc === 'order') {
    // p(v, a) ≡ (v ≤ a), a = 1..5 ; v ≤ 0 es falso y v ≤ 6 verdadero
    const P = (v: Var, a: number) => (v === 'x' ? 0 : d - 1) + a; // 1..5 y 6..10
    const leq = (v: Var, a: number): number | boolean => (a <= 0 ? false : a >= d ? true : P(v, a));
    /** añade la cláusula formada por «átomos» (v ≤ a) con signo; descarta las tautológicas y quita lo falso */
    const addAtoms = (atoms: { v: Var; a: number; pos: boolean }[], kind: EncodedClause['kind']) => {
      const lits: number[] = [];
      for (const t of atoms) {
        const b = leq(t.v, t.a);
        if (typeof b === 'boolean') {
          if (b === t.pos) return; // literal verdadero: cláusula satisfecha siempre
          continue; // literal falso: se omite
        }
        lits.push(t.pos ? b : -b);
      }
      add(lits, kind);
    };
    for (const v of ['x', 'y'] as Var[]) for (let a = 1; a < d - 1; a++) addAtoms([{ v, a, pos: false }, { v, a: a + 1, pos: true }], 'axiom');
    // x < y, es decir, x − y ≤ −1:  (x ≥ a) → (y ≥ a + 1)  ≡  (x ≤ a − 1) ∨ ¬(y ≤ a)
    for (let a = 1; a <= d; a++) addAtoms([{ v: 'x', a: a - 1, pos: true }, { v: 'y', a, pos: false }], 'cons');
    // x + y ≤ 7:  (x ≥ a) → (y ≤ 7 − a)  ≡  (x ≤ a − 1) ∨ (y ≤ 7 − a)
    for (let a = 1; a <= d; a++) addAtoms([{ v: 'x', a: a - 1, pos: true }, { v: 'y', a: 7 - a, pos: true }], 'cons');
    // x + y ≥ 7:  (x ≤ a) → (y ≥ 7 − a)  ≡  ¬(x ≤ a) ∨ ¬(y ≤ 6 − a)
    for (let a = 0; a <= d; a++) addAtoms([{ v: 'x', a, pos: false }, { v: 'y', a: 6 - a, pos: false }], 'cons');
    // operaciones del lector
    for (const v of ['x', 'y'] as Var[]) {
      const asg = ops.assigned[v];
      if (asg !== null) {
        addAtoms([{ v, a: asg, pos: true }], 'user');
        addAtoms([{ v, a: asg - 1, pos: false }], 'user');
      }
      for (const a of ops.removed[v]) addAtoms([{ v, a: a - 1, pos: true }, { v, a, pos: false }], 'user');
    }
    const name = (l: number) => {
      const p = Math.abs(l);
      const v = p <= d - 1 ? 'x' : 'y';
      const a = p <= d - 1 ? p : p - (d - 1);
      return l > 0 ? `${v} ≤ ${a}` : `${v} ≥ ${a + 1}`;
    };
    const status = (val: Int8Array, v: Var, a: number): 'out' | 'fixed' | 'in' => {
      const lo = leq(v, a - 1);
      const hi = leq(v, a);
      const loTrue = lo === true || (typeof lo === 'number' && val[lo] === 1);
      const hiFalse = hi === false || (typeof hi === 'number' && val[hi] === -1);
      if (loTrue || hiFalse) return 'out';
      const loFalse = lo === false || (typeof lo === 'number' && val[lo] === -1);
      const hiTrue = hi === true || (typeof hi === 'number' && val[hi] === 1);
      return loFalse && hiTrue ? 'fixed' : 'in';
    };
    return { nVars: 2 * (d - 1), clauses, name, status };
  }
  // codificaciones directa y de soporte: x_{v,a} ≡ (v = a)
  const X = (v: Var, a: number) => (v === 'x' ? 0 : d) + a; // 1..6 y 7..12
  for (const v of ['x', 'y'] as Var[]) {
    add(DOM.map((a) => X(v, a)), 'alo');
    for (let a = 1; a <= d; a++) for (let b = a + 1; b <= d; b++) add([-X(v, a), -X(v, b)], 'amo');
  }
  for (const con of CONSTRAINTS) {
    if (enc === 'direct') {
      for (const a of DOM) for (const b of DOM) if (!con.ok(a, b)) add([-X('x', a), -X('y', b)], 'conf');
    } else {
      for (const a of DOM) add([-X('x', a), ...DOM.filter((b) => con.ok(a, b)).map((b) => X('y', b))], 'sup');
      for (const b of DOM) add([-X('y', b), ...DOM.filter((a) => con.ok(a, b)).map((a) => X('x', a))], 'sup');
    }
  }
  for (const v of ['x', 'y'] as Var[]) {
    const asg = ops.assigned[v];
    if (asg !== null) add([X(v, asg)], 'user');
    for (const a of ops.removed[v]) add([-X(v, a)], 'user');
  }
  const name = (l: number) => {
    const p = Math.abs(l);
    const v = p <= d ? 'x' : 'y';
    const a = p <= d ? p : p - d;
    return l > 0 ? `${v}${SUB[a]}` : `¬${v}${SUB[a]}`;
  };
  const status = (val: Int8Array, v: Var, a: number): 'out' | 'fixed' | 'in' => {
    const s = val[X(v, a)];
    return s === -1 ? 'out' : s === 1 ? 'fixed' : 'in';
  };
  return { nVars: 2 * d, clauses, name, status };
}

/** AC-3 sobre los dominios que deja el lector; devuelve los dominios finales (vacío = sin solución) */
export function ac3(ops: CspOps): Record<Var, number[]> {
  const D: Record<Var, Set<number>> = { x: new Set(DOM), y: new Set(DOM) };
  for (const v of ['x', 'y'] as Var[]) {
    const asg = ops.assigned[v];
    if (asg !== null) D[v] = new Set([asg]);
    for (const a of ops.removed[v]) D[v].delete(a);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const con of CONSTRAINTS) {
      for (const a of [...D.x]) if (![...D.y].some((b) => con.ok(a, b))) {
        D.x.delete(a);
        changed = true;
      }
      for (const b of [...D.y]) if (![...D.x].some((a) => con.ok(a, b))) {
        D.y.delete(b);
        changed = true;
      }
    }
  }
  return { x: [...D.x].sort((p, q) => p - q), y: [...D.y].sort((p, q) => p - q) };
}

/* ------------------------------------------------------------------ */
/* Interactivo 2: el totalizador                                       */
/* ------------------------------------------------------------------ */

export interface TotNode {
  lo: number; // primera entrada (índice desde 0)
  hi: number; // una más que la última
  left: number; // índice del hijo, −1 en las hojas
  right: number;
  depth: number; // altura desde las hojas
  out: number[]; // variables de salida: out[t − 1] ≡ «al menos t de las entradas del subárbol»
}

export interface Totalizer {
  nodes: TotNode[];
  root: number;
  nVars: number;
  clauses: Clause[];
  /** cláusula unitaria que impone «a lo sumo k» (índice en clauses) */
  bound: number;
}

/** Totalizador de Bailleux y Boufkhad para «a lo sumo k de x₁..xₙ». Con trunc, cada nodo guarda min(tamaño, k + 1) salidas. */
export function buildTotalizer(n: number, k: number, trunc: boolean): Totalizer {
  const nodes: TotNode[] = [];
  const clauses: Clause[] = [];
  let next = n;
  const build = (lo: number, hi: number): number => {
    if (hi - lo === 1) {
      nodes.push({ lo, hi, left: -1, right: -1, depth: 0, out: [lo + 1] });
      return nodes.length - 1;
    }
    const mid = lo + Math.ceil((hi - lo) / 2);
    const L = build(lo, mid);
    const R = build(mid, hi);
    const m = trunc ? Math.min(hi - lo, k + 1) : hi - lo;
    const out = Array.from({ length: m }, () => ++next);
    const a = nodes[L].out;
    const b = nodes[R].out;
    for (let i = 0; i <= a.length; i++)
      for (let j = 0; j <= b.length; j++) {
        // con truncamiento, las cláusulas con i + j > m sobran: las implica la de (i', j') con i' + j' = m
        if (i + j === 0 || i + j > m) continue;
        const t = i + j;
        const c: number[] = [];
        if (i > 0) c.push(-a[i - 1]);
        if (j > 0) c.push(-b[j - 1]);
        c.push(out[t - 1]);
        clauses.push(c);
      }
    nodes.push({ lo, hi, left: L, right: R, depth: Math.max(nodes[L].depth, nodes[R].depth) + 1, out });
    return nodes.length - 1;
  };
  const root = build(0, n);
  let bound = -1;
  if (k < n) {
    clauses.push([-nodes[root].out[k]]);
    bound = clauses.length - 1;
  }
  return { nodes, root, nVars: next, clauses, bound };
}

/** tamaño del contador secuencial de Sinz (m01): cláusulas y variables auxiliares */
export const seqCounterSize = (n: number, k: number) => ({ clauses: 2 * n * k + n - 3 * k - 1, aux: (n - 1) * k });

export function binom(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  let s = 1;
  for (let i = 1; i <= r; i++) s = (s * (n - r + i)) / i;
  return Math.round(s);
}

/* ------------------------------------------------------------------ */
/* Interactivo 3: un motor con literales vigilados, paso a paso        */
/* ------------------------------------------------------------------ */

export type VisitOutcome = 'satisfecha' | 'mueve' | 'unitaria' | 'conflicto';
export interface Visit {
  clause: number;
  outcome: VisitOutcome;
  from: number; // posición del vigilado que se ha falsificado
  to: number; // nueva posición (si se mueve) o la del otro vigilado
}

export interface WLState {
  val: Int8Array;
  level: Int16Array;
  reason: Int16Array; // −1 decisión
  trail: number[];
  lim: number[]; // inicio de cada nivel en el trail
  watch: [number, number][]; // posiciones vigiladas en cada cláusula
  conflict: number;
}

/** motor didáctico: guarda el orden de los literales de cada cláusula y mueve índices */
export class WatchEngine {
  clauses: Clause[];
  n: number;
  s: WLState;
  occ: number[]; // apariciones de cada variable (para el esquema de contadores)
  constructor(n: number, clauses: Clause[]) {
    this.n = n;
    this.clauses = clauses;
    this.occ = new Array(n + 1).fill(0);
    for (const c of clauses) for (const l of c) this.occ[Math.abs(l)]++;
    this.s = {
      val: new Int8Array(n + 1),
      level: new Int16Array(n + 1),
      reason: new Int16Array(n + 1).fill(-1),
      trail: [],
      lim: [],
      watch: clauses.map(() => [0, 1] as [number, number]),
      conflict: -1,
    };
  }
  value(l: number) {
    return l > 0 ? this.s.val[l] : -this.s.val[-l];
  }
  private assign(l: number, reason: number) {
    const v = Math.abs(l);
    this.s.val[v] = l > 0 ? 1 : -1;
    this.s.level[v] = this.s.lim.length;
    this.s.reason[v] = reason;
    this.s.trail.push(l);
  }
  /** decide l en un nivel nuevo y propaga; devuelve las visitas de los dos esquemas */
  decide(l: number): { visits: Visit[]; counterVisits: number } {
    this.s.lim.push(this.s.trail.length);
    const start = this.s.trail.length;
    this.assign(l, -1);
    const visits = this.propagate(start);
    let counterVisits = 0;
    for (let i = start; i < this.s.trail.length; i++) counterVisits += this.occ[Math.abs(this.s.trail[i])];
    return { visits, counterVisits };
  }
  private propagate(qhead: number): Visit[] {
    const visits: Visit[] = [];
    while (qhead < this.s.trail.length) {
      const falseLit = -this.s.trail[qhead++];
      for (let ci = 0; ci < this.clauses.length; ci++) {
        const c = this.clauses[ci];
        const w = this.s.watch[ci];
        const side = c[w[0]] === falseLit ? 0 : c[w[1]] === falseLit ? 1 : -1;
        if (side === -1) continue;
        const otherPos = w[1 - side];
        const other = c[otherPos];
        if (this.value(other) === 1) {
          visits.push({ clause: ci, outcome: 'satisfecha', from: w[side], to: otherPos });
          continue;
        }
        let moved = -1;
        for (let k = 0; k < c.length; k++) {
          if (k === w[0] || k === w[1]) continue;
          if (this.value(c[k]) !== -1) {
            moved = k;
            break;
          }
        }
        if (moved >= 0) {
          visits.push({ clause: ci, outcome: 'mueve', from: w[side], to: moved });
          w[side] = moved;
          continue;
        }
        if (this.value(other) === 0) {
          visits.push({ clause: ci, outcome: 'unitaria', from: w[side], to: otherPos });
          this.assign(other, ci);
          continue;
        }
        visits.push({ clause: ci, outcome: 'conflicto', from: w[side], to: otherPos });
        this.s.conflict = ci;
        return visits;
      }
    }
    return visits;
  }
  /** deshace el último nivel; con vigilancia no se toca ninguna cláusula, con contadores se visitan todas las apariciones */
  undo(): number {
    if (!this.s.lim.length) return 0;
    const start = this.s.lim.pop()!;
    let counterVisits = 0;
    while (this.s.trail.length > start) {
      const l = this.s.trail.pop()!;
      const v = Math.abs(l);
      this.s.val[v] = 0;
      this.s.reason[v] = -1;
      counterVisits += this.occ[v];
    }
    this.s.conflict = -1;
    return counterVisits;
  }
}

/* ------------------------------------------------------------------ */
/* Interactivo 4: 3-SAT aleatorio, DPLL iterativo y WalkSAT            */
/* ------------------------------------------------------------------ */

export interface Cnf {
  n: number;
  m: number;
  /** literales de la cláusula c en lits[3c..3c+2] */
  lits: Int32Array;
}

export function random3Sat(n: number, m: number, seed: number): Cnf {
  const R = rng(seed);
  const lits = new Int32Array(3 * m);
  for (let c = 0; c < m; c++) {
    let a = 0;
    let b = 0;
    let d = 0;
    a = 1 + Math.floor(R.uniform() * n);
    do b = 1 + Math.floor(R.uniform() * n);
    while (b === a);
    do d = 1 + Math.floor(R.uniform() * n);
    while (d === a || d === b);
    lits[3 * c] = R.uniform() < 0.5 ? -a : a;
    lits[3 * c + 1] = R.uniform() < 0.5 ? -b : b;
    lits[3 * c + 2] = R.uniform() < 0.5 ? -d : d;
  }
  return { n, m, lits };
}

/** índice de literal: v ↦ v, −v ↦ n + v */
const toIdx = (f: Cnf) => {
  const L = new Int32Array(3 * f.m);
  for (let i = 0; i < 3 * f.m; i++) {
    const l = f.lits[i];
    L[i] = l > 0 ? l : f.n - l;
  }
  return L;
};

export interface DpllResult {
  status: 'SAT' | 'UNSAT' | 'LIMIT';
  decisions: number;
  /** trabajo: visitas a cláusulas en la propagación más las m cláusulas que recorre la heurística en cada decisión */
  work: number;
}

/**
 * DPLL iterativo con trail, niveles, vuelta atrás cronológica y dos literales vigilados (el motor de la lección,
 * especializado en cláusulas de tres literales). Heurística: la variable libre con más apariciones en cláusulas no
 * satisfechas con exactamente dos literales libres (MOMS sobre las binarias), desempate por apariciones totales,
 * y la polaridad que más de esas cláusulas satisface.
 */
export function dpll3(f: Cnf, maxDecisions: number): DpllResult {
  const { n, m } = f;
  const N2 = 2 * n + 1;
  const L = toIdx(f);
  const neg = (x: number) => (x > n ? x - n : x + n);
  const lv = new Int8Array(N2); // 1 verdadero, −1 falso, 0 libre (por literal)
  const W = new Int32Array(2 * m); // posiciones vigiladas (0..2)
  const wl: number[][] = Array.from({ length: N2 }, () => []);
  for (let c = 0; c < m; c++) {
    W[2 * c] = 0;
    W[2 * c + 1] = 1;
    wl[L[3 * c]].push(c);
    wl[L[3 * c + 1]].push(c);
  }
  const occ = new Float64Array(n + 1);
  for (let i = 0; i < 3 * m; i++) occ[L[i] > n ? L[i] - n : L[i]] += 1;
  const trail = new Int32Array(n);
  let tlen = 0;
  let qhead = 0;
  const lim: number[] = [];
  const flipped: boolean[] = [];
  let decisions = 0;
  let work = 0;
  const assign = (x: number) => {
    lv[x] = 1;
    lv[neg(x)] = -1;
    trail[tlen++] = x;
  };
  const propagate = () => {
    while (qhead < tlen) {
      const fl = neg(trail[qhead++]);
      const list = wl[fl];
      let j = 0;
      let ok = true;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        work++;
        if (!ok) {
          list[j++] = c;
          continue;
        }
        const w0 = W[2 * c];
        const w1 = W[2 * c + 1];
        const side = L[3 * c + w0] === fl ? 0 : 1;
        const other = L[3 * c + (side ? w0 : w1)];
        if (lv[other] === 1) {
          list[j++] = c;
          continue;
        }
        const third = 3 - w0 - w1;
        const t = L[3 * c + third];
        if (lv[t] !== -1) {
          W[2 * c + side] = third;
          wl[t].push(c);
          continue;
        }
        list[j++] = c;
        if (lv[other] === 0) assign(other);
        else ok = false;
      }
      list.length = j;
      if (!ok) return false;
    }
    return true;
  };
  const score = new Float64Array(N2);
  const pick = () => {
    score.fill(0);
    work += m;
    for (let c = 0; c < m; c++) {
      const a = L[3 * c];
      const b = L[3 * c + 1];
      const d = L[3 * c + 2];
      const va = lv[a];
      const vb = lv[b];
      const vd = lv[d];
      if (va === 1 || vb === 1 || vd === 1) continue;
      if ((va === 0 ? 1 : 0) + (vb === 0 ? 1 : 0) + (vd === 0 ? 1 : 0) !== 2) continue;
      if (va === 0) score[a]++;
      if (vb === 0) score[b]++;
      if (vd === 0) score[d]++;
    }
    let best = 0;
    let bs = -1;
    for (let v = 1; v <= n; v++) {
      if (lv[v] !== 0) continue;
      const s = (score[v] + score[v + n]) * 1000 + occ[v];
      if (s > bs) {
        bs = s;
        best = v;
      }
    }
    return score[best] >= score[best + n] ? best : best + n;
  };
  const backtrackTo = (lvl: number) => {
    const start = lim[lvl];
    for (let i = tlen - 1; i >= start; i--) {
      const x = trail[i];
      lv[x] = 0;
      lv[neg(x)] = 0;
    }
    tlen = start;
    qhead = start;
    lim.length = lvl;
    flipped.length = lvl;
  };
  for (;;) {
    if (!propagate()) {
      let lvl = lim.length - 1;
      while (lvl >= 0 && flipped[lvl]) lvl--;
      if (lvl < 0) return { status: 'UNSAT', decisions, work };
      const d = trail[lim[lvl]];
      backtrackTo(lvl);
      lim.push(tlen);
      flipped.push(true);
      assign(neg(d));
      continue;
    }
    if (tlen === n) return { status: 'SAT', decisions, work };
    if (decisions >= maxDecisions) return { status: 'LIMIT', decisions, work };
    const x = pick();
    decisions++;
    lim.push(tlen);
    flipped.push(false);
    assign(x);
  }
}

export interface WalkResult {
  solved: boolean;
  flips: number;
  /** trabajo: visitas a cláusulas al calcular break y al actualizar tras cada volteo */
  work: number;
}

/**
 * WalkSAT SKC (Selman, Kautz y Cohen, 1994). Elige al azar una cláusula falsa; si alguna de sus variables tiene
 * break 0, la voltea; si no, con probabilidad p voltea una al azar y con 1 − p la de menor break.
 */
export function walksat(f: Cnf, p: number, maxFlips: number, seed: number): WalkResult {
  const { n, m } = f;
  const R = rng(seed);
  const N2 = 2 * n + 1;
  const L = toIdx(f);
  // listas de apariciones en formato comprimido
  const cnt = new Int32Array(N2 + 1);
  for (let i = 0; i < 3 * m; i++) cnt[L[i] + 1]++;
  for (let i = 1; i <= N2; i++) cnt[i] += cnt[i - 1];
  const occ = new Int32Array(3 * m);
  const fill = cnt.slice(0, N2);
  for (let c = 0; c < m; c++) for (let k = 0; k < 3; k++) occ[fill[L[3 * c + k]]++] = c;
  const lv = new Int8Array(N2);
  for (let v = 1; v <= n; v++) {
    const t = R.uniform() < 0.5;
    lv[v] = t ? 1 : 0;
    lv[v + n] = t ? 0 : 1;
  }
  const numTrue = new Int32Array(m);
  const unsat = new Int32Array(m);
  const pos = new Int32Array(m).fill(-1);
  let nu = 0;
  for (let c = 0; c < m; c++) {
    const t = lv[L[3 * c]] + lv[L[3 * c + 1]] + lv[L[3 * c + 2]];
    numTrue[c] = t;
    if (!t) {
      pos[c] = nu;
      unsat[nu++] = c;
    }
  }
  let work = 0;
  const brk = (v: number) => {
    const tl = lv[v] ? v : v + n;
    let b = 0;
    for (let i = cnt[tl]; i < cnt[tl + 1]; i++) {
      work++;
      if (numTrue[occ[i]] === 1) b++;
    }
    return b;
  };
  const flip = (v: number) => {
    const was = lv[v] ? v : v + n;
    const now = was > n ? was - n : was + n;
    lv[was] = 0;
    lv[now] = 1;
    for (let i = cnt[was]; i < cnt[was + 1]; i++) {
      work++;
      const c = occ[i];
      if (--numTrue[c] === 0) {
        pos[c] = nu;
        unsat[nu++] = c;
      }
    }
    for (let i = cnt[now]; i < cnt[now + 1]; i++) {
      work++;
      const c = occ[i];
      if (++numTrue[c] === 1) {
        const k = pos[c];
        const last = unsat[--nu];
        if (last !== c) {
          unsat[k] = last;
          pos[last] = k;
        }
        pos[c] = -1;
      }
    }
  };
  const vs = [0, 0, 0];
  const br = [0, 0, 0];
  const cs = [0, 0, 0];
  for (let flips = 0; flips < maxFlips; flips++) {
    if (!nu) return { solved: true, flips, work };
    const c = unsat[Math.floor(R.uniform() * nu)];
    let minB = Infinity;
    for (let k = 0; k < 3; k++) {
      const x = L[3 * c + k];
      vs[k] = x > n ? x - n : x;
      br[k] = brk(vs[k]);
      if (br[k] < minB) minB = br[k];
    }
    let ch: number;
    if (minB > 0 && R.uniform() < p) ch = vs[Math.floor(R.uniform() * 3)];
    else {
      let nc = 0;
      for (let k = 0; k < 3; k++) if (br[k] === minB) cs[nc++] = k;
      ch = vs[cs[Math.floor(R.uniform() * nc)]];
    }
    flip(ch);
  }
  return { solved: nu === 0, flips: maxFlips, work };
}

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}
