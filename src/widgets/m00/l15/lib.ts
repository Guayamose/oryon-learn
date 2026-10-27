import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

export const r2 = (x: number) => Math.round(x * 100) / 100;

/** número con signo menos tipográfico y punto decimal */
export function num(x: number, d = 1): string {
  const s = Math.abs(x).toFixed(d);
  return x < 0 && Number(s) !== 0 ? `−${s}` : s;
}

export const pct = (x: number, d = 0) => `${(100 * x).toFixed(d)} %`;

/** entero con los miles separados por un espacio fino, como en el texto (10 001, 50 000) */
export function fmtInt(x: number): string {
  const s = String(Math.round(Math.abs(x)));
  const g = s.length > 4 ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : s;
  return x < 0 ? `−${g}` : g;
}

/** tiempos en ms: µs, ms o s */
export function fmtMs(t: number): string {
  if (t < 1) return `${(t * 1000).toFixed(0)} µs`;
  if (t < 10) return `${t.toFixed(1)} ms`;
  if (t < 1000) return `${t.toFixed(0)} ms`;
  return `${(t / 1000).toFixed(t < 10000 ? 2 : 1)} s`;
}

export function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KiB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(b < 10 * 1024 ** 2 ? 1 : 0)} MiB`;
  return `${(b / 1024 ** 3).toFixed(2)} GiB`;
}

/** ancho en píxeles del contenedor, para que los textos del SVG no encojan en móvil */
export function useWidth<T extends HTMLElement>(initial = 640): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setW(Math.max(260, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ------------------------------------------------------------------ */
/* Simulación del pipeline del DataLoader (tiempos en ms)              */
/* ------------------------------------------------------------------ */

export interface PipeParams {
  /** num_workers */
  W: number;
  /** coste de cargar y transformar una muestra en un núcleo (ms) */
  c: number;
  /** batch_size */
  B: number;
  /** prefetch_factor (lotes en vuelo por trabajador) */
  pf: number;
  /** cómputo de un paso en la GPU (ms) */
  C: number;
  /** núcleos de CPU disponibles para los trabajadores */
  P: number;
  /** pin_memory=True y .to(device, non_blocking=True) */
  pin: boolean;
  /** bytes de una muestra tal como viaja a la GPU */
  sampleBytes: number;
  /** coeficiente de variación del tiempo de carga de un lote (0 = todos iguales) */
  cv: number;
}

/** ancho de banda medido en el equipo del laboratorio (RTX 4060 Laptop, PCIe 4.0 x8), en bytes por ms */
export const BW = {
  pinned: 12.1e6, // memoria fijada: 12.1 GB/s
  pageable: 8.2e6, // memoria paginable: 8.2 GB/s
  pinCopy: 13e6, // copia a memoria fijada en el hilo de pin_memory: unos 13 GB/s
  collate: 10e6, // apilar el lote (torch.stack) en el trabajador: unos 10 GB/s
};

export interface Bar {
  t0: number;
  t1: number;
  k: number;
}

export interface PipeResult {
  /** barras de carga por fila: trabajadores (o el proceso principal si W = 0) */
  loads: Bar[][];
  /** esperas del proceso principal en next(iterador) */
  waits: Bar[];
  /** tiempo del principal bloqueado en una copia síncrona (sin memoria fijada) */
  stalls: Bar[];
  /** copias CPU -> GPU y pasos de cómputo */
  copies: Bar[];
  computes: Bar[];
  /** tiempo de una carga de lote en un trabajador */
  L: number;
  /** copia por PCIe de un lote */
  X: number;
  /** tiempo de paso medio en régimen estacionario */
  step: number;
  /** fracción del tiempo con la GPU ocupada (copias incluidas como ocupación del bus, no del cómputo) */
  util: number;
  /** espera media por paso del proceso principal */
  wait: number;
  /** lotes listos y sin consumir a lo largo del tiempo: [t, n] */
  queue: [number, number][];
  /** instante en que la GPU termina el paso k */
  done: number[];
}

/**
 * Simulación de eventos del protocolo de torch.utils.data con num_workers = W > 0:
 * el lote j se asigna al trabajador j mod W (in_order=True), hay como mucho W·pf tareas en vuelo, y cada vez que
 * el proceso principal consume el lote k envía la tarea k + W·pf. Con W = 0 el principal carga él mismo.
 * La GPU ejecuta en orden copia y cómputo del mismo stream. La CPU puede ir como mucho un paso por delante
 * de la GPU. Sin memoria fijada la copia es síncrona: el principal espera a que la GPU acabe el paso anterior
 * y la copia.
 */
export function simulatePipeline(p: PipeParams, steps = 64): PipeResult {
  const { W, c, B, pf, C, P, pin, sampleBytes, cv } = p;
  const bytes = B * sampleBytes;
  const slow = W > 0 ? Math.max(1, W / P) : 1;
  const L = B * c * slow + bytes / BW.collate;
  const pinT = pin ? bytes / BW.pinCopy : 0;
  const X = bytes / (pin ? BW.pinned : BW.pageable);
  // duración de la carga del lote j: lognormal de media L y coeficiente de variación cv, siempre la misma para j
  const sig = Math.sqrt(Math.log(1 + cv * cv));
  const g = rng(17);
  const Lj = Array.from({ length: steps }, () => L * Math.exp(sig * g.normal() - (sig * sig) / 2));

  const loads: Bar[][] = Array.from({ length: Math.max(1, W) }, () => []);
  const waits: Bar[] = [];
  const stalls: Bar[] = [];
  const copies: Bar[] = [];
  const computes: Bar[] = [];
  const done: number[] = [];
  const ready: number[] = new Array(steps).fill(Infinity);
  const obtained: number[] = [];

  let mainFree = 0;
  let gpuFree = 0;
  if (W === 0) {
    for (let k = 0; k < steps; k++) {
      const s = mainFree;
      const e = s + Lj[k] + pinT; // en W = 0 el propio principal carga, apila y fija
      loads[0].push({ t0: s, t1: e, k });
      ready[k] = e;
      const O = e;
      obtained.push(O);
      let ce: number;
      if (pin) {
        const cs = Math.max(O, gpuFree);
        ce = cs + X;
        copies.push({ t0: cs, t1: ce, k });
        mainFree = Math.max(O, k > 0 ? done[k - 1] : 0);
      } else {
        const cs = Math.max(O, gpuFree);
        ce = cs + X;
        copies.push({ t0: cs, t1: ce, k });
        stalls.push({ t0: O, t1: ce, k });
        mainFree = ce;
      }
      computes.push({ t0: ce, t1: ce + C, k });
      gpuFree = ce + C;
      done.push(gpuFree);
    }
  } else {
    const inflight = W * pf;
    const workerFree = new Array(W).fill(0);
    const loadEnd: number[] = new Array(steps).fill(Infinity);
    const dispatch: number[] = new Array(steps).fill(Infinity);
    let pinFree = 0;
    const runTask = (j: number) => {
      const w = j % W;
      const s = Math.max(dispatch[j], workerFree[w]);
      const e = s + Lj[j];
      workerFree[w] = e;
      loadEnd[j] = e;
      loads[w].push({ t0: s, t1: e, k: j });
    };
    for (let j = 0; j < Math.min(inflight, steps); j++) {
      dispatch[j] = 0;
      runTask(j);
    }
    for (let k = 0; k < steps; k++) {
      // el hilo de pin_memory procesa los lotes en orden
      const pe = pin ? Math.max(loadEnd[k], pinFree) + pinT : loadEnd[k];
      pinFree = pe;
      ready[k] = pe;
      const O = Math.max(pe, mainFree);
      if (O > mainFree + 1e-9) waits.push({ t0: mainFree, t1: O, k });
      obtained.push(O);
      const j = k + inflight;
      if (j < steps) {
        dispatch[j] = O;
        runTask(j);
      }
      const cs = Math.max(O, gpuFree);
      const ce = cs + X;
      copies.push({ t0: cs, t1: ce, k });
      if (pin) {
        mainFree = Math.max(O, k > 0 ? done[k - 1] : 0);
      } else {
        stalls.push({ t0: O, t1: ce, k });
        mainFree = ce;
      }
      computes.push({ t0: ce, t1: ce + C, k });
      gpuFree = ce + C;
      done.push(gpuFree);
    }
  }

  // régimen estacionario: segunda mitad de la simulación
  const a = Math.floor(steps / 2);
  const step = (done[steps - 1] - done[a - 1]) / (steps - a);
  const util = Math.min(1, C / step);
  const wsum = waits.filter((b) => b.k >= a).reduce((s, b) => s + (b.t1 - b.t0), 0);
  const wait = W === 0 ? Lj.slice(a).reduce((s2, x) => s2 + x + pinT, 0) / (steps - a) : wsum / (steps - a);

  // cola de lotes listos sin consumir
  const ev: [number, number][] = [];
  for (let k = 0; k < steps; k++) {
    if (Number.isFinite(ready[k])) ev.push([ready[k], +1]);
    ev.push([obtained[k], -1]);
  }
  ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const queue: [number, number][] = [[0, 0]];
  let q = 0;
  for (const [t, d] of ev) {
    q += d;
    queue.push([t, Math.max(0, q)]);
  }

  return { loads, waits, stalls, copies, computes, L, X, step, util, wait, queue, done };
}

/* ------------------------------------------------------------------ */
/* Samplers                                                            */
/* ------------------------------------------------------------------ */

export type SamplerKind = 'seq' | 'random' | 'replace' | 'weighted';

export interface EpochPlan {
  batches: number[][];
  /** lote incompleto descartado por drop_last (o null) */
  dropped: number[] | null;
}

/**
 * Índices que produce cada época. Un único generador avanza de época en época (como el de un DataLoader creado
 * una vez); con reseed se vuelve a sembrar al empezar cada época y todas salen iguales.
 */
export function samplerEpochs(kind: SamplerKind, labels: number[], B: number, dropLast: boolean, seed: number, reseed: boolean, epochs = 3): EpochPlan[] {
  const n = labels.length;
  let g = rng(seed * 7919 + 13);
  const counts = new Map<number, number>();
  for (const y of labels) counts.set(y, (counts.get(y) ?? 0) + 1);
  const w = labels.map((y) => 1 / (counts.get(y) as number));
  const wsum = w.reduce((s, x) => s + x, 0);
  const out: EpochPlan[] = [];
  for (let e = 0; e < epochs; e++) {
    if (reseed) g = rng(seed * 7919 + 13);
    let order: number[];
    if (kind === 'seq') order = labels.map((_, i) => i);
    else if (kind === 'random') {
      order = labels.map((_, i) => i);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(g.uniform() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    } else if (kind === 'replace') order = labels.map(() => Math.floor(g.uniform() * n));
    else {
      order = labels.map(() => {
        let u = g.uniform() * wsum;
        for (let i = 0; i < n; i++) {
          u -= w[i];
          if (u <= 0) return i;
        }
        return n - 1;
      });
    }
    const batches: number[][] = [];
    for (let s = 0; s < n; s += B) batches.push(order.slice(s, s + B));
    let dropped: number[] | null = null;
    if (batches.length && batches[batches.length - 1].length < B && dropLast) dropped = batches.pop() as number[];
    out.push({ batches, dropped });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Longitudes de secuencias y agrupación en lotes                      */
/* ------------------------------------------------------------------ */

export type LenDist = 'lognormal' | 'uniform' | 'bimodal';
export type Strategy = 'random' | 'bucket' | 'sorted';

export const TMAX = 128;

export function makeLengths(dist: LenDist, n: number, seed = 3): number[] {
  const g = rng(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let l: number;
    if (dist === 'uniform') l = 1 + Math.floor(g.uniform() * TMAX);
    else if (dist === 'lognormal') l = Math.round(Math.exp(g.normal(3.2, 0.6)));
    else l = g.uniform() < 0.7 ? Math.round(g.normal(14, 4)) : Math.round(g.normal(90, 14));
    out.push(Math.min(TMAX, Math.max(1, l)));
  }
  return out;
}

/** lotes de índices según la estrategia; pool = tamaño del cubo en lotes (solo para bucket) */
export function makeBatches(lengths: number[], B: number, strategy: Strategy, pool: number, seed = 11): number[][] {
  const n = lengths.length;
  const g = rng(seed);
  const shuffle = <T,>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(g.uniform() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const idx = shuffle(Array.from({ length: n }, (_, i) => i));
  const chunk = (a: number[]) => {
    const out: number[][] = [];
    for (let s = 0; s < a.length; s += B) out.push(a.slice(s, s + B));
    return out;
  };
  if (strategy === 'random') return chunk(idx);
  if (strategy === 'sorted') return chunk([...idx].sort((a, b) => lengths[a] - lengths[b] || a - b));
  const out: number[][] = [];
  const P = pool * B;
  for (let s = 0; s < n; s += P) {
    const part = idx.slice(s, s + P).sort((a, b) => lengths[a] - lengths[b] || a - b);
    out.push(...chunk(part));
  }
  return shuffle(out);
}

/** fracción de cómputo desperdiciada en relleno con coste ∝ longitud^k */
export function wasteOf(batches: number[][], lengths: number[], k: 1 | 2): { waste: number; perBatch: number[] } {
  let useful = 0;
  let total = 0;
  const perBatch = batches.map((b) => {
    const m = Math.max(...b.map((i) => lengths[i]));
    const u = b.reduce((s, i) => s + lengths[i] ** k, 0);
    const t = b.length * m ** k;
    useful += u;
    total += t;
    return 1 - u / t;
  });
  return { waste: 1 - useful / total, perBatch };
}
