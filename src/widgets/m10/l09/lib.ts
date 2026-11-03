/*
  Utilidades de m10-l09 (CSP: propagación y backtracking).
  - CSP binario genérico con dominios como máscaras de bits (valores 0..30).
  - Backtracking con las mismas reglas que el solver de las celdas de la lección (orden de variables estático, MRV
    o MRV + grado; valores en orden creciente o LCV; inferencia ninguna, comprobación hacia delante o MAC, y
    opcionalmente GAC de «todos distintos» dentro de MAC). Cuenta nodos (asignaciones hechas) y retrocesos
    (asignaciones deshechas), que no dependen del orden interno de las colas.
  - Trazas de propagación para el sudoku: comprobación hacia delante desde las pistas, AC-3 con cola FIFO y GAC.
  - Consistencia de arco y de camino para redes pequeñas con relaciones etiquetadas.
*/

export const popcount = (m: number) => {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
};
export const bitsOf = (m: number): number[] => {
  const out: number[] = [];
  for (let v = 0; m >> v; v++) if ((m >> v) & 1) out.push(v);
  return out;
};
export const lowestBit = (m: number) => {
  let v = 0;
  while (!((m >> v) & 1)) v++;
  return v;
};

export interface BinCSP {
  n: number;
  /** dominio inicial de cada variable como máscara */
  dom: number[];
  /** vecinos de cada variable, en el orden en que se añadieron las restricciones */
  nb: number[][];
  /** arcos en el orden de la cola inicial de AC-3: (i, j), (j, i) por cada restricción */
  arcs: [number, number][];
  /** ¿a en i es compatible con b en j? (solo se llama si i y j son vecinos) */
  ok: (i: number, a: number, j: number, b: number) => boolean;
  /** restricciones «todos distintos» (para GAC), como listas de variables */
  units?: number[][];
}

/** CSP con restricciones ≠ entre los pares dados (en ese orden). */
export function neqCSP(n: number, dom: number[], pairs: [number, number][], units?: number[][]): BinCSP {
  const nb: number[][] = Array.from({ length: n }, () => []);
  const arcs: [number, number][] = [];
  for (const [p, q] of pairs) {
    nb[p].push(q);
    nb[q].push(p);
    arcs.push([p, q], [q, p]);
  }
  return { n, dom, nb, arcs, ok: (_i, a, _j, b) => a !== b, units };
}

/* ------------------------------------------------------------------ */
/* Sudoku                                                              */
/* ------------------------------------------------------------------ */

export const SUDOKU_UNITS: number[][] = (() => {
  const u: number[][] = [];
  for (let r = 0; r < 9; r++) u.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) u.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let br = 0; br < 3; br++)
    for (let bc = 0; bc < 3; bc++) {
      const cells: number[] = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push((3 * br + i) * 9 + 3 * bc + j);
      u.push(cells);
    }
  return u;
})();

const SUDOKU_PAIRS: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let p = 0; p < 81; p++)
    for (let q = p + 1; q < 81; q++) {
      const rp = Math.floor(p / 9), cp = p % 9, rq = Math.floor(q / 9), cq = q % 9;
      if (rp === rq || cp === cq || (Math.floor(rp / 3) === Math.floor(rq / 3) && Math.floor(cp / 3) === Math.floor(cq / 3))) out.push([p, q]);
    }
  return out;
})();

export const FULL9 = 0b1111111110; // dígitos 1..9 en los bits 1..9

/** Sudoku como CSP binario: 81 variables, 810 restricciones ≠ (en el orden de itertools.combinations). */
export function sudokuCSP(grid: number[]): BinCSP {
  const dom = grid.map((d) => (d ? 1 << d : FULL9));
  return neqCSP(81, dom, SUDOKU_PAIRS, SUDOKU_UNITS);
}

export const parseGrid = (s: string) => s.split('').map((ch) => (ch === '.' ? 0 : Number(ch)));

/* ------------------------------------------------------------------ */
/* Propagación                                                         */
/* ------------------------------------------------------------------ */

export interface Removal {
  /** variable que pierde el valor */
  x: number;
  v: number;
  /** variable que la obliga (arco x ← from) o −1 si viene de una restricción global */
  from: number;
  /** unidad (GAC) */
  unit?: number;
  /** revisiones de arco hechas hasta este borrado (incluida la actual) */
  rev: number;
}

export interface PropResult {
  D: number[];
  events: Removal[];
  revisions: number;
  /** variable cuyo dominio quedó vacío, o −1 */
  wipeout: number;
}

/** revise(Xi, Xj): valores de Di sin soporte en Dj (máscara). */
function revise(csp: BinCSP, D: number[], i: number, j: number): number {
  let removed = 0;
  const Dj = bitsOf(D[j]);
  for (const a of bitsOf(D[i])) {
    let sup = false;
    for (const b of Dj)
      if (csp.ok(i, a, j, b)) {
        sup = true;
        break;
      }
    if (!sup) removed |= 1 << a;
  }
  return removed;
}

/**
 * AC-3 con cola FIFO y sin duplicados. Modifica D. Si se pasa `trail`, guarda allí los borrados (para deshacer).
 * Si `events` no es null, registra cada borrado con el arco que lo causó.
 */
export function ac3(csp: BinCSP, D: number[], queue: [number, number][], trail: [number, number][] | null, events: Removal[] | null, counter = { rev: 0 }): number {
  const inq = new Set<number>();
  const key = (i: number, j: number) => i * 4096 + j;
  const q = queue.slice();
  for (const [i, j] of q) inq.add(key(i, j));
  let head = 0;
  while (head < q.length) {
    const [i, j] = q[head++];
    inq.delete(key(i, j));
    counter.rev++;
    const rem = revise(csp, D, i, j);
    if (rem) {
      D[i] &= ~rem;
      if (trail) trail.push([i, rem]);
      if (events) for (const v of bitsOf(rem)) events.push({ x: i, v, from: j, rev: counter.rev });
      if (!D[i]) return i;
      for (const k of csp.nb[i])
        if (k !== j && !inq.has(key(k, i))) {
          q.push([k, i]);
          inq.add(key(k, i));
        }
    }
  }
  return -1;
}

/** ¿Hay un emparejamiento que cubra todas las variables de la unidad con X = a? (Kuhn) */
function matchingWith(unit: number[], D: number[], fx: number, fa: number): boolean {
  const owner = new Map<number, number>();
  const tryVar = (x: number, seen: Set<number>): boolean => {
    const cand = x === fx ? [fa] : bitsOf(D[x]);
    for (const a of cand) {
      if (a === fa && x !== fx) continue;
      if (seen.has(a)) continue;
      seen.add(a);
      const o = owner.get(a);
      if (o === undefined || tryVar(o, seen)) {
        owner.set(a, x);
        return true;
      }
    }
    return false;
  };
  for (const x of unit) if (!tryVar(x, new Set())) return false;
  return true;
}

/** Un pase de GAC de «todos distintos» por todas las unidades; devuelve si borró algo. */
function gacPass(csp: BinCSP, D: number[], trail: [number, number][] | null, events: Removal[] | null, counter: { rev: number }, changed: number[]): number {
  const units = csp.units ?? [];
  for (let u = 0; u < units.length; u++) {
    const U = units[u];
    for (const x of U)
      for (const a of bitsOf(D[x]))
        if (!matchingWith(U, D, x, a)) {
          D[x] &= ~(1 << a);
          if (trail) trail.push([x, 1 << a]);
          if (events) events.push({ x, v: a, from: -1, unit: u, rev: counter.rev });
          changed.push(x);
          if (!D[x]) return x;
        }
  }
  return -1;
}

/** AC-3 y GAC alternados hasta el punto fijo, empezando por la cola dada. */
function acGac(csp: BinCSP, D: number[], queue: [number, number][], trail: [number, number][] | null, events: Removal[] | null, counter: { rev: number }): number {
  let q = queue;
  for (;;) {
    const w = ac3(csp, D, q, trail, events, counter);
    if (w >= 0) return w;
    const changed: number[] = [];
    const w2 = gacPass(csp, D, trail, events, counter, changed);
    if (w2 >= 0) return w2;
    if (!changed.length) return -1;
    const seen = new Set<number>();
    q = [];
    for (const x of changed) {
      if (seen.has(x)) continue;
      seen.add(x);
      for (const k of csp.nb[x]) q.push([k, x]);
    }
  }
}

/** Propagación en la raíz del sudoku, con el registro de cada borrado. */
export function propagateRoot(csp: BinCSP, mode: 'fc' | 'ac3' | 'gac'): PropResult {
  const D = csp.dom.slice();
  const events: Removal[] = [];
  const counter = { rev: 0 };
  let wipeout = -1;
  if (mode === 'fc') {
    // comprobación hacia delante tras asignar las pistas una a una, en orden de celda: cada pista borra su valor de
    // los vecinos todavía sin asignar (nunca toca otra pista)
    const assigned = csp.dom.map((m) => popcount(m) === 1);
    for (let x = 0; x < csp.n && wipeout < 0; x++) {
      if (!assigned[x]) continue;
      const a = lowestBit(D[x]);
      for (const y of csp.nb[x]) {
        if (assigned[y]) continue;
        if ((D[y] >> a) & 1) {
          D[y] &= ~(1 << a);
          events.push({ x: y, v: a, from: x, rev: 0 });
          if (!D[y]) {
            wipeout = y;
            break;
          }
        }
      }
    }
  } else if (mode === 'ac3') {
    wipeout = ac3(csp, D, csp.arcs, null, events, counter);
  } else {
    wipeout = acGac(csp, D, csp.arcs, null, events, counter);
  }
  return { D, events, revisions: counter.rev, wipeout };
}

/* ------------------------------------------------------------------ */
/* Backtracking                                                        */
/* ------------------------------------------------------------------ */

export type VarSel = 'static' | 'mrv' | 'mrvdeg';
export type Inference = 'none' | 'fc' | 'mac' | 'macgac';

export interface TreeNode {
  x: number;
  a: number;
  depth: number;
  parent: number; // índice del nodo padre o −1 (raíz virtual)
  fail: boolean; // la asignación se deshizo
  /** la inferencia vació un dominio nada más asignar */
  wipe: boolean;
}

export interface SolveResult {
  status: 'sol' | 'unsat' | 'cap';
  nodes: number;
  backtracks: number;
  assignment: number[]; // −1 si no asignada (estado final o solución)
  tree: TreeNode[];
}

export function solve(csp: BinCSP, opts: { select: VarSel; lcv: boolean; inf: Inference; maxNodes?: number; treeCap?: number }): SolveResult {
  const { select, lcv, inf } = opts;
  const maxNodes = opts.maxNodes ?? 200000;
  const treeCap = opts.treeCap ?? 0;
  const n = csp.n;
  const D = csp.dom.slice();
  const asg = new Array<number>(n).fill(-1);
  let nAsg = 0;
  let nodes = 0;
  let backtracks = 0;
  const tree: TreeNode[] = [];

  const consistent = (x: number, a: number) => {
    for (const y of csp.nb[x]) if (asg[y] >= 0 && !csp.ok(x, a, y, asg[y])) return false;
    return true;
  };
  const legalCount = (x: number) => {
    if (inf !== 'none') return popcount(D[x]);
    let c = 0;
    for (const a of bitsOf(D[x])) if (consistent(x, a)) c++;
    return c;
  };
  const pickVar = () => {
    let best = -1;
    let bk1 = Infinity;
    let bk2 = Infinity;
    for (let x = 0; x < n; x++) {
      if (asg[x] >= 0) continue;
      if (select === 'static') return x;
      const k1 = legalCount(x);
      let k2 = 0;
      if (select === 'mrvdeg') for (const y of csp.nb[x]) if (asg[y] < 0) k2--;
      if (k1 < bk1 || (k1 === bk1 && k2 < bk2)) {
        best = x;
        bk1 = k1;
        bk2 = k2;
      }
    }
    return best;
  };
  const orderVals = (x: number) => {
    const vals = bitsOf(D[x]);
    if (!lcv) return vals;
    const cost = new Map<number, number>();
    for (const a of vals) {
      let c = 0;
      for (const y of csp.nb[x]) if (asg[y] < 0) for (const b of bitsOf(D[y])) if (!csp.ok(x, a, y, b)) c++;
      cost.set(a, c);
    }
    return vals.sort((p, q) => cost.get(p)! - cost.get(q)! || p - q);
  };
  const fc = (x: number, a: number, trail: [number, number][]) => {
    for (const y of csp.nb[x]) {
      if (asg[y] >= 0) continue;
      let rem = 0;
      for (const b of bitsOf(D[y])) if (!csp.ok(y, b, x, a)) rem |= 1 << b;
      if (rem) {
        D[y] &= ~rem;
        trail.push([y, rem]);
      }
      if (!D[y]) return false;
    }
    return true;
  };

  let capped = false;
  const bt = (parent: number, depth: number): boolean => {
    if (nAsg === n) return true;
    if (nodes >= maxNodes) {
      capped = true;
      return false;
    }
    const x = pickVar();
    for (const a of orderVals(x)) {
      if (inf === 'none' && !consistent(x, a)) continue;
      nodes++;
      const id = tree.length < treeCap ? tree.length : -1;
      if (id >= 0) tree.push({ x, a, depth, parent, fail: false, wipe: false });
      const trail: [number, number][] = [];
      const rest = D[x] & ~(1 << a);
      if (rest) {
        D[x] = 1 << a;
        trail.push([x, rest]);
      }
      asg[x] = a;
      nAsg++;
      let ok = true;
      if (inf === 'fc') ok = fc(x, a, trail);
      else if (inf === 'mac' || inf === 'macgac') {
        const q: [number, number][] = [];
        for (const y of csp.nb[x]) if (asg[y] < 0) q.push([y, x]);
        ok = (inf === 'mac' ? ac3(csp, D, q, trail, null) : acGac(csp, D, q, trail, null, { rev: 0 })) < 0;
      }
      if (ok) {
        if (bt(id, depth + 1)) return true;
        if (capped) return false;
      } else if (id >= 0) tree[id].wipe = true;
      asg[x] = -1;
      nAsg--;
      for (let t = trail.length - 1; t >= 0; t--) D[trail[t][0]] |= trail[t][1];
      backtracks++;
      if (id >= 0) tree[id].fail = true;
    }
    return false;
  };
  const found = bt(-1, 0);
  return { status: found ? 'sol' : capped ? 'cap' : 'unsat', nodes, backtracks, assignment: asg.slice(), tree };
}

/* ------------------------------------------------------------------ */
/* Redes pequeñas con relaciones etiquetadas (la cola de AC-3)          */
/* ------------------------------------------------------------------ */

export type RelName = '<' | '≠' | '=' | '≤';
export const REL: Record<RelName, (a: number, b: number) => boolean> = {
  '<': (a, b) => a < b,
  '≠': (a, b) => a !== b,
  '=': (a, b) => a === b,
  '≤': (a, b) => a <= b,
};

export interface SmallNet {
  names: string[];
  /** valores de cada variable (en el mismo orden para todas) */
  values: number[];
  /** etiquetas de los valores (p. ej. colores) */
  valueLabels?: string[];
  cons: { x: number; y: number; r: RelName }[];
  pos: [number, number][];
}

/** relación orientada del arco (i, j): r(a, b) si la restricción es (i, j, r); r(b, a) si es (j, i, r) */
export function arcRel(net: SmallNet, i: number, j: number): ((a: number, b: number) => boolean) | null {
  for (const c of net.cons) {
    if (c.x === i && c.y === j) return REL[c.r];
    if (c.x === j && c.y === i) return (a, b) => REL[c.r](b, a);
  }
  return null;
}

export function netNeighbors(net: SmallNet): number[][] {
  const nb: number[][] = net.names.map(() => []);
  for (const c of net.cons) {
    nb[c.x].push(c.y);
    nb[c.y].push(c.x);
  }
  return nb;
}

export function initialQueue(net: SmallNet): [number, number][] {
  const q: [number, number][] = [];
  for (const c of net.cons) q.push([c.x, c.y], [c.y, c.x]);
  return q;
}

/** Revisa el arco (i, j) sobre dominios como conjuntos de índices de valor. Devuelve los valores borrados. */
export function reviseNet(net: SmallNet, D: Set<number>[], i: number, j: number): number[] {
  const r = arcRel(net, i, j)!;
  const out: number[] = [];
  for (const a of D[i]) {
    let sup = false;
    for (const b of D[j])
      if (r(net.values[a], net.values[b])) {
        sup = true;
        break;
      }
    if (!sup) out.push(a);
  }
  return out;
}

/** AC-3 completo con una política de cola; devuelve dominios finales y revisiones. */
export function runPolicy(net: SmallNet, policy: 'fifo' | 'lifo'): { D: Set<number>[]; revisions: number } {
  const nb = netNeighbors(net);
  const D = net.names.map(() => new Set(net.values.map((_, k) => k)));
  const q = initialQueue(net);
  let revisions = 0;
  while (q.length) {
    const [i, j] = policy === 'fifo' ? q.shift()! : q.pop()!;
    revisions++;
    const rem = reviseNet(net, D, i, j);
    if (rem.length) {
      for (const a of rem) D[i].delete(a);
      if (!D[i].size) break;
      for (const k of nb[i]) if (k !== j && !q.some(([p, s]) => p === k && s === i)) q.push([k, i]);
    }
  }
  return { D, revisions };
}

/** Soluciones por fuerza bruta (redes pequeñas). */
export function bruteSolutions(net: SmallNet, D?: Set<number>[]): number[][] {
  const n = net.names.length;
  const doms = D ? D.map((s) => [...s]) : net.names.map(() => net.values.map((_, k) => k));
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (x: number) => {
    if (x === n) {
      out.push(cur.slice());
      return;
    }
    for (const a of doms[x]) {
      let ok = true;
      for (const c of net.cons) {
        const other = c.x === x ? c.y : c.y === x ? c.x : -1;
        if (other < 0 || other > x) continue;
        const va = net.values[a];
        const vb = net.values[cur[other]];
        if (!(c.x === x ? REL[c.r](va, vb) : REL[c.r](vb, va))) ok = false;
      }
      if (!ok) continue;
      cur[x] = a;
      rec(x + 1);
    }
  };
  rec(0);
  return out;
}

/**
 * Consistencia de camino (fuerte: arco + camino) sobre la red completa: R_ij ← R_ij ∩ (R_ik · D_k · R_kj) hasta el
 * punto fijo. Devuelve los pares permitidos que se borraron y si alguna relación quedó vacía.
 */
export function pathConsistency(net: SmallNet, D0: Set<number>[]): { removedPairs: number; empty: boolean; D: Set<number>[] } {
  const n = net.names.length;
  const m = net.values.length;
  const D = D0.map((s) => new Set(s));
  const R: boolean[][][][] = [];
  for (let i = 0; i < n; i++) {
    R.push([]);
    for (let j = 0; j < n; j++) {
      const r = i === j ? null : arcRel(net, i, j);
      R[i].push(Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => D[i].has(a) && D[j].has(b) && (r ? r(net.values[a], net.values[b]) : true))));
    }
  }
  const count = () => {
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) if (R[i][j][a][b]) c++;
    return c;
  };
  const before = count();
  let changed = true;
  let empty = false;
  while (changed && !empty) {
    changed = false;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        for (let a = 0; a < m; a++)
          for (let b = 0; b < m; b++) {
            if (!R[i][j][a][b]) continue;
            for (let k = 0; k < n; k++) {
              if (k === i || k === j) continue;
              let sup = false;
              for (let c = 0; c < m; c++)
                if (D[k].has(c) && R[i][k][a][c] && R[k][j][c][b]) {
                  sup = true;
                  break;
                }
              if (!sup) {
                R[i][j][a][b] = false;
                R[j][i][b][a] = false;
                changed = true;
                break;
              }
            }
          }
      }
    // dominios: un valor sin ningún par permitido con algún vecino desaparece
    for (let i = 0; i < n; i++)
      for (const a of [...D[i]])
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          if (!R[i][j][a].some(Boolean)) {
            D[i].delete(a);
            for (let k = 0; k < n; k++) if (k !== i) for (let b = 0; b < m; b++) {
              R[i][k][a][b] = false;
              R[k][i][b][a] = false;
            }
            changed = true;
            break;
          }
        }
    for (let i = 0; i < n; i++) if (!D[i].size) empty = true;
  }
  return { removedPairs: before - count(), empty, D };
}
