/*
  Utilidades compartidas por los interactivos de m08-l05 (análisis amortizado).
  Todo es puro (sin React ni importaciones del kit) para poder comprobarlo con Node contra Python.
  Modelo de coste común a toda la lección: escribir un elemento cuesta 1, copiar un elemento al redimensionar cuesta 1,
  y cada operación elemental sobre una pila (push o pop) cuesta 1.
*/

/** Coordenada de SVG redondeada a centésimas: servidor y navegador coinciden. */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con `digits` decimales y signo menos tipográfico. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Array dinámico: crecimiento                                          */
/* ------------------------------------------------------------------ */

export type GrowPolicy = { kind: 'mul'; g: number } | { kind: 'add'; k: number };

/** Capacidad tras ampliar cuando el array está lleno. De 0 se pasa a 1 (o a k); siempre crece al menos 1. */
export function nextCapacity(cap: number, p: GrowPolicy): number {
  if (p.kind === 'add') return cap + Math.max(1, Math.round(p.k));
  if (cap === 0) return 1;
  return Math.max(cap + 1, Math.ceil(p.g * cap - 1e-9));
}

/** Cota amortizada de append con factor de crecimiento g: 1 + g/(g-1) = (2g-1)/(g-1). */
export const amortBound = (g: number) => (2 * g - 1) / (g - 1);

export interface ArrayStep {
  /** tamaño tras la operación (1-based) */
  n: number;
  /** capacidad tras la operación */
  cap: number;
  /** capacidad antes de la operación */
  capBefore: number;
  /** elementos copiados en esta operación */
  copied: number;
  /** coste real: 1 (escribir) + copias */
  cost: number;
  grew: boolean;
  /** potencial Φ = (g·n - cap)/(g - 1) tras la operación (solo con factor multiplicativo) */
  phi: number;
  /** coste amortizado = cost + Φ_i - Φ_{i-1} */
  amort: number;
  /** coste acumulado T(n) */
  total: number;
}

export function simulateArray(N: number, p: GrowPolicy): ArrayStep[] {
  const steps: ArrayStep[] = [];
  let cap = 0;
  let n = 0;
  let total = 0;
  let phiPrev = 0;
  const g = p.kind === 'mul' ? p.g : 2;
  for (let i = 0; i < N; i++) {
    const capBefore = cap;
    let copied = 0;
    let grew = false;
    if (n === cap) {
      copied = n;
      cap = nextCapacity(cap, p);
      grew = true;
    }
    n += 1;
    const cost = 1 + copied;
    total += cost;
    const phi = p.kind === 'mul' ? (g * n - cap) / (g - 1) : 0;
    steps.push({ n, cap, capBefore, copied, cost, grew, phi, amort: cost + phi - phiPrev, total });
    phiPrev = phi;
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* Array dinámico: contracción                                          */
/* ------------------------------------------------------------------ */

export type ShrinkPolicy = 'naive' | 'quarter';
export type Op = 'push' | 'pop';

export interface ShrinkStep {
  op: Op;
  /** false si el pop se hizo sobre un array vacío (no hace nada) */
  applied: boolean;
  num: number;
  cap: number;
  cost: number;
  resize: 'grow' | 'shrink' | null;
  total: number;
}

/** ¿Se contrae tras un pop que deja `num` elementos en capacidad `cap`? */
export function shouldShrink(num: number, cap: number, policy: ShrinkPolicy): boolean {
  if (cap < 2) return false;
  return policy === 'naive' ? 2 * num <= cap : 4 * num <= cap;
}

export function runShrink(ops: Op[], policy: ShrinkPolicy, start: { num: number; cap: number }): ShrinkStep[] {
  let { num, cap } = start;
  let total = 0;
  const out: ShrinkStep[] = [];
  for (const op of ops) {
    let cost = 1;
    let resize: 'grow' | 'shrink' | null = null;
    let applied = true;
    if (op === 'push') {
      if (num === cap) {
        cost += num;
        cap = cap === 0 ? 1 : 2 * cap;
        resize = 'grow';
      }
      num += 1;
    } else if (num === 0) {
      cost = 0;
      applied = false;
    } else {
      num -= 1;
      if (shouldShrink(num, cap, policy)) {
        cost += num;
        cap = Math.floor(cap / 2);
        resize = 'shrink';
      }
    }
    total += cost;
    out.push({ op, applied, num, cap, cost, resize, total });
  }
  return out;
}

/** Potencial «en V» de la política de un cuarto: cero con el array medio lleno, 2·(num - cap/2) por encima y cap/2 - num por debajo. */
export function phiV(num: number, cap: number): number {
  if (cap === 0) return 0;
  return 2 * num >= cap ? 2 * num - cap : cap / 2 - num;
}

/* ------------------------------------------------------------------ */
/* Contador binario                                                     */
/* ------------------------------------------------------------------ */

export const BITS = 16;

export interface CounterState {
  /** valor inicial desde el que se cuentan los incrementos */
  start: number;
  /** valor actual */
  value: number;
  /** incrementos realizados desde `start` */
  m: number;
  /** cambios acumulados por bit (índice 0 = bit menos significativo) */
  flips: number[];
  /** coste de cada incremento (los últimos `KEEP`) */
  costs: number[];
  /** bits que cambiaron en el último incremento */
  last: number[];
  total: number;
}

export const KEEP = 64;

export function newCounter(start = 0): CounterState {
  return { start, value: start, m: 0, flips: Array(BITS).fill(0), costs: [], last: [], total: 0 };
}

export const popcount = (v: number) => {
  let c = 0;
  let x = v;
  while (x > 0) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
};

/** Aplica `times` incrementos (se detiene al desbordar los 16 bits). */
export function incrementCounter(s: CounterState, times = 1): CounterState {
  const flips = s.flips.slice();
  let costs = s.costs.slice();
  let value = s.value;
  let last = s.last;
  let total = s.total;
  let m = s.m;
  const maxV = 2 ** BITS - 1;
  for (let t = 0; t < times && value < maxV; t++) {
    const changed: number[] = [];
    let i = 0;
    let v = value;
    while ((v & 1) === 1) {
      changed.push(i);
      v >>>= 1;
      i++;
    }
    changed.push(i);
    value += 1;
    for (const b of changed) flips[b] += 1;
    total += changed.length;
    m += 1;
    last = changed;
    costs.push(changed.length);
    if (costs.length > KEEP) costs = costs.slice(costs.length - KEEP);
  }
  return { start: s.start, value, m, flips, costs, last, total };
}

/** Cambios que debe haber tenido el bit i tras m incrementos desde `start`: floor((start+m)/2^i) - floor(start/2^i). */
export const predictedFlips = (start: number, m: number, i: number) => Math.floor((start + m) / 2 ** i) - Math.floor(start / 2 ** i);

/* ------------------------------------------------------------------ */
/* Cola con dos pilas y mínimo de ventana                               */
/* ------------------------------------------------------------------ */

export interface QItem {
  v: number;
  /** mínimo de la pila desde este elemento hacia abajo */
  m: number;
}

export interface QEvent {
  kind: 'enq' | 'move' | 'deq';
  /** instante de la serie al que pertenece */
  t: number;
  inn: QItem[];
  out: QItem[];
  /** elemento tocado */
  v: number;
  /** coste de este evento (push o pop = 1; mover = 2) */
  cost: number;
  /** coste acumulado */
  total: number;
  /** mínimo de la ventana, si el evento cierra el instante t y la ventana está completa */
  answer: number | null;
  /** nº de enq hasta aquí */
  enqs: number;
}

/**
 * Recorre `series` con una ventana de tamaño w usando una cola con dos pilas que guarda el mínimo en cada elemento.
 * En cada instante t entra x_t y, si el tamaño supera w, sale el más antiguo. Devuelve todos los eventos elementales.
 */
export function windowEvents(series: number[], w: number): QEvent[] {
  let inn: QItem[] = [];
  let out: QItem[] = [];
  const ev: QEvent[] = [];
  let total = 0;
  let enqs = 0;
  const snap = (kind: QEvent['kind'], t: number, v: number, cost: number) => {
    total += cost;
    ev.push({ kind, t, inn: inn.slice(), out: out.slice(), v, cost, total, answer: null, enqs });
  };
  for (let t = 0; t < series.length; t++) {
    const x = series[t];
    const m = inn.length ? Math.min(x, inn[inn.length - 1].m) : x;
    inn = [...inn, { v: x, m }];
    enqs += 1;
    snap('enq', t, x, 1);
    if (t >= w) {
      if (out.length === 0) {
        while (inn.length) {
          const top = inn[inn.length - 1];
          inn = inn.slice(0, -1);
          const mm = out.length ? Math.min(top.v, out[out.length - 1].m) : top.v;
          out = [...out, { v: top.v, m: mm }];
          snap('move', t, top.v, 2);
        }
      }
      const gone = out[out.length - 1];
      out = out.slice(0, -1);
      snap('deq', t, gone.v, 1);
    }
    if (t >= w - 1) {
      const a = inn.length ? inn[inn.length - 1].m : Infinity;
      const b = out.length ? out[out.length - 1].m : Infinity;
      ev[ev.length - 1].answer = Math.min(a, b);
    }
  }
  return ev;
}

/** Mínimo de ventana por fuerza bruta (referencia). */
export function windowMinBrute(series: number[], w: number): (number | null)[] {
  return series.map((_, t) => (t < w - 1 ? null : Math.min(...series.slice(t - w + 1, t + 1))));
}

/** Series de ejemplo (deterministas). */
export function makeSeries(kind: 'random' | 'up' | 'down' | 'saw', n: number, seed = 7): number[] {
  const out: number[] = [];
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < n; i++) {
    if (kind === 'random') out.push(1 + Math.floor(next() * 9));
    else if (kind === 'up') out.push(1 + Math.floor((i * 8) / Math.max(1, n - 1)));
    else if (kind === 'down') out.push(9 - Math.floor((i * 8) / Math.max(1, n - 1)));
    else out.push(1 + (i % 7) + (i % 2));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Desamortización: copia incremental                                   */
/* ------------------------------------------------------------------ */

export interface LatencyStep {
  /** tamaño tras la operación */
  n: number;
  /** latencia de este append */
  cost: number;
  /** capacidad del buffer en uso tras la operación */
  cap: number;
  /** si hay migración en curso: capacidad del buffer nuevo y copiados hasta ahora */
  migrating: { newCap: number; ptr: number } | null;
}

/** Duplicación de golpe: la latencia de la operación que llena el array es 1 + n. */
export function simulateBlocking(N: number, cap0 = 2): LatencyStep[] {
  const out: LatencyStep[] = [];
  let cap = cap0;
  let n = 0;
  for (let i = 0; i < N; i++) {
    let cost = 1;
    if (n === cap) {
      cost += n;
      cap *= 2;
    }
    n += 1;
    out.push({ n, cost, cap, migrating: null });
  }
  return out;
}

/**
 * Duplicación incremental: cuando quedan R = ceil(cap/k) huecos libres se reserva el buffer doble y cada append
 * copia k elementos viejos además de escribir el suyo. Al llenarse el buffer viejo ya está todo copiado y se
 * cambia el puntero en O(1). Latencia máxima: 1 + k.
 */
export function simulateIncremental(N: number, k: number, cap0 = 2): LatencyStep[] {
  const out: LatencyStep[] = [];
  let cap = cap0;
  let n = 0;
  let mig: { newCap: number; ptr: number } | null = null;
  for (let i = 0; i < N; i++) {
    let cost = 1;
    if (!mig && cap - n <= Math.ceil(cap / k)) mig = { newCap: 2 * cap, ptr: 0 };
    n += 1;
    if (mig) {
      const c = Math.min(k, n - mig.ptr);
      mig = { newCap: mig.newCap, ptr: mig.ptr + c };
      cost += c;
    }
    if (mig && n === cap) {
      if (mig.ptr !== n) throw new Error('migración incompleta');
      cap = mig.newCap;
      mig = null;
    }
    out.push({ n, cost, cap, migrating: mig });
  }
  return out;
}
