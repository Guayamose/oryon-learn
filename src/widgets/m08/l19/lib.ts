import type { Locale } from '@/lib/i18n';
// Utilidades de los interactivos de m08-l19 (caminos mínimos). Sin dependencias: se puede probar con node.

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;

export const INF = Infinity;

export interface GEdge {
  u: number;
  v: number;
  w: number;
}

export interface GraphDef {
  names: string[];
  pos: [number, number][];
  edges: GEdge[];
}

/** Distancia en texto, con signo menos tipográfico. */
export function fd(x: number): string {
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '−∞';
  const r = Math.round(x * 100) / 100;
  return (r < 0 ? '−' : '') + String(Math.abs(r));
}

/* ------------------------------------------------------------------ */
/* Grafos de ejemplo                                                   */
/* ------------------------------------------------------------------ */

const POS6: [number, number][] = [
  [0.07, 0.5], // s
  [0.3, 0.14], // a
  [0.3, 0.86], // b
  [0.64, 0.14], // c
  [0.64, 0.86], // d
  [0.93, 0.5], // t
];
const NAMES6 = ['s', 'a', 'b', 'c', 'd', 't'];

const E = (u: number, v: number, w: number): GEdge => ({ u, v, w });
// índices: s0 a1 b2 c3 d4 t5
const P_EDGES: GEdge[] = [E(0, 1, 4), E(0, 2, 2), E(2, 1, 1), E(1, 3, 3), E(2, 4, 7), E(3, 4, 2), E(3, 5, 6), E(4, 5, 1)];
const N_EDGES: GEdge[] = [E(0, 1, 3), E(0, 2, 4), E(1, 3, 2), E(2, 1, -2), E(3, 5, 4), E(2, 4, 6), E(4, 5, 1), E(3, 4, 1)];
const C_EDGES: GEdge[] = [...P_EDGES, E(4, 2, -9)];

export const DIJ_PRESETS: Record<string, { label: string; graph: GraphDef }> = {
  pos: { label: 'Pesos positivos', graph: { names: NAMES6, pos: POS6, edges: P_EDGES } },
  neg: { label: 'Un peso negativo (b→a)', graph: { names: NAMES6, pos: POS6, edges: N_EDGES } },
  cyc: { label: 'Un ciclo negativo (b→d→b)', graph: { names: NAMES6, pos: POS6, edges: C_EDGES } },
};

const POS5: [number, number][] = [
  [0.07, 0.5], // s
  [0.3, 0.14], // a
  [0.62, 0.14], // b
  [0.62, 0.86], // c
  [0.93, 0.5], // d
];
const NAMES5 = ['s', 'a', 'b', 'c', 'd'];
const BF_EDGES: GEdge[] = [E(0, 1, 3), E(1, 2, 2), E(2, 3, -4), E(3, 4, 1), E(0, 3, 4), E(0, 2, 6)];
export const BF_PRESETS: Record<string, { label: string; graph: GraphDef }> = {
  ok: { label: 'Sin ciclo negativo', graph: { names: NAMES5, pos: POS5, edges: BF_EDGES } },
  cyc: { label: 'Con ciclo negativo', graph: { names: NAMES5, pos: POS5, edges: [...BF_EDGES, E(4, 2, 2)] } },
};

/** Grafo de cinco vértices para todos los pares (pentágono). */
const PENT: [number, number][] = [0, 1, 2, 3, 4].map((i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  return [px(0.5 + 0.42 * Math.cos(a)), px(0.52 + 0.4 * Math.sin(a))] as [number, number];
});
export const AP_GRAPH: GraphDef = {
  names: ['a', 'b', 'c', 'd', 'e'],
  pos: PENT,
  edges: [E(0, 1, 4), E(0, 2, 7), E(0, 4, -3), E(1, 3, 2), E(1, 4, 6), E(2, 1, 3), E(3, 0, 1), E(3, 2, -4), E(4, 3, 5)],
};

/* ------------------------------------------------------------------ */
/* Distancias reales (Bellman-Ford con propagación de −∞)              */
/* ------------------------------------------------------------------ */

/** Distancias desde s: ∞ si no alcanzable, −∞ si alcanzable desde un ciclo negativo alcanzable. */
export function trueDistances(n: number, edges: GEdge[], s: number): number[] {
  const d = Array(n).fill(INF) as number[];
  d[s] = 0;
  for (let r = 0; r < n - 1; r++) {
    for (const { u, v, w } of edges) if (d[u] < INF && d[u] + w < d[v]) d[v] = d[u] + w;
  }
  for (let r = 0; r < n; r++) {
    for (const { u, v, w } of edges) {
      if (d[u] === -INF) d[v] = -INF;
      else if (d[u] < INF && d[u] + w < d[v]) d[v] = -INF;
    }
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Dijkstra por eventos                                                */
/* ------------------------------------------------------------------ */

export interface HeapItem {
  key: number;
  v: number;
  stale: boolean;
}

export interface DFrame {
  kind: 'init' | 'pop' | 'stale' | 'relax' | 'done' | 'cut';
  d: number[];
  fixed: boolean[];
  pred: number[];
  heap: HeapItem[];
  u: number;
  edge: number;
  improved: boolean;
  msg: string;
  pops: number;
  stales: number;
  relaxations: number;
  wrong: number;
}

export const DIJ_CAP = 240;

export function dijkstraFrames(
  n: number,
  edges: GEdge[],
  s: number,
  names: string[],
  opt: { lazy: boolean; reopen: boolean },
  truth: number[],
  locale: Locale = 'es',
): DFrame[] {
  const en = locale === 'en';
  const out: number[][] = Array.from({ length: n }, () => []);
  edges.forEach((e, k) => out[e.u].push(k));
  const d = Array(n).fill(INF) as number[];
  const fixed = Array(n).fill(false) as boolean[];
  const pred = Array(n).fill(-1) as number[];
  let heap: { key: number; v: number }[] = [];
  const frames: DFrame[] = [];
  let pops = 0;
  let stales = 0;
  let relaxations = 0;

  const snap = (kind: DFrame['kind'], u: number, edge: number, improved: boolean, msg: string) => {
    frames.push({
      kind,
      d: [...d],
      fixed: [...fixed],
      pred: [...pred],
      heap: [...heap].sort((a, b) => a.key - b.key || a.v - b.v).map((h) => ({ key: h.key, v: h.v, stale: h.key > d[h.v] })),
      u,
      edge,
      improved,
      msg,
      pops,
      stales,
      relaxations,
      wrong: fixed.reduce((c, f, v) => c + (f && d[v] !== truth[v] ? 1 : 0), 0),
    });
  };

  d[s] = 0;
  heap.push({ key: 0, v: s });
  snap('init', -1, -1, false, (en ? `Initial state: $d(${names[s]}) = 0$ and all others are $\\infty$. The heap contains only the source. Press play or advance one step at a time.` : `Estado inicial: $d(${names[s]}) = 0$ y el resto $\\infty$. El montículo solo contiene el origen. Pulsa reproducir o avanza paso a paso.`));

  while (heap.length > 0) {
    if (frames.length >= DIJ_CAP) {
      snap('cut', -1, -1, false, (en ? `Playback stops after ${DIJ_CAP} steps. With a reachable negative cycle and vertex reopening, the algorithm never terminates. Each trip lowers the distances and puts vertices back in the heap.` : `Se corta tras ${DIJ_CAP} pasos. Con un ciclo negativo alcanzable y reapertura de vértices, el algoritmo no termina nunca: cada vuelta al ciclo baja las distancias y vuelve a meter vértices.`));
      return frames;
    }
    heap.sort((a, b) => a.key - b.key || a.v - b.v);
    const it = heap.shift()!;
    const u = it.v;
    if (it.key > d[u]) {
      stales++;
      snap('stale', u, -1, false, (en ? `The entry $(${fd(it.key)}, ${names[u]})$ is extracted and **discarded**. A shorter distance to ${names[u]} ($${fd(d[u])}$) already made this entry stale.` : `Se extrae la entrada $(${fd(it.key)}, ${names[u]})$ y se **descarta**: ya se encontró una distancia menor para ${names[u]} ($${fd(d[u])}$), esta entrada es obsoleta.`));
      continue;
    }
    pops++;
    fixed[u] = true;
    snap('pop', u, -1, false, (en ? `Extract ${names[u]}, the heap minimum, with $d(${names[u]}) = ${fd(d[u])}$. It becomes **settled**, and its outgoing edges are relaxed.` : `Se extrae ${names[u]}: es el mínimo del montículo, con $d(${names[u]}) = ${fd(d[u])}$. Queda **fijado** y se relajan sus aristas de salida.`));
    for (const k of out[u]) {
      const { v: x, w } = edges[k];
      const nd = d[u] + w;
      relaxations++;
      if (nd < d[x]) {
        const old = d[x];
        d[x] = nd;
        pred[x] = u;
        let msg = (en ? `Relax ${names[u]}→${names[x]} (weight $${fd(w)}$): $${fd(d[u])} + ${fd(w)} = ${fd(nd)} < ${fd(old)}$. New $d(${names[x]}) = ${fd(nd)}$.` : `Relajar ${names[u]}→${names[x]} (peso $${fd(w)}$): $${fd(d[u])} + ${fd(w)} = ${fd(nd)} < ${fd(old)}$. Nueva $d(${names[x]}) = ${fd(nd)}$.`);
        if (fixed[x]) {
          if (opt.reopen) {
            fixed[x] = false;
            heap.push({ key: nd, v: x });
            msg = (en ? `Relax ${names[u]}→${names[x]} (weight $${fd(w)}$): settled ${names[x]} drops from $${fd(old)}$ to $${fd(nd)}$. It is **reopened** and returns to the heap for another expansion.` : `Relajar ${names[u]}→${names[x]} (peso $${fd(w)}$): ${names[x]} estaba fijado con $${fd(old)}$ y baja a $${fd(nd)}$. Se **reabre**: vuelve al montículo y se volverá a expandir.`);
          } else {
            msg = (en ? `Relax ${names[u]}→${names[x]} (weight $${fd(w)}$): ${names[x]} was settled at $${fd(old)}$, yet $${fd(d[u])} + ${fd(w)} = ${fd(nd)}$ is lower. **${names[x]} settled too early**, breaking the invariant. It stays out of the heap and its successors never see the corrected value.` : `Relajar ${names[u]}→${names[x]} (peso $${fd(w)}$): ${names[x]} ya estaba fijado con $${fd(old)}$, pero $${fd(d[u])} + ${fd(w)} = ${fd(nd)}$ es menor. **${names[x]} se fijó demasiado pronto** (el invariante estaba roto desde entonces): no vuelve al montículo y sus sucesores nunca verán el valor correcto.`);
          }
        } else if (opt.lazy) {
          heap.push({ key: nd, v: x });
        } else {
          const i = heap.findIndex((h) => h.v === x);
          if (i >= 0) heap[i].key = nd;
          else heap.push({ key: nd, v: x });
        }
        snap('relax', u, k, true, msg);
      } else {
        snap('relax', u, k, false, (en ? `Relax ${names[u]}→${names[x]} (weight $${fd(w)}$): $${fd(d[u])} + ${fd(w)} = ${fd(nd)} \\ge ${fd(d[x])}$, so there is no improvement.` : `Relajar ${names[u]}→${names[x]} (peso $${fd(w)}$): $${fd(d[u])} + ${fd(w)} = ${fd(nd)} \\ge ${fd(d[x])}$, no mejora.`));
      }
    }
  }
  snap('done', -1, -1, false, en ? 'The heap is empty, so the algorithm terminates.' : 'El montículo está vacío: el algoritmo termina.');
  return frames;
}

/* ------------------------------------------------------------------ */
/* Bellman-Ford por rondas síncronas                                   */
/* ------------------------------------------------------------------ */

export interface BFFrame {
  k: number;
  d: number[];
  pred: number[];
  changed: number[];
  via: number[]; // arista que fijó el predecesor en esta ronda (−1 si no cambió)
}

/** Rondas 0..n. En cada ronda solo se leen las distancias de la anterior: d_k = mejor camino con a lo sumo k aristas. */
export function bfRounds(n: number, edges: GEdge[], s: number): BFFrame[] {
  let d = Array(n).fill(INF) as number[];
  d[s] = 0;
  let pred = Array(n).fill(-1) as number[];
  const frames: BFFrame[] = [{ k: 0, d: [...d], pred: [...pred], changed: [], via: Array(n).fill(-1) }];
  for (let k = 1; k <= n; k++) {
    const nd = [...d];
    const np = [...pred];
    const via = Array(n).fill(-1) as number[];
    edges.forEach((e, idx) => {
      if (d[e.u] < INF && d[e.u] + e.w < nd[e.v]) {
        nd[e.v] = d[e.u] + e.w;
        np[e.v] = e.u;
        via[e.v] = idx;
      }
    });
    const changed = nd.map((x, v) => (x < d[v] ? v : -1)).filter((v) => v >= 0);
    d = nd;
    pred = np;
    frames.push({ k, d: [...d], pred: [...pred], changed, via });
  }
  return frames;
}

/** Ciclo (en orden de avance) al que lleva seguir n veces los predecesores desde x. */
export function cycleFromPred(n: number, pred: number[], x: number): number[] {
  let y = x;
  for (let i = 0; i < n; i++) {
    if (pred[y] < 0) return [];
    y = pred[y];
  }
  const cyc = [y];
  let z = pred[y];
  let guard = 0;
  while (z !== y && z >= 0 && guard++ <= n) {
    cyc.push(z);
    z = pred[z];
  }
  return cyc.reverse();
}

/** Aristas (índices) que forman el ciclo, eligiendo la de menor peso entre paralelas. */
export function cycleEdges(cyc: number[], edges: GEdge[]): number[] {
  const res: number[] = [];
  for (let i = 0; i < cyc.length; i++) {
    const u = cyc[i];
    const v = cyc[(i + 1) % cyc.length];
    let best = -1;
    edges.forEach((e, k) => {
      if (e.u === u && e.v === v && (best < 0 || e.w < edges[best].w)) best = k;
    });
    if (best >= 0) res.push(best);
  }
  return res;
}

/* ------------------------------------------------------------------ */
/* Arbitraje                                                           */
/* ------------------------------------------------------------------ */

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY'];
/** Precios ilustrativos (unidades de cada divisa por 1 EUR). Inventados, no son cotizaciones. */
export const BASE_PRICE = [1, 1.08, 0.85, 162];

export function consistentRates(): number[][] {
  return BASE_PRICE.map((pi) => BASE_PRICE.map((pj) => pj / pi));
}

export interface ArbResult {
  cycle: number[];
  product: number;
  weightSum: number;
  rounds: number;
}

/** Bellman-Ford sobre pesos −ln(tasa efectiva) con origen virtual (todas las distancias a 0). */
export function findArbitrage(rates: number[][], feePct: number): ArbResult {
  const n = rates.length;
  const edges: { u: number; v: number; w: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const eff = rates[i][j] * (1 - feePct / 100);
      edges.push({ u: i, v: j, w: -Math.log(eff), r: eff });
    }
  }
  const d = Array(n).fill(0) as number[];
  const pred = Array(n).fill(-1) as number[];
  const EPS = 1e-12;
  let last = -1;
  let rounds = 0;
  for (let r = 1; r <= n; r++) {
    last = -1;
    for (const e of edges) {
      if (d[e.u] + e.w < d[e.v] - EPS) {
        d[e.v] = d[e.u] + e.w;
        pred[e.v] = e.u;
        last = e.v;
      }
    }
    rounds = r;
    if (last < 0) return { cycle: [], product: 1, weightSum: 0, rounds };
  }
  const cycle = cycleFromPred(n, pred, last);
  let product = 1;
  let weightSum = 0;
  for (let i = 0; i < cycle.length; i++) {
    const e = edges.find((x) => x.u === cycle[i] && x.v === cycle[(i + 1) % cycle.length]);
    if (e) {
      product *= e.r;
      weightSum += e.w;
    }
  }
  return { cycle, product, weightSum, rounds };
}

/* ------------------------------------------------------------------ */
/* Todos los pares                                                     */
/* ------------------------------------------------------------------ */

export interface FWFrame {
  k: number; // vértices intermedios permitidos: los k primeros
  D: number[][];
  changed: boolean[][];
}

export function fwFrames(n: number, edges: GEdge[]): FWFrame[] {
  let D: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)));
  for (const e of edges) if (e.w < D[e.u][e.v]) D[e.u][e.v] = e.w;
  const none = () => Array.from({ length: n }, () => Array(n).fill(false) as boolean[]);
  const frames: FWFrame[] = [{ k: 0, D: D.map((r) => [...r]), changed: none() }];
  for (let k = 0; k < n; k++) {
    const ND = D.map((r) => [...r]);
    const ch = none();
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (D[i][k] < INF && D[k][j] < INF && D[i][k] + D[k][j] < ND[i][j]) {
          ND[i][j] = D[i][k] + D[k][j];
          ch[i][j] = true;
        }
      }
    }
    D = ND;
    frames.push({ k: k + 1, D: D.map((r) => [...r]), changed: ch });
  }
  return frames;
}

/** Potenciales de Johnson: distancias desde un origen virtual con aristas de peso 0 a todos. null si hay ciclo negativo. */
export function johnsonH(n: number, edges: GEdge[]): number[] | null {
  const h = Array(n).fill(0) as number[];
  for (let r = 0; r < n; r++) {
    let ch = false;
    for (const e of edges) {
      if (h[e.u] + e.w < h[e.v]) {
        h[e.v] = h[e.u] + e.w;
        ch = true;
      }
    }
    if (!ch) return h;
  }
  return null;
}

/** Todos los caminos simples de x a y (n pequeño): lista de vértices. */
export function simplePaths(n: number, edges: GEdge[], x: number, y: number): number[][] {
  const out: number[][] = [];
  const seen = Array(n).fill(false) as boolean[];
  const path: number[] = [x];
  seen[x] = true;
  const go = (u: number) => {
    if (u === y) {
      out.push([...path]);
      return;
    }
    for (const e of edges) {
      if (e.u === u && !seen[e.v]) {
        seen[e.v] = true;
        path.push(e.v);
        go(e.v);
        path.pop();
        seen[e.v] = false;
      }
    }
  };
  if (x === y) return [[x]];
  go(x);
  return out;
}

/** Peso de un camino (vértices consecutivos) con una función de peso por arista; toma la arista más ligera si hay paralelas. */
export function pathWeight(path: number[], edges: GEdge[], f: (e: GEdge) => number = (e) => e.w): number {
  let tot = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    let best = Infinity;
    for (const e of edges) if (e.u === path[i] && e.v === path[i + 1]) best = Math.min(best, f(e));
    tot += best;
  }
  return tot;
}
