/*
  Utilidades compartidas por los interactivos de m00-l21 (checkpoints, serialización segura y reanudación exacta).
  - Formato y ganchos de tamaño.
  - Un entrenamiento de juguete cuyo estado es explícito y copiable (pesos, Adam, scheduler, RNG, posición en los
    datos), para comparar una reanudación con la ejecución continua bit a bit.
  - Un modelo simplificado de caché de páginas y disco para la escritura de un checkpoint con un corte de luz.
*/
import { useEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Formato y ganchos                                                   */
/* ------------------------------------------------------------------ */

/** redondeo a centésimas para coordenadas SVG (evita discrepancias de hidratación) */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** número con signo menos tipográfico y sin «−0» */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/** notación científica compacta: 3.2e−7 */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const [m, e] = x.toExponential(digits).split('e');
  const ee = Number(e);
  if (ee >= -2 && ee <= 3) return num(x, Math.max(0, digits + 1 - ee));
  return `${m.replace('-', '−')}·10${sup(ee)}`;
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (n: number) =>
  String(n)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');

export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

/** Ancho real del contenedor (ref de callback: funciona aunque el nodo se monte tarde). */
export function useWidth<T extends HTMLElement>(initial = 640): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 0) setW(Math.max(260, Math.round(width)));
    };
    measure();
    const raf = requestAnimationFrame(measure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [el]);
  return [setEl, w];
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/* ------------------------------------------------------------------ */
/* Generador con estado explícito                                      */
/* ------------------------------------------------------------------ */

/*
  El rng(seed) del kit guarda su estado en un cierre y no se puede leer ni restaurar. Para que «guardar el RNG»
  signifique algo, aquí el estado es un número que se copia: mulberry32 sobre un entero de 32 bits.
*/
export interface Rng {
  s: number;
}
export const makeRng = (seed: number): Rng => ({ s: seed >>> 0 });
export function uniform(g: Rng): number {
  g.s = (g.s + 0x6d2b79f5) >>> 0;
  let t = g.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function normal(g: Rng): number {
  let u = 0;
  while (u === 0) u = uniform(g);
  const v = uniform(g);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
/** permutación de Fisher-Yates de 0..n-1 */
export function permutation(g: Rng, n: number): number[] {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(uniform(g) * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* 1. Entrenamiento de juguete con estado explícito                    */
/* ------------------------------------------------------------------ */

/*
  Regresión lineal con dropout en la entrada, Adam y warmup lineal más coseno. Todo lo que cambia de un paso a otro
  vive en TrainState, y step() es una función determinista de ese estado: es exactamente la hipótesis del teorema
  de reanudación exacta de la lección.
*/
export const SIM = {
  n: 384,
  d: 12,
  batch: 32,
  total: 300,
  warmup: 30,
  peak: 0.05,
  floor: 0.002,
  drop: 0.05,
  b1: 0.9,
  b2: 0.999,
  eps: 1e-8,
  seed: 1234,
};
export const STEPS_PER_EPOCH = SIM.n / SIM.batch;

export interface Dataset {
  X: Float64Array; // n × d por filas
  y: Float64Array;
}

let cachedData: Dataset | null = null;
export function dataset(): Dataset {
  if (cachedData) return cachedData;
  const { n, d } = SIM;
  const g = makeRng(7);
  const scales = Array.from({ length: d }, (_, j) => Math.exp(Math.log(0.25) + (Math.log(4) - Math.log(0.25)) * (j / (d - 1))));
  const wStar = Array.from({ length: d }, () => normal(g));
  const X = new Float64Array(n * d);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < d; j++) {
      const x = normal(g) * scales[j];
      X[i * d + j] = x;
      s += x * wStar[j];
    }
    y[i] = s + 0.5 * normal(g);
  }
  cachedData = { X, y };
  return cachedData;
}

export interface TrainState {
  w: Float64Array; // pesos
  m: Float64Array; // primer momento de Adam
  v: Float64Array; // segundo momento de Adam
  t: number; // contador de pasos de Adam (corrección de sesgo)
  sched: number; // pasos que ha dado el scheduler
  rng: Rng; // RNG del dropout («torch»)
  dataRng: Rng; // generador del sampler
  epoch: number;
  pos: number; // lote dentro de la época
  perm: number[]; // permutación de la época en curso
  global: number; // paso global (progreso)
}

export function lrAt(s: number): number {
  const { warmup, peak, floor, total } = SIM;
  if (s < warmup) return (peak * (s + 1)) / warmup;
  const p = Math.min(1, (s - warmup) / (total - warmup));
  return floor + 0.5 * (peak - floor) * (1 + Math.cos(Math.PI * p));
}

export function initWeights(): Float64Array {
  const g = makeRng(SIM.seed + 1);
  return Float64Array.from({ length: SIM.d }, () => 0.5 * normal(g));
}

export function freshState(): TrainState {
  const dataRng = makeRng(SIM.seed + 2);
  return {
    w: initWeights(),
    m: new Float64Array(SIM.d),
    v: new Float64Array(SIM.d),
    t: 0,
    sched: 0,
    rng: makeRng(SIM.seed),
    dataRng,
    epoch: 0,
    pos: 0,
    perm: permutation(dataRng, SIM.n),
    global: 0,
  };
}

export function cloneState(s: TrainState): TrainState {
  return {
    w: Float64Array.from(s.w),
    m: Float64Array.from(s.m),
    v: Float64Array.from(s.v),
    t: s.t,
    sched: s.sched,
    rng: { s: s.rng.s },
    dataRng: { s: s.dataRng.s },
    epoch: s.epoch,
    pos: s.pos,
    perm: s.perm.slice(),
    global: s.global,
  };
}

/** pérdida de entrenamiento en todo el conjunto, sin dropout: ½ · media de los residuos al cuadrado */
export function fullLoss(w: Float64Array): number {
  const { X, y } = dataset();
  const { n, d } = SIM;
  let L = 0;
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (let j = 0; j < d; j++) p += X[i * d + j] * w[j];
    const r = p - y[i];
    L += r * r;
  }
  return L / (2 * n);
}

/** un paso de entrenamiento; muta s y devuelve el learning rate usado y el tamaño de la actualización */
export function step(s: TrainState): { lr: number; upd: number } {
  const { X, y } = dataset();
  const { n, d, batch, drop, b1, b2, eps } = SIM;
  if (s.pos >= STEPS_PER_EPOCH) {
    s.epoch += 1;
    s.pos = 0;
    s.perm = permutation(s.dataRng, n);
  }
  const idx = s.perm.slice(s.pos * batch, (s.pos + 1) * batch);
  const grad = new Float64Array(d);
  const keep = 1 - drop;
  for (const i of idx) {
    // máscara de dropout (invertido) sobre las entradas
    const mask = new Float64Array(d);
    let p = 0;
    for (let j = 0; j < d; j++) {
      mask[j] = uniform(s.rng) < keep ? 1 / keep : 0;
      p += X[i * d + j] * mask[j] * s.w[j];
    }
    const r = p - y[i];
    for (let j = 0; j < d; j++) grad[j] += (r * X[i * d + j] * mask[j]) / batch;
  }
  const lr = lrAt(s.sched);
  s.t += 1;
  let upd2 = 0;
  for (let j = 0; j < d; j++) {
    s.m[j] = b1 * s.m[j] + (1 - b1) * grad[j];
    s.v[j] = b2 * s.v[j] + (1 - b2) * grad[j] * grad[j];
    const mh = s.m[j] / (1 - b1 ** s.t);
    const vh = s.v[j] / (1 - b2 ** s.t);
    const u = (lr * mh) / (Math.sqrt(vh) + eps);
    s.w[j] -= u;
    upd2 += u * u;
  }
  s.sched += 1;
  s.pos += 1;
  s.global += 1;
  return { lr, upd: Math.sqrt(upd2) };
}

export interface Trace {
  loss: number[]; // pérdida tras el paso k (índice 0 = inicial)
  lr: number[]; // lr del paso k (índice k-1 → paso k)
  w: Float64Array[]; // pesos tras el paso k
  upd: number[];
}

let cachedRef: { trace: Trace; states: TrainState[] } | null = null;
/** ejecución continua de referencia, con el estado completo tras cada paso */
export function reference(): { trace: Trace; states: TrainState[] } {
  if (cachedRef) return cachedRef;
  const s = freshState();
  const states = [cloneState(s)];
  const trace: Trace = { loss: [fullLoss(s.w)], lr: [NaN], w: [Float64Array.from(s.w)], upd: [0] };
  for (let k = 1; k <= SIM.total; k++) {
    const r = step(s);
    trace.loss.push(fullLoss(s.w));
    trace.lr.push(r.lr);
    trace.w.push(Float64Array.from(s.w));
    trace.upd.push(r.upd);
    states.push(cloneState(s));
  }
  cachedRef = { trace, states };
  return cachedRef;
}

export type Part = 'weights' | 'optim' | 'sched' | 'rng' | 'data';
export type Saved = Record<Part, boolean>;

/**
 * Reanuda en el paso k a partir de un checkpoint que solo contiene las partes marcadas. Lo que no se guardó se
 * reconstruye como lo haría un script que arranca de cero: pesos iniciales, Adam vacío, scheduler en el paso 0,
 * RNG resembrado con la semilla raíz y el DataLoader al principio de la época con el sampler resembrado.
 * El progreso (paso global y época) siempre se guarda: sin él no se sabría ni dónde se está.
 */
export function resume(k: number, saved: Saved): Trace & { from: number } {
  const ref = reference();
  const ck = ref.states[k];
  const fresh = freshState();
  const s = cloneState(fresh);
  s.global = ck.global;
  s.epoch = ck.epoch;
  if (saved.weights) s.w = Float64Array.from(ck.w);
  if (saved.optim) {
    s.m = Float64Array.from(ck.m);
    s.v = Float64Array.from(ck.v);
    s.t = ck.t;
  }
  if (saved.sched) s.sched = ck.sched;
  if (saved.rng) s.rng = { s: ck.rng.s };
  if (saved.data) {
    s.dataRng = { s: ck.dataRng.s };
    s.pos = ck.pos;
    s.perm = ck.perm.slice();
  } else {
    // la época se repite desde el lote 0 con el sampler recién sembrado
    s.pos = 0;
  }
  const trace: Trace = { loss: [], lr: [], w: [], upd: [] };
  for (let i = 0; i <= SIM.total; i++) {
    if (i < k) {
      trace.loss.push(ref.trace.loss[i]);
      trace.lr.push(ref.trace.lr[i]);
      trace.w.push(ref.trace.w[i]);
      trace.upd.push(ref.trace.upd[i]);
    } else if (i === k) {
      trace.loss.push(fullLoss(s.w));
      trace.lr.push(ref.trace.lr[i]);
      trace.w.push(Float64Array.from(s.w));
      trace.upd.push(ref.trace.upd[i]);
    } else {
      const r = step(s);
      trace.loss.push(fullLoss(s.w));
      trace.lr.push(r.lr);
      trace.w.push(Float64Array.from(s.w));
      trace.upd.push(r.upd);
    }
  }
  return { ...trace, from: k };
}

/** distancia euclídea entre pesos */
export function dist(a: Float64Array, b: Float64Array): number {
  let s = 0;
  for (let j = 0; j < a.length; j++) s += (a[j] - b[j]) ** 2;
  return Math.sqrt(s);
}

/* ------------------------------------------------------------------ */
/* 2. Escritura de un checkpoint con un corte de luz                   */
/* ------------------------------------------------------------------ */

/*
  Modelo simplificado de un sistema de ficheros con diario (ext4 en modo ordered con asignación diferida, NTFS):
  - los cambios de metadatos (crear, truncar, renombrar) quedan registrados en el diario al terminar la operación;
  - los datos de write() van primero a la caché de páginas (RAM) y el núcleo los escribe al disco WB unidades de
    tiempo después, o en cuanto fsync() lo exige.
  Tras el corte, la RAM se pierde y solo cuenta lo que hay en el disco.
*/
export type WriteMode = 'direct' | 'atomic';
export type OpKind = 'open' | 'write' | 'flush' | 'fsync' | 'close' | 'replace';
export interface WOp {
  kind: OpKind;
  t0: number;
  t1: number;
  chunk?: number;
  code: string;
}
export const CHUNKS = 8;
export const WB = 2.5;
export const T_AXIS = 12;
const DUR: Record<OpKind, number> = { open: 0.6, write: 1, flush: 0.4, fsync: 1.6, close: 0.4, replace: 0.6 };

export function writePlan(mode: WriteMode, fsync: boolean): WOp[] {
  const ops: WOp[] = [];
  let t = 0;
  const push = (kind: OpKind, code: string, chunk?: number) => {
    ops.push({ kind, t0: r2(t), t1: r2(t + DUR[kind]), chunk, code });
    t += DUR[kind];
  };
  const target = mode === 'direct' ? 'ckpt.pt' : 'ckpt.pt.tmp';
  push('open', `f = open("${target}", "wb")${mode === 'direct' ? '   # trunca a 0 bytes' : ''}`);
  for (let i = 0; i < CHUNKS; i++) push('write', `f.write(bloque ${i + 1} de ${CHUNKS})`, i);
  push('flush', 'f.flush()   # del búfer de Python al núcleo');
  if (fsync) push('fsync', 'os.fsync(f.fileno())   # de la caché de páginas al disco');
  push('close', 'f.close()');
  if (mode === 'atomic') push('replace', 'os.replace("ckpt.pt.tmp", "ckpt.pt")');
  return ops;
}

export type Cell = 'v1' | 'v2' | 'none';
export interface FileView {
  name: string;
  cells: Cell[];
}
export interface CrashState {
  ram: FileView[];
  disk: FileView[];
  /** lo que encuentra torch.load("ckpt.pt") tras reiniciar */
  load: { ok: boolean; version?: 'v1' | 'v2'; error?: string };
  current: WOp | null;
  done: boolean;
}

const full = (c: Cell): Cell[] => Array(CHUNKS).fill(c);

export function crashAt(mode: WriteMode, fsync: boolean, c: number): CrashState {
  const ops = writePlan(mode, fsync);
  const done = (op?: WOp) => !!op && op.t1 <= c + 1e-9;
  const open = ops.find((o) => o.kind === 'open')!;
  const writes = ops.filter((o) => o.kind === 'write');
  const fs = ops.find((o) => o.kind === 'fsync');
  const rep = ops.find((o) => o.kind === 'replace');
  const written = writes.map((w) => done(w));
  const persisted = writes.map((w) => done(w) && (w.t1 + WB <= c + 1e-9 || done(fs)));
  // tamaño en disco: prefijo persistido (la asignación diferida hace crecer el fichero al escribir al disco)
  let nPers = 0;
  while (nPers < CHUNKS && persisted[nPers]) nPers++;
  const newOnDisk: Cell[] = Array.from({ length: CHUNKS }, (_, i) => (i < nPers ? 'v2' : 'none'));
  const newInRam: Cell[] = written.map((w) => (w ? 'v2' : 'none'));
  const ram: FileView[] = [];
  const disk: FileView[] = [];
  let ckpt: Cell[];
  if (mode === 'direct') {
    ckpt = done(open) ? newOnDisk : full('v1');
    disk.push({ name: 'ckpt.pt', cells: ckpt });
    if (done(open)) ram.push({ name: 'ckpt.pt', cells: newInRam });
  } else {
    const replaced = done(rep);
    ckpt = replaced ? newOnDisk : full('v1');
    disk.push({ name: 'ckpt.pt', cells: ckpt });
    if (done(open) && !replaced) disk.push({ name: 'ckpt.pt.tmp', cells: newOnDisk });
    if (done(open)) ram.push({ name: replaced ? 'ckpt.pt' : 'ckpt.pt.tmp', cells: newInRam });
  }
  const n2 = ckpt.filter((x) => x === 'v2').length;
  let load: CrashState['load'];
  if (ckpt.every((x) => x === 'v1')) load = { ok: true, version: 'v1' };
  else if (n2 === CHUNKS) load = { ok: true, version: 'v2' };
  else if (n2 === 0) load = { ok: false, error: 'EOFError (0 bytes)' };
  else load = { ok: false, error: 'RuntimeError: PytorchStreamReader failed reading zip archive: failed finding central directory' };
  const current = ops.find((o) => o.t0 <= c && c < o.t1) ?? null;
  return { ram, disk, load, current, done: c >= ops[ops.length - 1].t1 };
}

/** tramos del eje de tiempo en los que un corte deja sin ningún checkpoint válido */
export function fatalWindows(mode: WriteMode, fsync: boolean): [number, number][] {
  const out: [number, number][] = [];
  const N = 1200;
  let start: number | null = null;
  for (let i = 0; i <= N; i++) {
    const c = (i / N) * T_AXIS;
    const bad = !crashAt(mode, fsync, c).load.ok;
    if (bad && start === null) start = c;
    if (!bad && start !== null) {
      out.push([r2(start), r2(c)]);
      start = null;
    }
  }
  if (start !== null) out.push([r2(start), T_AXIS]);
  return out;
}
