// Utilidades de m08-l26 (algoritmos paralelos): DAGs de tareas con planificador voraz,
// traza del scan de Blelloch para varios operadores y la red de ordenación bitónica.
import { rng } from '@/widgets/kit';

export const px = (v: number) => Math.round(v * 100) / 100;
export const minus = (s: string) => s.replace(/-/g, '−');

export const txt = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums' as const,
};

/* ------------------------------------------------------------------ */
/* DAGs de cómputo y planificación voraz                                */
/* ------------------------------------------------------------------ */

export interface Dag {
  /** predecesores de cada nodo (los nodos están en orden topológico) */
  preds: number[][];
  /** posición en una rejilla abstracta: columna, fila */
  pos: [number, number][];
  /** grupo de cada nodo (para colorear) */
  grp: number[];
  groups: string[];
  cols: number;
  rows: number;
}

function builder() {
  const preds: number[][] = [];
  const pos: [number, number][] = [];
  const grp: number[] = [];
  const add = (p: (number | null)[], at: [number, number], g = 0) => {
    preds.push(p.filter((x): x is number => x !== null));
    pos.push(at);
    grp.push(g);
    return preds.length - 1;
  };
  return { preds, pos, grp, add };
}

/** Suma secuencial de 32 números: una cadena de 31 sumas, dibujada en serpentina. */
export function dagSeqSum(): Dag {
  const b = builder();
  let last: number | null = null;
  for (let i = 0; i < 31; i++) last = b.add([last], i < 16 ? [i, 0] : [31 - i, 1]);
  return { ...b, groups: ['suma'], cols: 16, rows: 2 };
}

/** Reducción en árbol de 32 números: 31 sumas en 5 niveles. */
export function dagTree(): Dag {
  const b = builder();
  let cur: (number | null)[] = Array(32).fill(null);
  let lvl = 0;
  while (cur.length > 1) {
    const nxt: number[] = [];
    for (let k = 0; k < cur.length; k += 2) {
      const span = 2 ** lvl;
      nxt.push(b.add([cur[k], cur[k + 1]], [(k / 2 + 0.5) * span - 0.5, lvl], lvl));
    }
    cur = nxt;
    lvl++;
  }
  return { ...b, groups: ['nivel 1', 'nivel 2', 'nivel 3', 'nivel 4', 'nivel 5'], cols: 16, rows: 5 };
}

/** Scan de Hillis-Steele con n = 16: en la ronda d, cada i ≥ 2^d suma x[i − 2^d]. */
export function dagHillisSteele(): Dag {
  const b = builder();
  const n = 16;
  let w: (number | null)[] = Array(n).fill(null);
  let d = 0;
  for (let s = 1; s < n; s *= 2, d++) {
    const nw = [...w];
    for (let i = s; i < n; i++) nw[i] = b.add([w[i], w[i - s]], [i, d], d);
    w = nw;
  }
  return { ...b, groups: ['ronda 1', 'ronda 2', 'ronda 3', 'ronda 4'], cols: 16, rows: 4 };
}

/** Scan de Blelloch con n = 16: subida (15 nodos) y bajada (15 nodos). */
export function dagBlelloch(): Dag {
  const b = builder();
  const n = 16;
  const w: (number | null)[] = Array(n).fill(null);
  let row = 0;
  for (let s = 1; s < n; s *= 2, row++) {
    for (let k = 0; k < n; k += 2 * s) {
      const l = k + s - 1;
      const r = k + 2 * s - 1;
      w[r] = b.add([w[l], w[r]], [r, row], 0);
    }
  }
  w[n - 1] = null; // la raíz se sustituye por el neutro: nadie depende del total
  for (let s = n / 2; s >= 1; s /= 2, row++) {
    for (let k = 0; k < n; k += 2 * s) {
      const l = k + s - 1;
      const r = k + 2 * s - 1;
      const v = b.add([w[l], w[r]], [r, row], 1);
      w[l] = v;
      w[r] = v;
    }
  }
  return { ...b, groups: ['subida', 'bajada'], cols: 16, rows: 8 };
}

/** Mergesort de 16 elementos con mezcla secuencial: cada mezcla de m elementos es una cadena de m pasos. */
export function dagMergesort(): Dag {
  const b = builder();
  const rec = (lo: number, hi: number, lvl: number): number => {
    if (hi - lo === 1) return b.add([], [lo, 0], 0);
    const mid = (lo + hi) / 2;
    const a = rec(lo, mid, lvl - 1);
    const c = rec(mid, hi, lvl - 1);
    let prev = -1;
    for (let i = lo; i < hi; i++) prev = b.add(prev < 0 ? [a, c] : [prev], [i, lvl], lvl);
    return prev;
  };
  rec(0, 16, 4);
  return { ...b, groups: ['hojas', 'mezclas de 2', 'mezclas de 4', 'mezclas de 8', 'mezcla de 16'], cols: 16, rows: 5 };
}

/** Una cadena de 16 tareas y 48 tareas independientes: el caso en que el orden de la cola importa. */
export function dagChainLoose(): Dag {
  const b = builder();
  // las sueltas van primero: una cola por orden de llegada las atiende antes que la cadena
  for (let i = 0; i < 48; i++) b.add([], [i % 16, 1 + Math.floor(i / 16)], 1);
  let last: number | null = null;
  for (let i = 0; i < 16; i++) last = b.add([last], [i, 0], 0);
  return { ...b, groups: ['cadena', 'sueltas'], cols: 16, rows: 4 };
}

export type DagKey = 'seq' | 'tree' | 'hs' | 'blelloch' | 'msort' | 'chain';
export const DAGS: Record<DagKey, { label: string; make: () => Dag }> = {
  seq: { label: 'Suma secuencial (n = 32)', make: dagSeqSum },
  tree: { label: 'Reducción en árbol (n = 32)', make: dagTree },
  hs: { label: 'Scan de Hillis-Steele (n = 16)', make: dagHillisSteele },
  blelloch: { label: 'Scan de Blelloch (n = 16)', make: dagBlelloch },
  msort: { label: 'Mergesort, mezcla secuencial (n = 16)', make: dagMergesort },
  chain: { label: 'Cadena más tareas sueltas', make: dagChainLoose },
};

export function succsOf(d: Dag): number[][] {
  const s: number[][] = d.preds.map(() => []);
  d.preds.forEach((ps, v) => ps.forEach((u) => s[u].push(v)));
  return s;
}

/** Trabajo (número de nodos) y profundidad (nodos del camino más largo). */
export function workSpan(d: Dag): { work: number; span: number; depth: number[] } {
  const depth = d.preds.map(() => 0);
  for (let v = 0; v < d.preds.length; v++) depth[v] = 1 + Math.max(0, ...d.preds[v].map((u) => depth[u]));
  return { work: d.preds.length, span: Math.max(...depth), depth };
}

export type Priority = 'fifo' | 'cp';

export interface Schedule {
  T: number;
  /** paso (1..T) en que se ejecuta cada nodo */
  step: number[];
  /** procesador (0..p−1) que lo ejecuta */
  proc: number[];
  /** nodos ejecutados en cada paso */
  byStep: number[][];
}

/**
 * Planificador voraz: en cada paso ejecuta min(p, listos) nodos listos.
 * fifo: por orden de llegada a la cola; cp: primero los de camino restante más largo.
 */
export function greedySchedule(d: Dag, p: number, prio: Priority): Schedule {
  const n = d.preds.length;
  const succ = succsOf(d);
  const indeg = d.preds.map((x) => x.length);
  const h = Array(n).fill(1);
  for (let v = n - 1; v >= 0; v--) h[v] = 1 + Math.max(0, ...succ[v].map((w) => h[w]));
  let ready: number[] = [];
  for (let v = 0; v < n; v++) if (indeg[v] === 0) ready.push(v);
  const step = Array(n).fill(0);
  const proc = Array(n).fill(0);
  const byStep: number[][] = [];
  let done = 0;
  let t = 0;
  while (done < n) {
    if (prio === 'cp') ready.sort((a, b) => h[b] - h[a] || a - b);
    const run = ready.slice(0, p);
    ready = ready.slice(p);
    t++;
    byStep.push(run);
    const fresh: number[] = [];
    run.forEach((v, i) => {
      step[v] = t;
      proc[v] = i;
      done++;
      for (const w of succ[v]) if (--indeg[w] === 0) fresh.push(w);
    });
    fresh.sort((a, b) => a - b);
    ready = ready.concat(fresh);
  }
  return { T: t, step, proc, byStep };
}

/* ------------------------------------------------------------------ */
/* Scan de Blelloch con operadores intercambiables                      */
/* ------------------------------------------------------------------ */

export type OpKey = 'sum' | 'max' | 'affine' | 'sub';
/** valor genérico: escalar en v[0]; para funciones afines, x ↦ v[0]·x + v[1] */
export type Val = [number, number];

export interface Operator {
  key: OpKey;
  label: string;
  e: Val;
  f: (x: Val, y: Val) => Val;
  show: (v: Val) => string;
  assoc: boolean;
  commut: boolean;
}

const showAffine = (v: Val) => {
  const a = v[0] === 1 ? 'x' : v[0] === -1 ? '−x' : `${minus(String(v[0]))}x`;
  if (v[1] === 0) return a;
  return `${a}${v[1] > 0 ? '+' : '−'}${Math.abs(v[1])}`;
};

export const OPS: Record<OpKey, Operator> = {
  sum: { key: 'sum', label: 'Suma', e: [0, 0], f: (x, y) => [x[0] + y[0], 0], show: (v) => minus(String(v[0])), assoc: true, commut: true },
  max: {
    key: 'max',
    label: 'Máximo',
    e: [-Infinity, 0],
    f: (x, y) => [Math.max(x[0], y[0]), 0],
    show: (v) => (v[0] === -Infinity ? '−∞' : minus(String(v[0]))),
    assoc: true,
    commut: true,
  },
  // (a₁, b₁) ⊕ (a₂, b₂): primero f₁ y después f₂, es decir f₂ ∘ f₁ = (a₂a₁, a₂b₁ + b₂)
  affine: { key: 'affine', label: 'Afín', e: [1, 0], f: (x, y) => [y[0] * x[0], y[0] * x[1] + y[1]], show: showAffine, assoc: true, commut: false },
  sub: { key: 'sub', label: 'Resta', e: [0, 0], f: (x, y) => [x[0] - y[0], 0], show: (v) => minus(String(v[0])), assoc: false, commut: false },
};

export function inputsFor(op: OpKey, n: number, seed: number): Val[] {
  const r = rng(seed);
  if (op === 'affine') return Array.from({ length: n }, () => [r.uniform() < 0.4 ? -1 : 1, r.int(-3, 3)] as Val);
  return Array.from({ length: n }, () => [r.int(0, 9), 0] as Val);
}

export type Range = [number, number] | null; // índices [lo, hi] agregados (como conjunto), null = neutro

export interface ScanFrame {
  phase: 'input' | 'up' | 'clear' | 'down';
  /** tamaño de los bloques que se combinan en esta ronda */
  s: number;
  vals: Val[];
  ranges: Range[];
  /** casillas modificadas: destino y fuentes (en la fila anterior) */
  writes: { to: number; from: number[]; kind: 'op' | 'copy' | 'clear' }[];
  ops: number;
}

const joinR = (a: Range, b: Range): Range => (a === null ? b : b === null ? a : [Math.min(a[0], b[0]), Math.max(a[1], b[1])]);

/** Traza completa del scan exclusivo de Blelloch. swapped = bajada con el orden invertido (t ⊕ x[r]). */
export function blellochTrace(xs: Val[], op: Operator, swapped: boolean): ScanFrame[] {
  const n = xs.length;
  let vals = xs.map((v) => [...v] as Val);
  let ranges: Range[] = xs.map((_, i) => [i, i]);
  let ops = 0;
  const frames: ScanFrame[] = [{ phase: 'input', s: 0, vals, ranges, writes: [], ops }];
  for (let s = 1; s < n; s *= 2) {
    const nv = [...vals];
    const nr = [...ranges];
    const writes: ScanFrame['writes'] = [];
    for (let k = 0; k < n; k += 2 * s) {
      const l = k + s - 1;
      const r = k + 2 * s - 1;
      nv[r] = op.f(vals[l], vals[r]);
      nr[r] = joinR(ranges[l], ranges[r]);
      ops++;
      writes.push({ to: r, from: [l, r], kind: 'op' });
    }
    vals = nv;
    ranges = nr;
    frames.push({ phase: 'up', s, vals, ranges, writes, ops });
  }
  vals = [...vals];
  ranges = [...ranges];
  vals[n - 1] = op.e;
  ranges[n - 1] = null;
  frames.push({ phase: 'clear', s: n, vals, ranges, writes: [{ to: n - 1, from: [], kind: 'clear' }], ops });
  for (let s = n / 2; s >= 1; s /= 2) {
    const nv = [...vals];
    const nr = [...ranges];
    const writes: ScanFrame['writes'] = [];
    for (let k = 0; k < n; k += 2 * s) {
      const l = k + s - 1;
      const r = k + 2 * s - 1;
      nv[l] = vals[r];
      nr[l] = ranges[r];
      nv[r] = swapped ? op.f(vals[l], vals[r]) : op.f(vals[r], vals[l]);
      nr[r] = joinR(ranges[r], ranges[l]);
      ops++;
      writes.push({ to: l, from: [r], kind: 'copy' });
      writes.push({ to: r, from: [r, l], kind: 'op' });
    }
    vals = nv;
    ranges = nr;
    frames.push({ phase: 'down', s, vals, ranges, writes, ops });
  }
  return frames;
}

/** Scan exclusivo secuencial de referencia: ((e ⊕ x₀) ⊕ x₁) ⊕ ... */
export function exclusiveRef(xs: Val[], op: Operator): Val[] {
  const out: Val[] = [];
  let acc = op.e;
  for (const x of xs) {
    out.push(acc);
    acc = op.f(acc, x);
  }
  return out;
}

export const sameVal = (a: Val, b: Val) => a[0] === b[0] && a[1] === b[1];

/* ------------------------------------------------------------------ */
/* Red de ordenación bitónica                                           */
/* ------------------------------------------------------------------ */

export interface Comparator {
  id: number;
  /** cable de arriba y de abajo (i < l) */
  i: number;
  l: number;
  /** true: el mínimo va arriba (cable i); false: el máximo va arriba */
  asc: boolean;
  stage: number;
  sub: number;
  /** tamaño de bloque k de la fase y distancia j */
  k: number;
  j: number;
}

export function bitonicNetwork(n: number): { comps: Comparator[]; stages: { k: number; j: number; width: number }[] } {
  const comps: Comparator[] = [];
  const stages: { k: number; j: number; width: number }[] = [];
  let stage = 0;
  for (let k = 2; k <= n; k *= 2) {
    for (let j = k / 2; j >= 1; j /= 2) {
      for (let i = 0; i < n; i++) {
        const l = i ^ j;
        if (l > i) comps.push({ id: comps.length, i, l, asc: (i & k) === 0, stage, sub: i % (2 * j), k, j });
      }
      stages.push({ k, j, width: j });
      stage++;
    }
  }
  return { comps, stages };
}

/** Aplica la red hasta la etapa `upto` (exclusive); los comparadores rotos no hacen nada. */
export function runNetwork(input: number[], comps: Comparator[], broken: Set<number>, upto = Infinity) {
  const v = [...input];
  const swapped = new Set<number>();
  for (const c of comps) {
    if (c.stage >= upto) break;
    if (broken.has(c.id)) continue;
    const bad = c.asc ? v[c.i] > v[c.l] : v[c.i] < v[c.l];
    if (bad) {
      const t = v[c.i];
      v[c.i] = v[c.l];
      v[c.l] = t;
      swapped.add(c.id);
    }
  }
  return { out: v, swapped };
}

/** Valores en cada frontera de etapa: vals[s] = estado antes de la etapa s (s = 0..S). */
export function stageValues(input: number[], comps: Comparator[], broken: Set<number>, S: number) {
  const vals: number[][] = [[...input]];
  const swapped = new Set<number>();
  let v = [...input];
  for (let s = 0; s < S; s++) {
    v = [...v];
    for (const c of comps) {
      if (c.stage !== s || broken.has(c.id)) continue;
      const bad = c.asc ? v[c.i] > v[c.l] : v[c.i] < v[c.l];
      if (bad) {
        const t = v[c.i];
        v[c.i] = v[c.l];
        v[c.l] = t;
        swapped.add(c.id);
      }
    }
    vals.push(v);
  }
  return { vals, swapped };
}

export const isSorted = (v: number[]) => v.every((x, i) => i === 0 || v[i - 1] <= x);

/** Prueba exhaustiva de las 2^n entradas de ceros y unos. */
export function zeroOneTest(n: number, comps: Comparator[], broken: Set<number>): { fails: number; first: number[] | null } {
  const active = comps.filter((c) => !broken.has(c.id));
  let fails = 0;
  let first: number[] | null = null;
  const v = new Uint8Array(n);
  for (let m = 0; m < 1 << n; m++) {
    for (let b = 0; b < n; b++) v[b] = (m >> b) & 1;
    const orig = Array.from(v);
    for (const c of active) {
      const bad = c.asc ? v[c.i] > v[c.l] : v[c.i] < v[c.l];
      if (bad) {
        const t = v[c.i];
        v[c.i] = v[c.l];
        v[c.l] = t;
      }
    }
    let ok = true;
    for (let b = 1; b < n; b++) if (v[b - 1] > v[b]) ok = false;
    if (!ok) {
      fails++;
      if (!first) first = orig;
    }
  }
  return { fails, first };
}

/** Prueba con permutaciones aleatorias: cuántas de `trials` quedan sin ordenar. */
export function randomPermTest(n: number, comps: Comparator[], broken: Set<number>, trials: number, seed: number) {
  const r = rng(seed);
  let fails = 0;
  for (let t = 0; t < trials; t++) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r.uniform() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (!isSorted(runNetwork(a, comps, broken).out)) fails++;
  }
  return fails;
}
