/*
  Motor STRIPS mínimo para los interactivos de m10-l20. Implementa lo mismo que las celdas de la lección
  (semántica STRIPS, h_max, h_add, h_FF con mejores soportes de h_add, h+ exacta, landmarks por encadenamiento
  hacia atrás y su heurística de recuento) sobre tareas ya instanciadas.
*/

export interface Action {
  id: number;
  name: string;
  pre: number[];
  add: number[];
  del: number[];
  cost: number;
}

export interface Task {
  atoms: string[];
  init: number[];
  goal: number[];
  actions: Action[];
  /** átomo -> acciones que lo tienen como precondición */
  consumers: number[][];
  /** átomo -> acciones que lo añaden */
  achievers: number[][];
}

export const INF = Number.POSITIVE_INFINITY;

export function makeTask(atoms: string[], init: string[], goal: string[], acts: { name: string; pre: string[]; add: string[]; del: string[]; cost?: number }[]): Task {
  const idx = new Map(atoms.map((a, i) => [a, i] as const));
  const id = (a: string) => {
    const i = idx.get(a);
    if (i === undefined) throw new Error(`átomo desconocido ${a}`);
    return i;
  };
  const actions: Action[] = acts.map((a, i) => {
    const add = a.add.map(id);
    return { id: i, name: a.name, pre: a.pre.map(id), add, del: a.del.map(id).filter((d) => !add.includes(d)), cost: a.cost ?? 1 };
  });
  return finishTask(atoms, init.map(id), goal.map(id), actions);
}

export function finishTask(atoms: string[], init: number[], goal: number[], actions: Action[]): Task {
  const consumers: number[][] = atoms.map(() => []);
  const achievers: number[][] = atoms.map(() => []);
  for (const a of actions) {
    for (const p of a.pre) consumers[p].push(a.id);
    for (const p of a.add) achievers[p].push(a.id);
  }
  return { atoms, init: [...init].sort((x, y) => x - y), goal, actions, consumers, achievers };
}

/* ---------------- estados ---------------- */

export type State = Uint8Array;
export const stateOf = (task: Task, atoms: number[]): State => {
  const s = new Uint8Array(task.atoms.length);
  for (const a of atoms) s[a] = 1;
  return s;
};
export const keyOf = (s: State) => {
  let k = '';
  for (let i = 0; i < s.length; i++) if (s[i]) k += i.toString(36) + '.';
  return k;
};
export const applicable = (a: Action, s: State) => a.pre.every((p) => s[p] === 1);
export function apply(a: Action, s: State): State {
  const t = new Uint8Array(s);
  for (const d of a.del) t[d] = 0;
  for (const p of a.add) t[p] = 1;
  return t;
}
export const isGoal = (task: Task, s: State) => task.goal.every((g) => s[g] === 1);
export const atomsOf = (s: State) => {
  const r: number[] = [];
  for (let i = 0; i < s.length; i++) if (s[i]) r.push(i);
  return r;
};

/* ---------------- montículo binario ---------------- */

export class Heap<T> {
  private a: { k: number[]; v: T }[] = [];
  get size() {
    return this.a.length;
  }
  private less(i: number, j: number) {
    const x = this.a[i].k, y = this.a[j].k;
    for (let t = 0; t < x.length; t++) if (x[t] !== y[t]) return x[t] < y[t];
    return false;
  }
  push(k: number[], v: T) {
    const a = this.a;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): { k: number[]; v: T } | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(l, m)) m = l;
        if (r < a.length && this.less(r, m)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

/* ---------------- heurísticas de la relajación de borrados ---------------- */

export interface RelaxedCosts {
  h: number;
  cost: number[];
  /** mejor soporte de cada átomo (índice de acción, −1 si está en s o es inalcanzable) */
  best: number[];
}

/** h_max (mode 'max') o h_add (mode 'add') por Dijkstra generalizado sobre átomos. */
export function relaxedCosts(task: Task, s: State, mode: 'max' | 'add'): RelaxedCosts {
  const n = task.atoms.length;
  const cost = new Array<number>(n).fill(INF);
  const best = new Array<number>(n).fill(-1);
  const done = new Uint8Array(n);
  const missing = task.actions.map((a) => a.pre.length);
  const acc = new Array<number>(task.actions.length).fill(0);
  const heap = new Heap<number>();
  for (let i = 0; i < n; i++)
    if (s[i]) {
      cost[i] = 0;
      heap.push([0, i], i);
    }
  const fire = (ai: number) => {
    const a = task.actions[ai];
    const c = a.cost + acc[ai];
    for (const q of a.add)
      if (c < cost[q]) {
        cost[q] = c;
        best[q] = ai;
        heap.push([c, q], q);
      }
  };
  for (const a of task.actions) if (a.pre.length === 0) fire(a.id);
  while (heap.size) {
    const { k, v: p } = heap.pop()!;
    if (done[p] || k[0] > cost[p]) continue;
    done[p] = 1;
    for (const ai of task.consumers[p]) {
      acc[ai] = mode === 'max' ? Math.max(acc[ai], cost[p]) : acc[ai] + cost[p];
      if (--missing[ai] === 0) fire(ai);
    }
  }
  let h = 0;
  for (const g of task.goal) h = mode === 'max' ? Math.max(h, cost[g]) : h + cost[g];
  return { h, cost, best };
}

/** Plan relajado de FF extraído hacia atrás con los mejores soportes de h_add (como Fast Downward). */
export function relaxedPlan(task: Task, s: State, rc?: RelaxedCosts): number[] | null {
  const r = rc ?? relaxedCosts(task, s, 'add');
  if (r.h === INF) return null;
  const plan = new Set<number>();
  const seen = new Uint8Array(task.atoms.length);
  const stack = [...task.goal];
  while (stack.length) {
    const p = stack.pop()!;
    if (s[p] || seen[p]) continue;
    seen[p] = 1;
    const a = r.best[p];
    if (!plan.has(a)) {
      plan.add(a);
      stack.push(...task.actions[a].pre);
    }
  }
  return [...plan];
}

export const hBlind = (task: Task, s: State) => (isGoal(task, s) ? 0 : 1);
export const hMax = (task: Task, s: State) => relaxedCosts(task, s, 'max').h;
export const hAdd = (task: Task, s: State) => relaxedCosts(task, s, 'add').h;
export function hFF(task: Task, s: State) {
  const rp = relaxedPlan(task, s);
  return rp === null ? INF : rp.reduce((t, a) => t + task.actions[a].cost, 0);
}

/** Valores tras k barridas de Bellman-Ford sobre los átomos (k = ∞ da el punto fijo). */
export function bellmanFordSweeps(task: Task, s: State, mode: 'max' | 'add', k: number): number[] {
  let cost = task.atoms.map((_, i) => (s[i] ? 0 : INF));
  for (let it = 0; it < k; it++) {
    const next = [...cost];
    let changed = false;
    for (const a of task.actions) {
      let c = 0;
      for (const p of a.pre) c = mode === 'max' ? Math.max(c, cost[p]) : c + cost[p];
      if (c === INF) continue;
      c += a.cost;
      for (const q of a.add)
        if (c < next[q]) {
          next[q] = c;
          changed = true;
        }
    }
    cost = next;
    if (!changed) break;
  }
  return cost;
}

/* ---------------- búsqueda ---------------- */

export type HFun = (task: Task, s: State) => number;

export interface SearchNode {
  key: string;
  parent: number; // índice del nodo padre en `nodes` (−1 la raíz)
  g: number;
  h: number;
  depth: number;
}

export interface SearchResult {
  plan: number[] | null;
  expanded: number;
  generated: number;
  evaluated: number;
  /** nodos expandidos en orden de expansión */
  nodes: SearchNode[];
  /** índices (en nodes) del camino del plan */
  path: number[];
  limitHit: boolean;
}

/** Mejor primero: A* (wg = 1) o voraz (wg = 0). Desempate: menor h, después orden de inserción. */
export function bestFirst(task: Task, h: HFun, wg: number, limit = 20000): SearchResult {
  const s0 = stateOf(task, task.init);
  const k0 = keyOf(s0);
  const gBest = new Map<string, number>([[k0, 0]]);
  const parentOf = new Map<string, { pk: string; a: number } | null>([[k0, null]]);
  const states = new Map<string, State>([[k0, s0]]);
  const closed = new Set<string>();
  const idxOf = new Map<string, number>(); // clave -> índice (última expansión) en nodes
  const nodes: SearchNode[] = [];
  const heap = new Heap<string>();
  const h0 = h(task, s0);
  let counter = 0, generated = 0, evaluated = 1;
  const hCache = new Map<string, number>([[k0, h0]]);
  if (h0 < INF) heap.push([h0, h0, counter++], k0);
  while (heap.size) {
    const { v: key } = heap.pop()!;
    if (closed.has(key)) continue;
    const s = states.get(key)!;
    const g = gBest.get(key)!;
    const par = parentOf.get(key)!;
    const pIdx = par ? idxOf.get(par.pk) ?? -1 : -1;
    closed.add(key);
    idxOf.set(key, nodes.length);
    nodes.push({ key, parent: pIdx, g, h: hCache.get(key)!, depth: pIdx >= 0 ? nodes[pIdx].depth + 1 : 0 });
    if (isGoal(task, s)) {
      const plan: number[] = [];
      let k: string = key;
      while (parentOf.get(k)) {
        const p = parentOf.get(k)!;
        plan.push(p.a);
        k = p.pk;
      }
      plan.reverse();
      const path: number[] = [nodes.length - 1];
      k = key;
      while (parentOf.get(k)) {
        k = parentOf.get(k)!.pk;
        path.push(idxOf.get(k)!);
      }
      return { plan, expanded: nodes.length, generated, evaluated, nodes, path: path.reverse(), limitHit: false };
    }
    if (nodes.length >= limit) return { plan: null, expanded: nodes.length, generated, evaluated, nodes, path: [], limitHit: true };
    for (const a of task.actions) {
      if (!applicable(a, s)) continue;
      const t = apply(a, s);
      const tk = keyOf(t);
      const gt = g + a.cost;
      generated++;
      const old = gBest.get(tk);
      if (old !== undefined && old <= gt) continue;
      if (closed.has(tk) && wg === 0) continue;
      if (closed.has(tk)) closed.delete(tk); // reapertura en A*
      gBest.set(tk, gt);
      parentOf.set(tk, { pk: key, a: a.id });
      states.set(tk, t);
      let ht = hCache.get(tk);
      if (ht === undefined) {
        ht = h(task, t);
        hCache.set(tk, ht);
        evaluated++;
      }
      if (ht < INF) heap.push([wg * gt + ht, ht, counter++], tk);
    }
  }
  return { plan: null, expanded: nodes.length, generated, evaluated, nodes, path: [], limitHit: false };
}

/** Coste óptimo por Dijkstra (tareas pequeñas). */
export function optimalCost(task: Task, s0: State, limit = 200000): number {
  const r = bestFirst({ ...task, init: atomsOf(s0) }, () => 0, 1, limit);
  return r.plan ? r.plan.reduce((t, a) => t + task.actions[a].cost, 0) : INF;
}

/** h+ exacta: A* con h_max sobre la tarea sin borrados. */
export function hPlus(task: Task, s: State): number {
  const rel = finishTask(task.atoms, atomsOf(s), task.goal, task.actions.map((a) => ({ ...a, del: [] })));
  const r = bestFirst(rel, hMax, 1, 200000);
  return r.plan ? r.plan.reduce((t, a) => t + task.actions[a].cost, 0) : INF;
}

/* ---------------- landmarks ---------------- */

export interface Landmarks {
  lms: number[];
  /** órdenes [q, p]: q tiene que ser cierto inmediatamente antes de que p se logre por primera vez */
  orders: [number, number][];
}

function reachableWithout(task: Task, s: State, banned: Set<number>): Uint8Array {
  const R = new Uint8Array(s);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of task.actions) {
      if (banned.has(a.id) || !a.pre.every((p) => R[p])) continue;
      for (const q of a.add)
        if (!R[q]) {
          R[q] = 1;
          changed = true;
        }
    }
  }
  return R;
}

/** Landmarks de hechos por encadenamiento hacia atrás: precondiciones comunes a todos los primeros logradores. */
export function findLandmarks(task: Task): Landmarks {
  const s0 = stateOf(task, task.init);
  const lms = new Set<number>(task.goal);
  const orders: [number, number][] = [];
  const pending = [...task.goal];
  while (pending.length) {
    const p = pending.pop()!;
    if (s0[p]) continue;
    const ach = task.achievers[p];
    const R = reachableWithout(task, s0, new Set(ach));
    const first = ach.filter((ai) => task.actions[ai].pre.every((q) => R[q]));
    if (!first.length) continue;
    let common = new Set(task.actions[first[0]].pre);
    for (const ai of first.slice(1)) common = new Set(task.actions[ai].pre.filter((q) => common.has(q)));
    for (const q of common) {
      orders.push([q, p]);
      if (!lms.has(q)) {
        lms.add(q);
        pending.push(q);
      }
    }
  }
  return { lms: [...lms].sort((a, b) => a - b), orders };
}

export function progressAccepted(L: Landmarks, accepted: Set<number>, s: State): Set<number> {
  const next = new Set(accepted);
  for (const l of L.lms) {
    if (accepted.has(l) || !s[l]) continue;
    if (L.orders.every(([q, p]) => p !== l || accepted.has(q))) next.add(l);
  }
  return next;
}

export function requiredAgain(task: Task, L: Landmarks, accepted: Set<number>, s: State): Set<number> {
  const r = new Set<number>();
  for (const l of accepted) {
    if (s[l]) continue;
    if (task.goal.includes(l) || L.orders.some(([q, p]) => q === l && !accepted.has(p))) r.add(l);
  }
  return r;
}

/* ---------------- dominios de los interactivos ---------------- */

/** Mundo de bloques con 4 operadores (pick-up, put-down, stack, unstack), sin stack(x, x). */
export function blocksTask(n: number, init: string[][], goal: string[][]): Task {
  const B = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
  const atoms: string[] = ['handempty'];
  for (const x of B) atoms.push(`ontable ${x}`, `clear ${x}`, `holding ${x}`);
  for (const x of B) for (const y of B) if (x !== y) atoms.push(`on ${x} ${y}`);
  const acts: { name: string; pre: string[]; add: string[]; del: string[] }[] = [];
  for (const x of B) {
    acts.push({ name: `pick-up ${x}`, pre: [`clear ${x}`, `ontable ${x}`, 'handempty'], add: [`holding ${x}`], del: [`ontable ${x}`, `clear ${x}`, 'handempty'] });
    acts.push({ name: `put-down ${x}`, pre: [`holding ${x}`], add: [`clear ${x}`, 'handempty', `ontable ${x}`], del: [`holding ${x}`] });
  }
  for (const x of B)
    for (const y of B) {
      if (x === y) continue;
      acts.push({ name: `stack ${x} ${y}`, pre: [`holding ${x}`, `clear ${y}`], add: [`clear ${x}`, 'handempty', `on ${x} ${y}`], del: [`holding ${x}`, `clear ${y}`] });
      acts.push({ name: `unstack ${x} ${y}`, pre: [`on ${x} ${y}`, `clear ${x}`, 'handempty'], add: [`holding ${x}`, `clear ${y}`], del: [`on ${x} ${y}`, `clear ${x}`, 'handempty'] });
    }
  const facts = (towers: string[][], withClear: boolean) => {
    const f: string[] = [];
    for (const t of towers) {
      if (!t.length) continue;
      f.push(`ontable ${t[0]}`);
      for (let i = 1; i < t.length; i++) f.push(`on ${t[i]} ${t[i - 1]}`);
      if (withClear) f.push(`clear ${t[t.length - 1]}`);
    }
    return f;
  };
  return makeTask(atoms, [...facts(init, true), 'handempty'], facts(goal, false), acts);
}

/** Torres de bloques a partir de un estado del mundo de bloques. */
export function towersOf(task: Task, s: State): { towers: string[][]; holding: string | null } {
  const on = new Map<string, string>();
  const base: string[] = [];
  let holding: string | null = null;
  for (const i of atomsOf(s)) {
    const p = task.atoms[i].split(' ');
    if (p[0] === 'on') on.set(p[2], p[1]);
    else if (p[0] === 'ontable') base.push(p[1]);
    else if (p[0] === 'holding') holding = p[1];
  }
  const towers = base.sort().map((b) => {
    const t = [b];
    while (on.has(t[t.length - 1])) t.push(on.get(t[t.length - 1])!);
    return t;
  });
  return { towers, holding };
}

/** Reparto con un camión sobre una carretera en línea. */
export interface DeliverySpec {
  places: string[]; // en línea: carretera entre consecutivos
  truckAt: string;
  packages: { name: string; from: string; to: string }[];
  truckBack?: string | null; // meta adicional: el camión vuelve a este lugar
}

export function deliveryTask(spec: DeliverySpec, costs?: Record<string, number>): Task {
  const { places, packages } = spec;
  const atoms: string[] = [];
  for (const l of places) atoms.push(`t:${l}`);
  for (const p of packages) {
    for (const l of places) atoms.push(`${p.name}:${l}`);
    atoms.push(`${p.name}:t`);
  }
  const acts: { name: string; pre: string[]; add: string[]; del: string[]; cost?: number }[] = [];
  for (let i = 0; i < places.length; i++)
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= places.length) continue;
      const a = places[i], b = places[j];
      const name = `conducir ${a}→${b}`;
      acts.push({ name, pre: [`t:${a}`], add: [`t:${b}`], del: [`t:${a}`], cost: costs?.[name] ?? 1 });
    }
  for (const p of packages)
    for (const l of places) {
      const c = `cargar ${p.name} ${l}`;
      acts.push({ name: c, pre: [`t:${l}`, `${p.name}:${l}`], add: [`${p.name}:t`], del: [`${p.name}:${l}`], cost: costs?.[c] ?? 1 });
      const d = `descargar ${p.name} ${l}`;
      acts.push({ name: d, pre: [`t:${l}`, `${p.name}:t`], add: [`${p.name}:${l}`], del: [`${p.name}:t`], cost: costs?.[d] ?? 1 });
    }
  const init = [`t:${spec.truckAt}`, ...packages.map((p) => `${p.name}:${p.from}`)];
  const goal = [...packages.map((p) => `${p.name}:${p.to}`), ...(spec.truckBack ? [`t:${spec.truckBack}`] : [])];
  return makeTask(atoms, init, goal, acts);
}

/** Capas del grafo de planificación relajado: primera capa de cada átomo y de cada acción (hasta lograr la meta). */
export function rpgLayers(task: Task, s: State): { atomLayer: number[]; actionLayer: number[]; depth: number } {
  const atomLayer: number[] = task.atoms.map((_, i) => (s[i] ? 0 : -1));
  const actionLayer = task.actions.map(() => -1);
  let k = 0;
  const goalDone = () => task.goal.every((g) => atomLayer[g] >= 0);
  while (!goalDone()) {
    let any = false;
    for (const a of task.actions) {
      if (actionLayer[a.id] >= 0 || !a.pre.every((p) => atomLayer[p] >= 0 && atomLayer[p] <= k)) continue;
      actionLayer[a.id] = k;
      for (const q of a.add)
        if (atomLayer[q] < 0) {
          atomLayer[q] = k + 1;
          any = true;
        }
    }
    if (!any) break;
    k++;
  }
  return { atomLayer, actionLayer, depth: k };
}
