// Utilidades de los interactivos de m08-l14 (voraces y matroides). Sin dependencias: se puede probar con node.

/** Coordenada redondeada a centésimas (servidor y navegador coinciden). */
export const px = (v: number) => Math.round(v * 100) / 100;

/** Semilla determinista barata (mulberry32) para las búsquedas de contraejemplos. */
export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const popcount = (n: number) => {
  let c = 0;
  for (let x = n; x > 0; x >>>= 1) c += x & 1;
  return c;
};

export const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/* ------------------------------------------------------------------ */
/* Intervalos (interactivo 1)                                          */
/* ------------------------------------------------------------------ */

export interface Iv {
  s: number;
  f: number;
}

/** Semiabiertos [s, f): dos intervalos que se tocan en un extremo son compatibles. */
export const compatible = (a: Iv, b: Iv) => a.f <= b.s || b.f <= a.s;

export type Rule = 'start' | 'short' | 'conflicts' | 'finish';

export const RULES: { id: Rule; label: string }[] = [
  { id: 'start', label: 'Empieza antes' },
  { id: 'short', label: 'Más corto' },
  { id: 'conflicts', label: 'Menos conflictos' },
  { id: 'finish', label: 'Termina antes' },
];

/** Voraz de planificación: índices en el orden en que la regla los elige (empates por índice). */
export function greedyPick(iv: Iv[], rule: Rule): number[] {
  let rem = iv.map((_, i) => i);
  const picked: number[] = [];
  while (rem.length) {
    let best = -1;
    let bestKey = Infinity;
    for (const i of rem) {
      let key: number;
      if (rule === 'start') key = iv[i].s;
      else if (rule === 'short') key = iv[i].f - iv[i].s;
      else if (rule === 'finish') key = iv[i].f;
      else key = rem.reduce((c, j) => c + (j !== i && !compatible(iv[i], iv[j]) ? 1 : 0), 0);
      if (key < bestKey) {
        bestKey = key;
        best = i;
      }
    }
    picked.push(best);
    rem = rem.filter((j) => j !== best && compatible(iv[best], iv[j]));
  }
  return picked;
}

/** Conjunto compatible de cardinalidad máxima por fuerza bruta con poda (n pequeño). Devuelve índices ordenados. */
export function bruteOpt(iv: Iv[]): number[] {
  const n = iv.length;
  const conf: number[] = iv.map((a, i) => iv.reduce((m, b, j) => (i !== j && !compatible(a, b) ? m | (1 << j) : m), 0));
  let best = 0;
  let bestCount = -1;
  const rec = (i: number, mask: number, count: number) => {
    if (count + (n - i) <= bestCount) return;
    if (i === n) {
      bestCount = count;
      best = mask;
      return;
    }
    if ((conf[i] & mask) === 0) rec(i + 1, mask | (1 << i), count + 1);
    rec(i + 1, mask, count);
  };
  rec(0, 0, 0);
  return iv.map((_, i) => i).filter((i) => (best >> i) & 1);
}

/** Profundidad: máximo número de intervalos que contienen un mismo instante. */
export function depthOf(iv: Iv[]): { depth: number; at: number } {
  const pts = Array.from(new Set(iv.map((x) => x.s))).sort((a, b) => a - b);
  let depth = 0;
  let at = 0;
  for (const p of pts) {
    const c = iv.filter((x) => x.s <= p && p < x.f).length;
    if (c > depth) {
      depth = c;
      at = p;
    }
  }
  return { depth, at };
}

/** Partición voraz: por inicio creciente, a la primera aula libre. Devuelve el aula de cada intervalo y cuál abrió cada aula. */
export function partitionGreedy(iv: Iv[]): { room: number[]; rooms: number; opener: number[] } {
  const order = iv.map((_, i) => i).sort((a, b) => iv[a].s - iv[b].s || iv[a].f - iv[b].f || a - b);
  const free: number[] = [];
  const opener: number[] = [];
  const room = iv.map(() => 0);
  for (const i of order) {
    let r = free.findIndex((t) => t <= iv[i].s);
    if (r < 0) {
      r = free.length;
      free.push(0);
      opener.push(i);
    }
    free[r] = iv[i].f;
    room[i] = r;
  }
  return { room, rooms: free.length, opener };
}

/** Busca una instancia pequeña donde la regla no alcanza el óptimo. Devuelve también cuántas instancias probó. */
export function searchCounterexample(rule: Rule, seed: number, trials: number): { found: Iv[] | null; tried: number } {
  const rnd = prng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  let best: Iv[] | null = null;
  let tried = 0;
  for (let k = 0; k < trials; k++) {
    tried++;
    const n = rule === 'conflicts' ? int(8, 11) : int(3, 7);
    const iv: Iv[] = [];
    for (let i = 0; i < n; i++) {
      const s = int(0, rule === 'conflicts' ? 14 : 16);
      iv.push({ s, f: s + int(1, rule === 'conflicts' ? 5 : 7) });
    }
    if (greedyPick(iv, rule).length < bruteOpt(iv).length) {
      if (!best || iv.length < best.length) best = iv;
      if (best.length <= (rule === 'conflicts' ? 11 : 4)) break;
    }
  }
  return { found: best, tried };
}

/** Instancias de ejemplo (contraejemplos clásicos). */
export const IV_PRESETS: Record<string, { label: string; iv: Iv[] }> = {
  start: {
    label: 'Falla «empieza antes»',
    iv: [
      { s: 0, f: 17 },
      { s: 1, f: 5 },
      { s: 6, f: 10 },
      { s: 11, f: 16 },
    ],
  },
  short: {
    label: 'Falla «más corto»',
    iv: [
      { s: 1, f: 8 },
      { s: 7, f: 10 },
      { s: 9, f: 17 },
    ],
  },
  conflicts: {
    label: 'Falla «menos conflictos»',
    iv: [
      { s: 0, f: 5 },
      { s: 1, f: 4 },
      { s: 1, f: 5 },
      { s: 2, f: 5 },
      { s: 4, f: 9 },
      { s: 7, f: 10 },
      { s: 9, f: 14 },
      { s: 12, f: 15 },
      { s: 12, f: 17 },
      { s: 13, f: 18 },
      { s: 14, f: 18 },
    ],
  },
  fin: {
    label: 'Instancia densa',
    iv: [
      { s: 0, f: 6 },
      { s: 1, f: 4 },
      { s: 3, f: 9 },
      { s: 5, f: 8 },
      { s: 7, f: 12 },
      { s: 8, f: 11 },
      { s: 10, f: 15 },
      { s: 12, f: 14 },
      { s: 13, f: 18 },
      { s: 15, f: 19 },
    ],
  },
  rooms: {
    label: 'Para repartir en aulas',
    iv: [
      { s: 0, f: 6 },
      { s: 1, f: 4 },
      { s: 2, f: 9 },
      { s: 5, f: 8 },
      { s: 7, f: 12 },
      { s: 8, f: 11 },
      { s: 10, f: 15 },
      { s: 12, f: 17 },
      { s: 13, f: 16 },
      { s: 14, f: 19 },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* Retraso máximo (interactivo 2)                                      */
/* ------------------------------------------------------------------ */

export interface Job {
  id: number;
  t: number;
  d: number;
}

export interface Sched {
  /** instante de inicio y de fin de cada trabajo, por id */
  start: Record<number, number>;
  fin: Record<number, number>;
  /** retraso de cada trabajo (por id): max(0, f - d) */
  late: Record<number, number>;
  L: number;
  /** id del trabajo que alcanza el retraso máximo (el primero en el orden) */
  worst: number;
}

export function schedule(order: number[], jobs: Job[]): Sched {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const start: Record<number, number> = {};
  const fin: Record<number, number> = {};
  const late: Record<number, number> = {};
  let t = 0;
  let L = 0;
  let worst = order[0];
  for (const id of order) {
    const j = byId.get(id)!;
    start[id] = t;
    t += j.t;
    fin[id] = t;
    late[id] = Math.max(0, t - j.d);
    if (late[id] > L) {
      L = late[id];
      worst = id;
    }
  }
  return { start, fin, late, L, worst };
}

export function inversionCount(order: number[], jobs: Job[]): number {
  const d = new Map(jobs.map((j) => [j.id, j.d]));
  let c = 0;
  for (let i = 0; i < order.length; i++) for (let k = i + 1; k < order.length; k++) if (d.get(order[i])! > d.get(order[k])!) c++;
  return c;
}

export interface ExFrame {
  order: number[];
  /** posición i del par (i, i+1) que se intercambió para llegar aquí; null en el fotograma inicial */
  swap: number | null;
  /** el par era una inversión (d_i > d_j) */
  wasInversion: boolean;
  /** ids del par: el que estaba delante (i) y el de detrás (j) antes del intercambio */
  pair: [number, number] | null;
}

/** Cada fotograma intercambia la primera inversión adyacente (de izquierda a derecha). Termina en el orden por plazos. */
export function exchangeFrames(order: number[], jobs: Job[]): ExFrame[] {
  const d = new Map(jobs.map((j) => [j.id, j.d]));
  const frames: ExFrame[] = [{ order: [...order], swap: null, wasInversion: false, pair: null }];
  let cur = [...order];
  for (let guard = 0; guard < 200; guard++) {
    const i = cur.findIndex((id, k) => k < cur.length - 1 && d.get(id)! > d.get(cur[k + 1])!);
    if (i < 0) break;
    const pair: [number, number] = [cur[i], cur[i + 1]];
    cur = [...cur];
    [cur[i], cur[i + 1]] = [cur[i + 1], cur[i]];
    frames.push({ order: cur, swap: i, wasInversion: true, pair });
  }
  return frames;
}

export const eddOrder = (jobs: Job[]) => [...jobs].sort((a, b) => a.d - b.d || a.id - b.id).map((j) => j.id);

export const JOB_SETS: Record<string, { label: string; jobs: Job[] }> = {
  base: {
    label: 'Las reglas discrepan',
    jobs: [
      { id: 1, t: 3, d: 5 },
      { id: 2, t: 3, d: 4 },
      { id: 3, t: 1, d: 8 },
      { id: 4, t: 4, d: 10 },
      { id: 5, t: 2, d: 16 },
      { id: 6, t: 1, d: 6 },
    ],
  },
  spt: {
    label: 'Falla «más corto»',
    jobs: [
      { id: 1, t: 1, d: 12 },
      { id: 2, t: 6, d: 6 },
      { id: 3, t: 2, d: 14 },
      { id: 4, t: 5, d: 9 },
      { id: 5, t: 1, d: 18 },
      { id: 6, t: 2, d: 11 },
    ],
  },
  slack: {
    label: 'Falla «menor holgura»',
    jobs: [
      { id: 1, t: 1, d: 3 },
      { id: 2, t: 8, d: 8 },
      { id: 3, t: 2, d: 14 },
      { id: 4, t: 1, d: 5 },
      { id: 5, t: 3, d: 15 },
      { id: 6, t: 2, d: 18 },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* Matroides (interactivo 3)                                           */
/* ------------------------------------------------------------------ */

export interface Analysis {
  n: number;
  indep: boolean[];
  count: number;
  rank: number;
  bases: number[];
  baseSizes: number[];
  circuits: number[];
  emptyOk: boolean;
  hereditary: boolean;
  /** pares (A, B) con |A| < |B| que violan el axioma de aumento, ordenados por (|B|, |A|) */
  violations: { A: number; B: number }[];
}

export function analyze(n: number, oracle: (mask: number) => boolean): Analysis {
  const total = 1 << n;
  const indep: boolean[] = new Array(total);
  for (let m = 0; m < total; m++) indep[m] = oracle(m);
  const list: number[] = [];
  for (let m = 0; m < total; m++) if (indep[m]) list.push(m);
  let hereditary = true;
  for (const m of list) for (let i = 0; i < n && hereditary; i++) if ((m >> i) & 1 && !indep[m & ~(1 << i)]) hereditary = false;
  const rank = list.reduce((r, m) => Math.max(r, popcount(m)), 0);
  const bases = list.filter((m) => {
    for (let i = 0; i < n; i++) if (!((m >> i) & 1) && indep[m | (1 << i)]) return false;
    return true;
  });
  const baseSizes = Array.from(new Set(bases.map(popcount))).sort((a, b) => a - b);
  const circuits: number[] = [];
  for (let m = 1; m < total; m++) {
    if (indep[m]) continue;
    let minimal = true;
    for (let i = 0; i < n && minimal; i++) if ((m >> i) & 1 && !indep[m & ~(1 << i)]) minimal = false;
    if (minimal) circuits.push(m);
  }
  const violations: { A: number; B: number }[] = [];
  const sizes = new Map(list.map((m) => [m, popcount(m)]));
  for (const A of list) {
    for (const B of list) {
      if (sizes.get(A)! >= sizes.get(B)!) continue;
      let ok = false;
      const extra = B & ~A;
      for (let i = 0; i < n && !ok; i++) if ((extra >> i) & 1 && indep[A | (1 << i)]) ok = true;
      if (!ok) violations.push({ A, B });
    }
  }
  violations.sort((x, y) => popcount(x.B) - popcount(y.B) || popcount(x.A) - popcount(y.A) || x.A - y.A || x.B - y.B);
  return { n, indep, count: list.length, rank, bases, baseSizes, circuits, emptyOk: indep[0], hereditary, violations };
}

/** Voraz sobre un oráculo: orden por peso decreciente (empates por índice). Devuelve el orden y qué elementos acepta. */
export function greedyMatroid(n: number, w: number[], indep: boolean[]): { order: number[]; accepted: boolean[]; sets: number[]; mask: number } {
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => w[b] - w[a] || a - b);
  let mask = 0;
  const accepted: boolean[] = [];
  const sets: number[] = [0];
  for (const e of order) {
    const ok = indep[mask | (1 << e)];
    if (ok) mask |= 1 << e;
    accepted.push(ok);
    sets.push(mask);
  }
  return { order, accepted, sets, mask };
}

export const weightOf = (mask: number, w: number[]) => w.reduce((s, x, i) => s + (((mask >> i) & 1) ? x : 0), 0);

/** Conjunto independiente de peso máximo por enumeración (el primero en caso de empate). */
export function bruteWeighted(n: number, w: number[], indep: boolean[]): { mask: number; weight: number } {
  let bestM = 0;
  let bestW = 0;
  for (let m = 0; m < 1 << n; m++) {
    if (!indep[m]) continue;
    const x = weightOf(m, w);
    if (x > bestW) {
      bestW = x;
      bestM = m;
    }
  }
  return { mask: bestM, weight: bestW };
}

/** Pesos de la demostración del recíproco: A pesa q+2, B∖A pesa q+1 y el resto 0, con q = |A∖B|. */
export function adversarialWeights(n: number, A: number, B: number): number[] {
  const q = popcount(A & ~B);
  return Array.from({ length: n }, (_, i) => (((A >> i) & 1) ? q + 2 : ((B >> i) & 1) ? q + 1 : 0));
}

export const maskList = (m: number, n: number, labels: string[]) =>
  Array.from({ length: n }, (_, i) => i)
    .filter((i) => (m >> i) & 1)
    .map((i) => labels[i]);

export const setText = (m: number, n: number, labels: string[]) => `{${maskList(m, n, labels).join(', ')}}`;

/* sistemas de conjuntos concretos */

export type Edge = [number, number];

export function forestOracle(edges: Edge[], nv: number) {
  return (mask: number) => {
    const p = Array.from({ length: nv }, (_, i) => i);
    const find = (x: number): number => (p[x] === x ? x : (p[x] = find(p[x])));
    for (let i = 0; i < edges.length; i++) {
      if (!((mask >> i) & 1)) continue;
      const a = find(edges[i][0]);
      const b = find(edges[i][1]);
      if (a === b) return false;
      p[a] = b;
    }
    return true;
  };
}

export function matchingOracle(edges: Edge[]) {
  return (mask: number) => {
    let used = 0;
    for (let i = 0; i < edges.length; i++) {
      if (!((mask >> i) & 1)) continue;
      const bits = (1 << edges[i][0]) | (1 << edges[i][1]);
      if (used & bits) return false;
      used |= bits;
    }
    return true;
  };
}

/** Vectores del plano con coordenadas enteras (en medios): independientes si no hay ninguno nulo ni dos paralelos, y a lo sumo 2. */
export function vectorOracle(vs: [number, number][]) {
  return (mask: number) => {
    const idx = vs.map((_, i) => i).filter((i) => (mask >> i) & 1);
    if (idx.length === 0) return true;
    if (idx.length > 2) return false;
    if (idx.length === 1) return vs[idx[0]][0] !== 0 || vs[idx[0]][1] !== 0;
    const [a, b] = [vs[idx[0]], vs[idx[1]]];
    return a[0] * b[1] - a[1] * b[0] !== 0;
  };
}

/** Tareas unitarias con plazo entero: un conjunto es planificable si para todo t hay a lo sumo t tareas con plazo <= t. */
export function deadlineOracle(ds: number[]) {
  const D = Math.max(0, ...ds);
  return (mask: number) => {
    for (let t = 1; t <= D; t++) {
      let c = 0;
      for (let i = 0; i < ds.length; i++) if (((mask >> i) & 1) && ds[i] <= t) c++;
      if (c > t) return false;
    }
    return true;
  };
}

/* ------------------------------------------------------------------ */
/* Cambio de monedas (interactivo 4)                                   */
/* ------------------------------------------------------------------ */

export function coinGreedy(coins: number[], x: number): number[] {
  const out: number[] = [];
  for (const c of [...coins].sort((a, b) => b - a)) {
    while (x >= c) {
      out.push(c);
      x -= c;
    }
  }
  return out;
}

/** Programación dinámica: mínimo de monedas para cada importe 0..N y la última moneda usada. */
export function coinDP(coins: number[], N: number): { min: number[]; last: number[] } {
  const min = [0, ...new Array(N).fill(Infinity)] as number[];
  const last = new Array(N + 1).fill(0) as number[];
  for (let x = 1; x <= N; x++) {
    for (const c of coins) {
      if (c <= x && min[x - c] + 1 < min[x]) {
        min[x] = min[x - c] + 1;
        last[x] = c;
      }
    }
  }
  return { min, last };
}

export function coinOptimal(last: number[], x: number): number[] {
  const out: number[] = [];
  while (x > 0) {
    out.push(last[x]);
    x -= last[x];
  }
  return out;
}
