import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/* ------------------------------------------------------------------ */
/* Utilidades de formato                                               */
/* ------------------------------------------------------------------ */

export const prod = (a: number[]) => a.reduce((p, x) => p * x, 1);
export const r2 = (x: number) => Math.round(x * 100) / 100;
/** entero con signo menos tipográfico */
export const int = (x: number) => (x < 0 ? `−${-x}` : `${x}`);
/** tupla al estilo de Python: (4, 3), (4,), () */
export const tup = (a: number[]) => (a.length === 1 ? `(${int(a[0])},)` : `(${a.map(int).join(', ')})`);

/** formato de tiempos: µs, ms o s con 2 o 3 cifras significativas */
export function fmtTime(t: number): string {
  const s = (v: number, u: string) => `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u}`;
  if (t < 1e-3) return s(t * 1e6, 'µs');
  if (t < 1) return s(t * 1e3, 'ms');
  return s(t, 's');
}

/** formato de bytes en unidades binarias */
export function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${r2(b / 1024)} KiB`;
  if (b < 1024 ** 3) return `${r2(b / 1024 ** 2)} MiB`;
  return `${r2(b / 1024 ** 3)} GiB`;
}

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

/** ancho en píxeles del contenedor (para que los textos del SVG no encojan en móvil) */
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
/* Metadatos de un tensor de PyTorch (strides en elementos)            */
/* ------------------------------------------------------------------ */

export interface Meta {
  shape: number[];
  stride: number[];
  offset: number;
}

/** strides de orden C, en elementos */
export function cStride(shape: number[]): number[] {
  const s = new Array(shape.length).fill(1);
  for (let k = shape.length - 2; k >= 0; k--) s[k] = s[k + 1] * Math.max(shape[k + 1], 1);
  return s;
}

/** Tensor.is_contiguous(): los ejes de tamaño 1 no cuentan */
export function isContiguous(m: Meta): boolean {
  let z = 1;
  for (let k = m.shape.length - 1; k >= 0; k--) {
    if (m.shape[k] === 1) continue;
    if (m.stride[k] !== z) return false;
    z *= m.shape[k];
  }
  return true;
}

/**
 * Traducción literal de at::detail::computeStride (aten/src/ATen/TensorUtils.cpp):
 * los strides de `view(newShape)` o null si ninguna vista describe el resultado.
 */
export function viewStride(oldShape: number[], oldStride: number[], newShape: number[]): number[] | null {
  if (prod(oldShape) !== prod(newShape)) return null;
  if (oldShape.length === 0) return newShape.map(() => 1);
  const newStride = new Array(newShape.length).fill(0);
  let viewD = newShape.length - 1;
  let chunkBase = oldStride[oldStride.length - 1];
  let tensorNumel = 1;
  let viewNumel = 1;
  for (let td = oldShape.length - 1; td >= 0; td--) {
    tensorNumel *= oldShape[td];
    if (td === 0 || (oldShape[td - 1] !== 1 && oldStride[td - 1] !== tensorNumel * chunkBase)) {
      while (viewD >= 0 && (viewNumel < tensorNumel || newShape[viewD] === 1)) {
        newStride[viewD] = viewNumel * chunkBase;
        viewNumel *= newShape[viewD];
        viewD--;
      }
      if (viewNumel !== tensorNumel) return null;
      if (td > 0) {
        chunkBase = oldStride[td - 1];
        tensorNumel = 1;
        viewNumel = 1;
      }
    }
  }
  if (viewD !== -1) return null;
  return newStride;
}

/** si dos ejes cuyo producto se fusiona tienen un hueco: devuelve el primer par que lo impide */
export function viewBlocker(m: Meta, newShape: number[]): { k: number; k1: number } | null {
  // ejes viejos sin los de tamaño 1, con su índice original
  const old = m.shape.map((n, i) => ({ n, s: m.stride[i], i })).filter((a) => a.n !== 1);
  const ns = newShape.filter((n) => n !== 1);
  let i = 0;
  let j = 0;
  while (i < old.length && j < ns.length) {
    let i2 = i + 1;
    let j2 = j + 1;
    let po = old[i].n;
    let pn = ns[j];
    while (po !== pn) {
      if (po < pn) po *= old[i2++].n;
      else pn *= ns[j2++];
    }
    for (let k = i; k < i2 - 1; k++) if (old[k].s !== old[k + 1].n * old[k + 1].s) return { k: old[k].i, k1: old[k + 1].i };
    i = i2;
    j = j2;
  }
  return null;
}

/** direcciones (en elementos del storage) de cada elemento en orden lógico C */
export function addresses(m: Meta): { idx: number[]; addr: number }[] {
  const out: { idx: number[]; addr: number }[] = [];
  const n = prod(m.shape);
  for (let f = 0; f < n; f++) {
    let r = f;
    const idx = new Array(m.shape.length).fill(0);
    for (let k = m.shape.length - 1; k >= 0; k--) {
      idx[k] = r % m.shape[k];
      r = Math.floor(r / m.shape[k]);
    }
    out.push({ idx, addr: m.offset + idx.reduce((s, i, k) => s + i * m.stride[k], 0) });
  }
  return out;
}

/** at::has_internal_overlap devuelve YES (y el in-place falla) si algún eje de tamaño > 1 tiene stride 0 */
export const internalOverlapYes = (m: Meta) => m.shape.some((n, k) => n > 1 && m.stride[k] === 0);

/** formas de 1 a 3 ejes con n elementos (factores > 1, salvo la forma (1, n) y (n, 1) para practicar) */
export function factorizations(n: number, maxD = 3): number[][] {
  const out: number[][] = [];
  const rec = (rem: number, cur: number[]) => {
    if (rem === 1) {
      if (cur.length) out.push(cur);
      return;
    }
    if (cur.length === maxD) return;
    for (let d = 2; d <= rem; d++) if (rem % d === 0) rec(rem / d, [...cur, d]);
  };
  rec(n, []);
  return out.sort((a, b) => a.length - b.length || b[0] - a[0]);
}

/* ------------------------------------------------------------------ */
/* Modelo de coste CPU frente a GPU                                    */
/* ------------------------------------------------------------------ */

export type OpKind = 'matmul' | 'elementwise';
export type Pattern = 'once' | 'each' | 'resident';

export interface Hardware {
  /** GFLOP/s sostenidos de la CPU en matmul float32 */
  pCpu: number;
  /** TFLOP/s sostenidos de la GPU en matmul float32 */
  pGpu: number;
  /** GB/s de la CPU en operaciones elemento a elemento (lectura + escritura) */
  bwCpu: number;
  /** GB/s de la memoria de la GPU */
  bwGpu: number;
  /** GB/s efectivos de PCIe */
  pcie: number;
  /** µs de lanzamiento de un kernel (sobrecarga de PyTorch + CUDA) */
  launch: number;
  /** µs de sobrecarga por operación en la CPU */
  cpuOver: number;
  /** µs de latencia fija de cada copia por PCIe */
  copyLat: number;
}

/** valores medidos en el equipo del laboratorio (i9-14900HX y RTX 4060 Laptop, float32) */
export const LAB_HW: Hardware = { pCpu: 900, pGpu: 7, bwCpu: 60, bwGpu: 220, pcie: 11, launch: 12, cpuOver: 3, copyLat: 15 };

export interface Breakdown {
  cpu: number;
  h2d: number;
  launch: number;
  compute: number;
  d2h: number;
  gpu: number;
}

/** tiempos, en segundos, de k operaciones encadenadas sobre matrices n × n float32 */
export function costs(n: number, k: number, op: OpKind, pattern: Pattern, hw: Hardware): Breakdown {
  const bytes = 4 * n * n;
  const flops = 2 * n * n * n;
  const cpuOp = hw.cpuOver * 1e-6 + (op === 'matmul' ? flops / (hw.pCpu * 1e9) : (2 * bytes) / (hw.bwCpu * 1e9));
  const gpuCompute = op === 'matmul' ? flops / (hw.pGpu * 1e12) : (2 * bytes) / (hw.bwGpu * 1e9);
  const copy = (b: number) => hw.copyLat * 1e-6 + b / (hw.pcie * 1e9);
  // entradas: X (y W en matmul); salida: X
  const inBytes = op === 'matmul' ? 2 * bytes : bytes;
  let h2d = 0;
  let d2h = 0;
  if (pattern === 'once') {
    h2d = copy(inBytes);
    d2h = copy(bytes);
  } else if (pattern === 'each') {
    // W (si existe) sube una vez; X sube y baja en cada paso
    h2d = (op === 'matmul' ? copy(bytes) : 0) + k * copy(bytes);
    d2h = k * copy(bytes);
  }
  const launch = k * hw.launch * 1e-6;
  const compute = k * gpuCompute;
  return { cpu: k * cpuOp, h2d, launch, compute, d2h, gpu: h2d + launch + compute + d2h };
}

/** menor n (en la rejilla log2) a partir del cual la GPU es más rápida y lo sigue siendo; null si no hay cruce */
export function crossover(k: number, op: OpKind, pattern: Pattern, hw: Hardware, lo = 4, hi = 13): number | null {
  let found: number | null = null;
  for (let e = hi; e >= lo - 1e-9; e -= 0.01) {
    const n = 2 ** e;
    const c = costs(n, k, op, pattern, hw);
    if (c.gpu < c.cpu) found = n;
    else break;
  }
  if (found === null) return null;
  return found <= 2 ** lo + 1e-9 ? 2 ** lo : found;
}
