import { useEffect, useRef, useState } from 'react';
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Utilidades comunes                                                  */
/* ------------------------------------------------------------------ */

/** Ancho en píxeles de un elemento, con ResizeObserver (el kit no exporta este gancho). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 560) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.round(el.getBoundingClientRect().width) || initial);
    const ro = new ResizeObserver((e) => {
      const w = Math.round(e[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width] as const;
}

/** redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación) */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** signo menos tipográfico */
export const minus = (s: string) => (s.startsWith('-') ? `−${s.slice(1)}` : s);

/** forma como tupla de Python: (3,), (2, 4), () */
export const shapeStr = (s: number[]) => (s.length === 0 ? '()' : s.length === 1 ? `(${s[0]},)` : `(${s.join(', ')})`);

export const prod = (s: number[]) => s.reduce((a, b) => a * b, 1);

/** índice multidimensional (orden C) a partir del índice plano */
export function unravel(flat: number, shape: number[]): number[] {
  const out = new Array(shape.length).fill(0);
  for (let d = shape.length - 1; d >= 0; d--) {
    out[d] = flat % shape[d];
    flat = Math.floor(flat / shape[d]);
  }
  return out;
}

export function ravel(idx: number[], shape: number[]): number {
  let f = 0;
  for (let d = 0; d < shape.length; d++) f = f * shape[d] + idx[d];
  return f;
}

/** Difusión de formas con las reglas de NumPy; null si no son compatibles. */
export function broadcastShapes(shapes: number[][]): number[] | null {
  const nd = Math.max(0, ...shapes.map((s) => s.length));
  const out: number[] = [];
  for (let i = 0; i < nd; i++) {
    let dim = 1;
    for (const s of shapes) {
      const k = s.length - nd + i;
      const v = k < 0 ? 1 : s[k];
      if (v === 1) continue;
      if (dim === 1) dim = v;
      else if (dim !== v) return null;
    }
    out.push(dim);
  }
  return out;
}

/** valor de un array difundido (datos planos con forma `shape`) en la posición `pos` de la forma difundida `bshape` */
export function bcastGet(data: number[], shape: number[], pos: number[], bshape: number[]): number {
  const off = bshape.length - shape.length;
  const idx = shape.map((d, i) => (d === 1 ? 0 : pos[i + off]));
  return data[ravel(idx, shape)];
}

/* ------------------------------------------------------------------ */
/* Motor de indexado de NumPy (para el constructor de índices)         */
/* ------------------------------------------------------------------ */

export type IndexSpec =
  | { kind: 'slice'; start: number | null; stop: number | null; step: number; code: string }
  | { kind: 'int'; v: number; code: string }
  | { kind: 'arr'; data: number[]; shape: number[]; code: string };

export interface IndexResult {
  ok: true;
  /** forma del resultado */
  shape: number[];
  /** para cada elemento del resultado (orden C), índice del elemento de origen en `a` */
  src: number[][];
  /** grupo de difusión (posición plana en B) de cada elemento del resultado; −1 si no hay índices avanzados */
  group: number[];
  /** forma difundida de los índices avanzados (null si el indexado es básico) */
  B: number[] | null;
  advanced: number[];
  adjacent: boolean;
  /** para cada eje del resultado: 'B' (viene de la difusión) o el eje de `a` del que procede la porción */
  dimOrigin: ('B' | number)[];
}

export interface IndexError {
  ok: false;
  message: string;
}

const sliceRange = (s: Extract<IndexSpec, { kind: 'slice' }>, n: number) => {
  const out: number[] = [];
  const start = s.start ?? 0;
  const stop = Math.min(s.stop ?? n, n);
  for (let i = start; i < stop; i += s.step) out.push(i);
  return out;
};

/**
 * Indexado de un array de forma `shape` con un índice por eje, siguiendo las reglas de NumPy:
 * los enteros son básicos si no hay arrays; si hay algún array, los enteros cuentan como índices avanzados de forma ().
 * Los avanzados se difunden a B; si son adyacentes, B ocupa su sitio; si no, B va delante.
 */
export function applyIndex(shape: number[], spec: IndexSpec[]): IndexResult | IndexError {
  const hasArr = spec.some((s) => s.kind === 'arr');
  for (let d = 0; d < spec.length; d++) {
    const s = spec[d];
    if (s.kind === 'int' && (s.v < 0 || s.v >= shape[d])) return { ok: false, message: `IndexError: ${s.v} fuera de rango en el eje ${d}` };
    if (s.kind === 'arr' && s.data.some((v) => v < 0 || v >= shape[d])) return { ok: false, message: `IndexError: índice fuera de rango en el eje ${d}` };
  }
  const advanced = hasArr ? spec.map((s, d) => (s.kind === 'slice' ? -1 : d)).filter((d) => d >= 0) : [];
  const advShapes = advanced.map((d) => {
    const s = spec[d];
    return s.kind === 'arr' ? s.shape : [];
  });
  let B: number[] | null = null;
  if (hasArr) {
    B = broadcastShapes(advShapes);
    if (!B) {
      return {
        ok: false,
        message: `IndexError: shape mismatch: indexing arrays could not be broadcast together with shapes ${advShapes.map(shapeStr).join(' ')}`,
      };
    }
  }
  const adjacent = advanced.length <= 1 || advanced[advanced.length - 1] - advanced[0] === advanced.length - 1;
  // ejes de porción (slice) y sus rangos
  const sliceAxes = spec.map((s, d) => (s.kind === 'slice' ? d : -1)).filter((d) => d >= 0);
  const ranges = new Map<number, number[]>();
  for (const d of sliceAxes) ranges.set(d, sliceRange(spec[d] as Extract<IndexSpec, { kind: 'slice' }>, shape[d]));
  const dimOrigin: ('B' | number)[] = [];
  if (!hasArr) {
    for (const d of sliceAxes) dimOrigin.push(d);
  } else if (adjacent) {
    const first = advanced[0];
    for (const d of sliceAxes) if (d < first) dimOrigin.push(d);
    for (let i = 0; i < B!.length; i++) dimOrigin.push('B');
    for (const d of sliceAxes) if (d > first) dimOrigin.push(d);
  } else {
    for (let i = 0; i < B!.length; i++) dimOrigin.push('B');
    for (const d of sliceAxes) dimOrigin.push(d);
  }
  const outShape = dimOrigin.map((o, i) => {
    if (o === 'B') {
      const bi = dimOrigin.slice(0, i + 1).filter((x) => x === 'B').length - 1;
      return B![bi];
    }
    return ranges.get(o)!.length;
  });
  const total = prod(outShape);
  const src: number[][] = [];
  const group: number[] = [];
  for (let f = 0; f < total; f++) {
    const pos = unravel(f, outShape);
    const bpos: number[] = [];
    const sPos = new Map<number, number>();
    dimOrigin.forEach((o, i) => {
      if (o === 'B') bpos.push(pos[i]);
      else sPos.set(o, pos[i]);
    });
    const srcIdx = spec.map((s, d) => {
      if (s.kind === 'slice') return ranges.get(d)![sPos.get(d)!];
      if (s.kind === 'int') return s.v;
      return bcastGet(s.data, s.shape, bpos, B!);
    });
    src.push(srcIdx);
    group.push(B ? ravel(bpos, B) : -1);
  }
  return { ok: true, shape: outShape, src, group, B, advanced, adjacent, dimOrigin };
}

/* ------------------------------------------------------------------ */
/* Selección y ordenación por partición (para el top-k)                */
/* ------------------------------------------------------------------ */

export interface PartitionFrame {
  /** estado del array tras la partición */
  arr: number[];
  /** rango [lo, hi] que se acaba de particionar (−1 en el fotograma inicial) */
  lo: number;
  hi: number;
  /** posición final del pivote */
  p: number;
  /** comparaciones acumuladas */
  comps: number;
  /** posiciones ya definitivas (ordenación) o descartadas/aceptadas (selección) */
  fixed: boolean[];
  /** solo selección: rango que queda vivo tras esta partición */
  nextLo?: number;
  nextHi?: number;
  done: boolean;
}

/**
 * Partición de Lomuto en orden DESCENDENTE sobre a[lo..hi] con pivote en la posición `pIdx`.
 * Cuesta hi − lo comparaciones. Devuelve la posición final del pivote.
 */
function partitionDesc(a: number[], lo: number, hi: number, pIdx: number): number {
  [a[pIdx], a[hi]] = [a[hi], a[pIdx]];
  const pivot = a[hi];
  let store = lo;
  for (let i = lo; i < hi; i++) {
    if (a[i] > pivot) {
      [a[i], a[store]] = [a[store], a[i]];
      store++;
    }
  }
  [a[store], a[hi]] = [a[hi], a[store]];
  return store;
}

/**
 * Pivote aleatorio pero determinado por el rango: los dos carriles eligen el mismo pivote cuando particionan el mismo
 * rango, así que las particiones de quickselect son exactamente un subconjunto de las de quicksort.
 */
const pivotFor = (seed: number, lo: number, hi: number) =>
  lo + Math.floor(rng((seed * 7919 + lo * 131 + hi * 65537) >>> 0).uniform() * (hi - lo + 1));

/**
 * quicksort descendente con pivote aleatorio: un fotograma por partición. Recorre primero el lado que contiene la
 * frontera `k` (si se da), de modo que sus primeros fotogramas son los mismos que los de quickselect; el total de
 * comparaciones no depende de `k` porque el conjunto de particiones es el mismo.
 */
export function traceQuicksort(values: number[], seed: number, k = 1): PartitionFrame[] {
  const a = [...values];
  const n = a.length;
  const target = k - 1;
  const fixed = new Array(n).fill(false);
  const frames: PartitionFrame[] = [{ arr: [...a], lo: -1, hi: -1, p: -1, comps: 0, fixed: [...fixed], done: false }];
  let comps = 0;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop()!;
    if (lo > hi) continue;
    if (lo === hi) {
      fixed[lo] = true;
      continue;
    }
    const p = partitionDesc(a, lo, hi, pivotFor(seed, lo, hi));
    comps += hi - lo;
    fixed[p] = true;
    // los subrangos de tamaño 1 quedan fijos sin comparar
    if (p - 1 === lo) fixed[lo] = true;
    if (p + 1 === hi) fixed[hi] = true;
    frames.push({ arr: [...a], lo, hi, p, comps, fixed: [...fixed], done: false });
    // se apila al final (y se procesa antes) el lado que contiene la frontera, como haría quickselect
    if (target > p) {
      stack.push([lo, p - 1]);
      stack.push([p + 1, hi]);
    } else {
      stack.push([p + 1, hi]);
      stack.push([lo, p - 1]);
    }
  }
  frames[frames.length - 1].done = true;
  for (let i = 0; i < n; i++) fixed[i] = true;
  frames[frames.length - 1].fixed = [...fixed];
  return frames;
}

/** quickselect descendente: deja los k mayores en a[0..k−1] (sin ordenar). Un fotograma por partición. */
export function traceQuickselect(values: number[], k: number, seed: number): PartitionFrame[] {
  const a = [...values];
  const n = a.length;
  const fixed = new Array(n).fill(false);
  const frames: PartitionFrame[] = [{ arr: [...a], lo: -1, hi: -1, p: -1, comps: 0, fixed: [...fixed], nextLo: 0, nextHi: n - 1, done: false }];
  let comps = 0;
  let lo = 0;
  let hi = n - 1;
  const target = k - 1;
  while (true) {
    if (lo === hi) {
      for (let i = 0; i < n; i++) fixed[i] = true;
      const last = frames[frames.length - 1];
      frames.push({ ...last, arr: [...a], fixed: [...fixed], p: lo, lo, hi, nextLo: lo, nextHi: hi, done: true });
      break;
    }
    const p = partitionDesc(a, lo, hi, pivotFor(seed, lo, hi));
    comps += hi - lo;
    let nlo = lo;
    let nhi = hi;
    let done = false;
    if (p === target) done = true;
    else if (p > target) nhi = p - 1;
    else nlo = p + 1;
    // lo que queda fuera del rango vivo ya está decidido: dentro del top-k (izquierda) o fuera (derecha)
    for (let i = 0; i < n; i++) if (i < nlo || i > nhi || done) fixed[i] = true;
    frames.push({ arr: [...a], lo, hi, p, comps, fixed: [...fixed], nextLo: nlo, nextHi: nhi, done });
    if (done) break;
    lo = nlo;
    hi = nhi;
  }
  return frames;
}

/** comparaciones de quicksort y quickselect sobre un array grande (sin guardar fotogramas) */
export function countComparisons(n: number, k: number, seed: number, withSort = true): { sort: number; select: number } {
  const rand = rng(seed).uniform;
  const base = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  let a = [...base];
  let sort = 0;
  const stack: [number, number][] = withSort ? [[0, n - 1]] : [];
  while (stack.length) {
    const [lo, hi] = stack.pop()!;
    if (lo >= hi) continue;
    const p = partitionDesc(a, lo, hi, lo + Math.floor(rand() * (hi - lo + 1)));
    sort += hi - lo;
    stack.push([p + 1, hi], [lo, p - 1]);
  }
  a = [...base];
  let select = 0;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const p = partitionDesc(a, lo, hi, lo + Math.floor(rand() * (hi - lo + 1)));
    select += hi - lo;
    if (p === k - 1) break;
    if (p > k - 1) hi = p - 1;
    else lo = p + 1;
  }
  return { sort, select };
}

const harmonic = (n: number) => {
  let h = 0;
  for (let i = 1; i <= n; i++) h += 1 / i;
  return h;
};

/** comparaciones esperadas de quicksort con pivote aleatorio: 2(n+1)H_n − 4n */
export const expectedSort = (n: number) => 2 * (n + 1) * harmonic(n) - 4 * n;

/**
 * comparaciones esperadas de quickselect con pivote aleatorio para el k-ésimo de n (Knuth):
 * 2[(n+1)H_n − (n+3−k)H_{n+1−k} − (k+2)H_k + n + 3]
 */
export const expectedSelect = (n: number, k: number) =>
  2 * ((n + 1) * harmonic(n) - (n + 3 - k) * harmonic(n + 1 - k) - (k + 2) * harmonic(k) + n + 3);
