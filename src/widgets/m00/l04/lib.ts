import { useEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Modelo de un ndarray: forma, strides y offset en BYTES               */
/* ------------------------------------------------------------------ */

export interface Layout {
  shape: number[];
  /** strides en bytes (pueden ser negativos o cero) */
  strides: number[];
  /** desplazamiento en bytes del primer elemento lógico respecto al inicio del buffer */
  offset: number;
  itemsize: number;
}

export const prod = (xs: number[]) => xs.reduce((p, x) => p * x, 1);

/** strides de orden C (último índice el más rápido) para una forma y un itemsize */
export function cStrides(shape: number[], itemsize: number): number[] {
  const s = new Array(shape.length).fill(0);
  let acc = itemsize;
  for (let k = shape.length - 1; k >= 0; k--) {
    s[k] = acc;
    acc *= shape[k];
  }
  return s;
}

/** strides de orden Fortran (primer índice el más rápido) */
export function fStrides(shape: number[], itemsize: number): number[] {
  const s = new Array(shape.length).fill(0);
  let acc = itemsize;
  for (let k = 0; k < shape.length; k++) {
    s[k] = acc;
    acc *= shape[k];
  }
  return s;
}

/** C-contiguo como en NumPy: los strides de los ejes de tamaño 1 no cuentan */
export function isC(l: Layout): boolean {
  const c = cStrides(l.shape, l.itemsize);
  return l.shape.every((n, k) => n === 1 || l.strides[k] === c[k]);
}

export function isF(l: Layout): boolean {
  const f = fStrides(l.shape, l.itemsize);
  return l.shape.every((n, k) => n === 1 || l.strides[k] === f[k]);
}

/** dirección en bytes (relativa al inicio del buffer) del elemento de índice idx */
export const addr = (l: Layout, idx: number[]) => idx.reduce((a, i, k) => a + i * l.strides[k], l.offset);

/** índice multidimensional del elemento lógico número `flat` (orden C) */
export function unravel(flat: number, shape: number[]): number[] {
  const idx = new Array(shape.length).fill(0);
  for (let k = shape.length - 1; k >= 0; k--) {
    idx[k] = flat % shape[k];
    flat = Math.floor(flat / shape[k]);
  }
  return idx;
}

/** todos los elementos en orden lógico C con su dirección en bytes */
export function elements(l: Layout): { idx: number[]; addr: number }[] {
  const n = prod(l.shape);
  const out: { idx: number[]; addr: number }[] = [];
  for (let f = 0; f < n; f++) {
    const idx = unravel(f, l.shape);
    out.push({ idx, addr: addr(l, idx) });
  }
  return out;
}

/**
 * Strides de `newShape` si el reshape (orden C) puede expresarse como vista; null si exige copia.
 * Es el algoritmo de NumPy (_attempt_nocopy_reshape): se emparejan bloques de ejes con el mismo producto
 * y los ejes viejos de cada bloque deben cumplir s_k = n_{k+1} s_{k+1}.
 */
export function reshapeAsView(shape: number[], strides: number[], newShape: number[]): number[] | null {
  const r = reshapeAnalysis(shape, strides, newShape);
  return 'strides' in r ? r.strides : null;
}

/** como reshapeAsView, pero si hay que copiar dice qué par de ejes viejos (índices originales) no se puede fusionar */
export function reshapeAnalysis(shape: number[], strides: number[], newShape: number[]): { strides: number[] } | { k: number; k1: number } {
  const old = shape.map((n, k) => [n, strides[k], k] as const).filter(([n]) => n !== 1);
  const ns = new Array(newShape.length).fill(0);
  let i = 0;
  let j = 0;
  while (i < old.length && j < newShape.length) {
    let i2 = i + 1;
    let j2 = j + 1;
    let po = old[i][0];
    let pn = newShape[j];
    while (po !== pn) {
      if (po < pn) po *= old[i2++][0];
      else pn *= newShape[j2++];
    }
    for (let k = i; k < i2 - 1; k++) if (old[k][1] !== old[k + 1][0] * old[k + 1][1]) return { k: old[k][2], k1: old[k + 1][2] };
    let s = old[i2 - 1][1];
    for (let k = j2 - 1; k >= j; k--) {
      ns[k] = s;
      s *= newShape[k];
    }
    i = i2;
    j = j2;
  }
  return { strides: ns };
}

/** primer par de ejes consecutivos (sin contar los de tamaño 1) que impide fusionar: s_k ≠ n_{k+1} s_{k+1} */
export function firstBreak(l: Layout): { k: number; k1: number } | null {
  const ax = l.shape.map((n, k) => ({ n, k })).filter((a) => a.n !== 1);
  for (let t = 0; t + 1 < ax.length; t++) {
    const a = ax[t].k;
    const b = ax[t + 1].k;
    if (l.strides[a] !== l.shape[b] * l.strides[b]) return { k: a, k1: b };
  }
  return null;
}

/** factorizaciones de n en 1 a 3 factores mayores que 1 (formas candidatas para reshape) */
export function factorizations(n: number, maxDims = 3): number[][] {
  const out: number[][] = [];
  const rec = (rem: number, cur: number[]) => {
    if (rem === 1) {
      if (cur.length) out.push(cur);
      return;
    }
    if (cur.length === maxDims) return;
    for (let d = 2; d <= rem; d++) if (rem % d === 0) rec(rem / d, [...cur, d]);
  };
  rec(n, []);
  return out.sort((a, b) => a.length - b.length || b[0] - a[0]);
}

/* ------------------------------------------------------------------ */
/* Formato                                                              */
/* ------------------------------------------------------------------ */

/** entero con signo menos tipográfico */
export const int = (x: number) => (x < 0 ? `−${Math.abs(x)}` : `${x}`);
/** tupla al estilo de Python: (3, 4), (12,) */
export const tup = (xs: number[]) => (xs.length === 1 ? `(${int(xs[0])},)` : `(${xs.map(int).join(', ')})`);
/** tupla para TeX */
export const tupTex = (xs: number[]) => (xs.length === 1 ? `(${xs[0]},)` : `(${xs.join(', ')})`);

/* ------------------------------------------------------------------ */
/* Utilidades de interfaz                                               */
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

/** redondeo a centésimas para coordenadas SVG (evita diferencias de hidratación) */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** colores por fila de origen en el array base */
export const ROW_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-6)'];

export interface GridGeom {
  cells: { x: number; y: number }[];
  labels: { x: number; y: number; t: string; anchor: 'start' | 'middle' | 'end' }[];
  w: number;
  h: number;
}

/**
 * Posiciones (en unidades SVG) de las celdas de un array de 1 a 3 ejes en su forma lógica:
 * 1 eje en filas de hasta `wrap` celdas, 2 ejes como matriz con índices, 3 ejes como bloques
 * (en horizontal si caben `maxCols` columnas, si no apilados).
 */
export function gridGeom(shape: number[], cw: number, maxCols: number, wrap = 12): GridGeom {
  const n = prod(shape);
  const cells: GridGeom['cells'] = [];
  const labels: GridGeom['labels'] = [];
  if (shape.length === 1) {
    const per = Math.min(shape[0], wrap);
    const rowH = cw + 20; // deja aire entre la fila de celdas y los índices de la fila siguiente
    for (let f = 0; f < n; f++) {
      cells.push({ x: (f % per) * cw, y: 14 + Math.floor(f / per) * rowH });
      labels.push({ x: (f % per) * cw + cw / 2, y: 9 + Math.floor(f / per) * rowH, t: `${f}`, anchor: 'middle' });
    }
    return { cells, labels, w: per * cw, h: 14 + Math.ceil(n / per) * rowH - 20 };
  }
  if (shape.length === 2) {
    const [R, C] = shape;
    for (let f = 0; f < n; f++) cells.push({ x: 20 + (f % C) * cw, y: 14 + Math.floor(f / C) * cw });
    for (let j = 0; j < C; j++) labels.push({ x: 20 + j * cw + cw / 2, y: 9, t: `${j}`, anchor: 'middle' });
    for (let i = 0; i < R; i++) labels.push({ x: 13, y: 14 + i * cw + cw / 2 + 4, t: `${i}`, anchor: 'end' });
    return { cells, labels, w: 20 + C * cw, h: 14 + R * cw };
  }
  const [B, R, C] = shape;
  const gap = 0.7 * cw;
  const horiz = B * C + (B - 1) * 0.7 <= maxCols;
  const bw = C * cw;
  const bh = R * cw;
  for (let f = 0; f < n; f++) {
    const b = Math.floor(f / (R * C));
    const rem = f % (R * C);
    const ox = horiz ? b * (bw + gap) : 0;
    const oy = horiz ? 16 : 16 + b * (bh + 22);
    cells.push({ x: ox + (rem % C) * cw, y: oy + Math.floor(rem / C) * cw });
  }
  for (let b = 0; b < B; b++) {
    const ox = horiz ? b * (bw + gap) : 0;
    const oy = horiz ? 16 : 16 + b * (bh + 22);
    labels.push({ x: ox, y: oy - 5, t: `[${b}]`, anchor: 'start' });
  }
  return { cells, labels, w: horiz ? B * bw + (B - 1) * gap : bw, h: horiz ? 16 + bh : 16 + B * (bh + 22) - 22 };
}

/* ------------------------------------------------------------------ */
/* ¿Vista o copia?: rondas generadas y verificadas con NumPy 2           */
/* a = np.arange(24.0).reshape(4, 6), float64, strides (48, 8)           */
/* ------------------------------------------------------------------ */

export type Category = 'básico' | 'avanzado' | 'reshape' | 'astype' | 'broadcast';

export interface Round {
  expr: string;
  view: boolean;
  shape: number[];
  strides: number[];
  /** solo en las vistas: offset en bytes respecto al inicio de a */
  offset?: number;
  /** valores en orden lógico; como a[i, j] = 6i + j, cada valor es también la posición en el buffer de a */
  values: number[];
  C: boolean;
  F: boolean;
  writeable: boolean;
  cat: Category;
  why: string;
  whyEn: string;
}

// Salida de np.shares_memory, .shape, .strides, .flags y del puntero de datos para cada expresión (NumPy 2.5).
export const ROUNDS: Round[] = [
  {
    expr: 'a[::2, 1:]',
    view: true,
    shape: [2, 5],
    strides: [96, 8],
    offset: 8,
    values: [1, 2, 3, 4, 5, 13, 14, 15, 16, 17],
    C: false,
    F: false,
    writeable: true,
    cat: 'básico',
    why: 'Un slice básico solo cambia metadatos: el paso 2 en las filas duplica su stride ($48 \\to 96$) y empezar en la columna 1 suma $8$ bytes al offset.',
    whyEn: "A basic slice changes only metadata. Row step 2 doubles the row stride ($48 \\to 96$), and starting at column 1 adds $8$ bytes to the offset.",
  },
  {
    expr: 'a[[0, 2]]',
    view: false,
    shape: [2, 6],
    strides: [48, 8],
    values: [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17],
    C: true,
    F: false,
    writeable: true,
    cat: 'avanzado',
    why: 'Indexar con una lista es indexado avanzado y siempre copia, aunque aquí las filas 0 y 2 estén equiespaciadas y `a[::2]` diera lo mismo como vista. NumPy decide por la sintaxis, no por los valores.',
    whyEn: "Indexing with a list uses advanced indexing, which copies. Although rows 0 and 2 are evenly spaced and `a[::2]` would produce the same values as a view, NumPy decides from the indexing syntax.",
  },
  {
    expr: 'a[:, ::-1]',
    view: true,
    shape: [4, 6],
    strides: [48, -8],
    offset: 40,
    values: [5, 4, 3, 2, 1, 0, 11, 10, 9, 8, 7, 6, 17, 16, 15, 14, 13, 12, 23, 22, 21, 20, 19, 18],
    C: false,
    F: false,
    writeable: true,
    cat: 'básico',
    why: 'Invertir es un stride negativo: el offset apunta al último elemento de la fila 0 (byte $40$) y cada paso en la columna retrocede $8$ bytes.',
    whyEn: "Reversal uses a negative stride. The offset points at the last element of row 0 (byte $40$), and each column step moves back $8$ bytes.",
  },
  {
    expr: 'a[a > 15]',
    view: false,
    shape: [8],
    strides: [8],
    values: [16, 17, 18, 19, 20, 21, 22, 23],
    C: true,
    F: true,
    writeable: true,
    cat: 'avanzado',
    why: 'Una máscara booleana selecciona un conjunto arbitrario de posiciones, que en general no es una progresión aritmética: no hay strides que lo describan, así que siempre copia (aunque aquí, por casualidad, sea un bloque contiguo).',
    whyEn: "A Boolean mask can select arbitrary positions that cannot generally be described by strides. Boolean indexing always copies, even when this particular selection forms one contiguous block.",
  },
  {
    expr: 'np.broadcast_to(a[0], (3, 6))',
    view: true,
    shape: [3, 6],
    strides: [0, 8],
    offset: 0,
    values: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5],
    C: false,
    F: false,
    writeable: false,
    cat: 'broadcast',
    why: 'Repetir una fila tres veces no copia nada: el eje nuevo tiene stride $0$, así que avanzar en él no avanza en memoria. Por eso la vista es de solo lectura: escribir en un elemento cambiaría los tres que comparten byte.',
    whyEn: "Repeating a row three times uses a new axis with stride $0$. Moving along it leaves the memory address fixed. The view is read-only because a write would change all three positions that share the same bytes.",
  },
  {
    expr: 'a.astype(np.float64)',
    view: false,
    shape: [4, 6],
    strides: [48, 8],
    values: Array.from({ length: 24 }, (_, i) => i),
    C: true,
    F: false,
    writeable: true,
    cat: 'astype',
    why: '`astype` copia por defecto aunque el dtype sea el mismo (`copy=True`). Con `astype(np.float64, copy=False)` devolvería el propio `a`.',
    whyEn: "`astype` copies by default even if the dtype is unchanged (`copy=True`). `astype(np.float64, copy=False)` would return `a` itself.",
  },
  {
    expr: 'np.ravel(a.T)',
    view: false,
    shape: [24],
    strides: [8],
    values: [0, 6, 12, 18, 1, 7, 13, 19, 2, 8, 14, 20, 3, 9, 15, 21, 4, 10, 16, 22, 5, 11, 17, 23],
    C: true,
    F: true,
    writeable: true,
    cat: 'reshape',
    why: 'Recorrer `a.T` en orden lógico visita las posiciones $0, 6, 12, 18, 1, \\dots$: saltos de $48$ bytes y luego un retroceso. Un solo stride no describe esa secuencia, así que aplanar tiene que copiar.',
    whyEn: "Traversing `a.T` in logical order visits $0, 6, 12, 18, 1, \\dots$. These are $48$-byte jumps followed by a step back. No single stride represents the sequence, so flattening copies.",
  },
  {
    expr: 'a.T.reshape(3, 2, 4)',
    view: true,
    shape: [3, 2, 4],
    strides: [16, 8, 48],
    offset: 0,
    values: [0, 6, 12, 18, 1, 7, 13, 19, 2, 8, 14, 20, 3, 9, 15, 21, 4, 10, 16, 22, 5, 11, 17, 23],
    C: false,
    F: false,
    writeable: true,
    cat: 'reshape',
    why: 'Sorpresa: el reshape tras transponer no copia. Solo parte el eje 0 de `a.T` (tamaño 6, stride 8) en $(3, 2)$ con strides $(16, 8)$ y deja intacto el eje de stride 48. Partir un eje siempre es posible; lo que puede fallar es fusionar.',
    whyEn: "The reshape after transposing returns a view. It splits axis 0 of `a.T` (size 6, stride 8) into $(3, 2)$ with strides $(16, 8)$ and leaves the stride-48 axis intact. Splitting an axis always works. Merging may fail.",
  },
  {
    expr: 'a[:, [2]]',
    view: false,
    shape: [4, 1],
    strides: [8, 32],
    values: [2, 8, 14, 20],
    C: true,
    F: true,
    writeable: true,
    cat: 'avanzado',
    why: 'Con `a[:, 2]` tendrías una vista de stride $48$; con `[2]` es indexado avanzado y copia. Fíjate en los strides del resultado, $(8, 32)$: el eje de tamaño 1 puede tener cualquier stride y el array sigue siendo contiguo en los dos órdenes.',
    whyEn: "`a[:, 2]` would give a view with stride $48$. The `[2]` list triggers advanced indexing and copies. The result's strides are $(8, 32)$. A size-1 axis can take any stride without affecting contiguity in either order.",
  },
  {
    expr: 'a[:, 1:4].reshape(-1)',
    view: false,
    shape: [12],
    strides: [8],
    values: [1, 2, 3, 7, 8, 9, 13, 14, 15, 19, 20, 21],
    C: true,
    F: true,
    writeable: true,
    cat: 'reshape',
    why: 'El recorte tiene forma $(4, 3)$ y strides $(48, 8)$. Fusionar los dos ejes exigiría $48 = 3 \\cdot 8$, y no se cumple: entre fila y fila hay un hueco de 3 elementos. Copia.',
    whyEn: "The slice has shape $(4, 3)$ and strides $(48, 8)$. Merging the axes would require $48 = 3 \\cdot 8$. The three-element gap between rows forces a copy.",
  },
  {
    expr: 'a[:, 1:4].reshape(2, 2, 3)',
    view: true,
    shape: [2, 2, 3],
    strides: [96, 48, 8],
    offset: 8,
    values: [1, 2, 3, 7, 8, 9, 13, 14, 15, 19, 20, 21],
    C: false,
    F: false,
    writeable: true,
    cat: 'reshape',
    why: 'Mismo recorte, otro destino: ahora el reshape solo parte el eje de las filas ($4 \\to 2 \\times 2$, strides $96$ y $48$) y no fusiona nada con el eje de las columnas. Es una vista.',
    whyEn: "This reshape splits the row axis ($4 \\to 2 \\times 2$, with strides $96$ and $48$) and leaves the column axis separate, so the result is a view.",
  },
  {
    expr: 'a[::2].T.reshape(-1)',
    view: false,
    shape: [12],
    strides: [8],
    values: [0, 12, 1, 13, 2, 14, 3, 15, 4, 16, 5, 17],
    C: true,
    F: true,
    writeable: true,
    cat: 'reshape',
    why: '`a[::2]` es una vista $(2, 6)$ de strides $(96, 8)$ y `.T` otra de strides $(8, 96)$. Aplanarla exigiría $8 = 2 \\cdot 96$: copia. Ojo: el resultado tiene `OWNDATA = False` (es una vista de la copia temporal), pero no comparte memoria con `a`.',
    whyEn: "`a[::2]` is a $(2, 6)$ view with strides $(96, 8)$, and `.T` gives strides $(8, 96)$. Flattening would require $8 = 2 \\cdot 96$, so it copies. `OWNDATA = False` indicates that the result views the temporary copy. It shares no memory with `a`.",
  },
];

export const CAT_LABEL_EN: Record<Category, string> = {
  básico: 'basic slicing',
  avanzado: 'advanced indexing',
  reshape: 'reshape and ravel',
  astype: 'astype',
  broadcast: 'broadcasting',
};

export const CAT_LABEL: Record<Category, string> = {
  básico: 'slicing básico',
  avanzado: 'indexado avanzado',
  reshape: 'reshape y ravel',
  astype: 'astype',
  broadcast: 'broadcasting',
};

/* ------------------------------------------------------------------ */
/* Serie para las ventanas deslizantes                                  */
/* ------------------------------------------------------------------ */

export const SERIES = [3, 5, 4, 6, 8, 7, 9, 12, 10, 11, 13, 12];

/** buffer real de bytes (float64, little-endian) con la serie: permite leer lo que leería as_strided */
export function seriesBuffer(): DataView {
  const buf = new ArrayBuffer(SERIES.length * 8);
  const dv = new DataView(buf);
  SERIES.forEach((v, i) => dv.setFloat64(i * 8, v, true));
  return dv;
}

/** formato compacto de un float64 cualquiera (también de la basura de una lectura desalineada) */
export function fmtAny(x: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '−inf';
  if (x === 0) return '0';
  const a = Math.abs(x);
  const s = a >= 1e-3 && a < 1e6 ? String(Math.round(x * 1e4) / 1e4) : x.toExponential(3).replace('e', 'e');
  return s.replace('-', '−');
}
