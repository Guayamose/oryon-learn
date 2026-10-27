/*
  Utilidades compartidas por los interactivos de m00-l17 (profiling).
  - Formato numérico con signo menos tipográfico y unidades de tiempo.
  - Ganchos de tamaño (ancho del contenedor, pantalla estrecha).
  - Modelo del perfil de un script numérico y de cómo lo ven un perfilador determinista y uno por muestreo.
  - Simulador de mediciones ruidosas (calentamiento, atípicos, deriva) y de sus estadísticos.
  - Simulador de eventos discretos de un paso de entrenamiento: DataLoader, hilo de CPU y cola de la GPU.
  La parte numérica no importa nada del kit, para poder probarla aparte con Node.
*/
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin «−0». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Porcentaje a partir de una fracción: 0.153 → «15.3 %». */
export const pct = (f: number, digits = 1) => `${num(100 * f, digits)} %`;

/** Porcentaje con signo explícito: 0.05 → «+5.0 %». */
export const spct = (f: number, digits = 1) => `${f > 0 ? '+' : ''}${num(100 * f, digits)} %`;

/** Tiempo en milisegundos con la unidad más legible. */
export function fmtMs(ms: number, digits = 2): string {
  if (!Number.isFinite(ms)) return '∞';
  const a = Math.abs(ms);
  if (a >= 1000) return `${num(ms / 1000, digits)} s`;
  if (a >= 1) return `${num(ms, a >= 100 ? 0 : a >= 10 ? 1 : digits)} ms`;
  return `${num(ms * 1000, a * 1000 >= 100 ? 0 : 1)} µs`;
}

/** Coordenada de píxel redondeada a centésimas (evita discrepancias de hidratación entre Node y el navegador). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Ganchos de tamaño                                                   */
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

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Ancho en píxeles del elemento referenciado (se actualiza al redimensionar). */
export function useWidth<T extends HTMLElement>(initial = 640): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useIsoLayoutEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setW(Math.max(240, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ------------------------------------------------------------------ */
/* Aleatoriedad reproducible                                           */
/* ------------------------------------------------------------------ */

/** mulberry32 con normales por Box-Muller: el mismo generador que rng() del kit, sin depender de él. */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let x = 0;
    while (x === 0) x = u();
    return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u());
  };
  return { u, normal };
}

/* ------------------------------------------------------------------ */
/* Estadísticos                                                        */
/* ------------------------------------------------------------------ */

/** Cuantil con interpolación lineal (el método por defecto de np.quantile). */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const h = (sorted.length - 1) * q;
  const lo = Math.floor(h);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

export const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export const median = (a: number[]) => quantile([...a].sort((p, q) => p - q), 0.5);

/* ------------------------------------------------------------------ */
/* 1. Perfil de un script numérico                                      */
/* ------------------------------------------------------------------ */

/**
  Árbol de llamadas del script de la lección (preparar datos con NumPy, k-medias con bucles de Python, informe).
  `self` es el tiempo propio real en ms por ejecución, sin perfilador; `calls`, las llamadas por ejecución.
  Los totales están calibrados con la celda de la lección en Pyodide (preparar ≈ 80 ms, kmeans ≈ 14 ms, el 15 % del total); el
  reparto interno de cada fase es un modelo plausible, no una medida.
*/
export interface FrameSpec {
  name: string;
  calls: number;
  self: number;
  /** función de C (builtin o método de NumPy): cProfile la ve; py-spy sin --native, no */
  c?: boolean;
  children?: FrameSpec[];
}

export const SCRIPT: FrameSpec = {
  name: 'experimento',
  calls: 1,
  self: 0.3,
  children: [
    {
      name: 'preparar',
      calls: 1,
      self: 49.5,
      children: [
        { name: 'ndarray.cumsum', calls: 1, self: 8.0, c: true },
        {
          name: 'estandarizar',
          calls: 1,
          self: 7.0,
          children: [
            { name: 'ndarray.mean', calls: 1, self: 3.5, c: true },
            { name: 'ndarray.std', calls: 1, self: 1.0, c: true, children: [{ name: '_var', calls: 1, self: 11.0 }] },
          ],
        },
      ],
    },
    {
      name: 'kmeans_lento',
      calls: 1,
      self: 0.6,
      children: [
        {
          name: 'mas_cercano',
          calls: 4500,
          self: 1.3,
          children: [
            { name: 'len', calls: 4500, self: 0.3, c: true },
            {
              name: 'min',
              calls: 4500,
              self: 2.2,
              c: true,
              children: [{ name: '<lambda>', calls: 18000, self: 3.0, children: [{ name: 'distancia2', calls: 18000, self: 4.4 }] }],
            },
          ],
        },
        { name: 'np.mean', calls: 12, self: 2.4 },
      ],
    },
    { name: 'np.bincount', calls: 1, self: 0.05, c: true },
  ],
};

export type ProfMode = 'real' | 'cprofile' | 'pyspy';

export interface FlameNode {
  id: string;
  name: string;
  depth: number;
  calls: number;
  c: boolean;
  /** tiempos reales (ms por ejecución) */
  selfReal: number;
  cumReal: number;
  /** lo que muestra el modo elegido, en ms por ejecución (en py-spy, fracción de muestras por la duración real) */
  self: number;
  cum: number;
  /** muestras propias y acumuladas (solo py-spy) */
  sSelf: number;
  sCum: number;
  /** posición horizontal en unidades de la raíz [0, 1] */
  x0: number;
  x1: number;
  children: FlameNode[];
  parent: FlameNode | null;
  /** py-spy sin --native no ve los marcos de C: no se dibujan y sus hijos bajan un nivel */
  hidden: boolean;
}

export interface FlameResult {
  root: FlameNode;
  nodes: FlameNode[];
  /** tiempo total del programa tal y como corre bajo el perfilador (ms por ejecución) */
  wall: number;
  wallReal: number;
  samples: number;
  depth: number;
}

/**
  Construye el flame graph que muestra cada perfilador.
  - real: los tiempos verdaderos.
  - cprofile: cada llamada añade `h` µs al tiempo propio de la función llamada (modelo de sobrecarga fija por evento).
  - pyspy: `samples` muestras de la pila tomadas uniformemente en el tiempo real; cada una cae en el tiempo propio
    de una función con probabilidad proporcional a él (sin sobrecarga, con ruido binomial). Sin --native, el tiempo
    de las funciones de C se atribuye a la función de Python que las llama.
*/
export function buildFlame(spec: FrameSpec, mode: ProfMode, opts: { h: number; samples: number; seed: number; native?: boolean }): FlameResult {
  const nodes: FlameNode[] = [];
  const mk = (s: FrameSpec, depth: number, parent: FlameNode | null, id: string): FlameNode => {
    const n: FlameNode = { id, name: s.name, depth, calls: s.calls, c: !!s.c, selfReal: s.self, cumReal: 0, self: 0, cum: 0, sSelf: 0, sCum: 0, x0: 0, x1: 0, children: [], parent, hidden: false };
    nodes.push(n);
    n.children = (s.children ?? []).map((ch, i) => mk(ch, depth + 1, n, `${id}.${i}`));
    n.cumReal = n.selfReal + n.children.reduce((a, ch) => a + ch.cumReal, 0);
    return n;
  };
  const root = mk(spec, 0, null, 'r');
  const wallReal = root.cumReal;
  let samples = 0;

  if (mode === 'real') {
    for (const n of nodes) n.self = n.selfReal;
  } else if (mode === 'cprofile') {
    for (const n of nodes) n.self = n.selfReal + (n.calls * opts.h) / 1000;
  } else {
    // py-spy: muestreo categórico de «hojas» (tiempo propio de cada marco) con probabilidad self/total
    const native = !!opts.native;
    // sin --native, el tiempo propio de un marco de C pasa al primer antepasado de Python
    const owner = (n: FlameNode): FlameNode => {
      let o = n;
      while (!native && o.c && o.parent) o = o.parent;
      return o;
    };
    const cats = nodes.map((n) => ({ n: owner(n), p: n.selfReal / wallReal }));
    const cdf: number[] = [];
    let acc = 0;
    for (const c of cats) cdf.push((acc += c.p));
    const r = makeRng(opts.seed);
    const N = Math.max(1, Math.round(opts.samples));
    for (let k = 0; k < N; k++) {
      const x = r.u() * acc;
      let lo = 0;
      let hi = cdf.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] < x) lo = mid + 1;
        else hi = mid;
      }
      cats[lo].n.sSelf += 1;
    }
    samples = N;
    for (const n of nodes) n.self = (n.sSelf / N) * wallReal;
  }
  // acumulados y muestras acumuladas
  const fill = (n: FlameNode) => {
    n.children.forEach(fill);
    n.cum = n.self + n.children.reduce((a, ch) => a + ch.cum, 0);
    n.sCum = n.sSelf + n.children.reduce((a, ch) => a + ch.sCum, 0);
  };
  fill(root);
  // en py-spy sin --native los marcos de C no existen: se dibujan vacíos (anchura 0)
  const place = (n: FlameNode, x0: number) => {
    const w = root.cum > 0 ? n.cum / root.cum : 0;
    n.x0 = x0;
    n.x1 = x0 + w;
    let x = x0;
    for (const ch of n.children) {
      place(ch, x);
      x = ch.x1;
    }
  };
  place(root, 0);
  if (mode === 'pyspy' && !opts.native) {
    const redepth = (n: FlameNode, d: number) => {
      n.hidden = n.c && n.parent !== null;
      n.depth = n.hidden ? d - 1 : d;
      for (const ch of n.children) redepth(ch, n.depth + 1);
    };
    redepth(root, 0);
  }
  const depth = Math.max(...nodes.filter((n) => !n.hidden).map((n) => n.depth)) + 1;
  return { root, nodes, wall: mode === 'cprofile' ? root.cum : wallReal, wallReal, samples, depth };
}

/* ------------------------------------------------------------------ */
/* 2. Mediciones ruidosas                                               */
/* ------------------------------------------------------------------ */

export type Stat = 'mean' | 'median' | 'min';
export type Order = 'seq' | 'inter';

export interface NoiseCfg {
  /** tiempo real de A, en ms */
  tau: number;
  /** mejora real de B: τ_B = τ_A (1 − δ) */
  delta: number;
  n: number;
  /** coeficiente de variación del ruido gaussiano */
  cv: number;
  warm: boolean;
  outliers: boolean;
  drift: boolean;
  order: Order;
  /** descarta las primeras WARM_N mediciones de cada versión */
  dropWarm: boolean;
}

export const WARM_N = 5;
export const OUT_P = 0.06;
export const OUT_MEAN = 0.8; // en unidades de τ
export const DRIFT = 0.08; // ralentización relativa al final de la sesión

export interface Meas {
  /** posición en el orden de medida (0 .. 2n − 1) */
  k: number;
  v: 'A' | 'B';
  /** índice dentro de su versión */
  i: number;
  t: number;
  outlier: boolean;
}

/** Una sesión de 2n medidas: n de A y n de B, en el orden elegido. */
export function session(cfg: NoiseCfg, seed: number): Meas[] {
  const r = makeRng(seed);
  const out: Meas[] = [];
  const total = 2 * cfg.n;
  for (let k = 0; k < total; k++) {
    const v: 'A' | 'B' = cfg.order === 'seq' ? (k < cfg.n ? 'A' : 'B') : k % 2 === 0 ? 'A' : 'B';
    const i = cfg.order === 'seq' ? (k < cfg.n ? k : k - cfg.n) : k >> 1;
    const tau = v === 'A' ? cfg.tau : cfg.tau * (1 - cfg.delta);
    let f = 1 + cfg.cv * r.normal();
    if (cfg.warm) f += 1.6 * Math.exp(-i / 1.2);
    if (cfg.drift) f *= 1 + DRIFT * (k / Math.max(1, total - 1));
    let t = tau * Math.max(0.2, f);
    let outlier = false;
    if (cfg.outliers && r.u() < OUT_P) {
      outlier = true;
      t += -Math.log(1 - r.u()) * OUT_MEAN * cfg.tau;
    }
    out.push({ k, v, i, t, outlier });
  }
  return out;
}

export function statOf(ts: number[], s: Stat): number {
  if (!ts.length) return NaN;
  if (s === 'mean') return mean(ts);
  if (s === 'min') return Math.min(...ts);
  return median(ts);
}

/** Estimación de la mejora en una sesión: 1 − S(B)/S(A). */
export function estimate(ms: Meas[], cfg: NoiseCfg, s: Stat): { a: number; b: number; d: number } {
  const keep = (m: Meas) => !cfg.dropWarm || m.i >= WARM_N;
  const A = ms.filter((m) => m.v === 'A' && keep(m)).map((m) => m.t);
  const B = ms.filter((m) => m.v === 'B' && keep(m)).map((m) => m.t);
  const a = statOf(A, s);
  const b = statOf(B, s);
  return { a, b, d: 1 - b / a };
}

/** Distribución de la mejora estimada sobre R sesiones independientes. */
export function replicate(cfg: NoiseCfg, s: Stat, R: number, seed: number): number[] {
  const ds: number[] = [];
  for (let j = 0; j < R; j++) ds.push(estimate(session(cfg, seed * 7919 + j * 104729 + 13), cfg, s).d);
  return ds;
}

/* ------------------------------------------------------------------ */
/* 3. Simulador de una traza de entrenamiento                            */
/* ------------------------------------------------------------------ */

export type KType = 'copy' | 'mm' | 'ew' | 'opt';
export interface TraceCfg {
  workers: 0 | 1 | 2 | 4;
  batch: 32 | 128 | 512;
  /** .item() al final de cada paso */
  item: boolean;
  /** compilar: fusiona los elementwise y lanza menos kernels con menos sobrecarga */
  compiled: boolean;
}

export interface Block {
  row: string;
  kind: 'load' | 'wait' | 'launch' | 'sync' | KType;
  t0: number;
  t1: number;
  step: number;
  label: string;
}

export interface TraceResult {
  blocks: Block[];
  rows: string[];
  end: number;
  /** inicio y fin de la ventana activa (pasos WARM_STEPS .. STEPS − 1) */
  w0: number;
  w1: number;
  stepMs: number;
  throughput: number;
  gpuBusy: number;
  launchMs: number;
  dataWaitMs: number;
  syncMs: number;
  gpuMs: number;
  kernels: number;
  kernelMedianUs: number;
  mmShare: number;
  /** huecos de la GPU dentro de la ventana activa */
  gaps: [number, number][];
  syncMarks: number[];
  stepMarks: number[];
  /** ritmo máximo al que llegan los lotes: L con 0 trabajadores (en serie), L/w con w */
  dataPeriod: number;
}

/** pasos simulados; solo se dibujan y miden los SHOW_STEPS últimos (régimen estacionario, como la ventana activa del schedule) */
export const STEPS = 32;
export const SHOW_STEPS = 8;
export const WARM_STEPS = STEPS - SHOW_STEPS;
/** tiempo de un trabajador por ejemplo: leer, decodificar, aumentar y colar (ms) */
export const LOAD_PER_SAMPLE = 0.045;
/** coste de CPU de un kernel en modo eager: despacho de Python y de ATen más cudaLaunchKernel (ms) */
export const LAUNCH_EAGER = 0.025;
export const LAUNCH_COMPILED = 0.012;
/** sobrecarga fija del bucle de Python por paso (ms) */
export const STEP_PY = 0.08;

/** Secuencia de kernels de un paso: tipo y duración en ms en la GPU. */
export function stepKernels(B: number, compiled: boolean): { k: KType; d: number; label: string }[] {
  const mm = () => ({ k: 'mm' as KType, d: 0.004 + 0.0006 * B, label: 'matmul (GEMM)' });
  const ew = () => ({ k: 'ew' as KType, d: 0.003 + 0.0002 * B, label: 'elementwise' });
  const fused = () => ({ k: 'ew' as KType, d: 0.003 + 0.0003 * B, label: 'elementwise fusionado' });
  const ks: { k: KType; d: number; label: string }[] = [{ k: 'copy', d: 0.002 + 0.00012 * B, label: 'copia H2D del lote' }];
  const L = 4;
  if (!compiled) {
    for (let l = 0; l < L; l++) ks.push(mm(), ew(), ew(), ew());
    ks.push(ew(), ew(), ew());
    for (let l = 0; l < L; l++) ks.push(mm(), mm(), ew(), ew(), ew());
    for (let j = 0; j < 12; j++) ks.push({ k: 'opt', d: 0.006, label: 'optimizador (foreach)' });
  } else {
    for (let l = 0; l < L; l++) ks.push(mm(), fused());
    ks.push(fused());
    for (let l = 0; l < L; l++) ks.push(mm(), mm(), fused());
    for (let j = 0; j < 2; j++) ks.push({ k: 'opt', d: 0.02, label: 'optimizador fusionado' });
  }
  return ks;
}

export function simulateTrace(cfg: TraceCfg): TraceResult {
  const B = cfg.batch;
  const blocks: Block[] = [];
  const L = B * LOAD_PER_SAMPLE;
  const launch = cfg.compiled ? LAUNCH_COMPILED : LAUNCH_EAGER;
  const ks = stepKernels(B, cfg.compiled);
  const w = cfg.workers;
  const rows: string[] = [];
  for (let j = 0; j < w; j++) rows.push(`DataLoader ${j}`);
  rows.push('CPU (Python)', 'GPU (stream 7)');
  const CPU = 'CPU (Python)';
  const GPU = 'GPU (stream 7)';

  // trabajadores: lote i en el trabajador i mod w; cola acotada a 2 lotes por trabajador (prefetch_factor = 2)
  const ready: number[] = [];
  const consumed: number[] = [];
  const workerFree = Array(Math.max(1, w)).fill(0);
  let cpu = 0;
  let gpu = 0;
  const gpuEnd: number[] = [];
  const produce = (upto: number) => {
    for (let i = ready.length; i <= upto; i++) {
      const wk = i % w;
      const gate = i - 2 * w >= 0 ? consumed[i - 2 * w] ?? Infinity : 0;
      if (!Number.isFinite(gate)) break;
      const t0 = Math.max(workerFree[wk], gate);
      workerFree[wk] = t0 + L;
      ready[i] = t0 + L;
      blocks.push({ row: `DataLoader ${wk}`, kind: 'load', t0, t1: t0 + L, step: i, label: `lote ${i} (trabajador ${wk})` });
    }
  };
  const syncMarks: number[] = [];
  const stepMarks: number[] = [];
  let launchSum = 0;
  let waitSum = 0;
  let syncSum = 0;
  for (let s = 0; s < STEPS; s++) {
    const inWin = s >= WARM_STEPS;
    stepMarks.push(cpu);
    // datos
    if (w === 0) {
      blocks.push({ row: CPU, kind: 'load', t0: cpu, t1: cpu + L, step: s, label: `carga del lote ${s} en el hilo principal` });
      cpu += L;
      if (inWin) waitSum += L;
    } else {
      // los lotes que puede ir preparando cada trabajador (hasta 2w por delante del consumo)
      produce(s + 2 * w - 1);
      const r = ready[s];
      if (r > cpu) {
        blocks.push({ row: CPU, kind: 'wait', t0: cpu, t1: r, step: s, label: `espera del lote ${s}` });
        if (inWin) waitSum += r - cpu;
        cpu = r;
      }
    }
    consumed[s] = cpu;
    // bucle de Python y lanzamientos: un bloque de CPU por paso, kernels encolados uno a uno
    const c0 = cpu;
    cpu += STEP_PY;
    for (const k of ks) {
      cpu += launch;
      const g0 = Math.max(cpu, gpu);
      gpu = g0 + k.d;
      blocks.push({ row: GPU, kind: k.k, t0: g0, t1: gpu, step: s, label: k.label });
    }
    blocks.push({ row: CPU, kind: 'launch', t0: c0, t1: cpu, step: s, label: `Python y ${ks.length} lanzamientos (paso ${s})` });
    if (inWin) launchSum += cpu - c0;
    gpuEnd.push(gpu);
    if (cfg.item) {
      // .item(): copia D2H de un escalar; la CPU espera a que la GPU vacíe la cola
      const t1 = Math.max(cpu, gpu) + 0.01;
      blocks.push({ row: CPU, kind: 'sync', t0: cpu, t1, step: s, label: '.item(): cudaStreamSynchronize' });
      if (inWin) syncSum += t1 - cpu;
      cpu = t1;
      syncMarks.push(t1);
    }
  }
  // los trabajadores siguen preparando los lotes siguientes, que el bucle ya no consume en la ventana
  const endAbs = Math.max(cpu, gpu);
  if (w > 0) produce(STEPS - 1 + 2 * w);
  // recorte: se muestra desde el comienzo en la CPU del primer paso de la ventana hasta el final del último
  const tS = Math.min(stepMarks[WARM_STEPS], gpuEnd[WARM_STEPS - 1]);
  const shown = blocks
    .filter((b) => b.t1 > tS && b.t0 < endAbs)
    .map((b) => ({ ...b, t0: Math.max(b.t0, tS) - tS, t1: Math.min(b.t1, endAbs) - tS }));
  blocks.length = 0;
  blocks.push(...shown);
  const end = endAbs - tS;
  const w0 = gpuEnd[WARM_STEPS - 1] - tS;
  const w1 = gpuEnd[STEPS - 1] - tS;
  for (let i = 0; i < syncMarks.length; i++) syncMarks[i] -= tS;
  for (let i = 0; i < stepMarks.length; i++) stepMarks[i] -= tS;
  const nWin = STEPS - WARM_STEPS;
  const stepMs = (w1 - w0) / nWin;
  // ocupación y huecos de la GPU en la ventana
  const g = blocks.filter((b) => b.row === GPU).sort((p, q) => p.t0 - q.t0);
  let busy = 0;
  let mm = 0;
  const gaps: [number, number][] = [];
  let last = w0;
  for (const b of g) {
    const a = Math.max(b.t0, w0);
    const e = Math.min(b.t1, w1);
    if (e > a) {
      busy += e - a;
      if (b.kind === 'mm') mm += e - a;
    }
    if (b.t0 > last && b.t0 <= w1) gaps.push([last, Math.min(b.t0, w1)]);
    last = Math.max(last, b.t1);
  }
  const ds = ks.map((k) => k.d * 1000).sort((p, q) => p - q);
  return {
    blocks,
    rows,
    end,
    w0,
    w1,
    stepMs,
    throughput: (B / stepMs) * 1000,
    gpuBusy: busy / (w1 - w0),
    launchMs: launchSum / nWin,
    dataWaitMs: waitSum / nWin,
    syncMs: syncSum / nWin,
    gpuMs: ks.reduce((a, k) => a + k.d, 0),
    kernels: ks.length,
    kernelMedianUs: quantile(ds, 0.5),
    mmShare: busy > 0 ? mm / busy : 0,
    gaps: gaps.filter(([a, b]) => b - a > 0.002),
    syncMarks: syncMarks.filter((t) => t > 0),
    stepMarks: stepMarks.filter((t) => t >= 0),
    dataPeriod: w === 0 ? L : L / w,
  };
}

export type Regime = 'data' | 'overhead' | 'sync' | 'compute' | 'memory';

export function diagnose(r: TraceResult, cfg: TraceCfg): Regime {
  const gpuKind: Regime = r.mmShare >= 0.6 ? 'compute' : 'memory';
  if (r.gpuBusy >= 0.95) return gpuKind;
  if (cfg.workers === 0 ? r.dataPeriod >= 0.3 * r.stepMs : r.dataPeriod >= 0.9 * r.stepMs) return 'data';
  if (r.gpuBusy >= 0.85) return gpuKind;
  if (r.syncMs >= 0.2 * r.stepMs && r.gpuMs >= 0.3 * r.stepMs) return 'sync';
  return 'overhead';
}
