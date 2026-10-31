/*
  Utilidades compartidas por los interactivos de m08-l21 (flujo máximo y corte mínimo).
  Todo es puro (sin React) y determinista, para que servidor y navegador calculen lo mismo y para poder contrastarlo
  con las celdas de Python de la lección. Convenciones:
  - Una red es una lista de aristas dirigidas (u, v, c) sin pares antiparalelos; el flujo se guarda por arista, f[i].
  - Un arco residual es (i, dir): dir = +1 recorre la arista i hacia delante con capacidad c − f; dir = −1 la recorre
    al revés (de v a u) con capacidad f. Es la misma pareja e, e ^ 1 de las celdas de Python.
  - El orden de adyacencia de cada vértice es el de la lista de aristas, con los arcos directos e inversos intercalados
    por índice de arista, igual que al insertar las aristas emparejadas en Python.
*/

import { rng } from '@/widgets/kit/math';

/** Coordenada de SVG redondeada a centésimas: servidor y navegador coinciden. */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico; enteros sin decimales. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const v = Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  const s = Number.isInteger(v) ? String(v) : v.toFixed(digits);
  return s.replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Redes                                                               */
/* ------------------------------------------------------------------ */

export type Edge = [number, number, number];

export interface Net {
  names: string[];
  /** posiciones normalizadas en [0, 1] × [0, 1] (y hacia abajo) */
  pos: [number, number][];
  edges: Edge[];
  s: number;
  t: number;
  /** capacidad máxima del deslizador al editar */
  capMax: number;
}

/** Red mínima en la que el camino voraz s→a→b→t bloquea todo si no hay aristas inversas. */
export const DIAMOND: Net = {
  names: ['s', 'a', 'b', 't'],
  pos: [
    [0, 0.5],
    [0.5, 0],
    [0.5, 1],
    [1, 0.5],
  ],
  edges: [
    [0, 1, 2],
    [0, 2, 2],
    [1, 2, 2],
    [1, 3, 2],
    [2, 3, 2],
  ],
  s: 0,
  t: 3,
  capMax: 20,
};

/** La red clásica de Cormen, Leiserson, Rivest y Stein (3.ª ed.): flujo máximo 23. */
export const CLRS: Net = {
  names: ['s', 'v₁', 'v₂', 'v₃', 'v₄', 't'],
  pos: [
    [0, 0.5],
    [0.33, 0],
    [0.33, 1],
    [0.67, 0],
    [0.67, 1],
    [1, 0.5],
  ],
  edges: [
    [0, 1, 16],
    [0, 2, 13],
    [2, 1, 4],
    [1, 3, 12],
    [3, 2, 9],
    [2, 4, 14],
    [4, 3, 7],
    [3, 5, 20],
    [4, 5, 4],
  ],
  s: 0,
  t: 5,
  capMax: 30,
};

/** Trampa para caminos mal elegidos: con el peor camino hacen falta 2C aumentos; con BFS, 2. */
export const trapNet = (C: number): Net => ({
  names: ['s', 'a', 'b', 't'],
  pos: [
    [0, 0.5],
    [0.5, 0],
    [0.5, 1],
    [1, 0.5],
  ],
  edges: [
    [0, 1, C],
    [0, 2, C],
    [1, 2, 1],
    [1, 3, C],
    [2, 3, C],
  ],
  s: 0,
  t: 3,
  capMax: 50,
});

/** Red de 10 vértices para Dinic: cuatro fases con distancias 3, 4, 5 y 8; flujo máximo 13. */
export const DINIC_NET: Net = {
  names: ['s', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 't'],
  pos: [
    [0, 0.5],
    [0.2, 0],
    [0.4, 0],
    [0.6, 0],
    [0.8, 0],
    [0.2, 1],
    [0.4, 1],
    [0.6, 1],
    [0.8, 1],
    [1, 0.5],
  ],
  edges: [
    [0, 1, 7],
    [0, 5, 8],
    [4, 9, 9],
    [8, 9, 3],
    [0, 2, 3],
    [7, 9, 6],
    [1, 2, 1],
    [2, 3, 3],
    [3, 4, 5],
    [5, 6, 4],
    [6, 7, 8],
    [7, 8, 8],
    [1, 5, 2],
    [6, 2, 6],
    [5, 2, 5],
    [2, 7, 6],
    [8, 3, 1],
  ],
  s: 0,
  t: 9,
  capMax: 10,
};

/** Emparejamiento bipartito como red unitaria: 4 + 4 vértices. */
export const BIPARTITE_NET: Net = {
  names: ['s', 'L₁', 'L₂', 'L₃', 'L₄', 'R₁', 'R₂', 'R₃', 'R₄', 't'],
  pos: [
    [0, 0.5],
    [0.33, 0],
    [0.33, 0.333],
    [0.33, 0.667],
    [0.33, 1],
    [0.67, 0],
    [0.67, 0.333],
    [0.67, 0.667],
    [0.67, 1],
    [1, 0.5],
  ],
  edges: [
    [0, 1, 1],
    [0, 2, 1],
    [0, 3, 1],
    [0, 4, 1],
    [1, 5, 1],
    [1, 6, 1],
    [2, 5, 1],
    [3, 6, 1],
    [3, 7, 1],
    [4, 7, 1],
    [4, 8, 1],
    [5, 9, 1],
    [6, 9, 1],
    [7, 9, 1],
    [8, 9, 1],
  ],
  s: 0,
  t: 9,
  capMax: 1,
};

/* ------------------------------------------------------------------ */
/* Grafo residual                                                      */
/* ------------------------------------------------------------------ */

export interface Arc {
  i: number; // arista
  dir: 1 | -1;
  from: number;
  to: number;
  r: number; // capacidad residual
}

export const arcOf = (net: Net, caps: number[], f: number[], i: number, dir: 1 | -1): Arc => {
  const [u, v] = net.edges[i];
  return dir === 1 ? { i, dir, from: u, to: v, r: caps[i] - f[i] } : { i, dir, from: v, to: u, r: f[i] };
};

/** Adyacencia residual en el orden de las celdas de Python: por índice de arista, directo o inverso. */
export function adjacency(net: Net): { i: number; dir: 1 | -1 }[][] {
  const adj: { i: number; dir: 1 | -1 }[][] = net.names.map(() => []);
  net.edges.forEach(([u, v], i) => {
    adj[u].push({ i, dir: 1 });
    adj[v].push({ i, dir: -1 });
  });
  return adj;
}

/** Arcos residuales con capacidad positiva que salen de cada vértice. */
export function residualOut(net: Net, caps: number[], f: number[]): Arc[][] {
  return adjacency(net).map((list) => list.map(({ i, dir }) => arcOf(net, caps, f, i, dir)).filter((a) => a.r > 1e-12));
}

export const bottleneck = (path: Arc[]) => (path.length ? Math.min(...path.map((a) => a.r)) : 0);

export function augment(f: number[], path: Arc[], delta: number): number[] {
  const g = f.slice();
  for (const a of path) g[a.i] += a.dir * delta;
  return g;
}

export const flowValue = (net: Net, f: number[]) =>
  net.edges.reduce((acc, [u, v], i) => acc + (u === net.s ? f[i] : 0) - (v === net.s ? f[i] : 0), 0);

/** Camino más corto (en aristas) en el residual: el de Edmonds-Karp. */
export function bfsPath(net: Net, caps: number[], f: number[]): Arc[] | null {
  const out = residualOut(net, caps, f);
  const prev: (Arc | null)[] = net.names.map(() => null);
  const seen = net.names.map(() => false);
  seen[net.s] = true;
  const q = [net.s];
  while (q.length) {
    const u = q.shift()!;
    for (const a of out[u]) {
      if (seen[a.to]) continue;
      seen[a.to] = true;
      prev[a.to] = a;
      if (a.to === net.t) {
        const path: Arc[] = [];
        let v = net.t;
        while (v !== net.s) {
          const p = prev[v]!;
          path.push(p);
          v = p.from;
        }
        return path.reverse();
      }
      q.push(a.to);
    }
  }
  return null;
}

/** Todos los caminos simples s-t del residual (redes pequeñas). */
export function allPaths(net: Net, caps: number[], f: number[], limit = 4000): Arc[][] {
  const out = residualOut(net, caps, f);
  const res: Arc[][] = [];
  const onPath = net.names.map(() => false);
  const stack: Arc[] = [];
  const go = (u: number) => {
    if (res.length >= limit) return;
    if (u === net.t) {
      res.push(stack.slice());
      return;
    }
    onPath[u] = true;
    for (const a of out[u]) {
      if (onPath[a.to]) continue;
      stack.push(a);
      go(a.to);
      stack.pop();
    }
    onPath[u] = false;
  };
  go(net.s);
  return res;
}

export type Strategy = 'user' | 'bfs' | 'fat' | 'worst';

/** Camino según la estrategia: BFS, el de mayor cuello o el «peor» (menor cuello y, a igualdad, más largo). */
export function pickPath(net: Net, caps: number[], f: number[], strategy: Strategy): Arc[] | null {
  if (strategy === 'bfs' || strategy === 'user') return bfsPath(net, caps, f);
  const paths = allPaths(net, caps, f);
  if (!paths.length) return null;
  let best = paths[0];
  for (const p of paths) {
    const b = bottleneck(p);
    const bb = bottleneck(best);
    if (strategy === 'fat' ? b > bb || (b === bb && p.length < best.length) : b < bb || (b === bb && p.length > best.length)) best = p;
  }
  return best;
}

/** Vértices alcanzables desde s en el residual. */
export function reachable(net: Net, caps: number[], f: number[]): boolean[] {
  const out = residualOut(net, caps, f);
  const seen = net.names.map(() => false);
  seen[net.s] = true;
  const st = [net.s];
  while (st.length) {
    const u = st.pop()!;
    for (const a of out[u]) if (!seen[a.to]) (seen[a.to] = true), st.push(a.to);
  }
  return seen;
}

export const cutCapacity = (net: Net, caps: number[], S: boolean[]) =>
  net.edges.reduce((acc, [u, v], i) => acc + (S[u] && !S[v] ? caps[i] : 0), 0);

/** Corte mínimo por fuerza bruta sobre los 2^(n−2) cortes (redes de hasta ~12 vértices). */
export function minCutBrute(net: Net, caps: number[]): { value: number; count: number } {
  const inner = net.names.map((_, i) => i).filter((i) => i !== net.s && i !== net.t);
  let best = Infinity;
  let count = 0;
  for (let mask = 0; mask < 1 << inner.length; mask++) {
    const S = net.names.map(() => false);
    S[net.s] = true;
    inner.forEach((v, k) => {
      if (mask & (1 << k)) S[v] = true;
    });
    const c = cutCapacity(net, caps, S);
    if (c < best - 1e-9) {
      best = c;
      count = 1;
    } else if (Math.abs(c - best) < 1e-9) count++;
  }
  return { value: best, count };
}

/* ------------------------------------------------------------------ */
/* Traza de Dinic                                                      */
/* ------------------------------------------------------------------ */

export type DinicKind = 'start' | 'bfs' | 'augment' | 'retreat' | 'blocked' | 'done';

export interface DinicFrame {
  kind: DinicKind;
  phase: number;
  level: number[]; // −1: sin nivel
  dead: boolean[];
  f: number[];
  ptr: number[]; // índice en la adyacencia de cada vértice
  path: Arc[]; // camino aumentado en este paso
  delta: number;
  vertex: number; // vértice abandonado en un retroceso
  dists: number[]; // distancia s-t de cada fase hasta ahora
  augs: number[]; // aumentos de cada fase
  flow: number;
  scans: number; // avances de puntero acumulados
}

/**
 * Dinic con punteros de arista actual. El DFS es iterativo y la traza guarda un fotograma por BFS, por aumento y por
 * retroceso. Un vértice sin salida se marca muerto (nivel −1 en la fase) y su padre avanza el puntero.
 */
export function dinicTrace(net: Net): DinicFrame[] {
  const n = net.names.length;
  const caps = net.edges.map((e) => e[2]);
  const adj = adjacency(net);
  let f = net.edges.map(() => 0);
  const frames: DinicFrame[] = [];
  const dists: number[] = [];
  const augs: number[] = [];
  let flow = 0;
  let scans = 0;
  const empty = () => net.names.map(() => false);
  const push = (fr: Partial<DinicFrame> & { kind: DinicKind }, level: number[], dead: boolean[], ptr: number[], phase: number) =>
    frames.push({
      phase,
      level: level.slice(),
      dead: dead.slice(),
      f: f.slice(),
      ptr: ptr.slice(),
      path: [],
      delta: 0,
      vertex: -1,
      dists: dists.slice(),
      augs: augs.slice(),
      flow,
      scans,
      ...fr,
    });
  push({ kind: 'start' }, net.names.map(() => -1), empty(), net.names.map(() => 0), 0);
  let phase = 0;
  for (;;) {
    // BFS de niveles
    const level = net.names.map(() => -1);
    level[net.s] = 0;
    const q = [net.s];
    while (q.length) {
      const u = q.shift()!;
      for (const { i, dir } of adj[u]) {
        const a = arcOf(net, caps, f, i, dir);
        if (a.r > 0 && level[a.to] < 0) {
          level[a.to] = level[u] + 1;
          q.push(a.to);
        }
      }
    }
    if (level[net.t] < 0) {
      push({ kind: 'done' }, level, empty(), net.names.map(() => 0), phase);
      break;
    }
    phase++;
    dists.push(level[net.t]);
    augs.push(0);
    const ptr = net.names.map(() => 0);
    const dead = empty();
    push({ kind: 'bfs' }, level, dead, ptr, phase);
    // flujo bloqueante
    for (;;) {
      const stack: Arc[] = [];
      let u = net.s;
      let reached = false;
      for (;;) {
        if (u === net.t) {
          reached = true;
          break;
        }
        let advanced = false;
        while (ptr[u] < adj[u].length) {
          const { i, dir } = adj[u][ptr[u]];
          const a = arcOf(net, caps, f, i, dir);
          if (a.r > 0 && level[a.to] === level[u] + 1 && !dead[a.to]) {
            stack.push(a);
            u = a.to;
            advanced = true;
            break;
          }
          ptr[u]++;
          scans++;
        }
        if (advanced) continue;
        if (u === net.s) break;
        dead[u] = true;
        const back = stack.pop()!;
        const p = back.from;
        ptr[p]++;
        scans++;
        push({ kind: 'retreat', vertex: u, path: stack.slice() }, level, dead, ptr, phase);
        u = p;
      }
      if (!reached) break;
      const path = stack.map((a) => arcOf(net, caps, f, a.i, a.dir));
      const d = bottleneck(path);
      f = augment(f, path, d);
      flow += d;
      augs[augs.length - 1]++;
      push({ kind: 'augment', path, delta: d }, level, dead, ptr, phase);
    }
    push({ kind: 'blocked' }, level, dead, ptr, phase);
  }
  return frames;
}

/* ------------------------------------------------------------------ */
/* Traza de push-relabel (FIFO)                                         */
/* ------------------------------------------------------------------ */

export type PRKind = 'init' | 'push' | 'relabel' | 'gap' | 'done';

export interface PRFrame {
  kind: PRKind;
  h: number[];
  ex: number[];
  f: number[];
  active: number[]; // cola FIFO de vértices activos
  arc: Arc | null; // arco usado en un empuje
  delta: number;
  saturating: boolean;
  vertex: number;
  lifted: number[]; // vértices elevados por el hueco
  pushes: number;
  satPushes: number;
  relabels: number;
  gaps: number;
}

export function pushRelabelTrace(net: Net, opts: { gap: boolean; globalInit: boolean }, maxFrames = 600): PRFrame[] {
  const n = net.names.length;
  const caps = net.edges.map((e) => e[2]);
  const adj = adjacency(net);
  const f = net.edges.map(() => 0);
  const h = net.names.map(() => 0);
  const ex = net.names.map(() => 0);
  const ptr = net.names.map(() => 0);
  const frames: PRFrame[] = [];
  let pushes = 0;
  let satPushes = 0;
  let relabels = 0;
  let gaps = 0;
  const active: number[] = [];
  const snap = (fr: Partial<PRFrame> & { kind: PRKind }) =>
    frames.push({
      h: h.slice(),
      ex: ex.slice(),
      f: f.slice(),
      active: active.slice(),
      arc: null,
      delta: 0,
      saturating: false,
      vertex: -1,
      lifted: [],
      pushes,
      satPushes,
      relabels,
      gaps,
      ...fr,
    });
  if (opts.globalInit) {
    // alturas exactas: distancia a t en el residual inicial (BFS hacia atrás por aristas con capacidad)
    const d = net.names.map(() => -1);
    d[net.t] = 0;
    const q = [net.t];
    while (q.length) {
      const v = q.shift()!;
      net.edges.forEach(([a, b], i) => {
        if (b === v && caps[i] > 0 && d[a] < 0) {
          d[a] = d[v] + 1;
          q.push(a);
        }
      });
    }
    for (let v = 0; v < n; v++) h[v] = d[v] < 0 ? n : d[v];
  }
  h[net.s] = n;
  net.edges.forEach(([u, v], i) => {
    if (u === net.s) {
      f[i] = caps[i];
      ex[v] += caps[i];
      ex[net.s] -= caps[i];
      if (v !== net.t && !active.includes(v)) active.push(v);
    }
  });
  snap({ kind: 'init' });
  while (active.length && frames.length < maxFrames) {
    const u = active[0];
    // descarga de u
    while (ex[u] > 0 && frames.length < maxFrames) {
      if (ptr[u] >= adj[u].length) {
        // reetiquetar
        let mh = Infinity;
        for (const { i, dir } of adj[u]) {
          const a = arcOf(net, caps, f, i, dir);
          if (a.r > 0) mh = Math.min(mh, h[a.to]);
        }
        const old = h[u];
        h[u] = mh + 1;
        ptr[u] = 0;
        relabels++;
        snap({ kind: 'relabel', vertex: u });
        if (opts.gap && old < n && !h.some((x, v) => v !== net.s && v !== net.t && x === old) && old > 0) {
          const lifted: number[] = [];
          for (let v = 0; v < n; v++) {
            if (v === net.s || v === net.t) continue;
            if (h[v] > old && h[v] < n) {
              h[v] = n + 1;
              ptr[v] = 0;
              lifted.push(v);
            }
          }
          if (lifted.length) {
            gaps++;
            snap({ kind: 'gap', vertex: u, lifted });
          }
        }
        continue;
      }
      const { i, dir } = adj[u][ptr[u]];
      const a = arcOf(net, caps, f, i, dir);
      if (a.r > 0 && h[u] === h[a.to] + 1) {
        const d = Math.min(ex[u], a.r);
        f[i] += dir * d;
        ex[u] -= d;
        ex[a.to] += d;
        pushes++;
        const sat = d === a.r;
        if (sat) satPushes++;
        if (a.to !== net.s && a.to !== net.t && !active.includes(a.to)) active.push(a.to);
        if (ex[u] === 0) active.shift();
        snap({ kind: 'push', arc: a, delta: d, saturating: sat, vertex: u });
        if (sat) ptr[u]++;
      } else ptr[u]++;
    }
    if (active[0] === u && ex[u] === 0) active.shift();
  }
  snap({ kind: 'done' });
  return frames;
}

/* ------------------------------------------------------------------ */
/* Dinic genérico (capacidades reales) para la segmentación               */
/* ------------------------------------------------------------------ */

export class FlowGraph {
  n: number;
  head: number[];
  nxt: number[] = [];
  to: number[] = [];
  cap: number[] = [];
  constructor(n: number) {
    this.n = n;
    this.head = new Array(n).fill(-1);
  }
  add(u: number, v: number, c: number, rc = 0) {
    this.to.push(v);
    this.cap.push(c);
    this.nxt.push(this.head[u]);
    this.head[u] = this.to.length - 1;
    this.to.push(u);
    this.cap.push(rc);
    this.nxt.push(this.head[v]);
    this.head[v] = this.to.length - 1;
  }
  /** Flujo máximo de Dinic; devuelve el valor y deja el residual en `cap`. */
  maxflow(s: number, t: number): number {
    const n = this.n;
    const level = new Int32Array(n);
    const it = new Int32Array(n);
    const q = new Int32Array(n);
    let total = 0;
    const EPS = 1e-9;
    for (;;) {
      level.fill(-1);
      level[s] = 0;
      let qh = 0;
      let qt = 0;
      q[qt++] = s;
      while (qh < qt) {
        const u = q[qh++];
        for (let e = this.head[u]; e !== -1; e = this.nxt[e]) {
          if (this.cap[e] > EPS && level[this.to[e]] < 0) {
            level[this.to[e]] = level[u] + 1;
            q[qt++] = this.to[e];
          }
        }
      }
      if (level[t] < 0) return total;
      for (let v = 0; v < n; v++) it[v] = this.head[v];
      // DFS iterativo con pila de aristas
      const stackE: number[] = [];
      for (;;) {
        let u = s;
        stackE.length = 0;
        let found = false;
        for (;;) {
          if (u === t) {
            found = true;
            break;
          }
          let e = it[u];
          while (e !== -1 && !(this.cap[e] > EPS && level[this.to[e]] === level[u] + 1)) e = this.nxt[e];
          it[u] = e;
          if (e === -1) {
            if (u === s) break;
            level[u] = -1;
            const be = stackE.pop()!;
            u = this.to[be ^ 1];
            it[u] = this.nxt[it[u]];
            continue;
          }
          stackE.push(e);
          u = this.to[e];
        }
        if (!found) break;
        let d = Infinity;
        for (const e of stackE) d = Math.min(d, this.cap[e]);
        for (const e of stackE) {
          this.cap[e] -= d;
          this.cap[e ^ 1] += d;
        }
        total += d;
      }
    }
  }
  reachable(s: number): Uint8Array {
    const seen = new Uint8Array(this.n);
    seen[s] = 1;
    const st = [s];
    while (st.length) {
      const u = st.pop()!;
      for (let e = this.head[u]; e !== -1; e = this.nxt[e]) {
        if (this.cap[e] > 1e-9 && !seen[this.to[e]]) {
          seen[this.to[e]] = 1;
          st.push(this.to[e]);
        }
      }
    }
    return seen;
  }
}

/* ------------------------------------------------------------------ */
/* Segmentación                                                        */
/* ------------------------------------------------------------------ */

export type ImageKey = 'blob' | 'neck' | 'shade';

/** Imagen sintética N×N con intensidades en [0, 1], redondeadas a milésimas, y su máscara verdadera. */
export function makeImage(key: ImageKey, N: number): { img: number[]; truth: Uint8Array } {
  const R = rng(key === 'blob' ? 11 : key === 'neck' ? 23 : 37);
  const img: number[] = [];
  const truth = new Uint8Array(N * N);
  const c = (N - 1) / 2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let base: number;
      let noise = 0.17;
      if (key === 'blob') {
        const dx = (x - c) / (N * 0.3);
        const dy = (y - c) / (N * 0.24);
        const wob = 1 + 0.18 * Math.sin(3 * Math.atan2(dy, dx));
        const inside = dx * dx + dy * dy < wob * wob;
        truth[y * N + x] = inside ? 1 : 0;
        base = inside ? 0.7 : 0.3;
      } else if (key === 'neck') {
        const d1 = Math.hypot(x - N * 0.27, y - c);
        const d2 = Math.hypot(x - N * 0.73, y - c);
        const neck = Math.abs(y - c) <= 0.6 && x > N * 0.27 && x < N * 0.73;
        const inside = d1 < N * 0.18 || d2 < N * 0.18 || neck;
        truth[y * N + x] = inside ? 1 : 0;
        base = inside ? 0.72 : 0.28;
        noise = 0.12;
      } else {
        const inside = Math.hypot((x - c) / (N * 0.26), (y - c) / (N * 0.3)) < 1;
        truth[y * N + x] = inside ? 1 : 0;
        base = inside ? 0.6 : 0.1 + 0.42 * (x / (N - 1));
        noise = 0.06;
      }
      const v = Math.min(1, Math.max(0, base + R.normal(0, noise)));
      img.push(Math.round(v * 1000) / 1000);
    }
  }
  return { img, truth };
}

/** Semillas iniciales de cada imagen: 1 = primer plano, −1 = fondo. */
export function initialSeeds(key: ImageKey, N: number): Int8Array {
  const s = new Int8Array(N * N);
  const box = (x0: number, y0: number, w: number, h: number, v: 1 | -1) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < N && y < N) s[y * N + x] = v;
  };
  const m = Math.floor(N / 2);
  if (key === 'blob') {
    box(m - 2, m - 1, 4, 2, 1);
    box(1, 1, 3, 3, -1);
    box(N - 4, N - 4, 3, 3, -1);
  } else if (key === 'neck') {
    box(Math.round(N * 0.27) - 1, m - 1, 2, 2, 1);
    box(m - 1, 2, 2, 3, -1);
    box(m - 1, N - 5, 2, 3, -1);
  } else {
    box(m - 1, m - 1, 2, 2, 1);
    box(1, m - 1, 2, 3, -1);
    box(N - 3, 1, 2, 3, -1);
  }
  return s;
}

export interface SegResult {
  fg: Uint8Array;
  dataCost: number;
  smoothCost: number;
  boundary: number; // pares vecinos separados
  muF: number;
  muB: number;
}

/**
 * Corte mínimo del grafo de píxeles. Lado de s = primer plano. Término de datos gaussiano con medias estimadas de las
 * semillas y σ = 0.15; suavidad de Potts (λ por par separado), opcionalmente modulada por el contraste.
 */
export function segment(img: number[], N: number, seeds: Int8Array, lambda: number, contrast: boolean): SegResult {
  const P = N * N;
  let sF = 0;
  let nF = 0;
  let sB = 0;
  let nB = 0;
  for (let p = 0; p < P; p++) {
    if (seeds[p] === 1) (sF += img[p]), nF++;
    else if (seeds[p] === -1) (sB += img[p]), nB++;
  }
  const muF = nF ? sF / nF : 0.75;
  const muB = nB ? sB / nB : 0.25;
  const sig2 = 2 * 0.15 * 0.15;
  const DF = (p: number) => ((img[p] - muF) * (img[p] - muF)) / sig2;
  const DB = (p: number) => ((img[p] - muB) * (img[p] - muB)) / sig2;
  // contraste: w = λ exp(−(ΔI)² / (2 ⟨ΔI²⟩)), con la media sobre todos los pares vecinos (como en GrabCut);
  // se multiplica por 2 para que el peso medio sea comparable al de Potts
  let sq = 0;
  let np = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const p = y * N + x;
      if (x + 1 < N) (sq += (img[p] - img[p + 1]) ** 2), np++;
      if (y + 1 < N) (sq += (img[p] - img[p + N]) ** 2), np++;
    }
  const beta = 2 * (sq / np);
  const w = (p: number, q: number) => (contrast ? 2 * lambda * Math.exp(-((img[p] - img[q]) ** 2) / beta) : lambda);
  const BIG = 1e6;
  const g = new FlowGraph(P + 2);
  const s = P;
  const t = P + 1;
  for (let p = 0; p < P; p++) {
    if (seeds[p] === 1) g.add(s, p, BIG);
    else if (seeds[p] === -1) g.add(p, t, BIG);
    else {
      const d = DB(p) - DF(p); // > 0: más barato como primer plano
      if (d > 0) g.add(s, p, d);
      else if (d < 0) g.add(p, t, -d);
    }
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const p = y * N + x;
      if (x + 1 < N) {
        const c = w(p, p + 1);
        g.add(p, p + 1, c, c);
      }
      if (y + 1 < N) {
        const c = w(p, p + N);
        g.add(p, p + N, c, c);
      }
    }
  }
  g.maxflow(s, t);
  const S = g.reachable(s);
  const fg = new Uint8Array(P);
  let dataCost = 0;
  let smoothCost = 0;
  let boundary = 0;
  for (let p = 0; p < P; p++) {
    fg[p] = S[p];
    if (seeds[p] === 0) dataCost += fg[p] ? DF(p) : DB(p);
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const p = y * N + x;
      if (x + 1 < N && fg[p] !== fg[p + 1]) (smoothCost += w(p, p + 1)), boundary++;
      if (y + 1 < N && fg[p] !== fg[p + N]) (smoothCost += w(p, p + N)), boundary++;
    }
  }
  return { fg, dataCost, smoothCost, boundary, muF, muB };
}
