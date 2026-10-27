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

/** Tiempo dado en microsegundos, con la unidad más legible. */
export function fmtUs(us: number): string {
  if (!Number.isFinite(us)) return '∞';
  const a = Math.abs(us);
  if (a >= 1e6) return `${num(us / 1e6, a >= 1e7 ? 1 : 2)} s`;
  if (a >= 1000) return `${num(us / 1000, a >= 1e5 ? 0 : a >= 1e4 ? 1 : 2)} ms`;
  return `${num(us, a >= 100 ? 0 : 1)} µs`;
}

/** Tiempo dado en segundos: s, min o h. */
export function fmtSec(s: number): string {
  if (!Number.isFinite(s)) return '∞';
  const a = Math.abs(s);
  if (a >= 3600) return `${num(s / 3600, 2)} h`;
  if (a >= 120) return `${num(s / 60, 1)} min`;
  if (a >= 10) return `${num(s, 0)} s`;
  return `${num(s, 1)} s`;
}

/** Bytes en KiB, MiB o GiB. */
export function fmtBytes(b: number): string {
  const a = Math.abs(b);
  if (a >= 2 ** 30) return `${num(b / 2 ** 30, 2)} GiB`;
  if (a >= 2 ** 20) return `${num(b / 2 ** 20, a >= 100 * 2 ** 20 ? 0 : 1)} MiB`;
  if (a >= 2 ** 10) return `${num(b / 2 ** 10, a >= 100 * 2 ** 10 ? 0 : 1)} KiB`;
  return `${num(b, 0)} B`;
}

/** Número de elementos como potencia de dos legible: 2^20 → «1.05 M». */
export function fmtCount(n: number): string {
  if (n >= 1e9) return `${num(n / 1e9, 2)} G`;
  if (n >= 1e6) return `${num(n / 1e6, 2)} M`;
  if (n >= 1e3) return `${num(n / 1e3, 1)} K`;
  return String(n);
}

/** Coordenada de píxel redondeada a centésimas (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Marcas «bonitas» de un eje [0, max]. */
export function niceTicks(max: number, count: number): number[] {
  if (!(max > 0)) return [0];
  const raw = max / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let t = 0; t <= max + 1e-9; t += step) out.push(Number(t.toFixed(9)));
  return out;
}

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
    const ro = new ResizeObserver((e) => setW(Math.max(260, Math.round(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ------------------------------------------------------------------ */
/* Interactivo 1: tráfico de memoria de una cadena elemento a elemento */
/* ------------------------------------------------------------------ */

export type TensorRole = 'input' | 'inter' | 'output' | 'mask';
export interface TensorTile {
  id: string;
  label: string;
  role: TensorRole;
}
export interface Op {
  id: string;
  /** etiqueta corta (chip) */
  label: string;
  /** línea de código eager */
  code: string;
  inputs: string[];
  output: string;
  /** escribe además una máscara de 1 byte por elemento (dropout) */
  mask: boolean;
  /** operaciones de coma flotante por elemento (orientativas) */
  flops: number;
}
export interface Kernel {
  label: string;
  ops: string[];
  reads: string[];
  writes: string[];
  bytes: number;
  readBytes: number;
  writeBytes: number;
  flops: number;
  /** duración en la GPU (µs) */
  g: number;
}
export interface Lane {
  kernels: Kernel[];
  /** inicio y fin de cada kernel en la GPU (µs) */
  t0: number[];
  t1: number[];
  /** instante en que la CPU termina de lanzar cada kernel */
  ready: number[];
  end: number;
  bytes: number;
  busy: number;
}

export const EXTRA_OPS: { label: string; code: string; flops: number }[] = [
  { label: 'tanh', code: 'torch.tanh', flops: 8 },
  { label: '×2', code: '2 *', flops: 1 },
  { label: 'sin', code: 'torch.sin', flops: 8 },
  { label: 'exp', code: 'torch.exp', flops: 6 },
];

export interface ChainCfg {
  /** número de elementos de cada tensor */
  n: number;
  /** bytes por elemento (4 en FP32, 2 en BF16) */
  s: number;
  extra: number;
  dropout: boolean;
  /** ancho de banda de memoria en GB/s */
  bw: number;
  /** sobrecarga de CPU por kernel lanzado (µs) */
  launch: number;
}

/** Rendimiento de cómputo FP32 supuesto para las operaciones elemento a elemento (FLOP/s). */
export const PEAK_FLOPS = 6e12;

export function buildChain(cfg: ChainCfg): { ops: Op[]; tiles: TensorTile[] } {
  const ops: Op[] = [];
  ops.push({ id: 'mul', label: '×a', code: 't1 = x * a', inputs: ['x', 'a'], output: 't1', mask: false, flops: 1 });
  ops.push({ id: 'add', label: '+b', code: 't2 = t1 + b', inputs: ['t1', 'b'], output: 't2', mask: false, flops: 1 });
  ops.push({ id: 'gelu', label: 'GELU', code: 't3 = F.gelu(t2)', inputs: ['t2'], output: 't3', mask: false, flops: 10 });
  for (let i = 0; i < cfg.extra; i++) {
    const e = EXTRA_OPS[i];
    const k = 4 + i;
    const prev = `t${k - 1}`;
    const code = e.code === '2 *' ? `t${k} = 2 * ${prev}` : `t${k} = ${e.code}(${prev})`;
    ops.push({ id: `e${i}`, label: e.label, code, inputs: [prev], output: `t${k}`, mask: false, flops: e.flops });
  }
  if (cfg.dropout) {
    const k = ops.length + 1;
    const prev = `t${k - 1}`;
    ops.push({ id: 'drop', label: 'dropout', code: `t${k} = F.dropout(${prev}, 0.1)`, inputs: [prev], output: `t${k}`, mask: true, flops: 3 });
  }
  // la salida de la última operación es y
  const last = ops[ops.length - 1];
  const yName = last.output;
  for (const o of ops) {
    o.inputs = o.inputs.map((v) => (v === yName ? 'y' : v));
    if (o.output === yName) {
      o.output = 'y';
      o.code = o.code.replace(new RegExp(`^${yName} =`), 'y =');
    }
  }
  const tiles: TensorTile[] = [
    { id: 'x', label: 'x', role: 'input' },
    { id: 'a', label: 'a', role: 'input' },
    { id: 'b', label: 'b', role: 'input' },
  ];
  for (const o of ops) if (o.output !== 'y') tiles.push({ id: o.output, label: o.output.replace('t', 't'), role: 'inter' });
  tiles.push({ id: 'y', label: 'y', role: 'output' });
  if (cfg.dropout) tiles.push({ id: 'm', label: 'máscara', role: 'mask' });
  return { ops, tiles };
}

function kernelTime(bytes: number, flops: number, cfg: ChainCfg): number {
  return Math.max(bytes / (cfg.bw * 1e9), flops / PEAK_FLOPS) * 1e6;
}

/** Ejecución en la GPU con lanzamiento asíncrono: la CPU lanza un kernel cada `launch` µs y la GPU los ejecuta en orden. */
function schedule(kernels: Kernel[], launch: number): Lane {
  const t0: number[] = [];
  const t1: number[] = [];
  const ready: number[] = [];
  let prevEnd = 0;
  kernels.forEach((k, i) => {
    const r = (i + 1) * launch;
    const s = Math.max(r, prevEnd);
    ready.push(r);
    t0.push(s);
    t1.push(s + k.g);
    prevEnd = s + k.g;
  });
  return { kernels, t0, t1, ready, end: prevEnd, bytes: kernels.reduce((a, k) => a + k.bytes, 0), busy: kernels.reduce((a, k) => a + k.g, 0) };
}

export function simulateChain(cfg: ChainCfg) {
  const { ops, tiles } = buildChain(cfg);
  const N = cfg.n;
  const S = cfg.s;
  const eagerK: Kernel[] = ops.map((o, i) => {
    const readBytes = o.inputs.length * S * N;
    const writeBytes = S * N + (o.mask ? N : 0);
    const flops = o.flops * N;
    return {
      label: `k${i + 1}`,
      ops: [o.id],
      reads: o.inputs,
      writes: o.mask ? [o.output, 'm'] : [o.output],
      bytes: readBytes + writeBytes,
      readBytes,
      writeBytes,
      flops,
      g: kernelTime(readBytes + writeBytes, flops, cfg),
    };
  });
  const fusedK: Kernel[] = [];
  if (cfg.dropout) {
    // Inductor genera primero un kernel diminuto que crea la semilla del generador aleatorio
    fusedK.push({ label: 'semilla', ops: [], reads: [], writes: [], bytes: 8, readBytes: 0, writeBytes: 8, flops: 0, g: Math.max(1.5, kernelTime(8, 0, cfg)) });
  }
  {
    // En entrenamiento, el kernel fusionado también escribe la máscara del dropout: el backward la necesita y el
    // particionador de AOTAutograd no recalcula operaciones aleatorias.
    const readBytes = 3 * S * N;
    const writeBytes = S * N + (cfg.dropout ? N : 0);
    const flops = ops.reduce((a, o) => a + o.flops, 0) * N;
    fusedK.push({
      label: 'fusionado',
      ops: ops.map((o) => o.id),
      reads: ['x', 'a', 'b'],
      writes: cfg.dropout ? ['y', 'm'] : ['y'],
      bytes: readBytes + writeBytes,
      readBytes,
      writeBytes,
      flops,
      g: kernelTime(readBytes + writeBytes, flops, cfg),
    });
  }
  const eager = schedule(eagerK, cfg.launch);
  const fused = schedule(fusedK, cfg.launch);
  const totalFlops = ops.reduce((a, o) => a + o.flops, 0) * N;
  return { ops, tiles, eager, fused, totalFlops };
}

/** Fracción completada de cada kernel en el instante T. */
export function progressAt(lane: Lane, T: number): number[] {
  return lane.kernels.map((_, i) => {
    const a = lane.t0[i];
    const b = lane.t1[i];
    if (T <= a) return 0;
    if (T >= b) return 1;
    return (T - a) / Math.max(1e-9, b - a);
  });
}

/* ------------------------------------------------------------------ */
/* Interactivo 2: rupturas de grafo y recompilaciones (datos reales)   */
/* ------------------------------------------------------------------ */

/*
  Los datos de DYN se generaron ejecutando TorchDynamo de PyTorch 2.11 sobre las 24 variantes de la función del
  interactivo: torch._dynamo.explain para los grafos (con la línea de origen de cada operación), los motivos de las
  rupturas y las guardas de cada fragmento, y torch.compile con un backend que cuenta compilaciones para las
  secuencias de lotes con dynamic=None, False y True. Clave: una cifra por trampa (print, item, if, numpy).
*/

export type Slot = 'def' | 'mm' | 'print' | 'relu' | 'item' | 'div' | 'if' | 'if2' | 'shape' | 'shape2' | 'np' | 'ret';
export type SeqName = 'fijo' | 'ultimo' | 'variable';
export type DynName = 'auto' | 'false' | 'true';
export interface DynRun {
  /** fragmentos compilados en cada llamada */
  c: number[];
  /** 1 si en esa llamada se alcanzó el límite de recompilaciones */
  l: number[];
  /** motivo de la recompilación: s (tamaño), f (valor de un float), o (tamaño 1), g (guarda simbólica sobre la forma) */
  w: string[];
}
export interface DynEntry {
  /** por grafo: [líneas que aportan operaciones, operaciones] */
  g: [Slot[], string[]][];
  /** rupturas: [línea, tipo] */
  b: [Slot, string][];
  /** guardas por fragmento: T:tensor, V:valor, I:identidad */
  gu: string[][];
  r: Record<SeqName, Record<DynName, DynRun>>;
}

export const SEQS: Record<SeqName, number[]> = {
  fijo: [32, 32, 32, 32, 32, 32],
  ultimo: [32, 32, 32, 20, 32, 32, 32, 20],
  variable: [32, 20, 9, 64, 1, 12, 40, 3, 50, 7],
};

export const DYN: Record<string, DynEntry> = {"0000":{"g":[[["mm"],["matmul"]],[["relu","item"],["relu","abs","amax"]],[["div","if"],["truediv","mean","gt"]],[["if2","shape2","np"],["mul","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["print","print"],["item","item"],["if","jump"],["np","ufunc"]],"gu":[["T:x","T:w","I:print"],["I:torch","I:torch.relu","T:h"],["T:h","V:3.8726"],["T:h","T:x","I:torch","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[5,1,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[5,1,2,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[5,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[5,1,1,5,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[5,1,2,5,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[5,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[5,5,1,0,5,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[5,5,5,5,5,5,5,5,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[5,0,1,0,5,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0001":{"g":[[["mm"],["matmul"]],[["relu","item"],["relu","abs","amax"]],[["div","if"],["truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["print","print"],["item","item"],["if","jump"]],"gu":[["T:x","T:w","I:__builtins_dict___481['print"],["I:torch","I:torch.relu","T:h"],["T:h","V:3.8726"],["T:h","T:x","I:torch","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[4,1,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[4,1,2,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[4,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[4,1,1,4,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[4,1,2,4,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[4,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[4,4,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[4,4,4,4,4,4,4,4,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[4,0,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0002":{"g":[[["mm"],["matmul"]],[["relu","item"],["relu","abs","amax"]],[["div","if"],["truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","sigmoid","sum"]]],"b":[["print","print"],["item","item"],["if","jump"]],"gu":[["T:x","T:w","I:__builtins_dict___857['print"],["I:torch","I:torch.relu","T:h"],["T:h","V:3.8726"],["T:h","T:x","I:torch","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[4,1,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[4,1,2,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[4,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[4,1,1,4,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[4,1,2,4,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[4,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[4,4,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[4,4,4,4,4,4,4,4,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[4,0,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0010":{"g":[[["mm"],["matmul"]],[["relu","item"],["relu","abs","amax"]],[["div","if","shape2","np"],["truediv","mean","gt","mul","where","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["print","print"],["item","item"],["np","ufunc"]],"gu":[["T:x","T:w","I:__builtins_dict___1233['print"],["I:torch","I:torch.relu","T:h"],["T:h","V:3.8726","I:torch","I:torch.where","T:x","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[4,1,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[4,1,1,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[4,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[4,1,0,4,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[4,1,1,4,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[4,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[4,4,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[4,4,4,4,4,4,4,4,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[4,0,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0011":{"g":[[["mm"],["matmul"]],[["relu","item"],["relu","abs","amax"]],[["div","if","shape2","np","ret"],["truediv","mean","gt","mul","where","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["print","print"],["item","item"]],"gu":[["T:x","T:w","I:__builtins_dict___1601['print"],["I:torch","I:torch.relu","T:h"],["T:h","V:3.8726","I:torch","I:torch.where","T:x","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[3,1,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[3,1,1,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[3,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,1,0,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[3,1,1,3,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[3,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0012":{"g":[[["mm"],["matmul"]],[["relu","item"],["relu","abs","amax"]],[["div","if","shape2","np","ret"],["truediv","mean","gt","mul","where","mean","sub","sigmoid","sum"]]],"b":[["print","print"],["item","item"]],"gu":[["T:x","T:w","I:__builtins_dict___1851['print"],["I:torch","I:torch.relu","T:h"],["T:h","V:3.8726","I:torch","I:torch.where","T:x","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[3,1,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[3,1,1,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[3,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,1,0,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[3,1,1,3,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[3,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0100":{"g":[[["mm"],["matmul"]],[["relu","item","div","if"],["relu","abs","amax","truediv","mean","gt"]],[["if2","shape2","np"],["mul","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["print","print"],["if","jump"],["np","ufunc"]],"gu":[["T:x","T:w","I:__builtins_dict___2101['print"],["I:torch","I:torch.relu","T:h"],["T:h","T:x","I:torch","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[4,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[4,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[4,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[4,0,1,4,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[4,0,1,4,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[4,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[4,4,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[4,4,4,4,4,4,4,4,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[4,0,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0101":{"g":[[["mm"],["matmul"]],[["relu","item","div","if"],["relu","abs","amax","truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["print","print"],["if","jump"]],"gu":[["T:x","T:w","I:__builtins_dict___2441['print"],["I:torch","I:torch.relu","T:h"],["T:h","T:x","I:torch","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,0,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[3,0,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[3,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0102":{"g":[[["mm"],["matmul"]],[["relu","item","div","if"],["relu","abs","amax","truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","sigmoid","sum"]]],"b":[["print","print"],["if","jump"]],"gu":[["T:x","T:w","I:__builtins_dict___2677['print"],["I:torch","I:torch.relu","T:h"],["T:h","T:x","I:torch","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,0,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[3,0,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[3,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0110":{"g":[[["mm"],["matmul"]],[["relu","item","div","if","shape2","np"],["relu","abs","amax","truediv","mean","gt","mul","where","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["print","print"],["np","ufunc"]],"gu":[["T:x","T:w","I:__builtins_dict___2913['print"],["I:torch","I:torch.relu","T:h","I:torch.where","T:x","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[3,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[3,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[3,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,0,0,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[3,0,0,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[3,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0111":{"g":[[["mm"],["matmul"]],[["relu","item","div","if","shape2","np","ret"],["relu","abs","amax","truediv","mean","gt","mul","where","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["print","print"]],"gu":[["T:x","T:w","I:__builtins_dict___3141['print"],["I:torch","I:torch.relu","T:h","I:torch.where","T:x","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,0,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[2,0,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[2,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"0112":{"g":[[["mm"],["matmul"]],[["relu","item","div","if","shape2","np","ret"],["relu","abs","amax","truediv","mean","gt","mul","where","mean","sub","sigmoid","sum"]]],"b":[["print","print"]],"gu":[["T:x","T:w","I:__builtins_dict___3277['print"],["I:torch","I:torch.relu","T:h","I:torch.where","T:x","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,0,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[2,0,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[2,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1000":{"g":[[["mm","relu","item"],["matmul","relu","abs","amax"]],[["div","if"],["truediv","mean","gt"]],[["if2","shape2","np"],["mul","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["item","item"],["if","jump"],["np","ufunc"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","V:3.8726"],["T:h","T:x","I:torch","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[4,1,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[4,1,2,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[4,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[4,1,1,4,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[4,1,2,4,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[4,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[4,4,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[4,4,4,4,4,4,4,4,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[4,0,1,0,4,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1001":{"g":[[["mm","relu","item"],["matmul","relu","abs","amax"]],[["div","if"],["truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["item","item"],["if","jump"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","V:3.8726"],["T:h","T:x","I:torch","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[3,1,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[3,1,2,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,1,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[3,1,2,3,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[3,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1002":{"g":[[["mm","relu","item"],["matmul","relu","abs","amax"]],[["div","if"],["truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","sigmoid","sum"]]],"b":[["item","item"],["if","jump"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","V:3.8726"],["T:h","T:x","I:torch","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[3,1,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[3,1,2,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,1,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[3,1,2,3,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[3,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1010":{"g":[[["mm","relu","item"],["matmul","relu","abs","amax"]],[["div","if","shape2","np"],["truediv","mean","gt","mul","where","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["item","item"],["np","ufunc"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","V:3.8726","I:torch","I:torch.where","T:x","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[3,1,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[3,1,1,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[3,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,1,0,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[3,1,1,3,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[3,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1011":{"g":[[["mm","relu","item"],["matmul","relu","abs","amax"]],[["div","if","shape2","np","ret"],["truediv","mean","gt","mul","where","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["item","item"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","V:3.8726","I:torch","I:torch.where","T:x","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[2,1,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[2,1,1,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,1,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[2,1,1,2,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[2,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1012":{"g":[[["mm","relu","item"],["matmul","relu","abs","amax"]],[["div","if","shape2","np","ret"],["truediv","mean","gt","mul","where","mean","sub","sigmoid","sum"]]],"b":[["item","item"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","V:3.8726","I:torch","I:torch.where","T:x","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[2,1,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","f","","","",""]},"false":{"c":[2,1,1,1,1,1],"l":[0,0,0,0,0,0],"w":["","f","f","f","f","f"]},"true":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,1,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","f","","s","","","",""]},"false":{"c":[2,1,1,2,1,1,1,1],"l":[0,0,0,0,0,0,0,0],"w":["","f","f","s","s","f","f","s"]},"true":{"c":[2,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1100":{"g":[[["mm","relu","item","div","if"],["matmul","relu","abs","amax","truediv","mean","gt"]],[["if2","shape2","np"],["mul","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["if","jump"],["np","ufunc"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","T:x","I:torch","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[3,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[3,0,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[3,0,1,3,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[3,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[3,3,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[3,3,3,3,3,3,3,3,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[3,0,1,0,3,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1101":{"g":[[["mm","relu","item","div","if"],["matmul","relu","abs","amax","truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[["if","jump"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","T:x","I:torch","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[2,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[2,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[2,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,0,1,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[2,0,1,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[2,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1102":{"g":[[["mm","relu","item","div","if"],["matmul","relu","abs","amax","truediv","mean","gt"]],[["if2","shape2","np","ret"],["mul","mean","sub","sigmoid","sum"]]],"b":[["if","jump"]],"gu":[["T:x","T:w","I:torch","I:torch.relu"],["T:h","T:x","I:torch","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[2,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[2,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[2,0,1,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,0,1,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[2,0,1,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[2,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","o","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1110":{"g":[[["mm","relu","item","div","if","shape2","np"],["matmul","relu","abs","amax","truediv","mean","gt","mul","where","mean","sub","view_as"]],[["np","ret"],["as_tensor","sum"]]],"b":[["np","ufunc"]],"gu":[["T:x","T:w","I:torch","I:torch.relu","I:torch.where","I:special","I:torch.from_numpy","I:special.expit"],["T:torch.from_numpy(resultado de SciPy)"]],"r":{"fijo":{"auto":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[2,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[2,0,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[2,0,0,2,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[2,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[2,2,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","go","","","","",""]},"false":{"c":[2,2,2,2,2,2,2,2,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[2,0,1,0,2,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","go","","","","",""]}}}},"1111":{"g":[[["mm","relu","item","div","if","shape2","np","ret"],["matmul","relu","abs","amax","truediv","mean","gt","mul","where","mean","sub","view_as","neg","exp","add","truediv","as_tensor","sum"]]],"b":[],"gu":[["T:x","T:w","I:torch","I:torch.relu","I:torch.where","I:np","I:np.exp","I:torch.from_numpy"]],"r":{"fijo":{"auto":{"c":[1,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[1,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[1,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[1,0,0,1,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[1,0,0,1,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[1,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[1,1,1,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","g","","","","",""]},"false":{"c":[1,1,1,1,1,1,1,1,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[1,0,1,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","g","","","","",""]}}}},"1112":{"g":[[["mm","relu","item","div","if","shape2","np","ret"],["matmul","relu","abs","amax","truediv","mean","gt","mul","where","mean","sub","sigmoid","sum"]]],"b":[],"gu":[["T:x","T:w","I:torch","I:torch.relu","I:torch.where","I:torch.sigmoid"]],"r":{"fijo":{"auto":{"c":[1,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"false":{"c":[1,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]},"true":{"c":[1,0,0,0,0,0],"l":[0,0,0,0,0,0],"w":["","","","","",""]}},"ultimo":{"auto":{"c":[1,0,0,1,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"false":{"c":[1,0,0,1,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","s","","","",""]},"true":{"c":[1,0,0,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0],"w":["","","","","","","",""]}},"variable":{"auto":{"c":[1,1,1,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","s","g","","g","","","","",""]},"false":{"c":[1,1,1,1,1,1,1,1,0,0],"l":[0,0,0,0,0,0,0,0,1,0],"w":["","s","s","s","s","s","s","s","s",""]},"true":{"c":[1,0,1,0,1,0,0,0,0,0],"l":[0,0,0,0,0,0,0,0,0,0],"w":["","","g","","g","","","","",""]}}}}} as Record<string, DynEntry>;

/* ------------------------------------------------------------------ */
/* Interactivo 3: amortizar la compilación                             */
/* ------------------------------------------------------------------ */

export interface ModeCfg {
  /** tiempo de compilación inicial (s) */
  compile: number;
  /** aceleración por paso (t_eager / t_compilado) */
  speedup: number;
}

/** Tiempo acumulado (s) tras n pasos de un modo compilado, con recompilaciones de coste cr cada k pasos (k = 0: nunca). */
export function compiledTime(n: number, te: number, m: ModeCfg, k: number, cr: number): number {
  const tc = te / m.speedup;
  const rec = k > 0 ? Math.floor(n / k) * cr : 0;
  return m.compile + n * tc + rec;
}

/** Primer paso en que el modo compilado alcanza a eager, o null si no ocurre antes de nMax (o nunca). */
export function breakEven(te: number, m: ModeCfg, k: number, cr: number, nMax: number): { n: number | null; never: boolean } {
  const tc = te / m.speedup;
  const gain = te - tc;
  const slope = k > 0 ? gain - cr / k : gain;
  if (gain <= 0 || slope <= 0) {
    // sin recompilaciones solo cuenta la pendiente; con ellas puede cruzar un instante y volver a perder
    if (k > 0 && gain > 0) {
      for (let n = 1; n <= Math.min(nMax, 200000); n++) if (compiledTime(n, te, m, k, cr) <= n * te) return { n, never: false };
    }
    return { n: null, never: true };
  }
  if (k === 0) {
    const n = Math.ceil(m.compile / gain - 1e-9);
    return { n: n <= nMax ? n : null, never: false };
  }
  // con recompilaciones: búsqueda directa (la función es escalonada)
  const guess = Math.ceil(m.compile / slope);
  const lim = Math.min(nMax, Math.max(guess + 2 * k, 1));
  for (let n = 1; n <= lim; n++) if (compiledTime(n, te, m, k, cr) <= n * te) return { n, never: false };
  return { n: null, never: false };
}
