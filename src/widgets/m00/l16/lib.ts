/*
  Utilidades compartidas por los interactivos de m00-l16 (GPU local: ejecución asíncrona, memoria y precisión mixta).
  Formato, ganchos de tamaño y los tres modelos que hay detrás de las figuras:
  - la línea de tiempo CPU/GPU de un bucle de kernels (asincronía y cronómetros),
  - el presupuesto de memoria de un entrenamiento (coeficientes medidos con hooks en la lección),
  - un asignador con caché simplificado con las reglas de PyTorch para bloques grandes.
*/
import { useEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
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

/** tiempo en µs con unidad adecuada */
export function fmtUs(us: number): string {
  if (us < 1000) return `${us >= 100 ? us.toFixed(0) : us.toFixed(1)} µs`;
  const ms = us / 1000;
  return `${ms >= 100 ? ms.toFixed(0) : ms >= 10 ? ms.toFixed(1) : ms.toFixed(2)} ms`;
}

export const GiB = 2 ** 30;
export const MiB = 2 ** 20;

/** bytes en GiB o MiB */
export function fmtGiB(b: number, digits = 2): string {
  if (Math.abs(b) < GiB) return `${num(b / MiB, b / MiB >= 100 ? 0 : 1)} MiB`;
  return `${num(b / GiB, digits)} GiB`;
}

/** número grande compacto: 124.4 M, 1.3 B */
export function fmtCount(n: number): string {
  if (n >= 1e9) return `${num(n / 1e9, 2)} B`;
  if (n >= 1e6) return `${num(n / 1e6, n >= 1e8 ? 0 : 1)} M`;
  if (n >= 1e3) return `${num(n / 1e3, 0)} k`;
  return `${n}`;
}

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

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

/**
 * Ancho en píxeles del contenedor, para dibujar el SVG a tamaño real y que los textos no encojan en móvil.
 * Usa una ref de callback: si el nodo se monta más tarde (hidratación diferida de la isla), se observa igualmente.
 */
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

/* ------------------------------------------------------------------ */
/* 1. Línea de tiempo CPU / GPU                                        */
/* ------------------------------------------------------------------ */

export type Clock = 'naive' | 'sync' | 'events';

export interface TimelineParams {
  /** número de kernels del bucle medido */
  n: number;
  /** duración de cada kernel en la GPU (µs) */
  gpu: number;
  /** coste en la CPU de lanzar un kernel (µs) */
  launch: number;
  /** trabajo de CPU entre kernels (µs), p. ej. preparar datos o lógica de Python */
  cpuWork: number;
  /** .item() tras cada kernel */
  item: boolean;
  /** calentamiento antes de medir (si no, la primera llamada paga la inicialización perezosa) */
  warm: boolean;
  /** coste de la primera llamada (inicialización de cuBLAS, carga de módulos), µs */
  init: number;
  /** coste de una sincronización (ida y vuelta CPU-GPU, copia del escalar), µs */
  syncCost: number;
}

export interface Box {
  t0: number;
  t1: number;
  kind: 'launch' | 'init' | 'wait' | 'cpu' | 'kernel' | 'event';
  i: number;
}

export interface Timeline {
  cpu: Box[];
  gpu: Box[];
  /** instante (µs) en que se lee perf_counter al final, para cada cronómetro */
  stop: Record<Clock, number>;
  /** instante de arranque del cronómetro (t0 = 0 siempre en la CPU) */
  start: number;
  /** sellos de los eventos CUDA en la GPU */
  evStart: number;
  evEnd: number;
  /** fin real del trabajo de GPU */
  gpuEnd: number;
  /** primer kernel en la GPU */
  gpuStart: number;
  /** suma de las duraciones de los kernels */
  busy: number;
  /** llegadas (fin del lanzamiento) de cada kernel a la cola */
  ready: number[];
  end: number;
}

/**
 * Simula un bucle `for i in range(n): y = f(y); [y.item()]; [trabajo de CPU]` con un único stream.
 * La CPU lanza cada kernel en `launch` µs y sigue; la GPU ejecuta en orden en cuanto el kernel está en la cola
 * y ha terminado el anterior. Un .item() bloquea la CPU hasta que la GPU termina ese kernel, más `syncCost`.
 * Los eventos CUDA son marcas en la cola: la GPU las sella cuando las alcanza.
 */
export function simulateTimeline(p: TimelineParams): Timeline {
  const cpu: Box[] = [];
  const gpu: Box[] = [];
  const ready: number[] = [];
  let c = 0;
  let g = 0;
  // evento de inicio: se encola en t = 0 y cuesta poco (lo contamos dentro del primer lanzamiento)
  const evLaunch = 2;
  cpu.push({ t0: 0, t1: evLaunch, kind: 'event', i: -1 });
  c = evLaunch;
  const evStart = Math.max(c, g);
  g = evStart;
  if (!p.warm) {
    cpu.push({ t0: c, t1: c + p.init, kind: 'init', i: 0 });
    c += p.init;
  }
  let gpuStart = Infinity;
  for (let i = 0; i < p.n; i++) {
    cpu.push({ t0: c, t1: c + p.launch, kind: 'launch', i });
    c += p.launch;
    ready.push(c);
    const s = Math.max(c, g);
    gpu.push({ t0: s, t1: s + p.gpu, kind: 'kernel', i });
    gpuStart = Math.min(gpuStart, s);
    g = s + p.gpu;
    // el .item() lee el resultado justo después de lanzarlo (p. ej. registrar la pérdida); después, el trabajo de CPU
    if (p.item) {
      const until = Math.max(c, g) + p.syncCost;
      if (until > c) cpu.push({ t0: c, t1: until, kind: 'wait', i });
      c = until;
    }
    if (p.cpuWork > 0) {
      cpu.push({ t0: c, t1: c + p.cpuWork, kind: 'cpu', i });
      c += p.cpuWork;
    }
  }
  // evento de fin
  cpu.push({ t0: c, t1: c + evLaunch, kind: 'event', i: -2 });
  const cAfterEv = c + evLaunch;
  const evEnd = Math.max(cAfterEv, g);
  const naiveStop = c;
  const syncStop = Math.max(c, g) + p.syncCost;
  const eventsStop = Math.max(cAfterEv, g) + p.syncCost; // event.synchronize(): la CPU espera al sello
  const end = Math.max(syncStop, eventsStop);
  return {
    cpu,
    gpu,
    stop: { naive: naiveStop, sync: syncStop, events: eventsStop },
    start: 0,
    evStart,
    evEnd,
    gpuEnd: g,
    gpuStart,
    busy: p.n * p.gpu,
    ready,
    end,
  };
}

/** lo que mide cada cronómetro (µs) */
export function measured(tl: Timeline, clock: Clock): number {
  if (clock === 'events') return tl.evEnd - tl.evStart;
  return tl.stop[clock] - tl.start;
}

/* ------------------------------------------------------------------ */
/* 2. Presupuesto de memoria de un entrenamiento                       */
/* ------------------------------------------------------------------ */

export type Precision = 'fp32' | 'fp16' | 'bf16';
export type OptKind = 'sgd' | 'momentum' | 'adam';

export interface TransformerCfg {
  L: number;
  h: number;
  /** cabezas: h / 64 */
  a: number;
  /** contexto (longitud de secuencia de entrenamiento) */
  s: number;
  V: number;
}

/** número de parámetros de un GPT con pesos de embedding y de la cabeza atados */
export function gptParams(c: TransformerCfg): { P: number; Pmat: number } {
  const perLayer = 12 * c.h * c.h + 13 * c.h;
  const P = c.V * c.h + c.s * c.h + c.L * perLayer + 2 * c.h;
  // parámetros que pasan por una multiplicación de matrices (los que autocast copia a 16 bits)
  const Pmat = c.L * 12 * c.h * c.h + c.V * c.h;
  return { P, Pmat };
}

/**
 * Bytes que autograd guarda por capa y en la cabeza, medidos con saved_tensors_hooks en la lección:
 * fp32: 64·bsh + 4·a·b·s² por capa y 4·bsV en la cabeza; autocast (fp16 o bf16): 36·bsh + 6·a·b·s² y 6·bsV.
 * Con atención eficiente (SDPA/Flash) desaparece el término en s². El gradiente de los logits añade
 * en el backward unos 8·bsV (fp32) o 4·bsV (autocast) de espacio de trabajo.
 */
export const ACT_COEF: Record<'fp32' | 'amp', { h: number; att: number; v: number; work: number }> = {
  fp32: { h: 64, att: 4, v: 4, work: 8 },
  amp: { h: 36, att: 6, v: 6, work: 4 },
};

export interface Budget {
  weights: number;
  grads: number;
  optim: number;
  copies: number;
  acts: number;
  work: number;
  total: number;
}

export const OPT_STATES: Record<OptKind, number> = { sgd: 0, momentum: 1, adam: 2 };

export function budgetTransformer(c: TransformerCfg, b: number, prec: Precision, opt: OptKind, sdpa: boolean): Budget {
  const { P, Pmat } = gptParams(c);
  const k = ACT_COEF[prec === 'fp32' ? 'fp32' : 'amp'];
  const bsh = b * c.s * c.h;
  const att = sdpa ? 0 : k.att * c.a * b * c.s * c.s;
  const acts = c.L * (k.h * bsh + att) + k.v * b * c.s * c.V;
  const work = k.work * b * c.s * c.V;
  const weights = 4 * P;
  const grads = 4 * P;
  const optim = 4 * OPT_STATES[opt] * P;
  const copies = prec === 'fp32' ? 0 : 2 * Pmat;
  return { weights, grads, optim, copies, acts, work, total: weights + grads + optim + copies + acts + work };
}

/** modo «solo parámetros»: activaciones por ejemplo en fp32 dadas; autocast las reduce a 36/64 (bloque transformer) */
export function budgetParams(P: number, actPerSampleFp32: number, b: number, prec: Precision, opt: OptKind): Budget {
  const factor = prec === 'fp32' ? 1 : 36 / 64;
  const weights = 4 * P;
  const grads = 4 * P;
  const optim = 4 * OPT_STATES[opt] * P;
  const copies = prec === 'fp32' ? 0 : 2 * P;
  const acts = b * actPerSampleFp32 * factor;
  return { weights, grads, optim, copies, acts, work: 0, total: weights + grads + optim + copies + acts };
}

/* ------------------------------------------------------------------ */
/* 3. Asignador con caché (bloques grandes, unidades de 0.25 GiB)      */
/* ------------------------------------------------------------------ */

/** unidad de la simulación: 1/4 GiB */
export const UNIT = 0.25;

export interface Block {
  /** posición dentro del segmento (unidades) */
  off: number;
  size: number;
  /** nombre del tensor que lo ocupa, o null si está libre en la caché */
  owner: string | null;
}

export interface Segment {
  id: number;
  size: number;
  blocks: Block[];
}

export type Op = { kind: 'alloc'; name: string; size: number } | { kind: 'free'; name: string } | { kind: 'empty' };

export interface AllocState {
  segments: Segment[];
  /** tensores vivos: nombre → tamaño (unidades) */
  live: Record<string, number>;
  /** último evento */
  last: { op: Op; ok: boolean; how?: 'reuse' | 'malloc' | 'malloc-after-release' | 'oom' | 'freed' | 'released'; detail?: string } | null;
  /** datos del error de memoria, si la última operación falló */
  oom: { request: number; driverFree: number; allocated: number; reservedFree: number; limit: number } | null;
  nextSeg: number;
}

export interface Device {
  /** memoria total de la GPU (unidades) */
  total: number;
  /** ocupada por el contexto CUDA y otros procesos (unidades) */
  others: number;
  /** límite del proceso, set_per_process_memory_fraction (unidades) */
  limit: number;
  /** expandable_segments:True (Linux): las páginas libres se pueden devolver y reutilizar sin importar los huecos */
  expandable: boolean;
}

export const emptyState = (): AllocState => ({ segments: [], live: {}, last: null, oom: null, nextSeg: 1 });

const reservedOf = (s: AllocState) => s.segments.reduce((a, g) => a + g.size, 0);
const allocatedOf = (s: AllocState) => Object.values(s.live).reduce((a, x) => a + x, 0);

export function stats(s: AllocState, d: Device) {
  const reserved = reservedOf(s);
  const allocated = allocatedOf(s);
  const cachedFree = reserved - allocated;
  let largestFree = 0;
  for (const g of s.segments) for (const b of g.blocks) if (!b.owner) largestFree = Math.max(largestFree, b.size);
  const driverFree = Math.max(0, Math.min(d.limit, d.total - d.others) - reserved);
  return { reserved, allocated, cachedFree, largestFree, driverFree, smi: reserved + d.others };
}

function mergeFree(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (prev && !prev.owner && !b.owner) prev.size += b.size;
    else out.push({ ...b });
  }
  let off = 0;
  for (const b of out) {
    b.off = off;
    off += b.size;
  }
  return out;
}

/** aplica una operación (copia inmutable del estado) */
export function apply(s0: AllocState, op: Op, d: Device): AllocState {
  const s: AllocState = { segments: s0.segments.map((g) => ({ ...g, blocks: g.blocks.map((b) => ({ ...b })) })), live: { ...s0.live }, last: null, oom: null, nextSeg: s0.nextSeg };
  if (op.kind === 'free') {
    if (!(op.name in s.live)) return { ...s, last: { op, ok: false } };
    delete s.live[op.name];
    for (const g of s.segments) {
      for (const b of g.blocks) if (b.owner === op.name) b.owner = null;
      g.blocks = mergeFree(g.blocks);
    }
    s.last = { op, ok: true, how: 'freed' };
    return s;
  }
  if (op.kind === 'empty') {
    const before = s.segments.length;
    s.segments = s.segments.filter((g) => g.blocks.some((b) => b.owner));
    s.last = { op, ok: true, how: 'released', detail: String(before - s.segments.length) };
    return s;
  }
  // reserva: 1) mejor ajuste entre los bloques libres de la caché
  const size = op.size;
  let best: { g: Segment; i: number } | null = null;
  for (const g of s.segments)
    g.blocks.forEach((b, i) => {
      if (!b.owner && b.size >= size && (!best || b.size < best.g.blocks[best.i].size)) best = { g, i };
    });
  const place = (g: Segment, i: number) => {
    const b = g.blocks[i];
    const rest = b.size - size;
    const nb: Block[] = [{ off: b.off, size, owner: op.name }];
    if (rest > 0) nb.push({ off: b.off + size, size: rest, owner: null });
    g.blocks.splice(i, 1, ...nb);
    s.live[op.name] = size;
  };
  if (best) {
    const { g, i } = best as { g: Segment; i: number };
    place(g, i);
    s.last = { op, ok: true, how: 'reuse', detail: `segmento ${g.id}` };
    return s;
  }
  const st = stats(s, d);
  if (d.expandable) {
    // modelo de expandable_segments: un solo segmento que crece; las páginas libres se desmapean y se reutilizan
    const freeTotal = st.driverFree + st.cachedFree;
    if (freeTotal >= size) {
      // compacta conceptualmente: devuelve las páginas libres y mapea las que faltan al final
      for (const g of s.segments) g.blocks = g.blocks.filter((b) => b.owner);
      for (const g of s.segments) {
        g.blocks = mergeFree(g.blocks);
        g.size = g.blocks.reduce((a, b) => a + b.size, 0);
      }
      s.segments = s.segments.filter((g) => g.size > 0);
      const g: Segment = { id: s.nextSeg++, size, blocks: [{ off: 0, size, owner: op.name }] };
      s.segments.push(g);
      s.live[op.name] = size;
      s.last = { op, ok: true, how: 'malloc', detail: 'páginas nuevas' };
      return s;
    }
  } else {
    // 2) cudaMalloc de un segmento nuevo del tamaño pedido
    if (st.driverFree >= size) {
      const g: Segment = { id: s.nextSeg++, size, blocks: [{ off: 0, size, owner: op.name }] };
      s.segments.push(g);
      s.live[op.name] = size;
      s.last = { op, ok: true, how: 'malloc' };
      return s;
    }
    // 3) libera los segmentos de la caché que están enteros libres y reintenta
    const keep = s.segments.filter((g) => g.blocks.some((b) => b.owner));
    if (keep.length < s.segments.length) {
      const released = s.segments.length - keep.length;
      s.segments = keep;
      const st2 = stats(s, d);
      if (st2.driverFree >= size) {
        const g: Segment = { id: s.nextSeg++, size, blocks: [{ off: 0, size, owner: op.name }] };
        s.segments.push(g);
        s.live[op.name] = size;
        s.last = { op, ok: true, how: 'malloc-after-release', detail: String(released) };
        return s;
      }
    }
  }
  const st3 = stats(s, d);
  s.oom = { request: size, driverFree: st3.driverFree, allocated: st3.allocated, reservedFree: st3.cachedFree, limit: Math.min(d.limit, d.total - d.others) };
  s.last = { op, ok: false, how: 'oom' };
  return s;
}

export function run(ops: Op[], d: Device): AllocState {
  let s = emptyState();
  for (const op of ops) s = apply(s, op, d);
  return s;
}
