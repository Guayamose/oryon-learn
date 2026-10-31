/*
  Utilidades de los interactivos de m08-l30 (afrontar la NP-dificultad).
  - Mochila 0/1: generador de instancias reproducible y ramificación y poda instrumentada (registro de cada nodo).
  - Vertex cover: grafo de ejemplo con concentradores, reglas de Buss paso a paso y árbol de búsqueda acotado.
  Todo es determinista: el servidor y el navegador calculan lo mismo.
*/
import { rng } from '@/widgets/kit';

export const px = (x: number) => Math.round(x * 100) / 100;

/** Entero con separador de miles fino (como en el texto de la lección). */
export const thousands = (n: number) => {
  const s = String(Math.round(n));
  return s.length <= 3 ? s : s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

/* ------------------------------------------------------------------ */
/* Mochila 0/1                                                         */
/* ------------------------------------------------------------------ */

export interface Knap {
  w: number[];
  v: number[];
  C: number;
}

/** Valores ligeramente correlados con los pesos (las instancias fáciles de verdad no enseñan nada). */
export function makeKnapsack(seed: number, n: number): Knap {
  const r = rng(seed);
  const w: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < n; i++) {
    const wi = r.int(10, 40);
    w.push(wi);
    v.push(wi + r.int(-3, 10));
  }
  const C = Math.floor(w.reduce((a, b) => a + b, 0) / 2);
  return { w, v, C };
}

export type BoundKind = 'none' | 'triv' | 'frac';
export type OrderKind = 'orig' | 'dens';
export type StratKind = 'dfs' | 'best';
export type NodeKind = 'expand' | 'prune' | 'infeasible' | 'leaf' | 'improve';

export interface BBEvent {
  id: number;
  parent: number;
  depth: number;
  /** posición dentro de su nivel: hijo «tomar» a la izquierda (bit 0), «dejar» a la derecha (bit 1) */
  slot: number;
  /** decisión que llevó a este nodo: 1 tomar, 0 dejar, −1 en la raíz */
  take: number;
  V: number;
  W: number;
  bound: number;
  kind: NodeKind;
  /** mejor valor conocido tras procesar el nodo */
  best: number;
}

/** Orden por densidad v/w decreciente; a igualdad, por índice. */
export function densityOrder(k: Knap) {
  return k.w.map((_, i) => i).sort((a, b) => k.v[b] / k.w[b] - k.v[a] / k.w[a] || a - b);
}

/** Relajación lineal (mochila fraccionaria) de los objetos que aún no se han decidido. */
export function fracFill(k: Knap, free: boolean[], cap: number) {
  const parts: { i: number; frac: number }[] = [];
  let gain = 0;
  let c = cap;
  for (const i of densityOrder(k)) {
    if (!free[i]) continue;
    if (k.w[i] <= c) {
      parts.push({ i, frac: 1 });
      gain += k.v[i];
      c -= k.w[i];
    } else {
      if (c > 0) {
        parts.push({ i, frac: c / k.w[i] });
        gain += (k.v[i] * c) / k.w[i];
      }
      break;
    }
  }
  return { parts, gain };
}

class Heap<T> {
  private a: T[] = [];
  constructor(private less: (x: T, y: T) => boolean) {}
  get size() {
    return this.a.length;
  }
  push(x: T) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): T {
    const a = this.a;
    const top = a[0];
    const last = a.pop() as T;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

interface Pending {
  parent: number;
  depth: number;
  slot: number;
  take: number;
  V: number;
  W: number;
  key: number;
  seq: number;
}

/**
 * Ramificación y poda para la mochila 0/1 con registro de cada nodo visitado.
 * Poda por inviabilidad (peso > C) y, si hay cota, cuando ⌊cota⌋ ≤ mejor (los valores son enteros).
 * En profundidad se explora primero el hijo «tomar»; en «mejor primero», el de mayor cota.
 */
export function branchAndBound(k: Knap, bound: BoundKind, order: OrderKind, strat: StratKind) {
  const n = k.w.length;
  const dens = densityOrder(k);
  const perm = order === 'dens' ? dens : k.w.map((_, i) => i);
  const pos = new Array(n).fill(0);
  perm.forEach((i, p) => (pos[i] = p));
  const sufV = new Array(n + 1).fill(0);
  for (let d = n - 1; d >= 0; d--) sufV[d] = sufV[d + 1] + k.v[perm[d]];

  const bnd = (d: number, V: number, W: number) => {
    if (bound === 'none') return Infinity;
    if (bound === 'triv') return V + sufV[d];
    let cap = k.C - W;
    let b = V;
    for (const i of dens) {
      if (pos[i] < d) continue;
      if (k.w[i] <= cap) {
        b += k.v[i];
        cap -= k.w[i];
      } else {
        b += (k.v[i] * cap) / k.w[i];
        break;
      }
    }
    return b;
  };

  const events: BBEvent[] = [];
  let best = 0;
  let seq = 0;
  const stack: Pending[] = [];
  const heap = new Heap<Pending>((x, y) => (x.key !== y.key ? x.key > y.key : x.depth !== y.depth ? x.depth > y.depth : x.seq < y.seq));
  const push = (p: Omit<Pending, 'key' | 'seq'>) => {
    const key = p.W <= k.C ? bnd(p.depth, p.V, p.W) : -Infinity;
    const item = { ...p, key, seq: seq++ };
    if (strat === 'dfs') stack.push(item);
    else heap.push(item);
  };
  push({ parent: -1, depth: 0, slot: 0, take: -1, V: 0, W: 0 });
  const LIMIT = 70000;
  while ((strat === 'dfs' ? stack.length : heap.size) && events.length < LIMIT) {
    const p = strat === 'dfs' ? (stack.pop() as Pending) : heap.pop();
    const id = events.length;
    const base = { id, parent: p.parent, depth: p.depth, slot: p.slot, take: p.take, V: p.V, W: p.W };
    if (p.W > k.C) {
      events.push({ ...base, bound: -Infinity, kind: 'infeasible', best });
      continue;
    }
    const b = bnd(p.depth, p.V, p.W);
    if (bound !== 'none' && Math.floor(b + 1e-9) <= best) {
      events.push({ ...base, bound: b, kind: 'prune', best });
      continue;
    }
    if (p.depth === n) {
      if (p.V > best) {
        best = p.V;
        events.push({ ...base, bound: b, kind: 'improve', best });
      } else events.push({ ...base, bound: b, kind: 'leaf', best });
      continue;
    }
    events.push({ ...base, bound: b, kind: 'expand', best });
    const i = perm[p.depth];
    // se apila primero «dejar» para que «tomar» salga antes de la pila
    push({ parent: id, depth: p.depth + 1, slot: 2 * p.slot + 1, take: 0, V: p.V, W: p.W });
    push({ parent: id, depth: p.depth + 1, slot: 2 * p.slot, take: 1, V: p.V + k.v[i], W: p.W + k.w[i] });
  }
  return { events, best, perm };
}

/** Óptimo exacto por programación dinámica sobre la capacidad (referencia). */
export function knapsackDP(k: Knap) {
  const f = new Array(k.C + 1).fill(0);
  for (let i = 0; i < k.w.length; i++) for (let c = k.C; c >= k.w[i]; c--) f[c] = Math.max(f[c], f[c - k.w[i]] + k.v[i]);
  return f[k.C];
}

/** Decisiones (objeto → 1 tomado, 0 dejado) en el camino de la raíz al nodo id. */
export function decisionsOf(events: BBEvent[], id: number, perm: number[]) {
  const dec = new Map<number, number>();
  let e = events[id];
  while (e && e.parent >= 0) {
    dec.set(perm[e.depth - 1], e.take);
    e = events[e.parent];
  }
  return dec;
}

/* ------------------------------------------------------------------ */
/* Vertex cover: reglas de Buss y árbol de búsqueda                    */
/* ------------------------------------------------------------------ */

export type VKind = 'hub' | 'leaf' | 'core' | 'iso';
export interface VCGraph {
  names: string[];
  kind: VKind[];
  edges: [number, number][];
  /** para las hojas: su concentrador */
  owner: number[];
}

const HUB_LEAVES = [12, 11, 10, 7];

/** Cuatro concentradores con hojas colgantes, un núcleo (C5 y un triángulo) y tres vértices aislados. */
export function buildVCGraph(): VCGraph {
  const names: string[] = [];
  const kind: VKind[] = [];
  const owner: number[] = [];
  const edges: [number, number][] = [];
  const add = (name: string, k: VKind, o = -1) => {
    names.push(name);
    kind.push(k);
    owner.push(o);
    return names.length - 1;
  };
  const hubs = HUB_LEAVES.map((_, h) => add(`h${h + 1}`, 'hub'));
  HUB_LEAVES.forEach((cnt, h) => {
    for (let j = 0; j < cnt; j++) {
      const l = add('', 'leaf', hubs[h]);
      edges.push([hubs[h], l]);
    }
  });
  const c5 = ['a', 'b', 'c', 'd', 'e'].map((s) => add(s, 'core'));
  for (let i = 0; i < 5; i++) edges.push([c5[i], c5[(i + 1) % 5]]);
  const tri = ['x', 'y', 'z'].map((s) => add(s, 'core'));
  edges.push([tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]);
  for (let i = 0; i < 3; i++) add('', 'iso');
  return { names, kind, edges, owner };
}

export type P2 = [number, number];

/** Posiciones en píxeles para un lienzo W×H. En pantallas estrechas, los concentradores van arriba y abajo. */
export function layoutVC(g: VCGraph, W: number, H: number, narrow: boolean): P2[] {
  const P: P2[] = new Array(g.names.length);
  const hubC: P2[] = narrow
    ? [
        [0.24, 0.13],
        [0.76, 0.13],
        [0.24, 0.87],
        [0.76, 0.87],
      ].map(([x, y]) => [x * W, y * H] as P2)
    : [
        [0.13, 0.25],
        [0.87, 0.25],
        [0.13, 0.75],
        [0.87, 0.75],
      ].map(([x, y]) => [x * W, y * H] as P2);
  const R = narrow ? Math.min(46, W * 0.17) : Math.min(58, H * 0.19);
  let hubIdx = 0;
  const leafCount = new Map<number, number>();
  g.names.forEach((_, i) => {
    if (g.kind[i] === 'hub') P[i] = hubC[hubIdx++];
  });
  g.names.forEach((_, i) => {
    if (g.kind[i] !== 'leaf') return;
    const h = g.owner[i];
    const tot = g.owner.filter((o) => o === h).length;
    const j = leafCount.get(h) ?? 0;
    leafCount.set(h, j + 1);
    const a = -Math.PI / 2 + (2 * Math.PI * j) / tot;
    P[i] = [P[h][0] + R * Math.cos(a), P[h][1] + R * Math.sin(a)];
  });
  // núcleo: pentágono a la izquierda y triángulo a la derecha (en estrecho, arriba y abajo)
  const cx = W / 2;
  const cy = H / 2;
  const r5 = narrow ? Math.min(44, W * 0.13) : Math.min(46, H * 0.14);
  const c5c: P2 = narrow ? [cx, cy - r5 * 1.25] : [cx - r5 * 1.35, cy];
  const t3c: P2 = narrow ? [cx, cy + r5 * 1.35] : [cx + r5 * 1.35, cy];
  let ci = 0;
  let ti = 0;
  let ii = 0;
  const isoPos: P2[] = narrow
    ? [
        [0.5 * W, 0.08 * H],
        [0.08 * W, 0.5 * H],
        [0.92 * W, 0.5 * H],
      ]
    : [
        [0.5 * W, 0.1 * H],
        [0.36 * W, 0.92 * H],
        [0.64 * W, 0.92 * H],
      ];
  g.names.forEach((nm, i) => {
    if (g.kind[i] === 'core') {
      if (['a', 'b', 'c', 'd', 'e'].includes(nm)) {
        const a = -Math.PI / 2 + (2 * Math.PI * ci++) / 5;
        P[i] = [c5c[0] + r5 * Math.cos(a), c5c[1] + r5 * Math.sin(a)];
      } else {
        const a = -Math.PI / 2 + (2 * Math.PI * ti++) / 3;
        P[i] = [t3c[0] + r5 * 0.8 * Math.cos(a), t3c[1] + r5 * 0.8 * Math.sin(a)];
      }
    }
    if (g.kind[i] === 'iso') P[i] = isoPos[ii++];
  });
  return P.map(([x, y]) => [px(x), px(y)] as P2);
}

export type VCStep =
  | { type: 'start' }
  | { type: 'high'; v: number; deg: number; k: number }
  | { type: 'iso'; vs: number[] }
  | { type: 'neg' }
  | { type: 'check'; m: number; k: number; ok: boolean; nv: number }
  | { type: 'node'; id: number; parent: number; depth: number; slot: number; pick: number; k: number; status: 'branch' | 'fail' | 'success' | 'root' }
  | { type: 'done'; yes: boolean; cover: number[] };

/** Estado acumulado tras cada paso: vértices vivos, recubrimiento forzado y parámetro restante. */
export interface VCState {
  alive: boolean[];
  forced: number[];
  k: number;
}

export function bussAndSearch(g: VCGraph, k0: number) {
  const nV = g.names.length;
  const alive = new Array(nV).fill(true);
  const forced: number[] = [];
  let k = k0;
  const steps: VCStep[] = [{ type: 'start' }];
  const states: VCState[] = [{ alive: alive.slice(), forced: [], k }];
  const record = (s: VCStep) => {
    steps.push(s);
    states.push({ alive: alive.slice(), forced: forced.slice(), k });
  };
  const deg = () => {
    const d = new Array(nV).fill(0);
    for (const [u, v] of g.edges) if (alive[u] && alive[v]) (d[u]++, d[v]++);
    return d;
  };
  let no = false;
  for (;;) {
    const d = deg();
    let hi = -1;
    for (let v = 0; v < nV; v++) if (alive[v] && d[v] > k && (hi < 0 || d[v] > d[hi])) hi = v;
    if (hi >= 0) {
      alive[hi] = false;
      forced.push(hi);
      k -= 1;
      record({ type: 'high', v: hi, deg: d[hi], k });
      if (k < 0) {
        no = true;
        record({ type: 'neg' });
        break;
      }
      continue;
    }
    const iso = [];
    for (let v = 0; v < nV; v++) if (alive[v] && d[v] === 0) iso.push(v);
    if (iso.length) {
      for (const v of iso) alive[v] = false;
      record({ type: 'iso', vs: iso });
      continue;
    }
    break;
  }
  const kernelEdges = g.edges.filter(([u, v]) => alive[u] && alive[v]);
  const nv = alive.filter(Boolean).length;
  let cover: number[] = [];
  if (!no) {
    const ok = kernelEdges.length <= k * k;
    record({ type: 'check', m: kernelEdges.length, k, ok, nv });
    if (!ok) no = true;
    else {
      // árbol de búsqueda: toma la primera arista sin cubrir (u, v) y ramifica con u y después con v
      let ids = 0;
      let found: number[] | null = null;
      const rec = (chosen: number[], kk: number, parent: number, depth: number, slot: number, pick: number) => {
        const id = ids++;
        const left = kernelEdges.filter(([u, v]) => !chosen.includes(u) && !chosen.includes(v));
        const status = left.length === 0 ? 'success' : kk === 0 ? 'fail' : parent < 0 ? 'root' : 'branch';
        record({ type: 'node', id, parent, depth, slot, pick, k: kk, status });
        if (status === 'success') {
          found = chosen;
          return true;
        }
        if (status === 'fail') return false;
        const [u, v] = left[0];
        if (rec([...chosen, u], kk - 1, id, depth + 1, 2 * slot, u)) return true;
        return rec([...chosen, v], kk - 1, id, depth + 1, 2 * slot + 1, v);
      };
      rec([], k, -1, 0, 0, -1);
      if (found) cover = [...forced, ...(found as number[])];
      else no = true;
    }
  }
  record({ type: 'done', yes: !no, cover });
  return { steps, states, kernelEdges, nv };
}
