/*
  Utilidades compartidas por los interactivos de m11-l15 (bagging y Random Forest).
  Contiene: marco SVG con ejes y rótulos con halo, escalas y marcas, colores para canvas, los dos modelos
  generadores explícitos que describe la lección (clasificación 2D con frontera sinusoidal y regresión 1D con
  tendencia), un árbol de clasificación CART binario con muestreo de variables por nodo y cortes óptimos o
  aleatorios (Extra Trees), y un árbol de regresión 1D con las mismas dos reglas de corte.
  Todo es determinista: rng(seed) del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, r2, clamp } from '@/widgets/kit';
export const makeRng = kitRng;
export type Rng = ReturnType<typeof kitRng>;

const p2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico. */
export const sn = (x: number, digits = 2) => {
  const s = x.toFixed(digits);
  return s.startsWith('-') && Number(s) !== 0 ? `−${s.slice(1)}` : s.replace('-', '');
};

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));
export const logScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((Math.log10(v) - Math.log10(d0)) / (Math.log10(d1) - Math.log10(d0))) * (p1 - p0));

export interface Tick {
  v: number;
  label?: string;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function linearTicks(lo: number, hi: number, target = 5, fmt: (v: number) => string = fmtTick): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: fmt(vv) });
  }
  return out;
}

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export function Frame({
  width,
  height,
  m,
  sx,
  sy,
  xTicks,
  yTicks,
  xLabel,
  yLabel,
  ariaLabel,
  children,
  clip = true,
}: {
  width: number;
  height: number;
  m: Margin;
  sx: Scale;
  sy: Scale;
  xTicks: Tick[];
  yTicks: Tick[];
  xLabel?: string;
  yLabel?: string;
  ariaLabel: string;
  children?: ReactNode;
  clip?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 3, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 + 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', clip ? { clipPath: `url(#${id})` } : null, children),
  );
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

/** Polilínea SVG a partir de puntos ya escalados. */
export const pathOf = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p2(p[0])},${p2(p[1])}`).join('');

/* ------------------------------------------------------------------ */
/* Colores para canvas                                                 */
/* ------------------------------------------------------------------ */

export type RGB = [number, number, number];
export function parseColor(c: string): RGB {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}
/** Mezcla a sobre b con peso t ∈ [0, 1]. */
export const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(b[0] + (a[0] - b[0]) * t),
  Math.round(b[1] + (a[1] - b[1]) * t),
  Math.round(b[2] + (a[2] - b[2]) * t),
];

/* ------------------------------------------------------------------ */
/* Modelos generadores (los describe el texto de la lección)           */
/* ------------------------------------------------------------------ */

/** Frontera de Bayes del problema 2D: la clase 1 está por encima de x₂ = 0.5 + 0.22 sin(2πx₁). */
export const boundary2D = (x1: number) => 0.5 + 0.22 * Math.sin(2 * Math.PI * x1);
/** Probabilidad de que una etiqueta se invierta: el error de Bayes del problema 2D. */
export const FLIP = 0.1;
/** η(x) = P(Y = 1 | x) en el problema 2D. */
export const eta2D = (x1: number, x2: number) => (x2 > boundary2D(x1) ? 1 - FLIP : FLIP);

export interface Data2D {
  X: [Float64Array, Float64Array]; // columnas x₁ y x₂
  y: Uint8Array;
}

/** n puntos con x ~ U[0, 1]², clase verdadera según la frontera y etiqueta invertida con probabilidad FLIP. */
export function sample2D(n: number, seed: number): Data2D {
  const g = kitRng(seed);
  const x1 = new Float64Array(n);
  const x2 = new Float64Array(n);
  const y = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    x1[i] = g.uniform();
    x2[i] = g.uniform();
    const c = x2[i] > boundary2D(x1[i]) ? 1 : 0;
    y[i] = g.uniform() < FLIP ? 1 - c : c;
  }
  return { X: [x1, x2], y };
}

/** Tendencia del problema 1D de regresión: f(x) = 1.6x + 0.35 sin(2πx). */
export const f1D = (x: number) => 1.6 * x + 0.35 * Math.sin(2 * Math.PI * x);

export interface Data1D {
  x: Float64Array;
  y: Float64Array;
}
/** n puntos con x ~ U[0, 1] e y = f(x) + σ ε, ε ~ N(0, 1). */
export function sample1D(n: number, sigma: number, seed: number): Data1D {
  const g = kitRng(seed);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = g.uniform();
    y[i] = f1D(x[i]) + sigma * g.normal();
  }
  return { x, y };
}

/** Remuestreo bootstrap: n índices con reemplazamiento. */
export function bootstrap(n: number, g: Rng): Int32Array {
  const idx = new Int32Array(n);
  for (let i = 0; i < n; i++) idx[i] = Math.min(n - 1, Math.floor(g.uniform() * n));
  return idx;
}

/* ------------------------------------------------------------------ */
/* Árbol de clasificación binaria (Gini)                               */
/* ------------------------------------------------------------------ */

export interface CTree {
  feat: number[]; // −1 en las hojas
  thr: number[];
  left: number[];
  right: number[];
  p1: number[]; // fracción de la clase 1 en el nodo
}

export interface CTreeOpts {
  m: number; // variables candidatas por nodo (max_features)
  minLeaf: number;
  random: boolean; // true: Extra Trees (un corte uniforme por variable candidata)
}

/**
 * CART de clasificación binaria con Gini sobre las filas idx (puede haber repeticiones: bootstrap).
 * En cada nodo recorre las variables en orden aleatorio; mira al menos m y sigue si todavía no hay un corte
 * válido (como scikit-learn). Con random = false busca el mejor umbral (puntos medios entre valores
 * consecutivos); con random = true sortea un umbral uniforme entre el mínimo y el máximo del nodo.
 * Crece hasta hojas puras o hasta que no haya cortes que dejen minLeaf filas a cada lado.
 */
export function growCTree(X: Float64Array[], y: Uint8Array, rows: ArrayLike<number>, opts: CTreeOpts, g: Rng): CTree {
  const p = X.length;
  const T: CTree = { feat: [], thr: [], left: [], right: [], p1: [] };
  const grow = (idx: number[]): number => {
    const node = T.p1.length;
    const n = idx.length;
    let c1 = 0;
    for (const i of idx) c1 += y[i];
    T.feat.push(-1);
    T.thr.push(0);
    T.left.push(-1);
    T.right.push(-1);
    T.p1.push(c1 / n);
    if (c1 === 0 || c1 === n || n < 2 * opts.minLeaf) return node;
    // orden aleatorio de las variables (Fisher-Yates)
    const order = Array.from({ length: p }, (_, j) => j);
    for (let k = p - 1; k > 0; k--) {
      const r = Math.floor(g.uniform() * (k + 1));
      [order[k], order[r]] = [order[r], order[k]];
    }
    let best = -Infinity;
    let bf = -1;
    let bt = 0;
    let seen = 0;
    for (const j of order) {
      if (seen >= opts.m && bf >= 0) break;
      seen++;
      const col = X[j];
      if (opts.random) {
        let lo = Infinity;
        let hi = -Infinity;
        for (const i of idx) {
          lo = Math.min(lo, col[i]);
          hi = Math.max(hi, col[i]);
        }
        if (!(hi > lo)) continue;
        const t = lo + g.uniform() * (hi - lo);
        let nl = 0;
        let l1 = 0;
        for (const i of idx)
          if (col[i] <= t) {
            nl++;
            l1 += y[i];
          }
        const nr = n - nl;
        if (nl < opts.minLeaf || nr < opts.minLeaf) continue;
        const r1 = c1 - l1;
        const score = (l1 * l1 + (nl - l1) ** 2) / nl + (r1 * r1 + (nr - r1) ** 2) / nr;
        if (score > best) {
          best = score;
          bf = j;
          bt = t;
        }
      } else {
        const s = idx.slice().sort((a, b) => col[a] - col[b]);
        let l1 = 0;
        for (let k = 0; k < n - 1; k++) {
          l1 += y[s[k]];
          const nl = k + 1;
          const nr = n - nl;
          if (nl < opts.minLeaf || nr < opts.minLeaf || !(col[s[k + 1]] > col[s[k]])) continue;
          const r1 = c1 - l1;
          const score = (l1 * l1 + (nl - l1) ** 2) / nl + (r1 * r1 + (nr - r1) ** 2) / nr;
          if (score > best) {
            best = score;
            bf = j;
            bt = col[s[k]] / 2 + col[s[k + 1]] / 2;
          }
        }
      }
    }
    if (bf < 0) return node;
    const L: number[] = [];
    const R: number[] = [];
    for (const i of idx) (X[bf][i] <= bt ? L : R).push(i);
    T.feat[node] = bf;
    T.thr[node] = bt;
    T.left[node] = grow(L);
    T.right[node] = grow(R);
    return node;
  };
  grow(Array.from(rows));
  return T;
}

/** Fracción de la clase 1 en la hoja que contiene el punto (x₁, x₂, ...). */
export function ctreeP1(T: CTree, x: ArrayLike<number>): number {
  let k = 0;
  while (T.feat[k] >= 0) k = x[T.feat[k]] <= T.thr[k] ? T.left[k] : T.right[k];
  return T.p1[k];
}

/* ------------------------------------------------------------------ */
/* Árbol de regresión 1D (mínimos cuadrados)                           */
/* ------------------------------------------------------------------ */

export interface RTree {
  thr: number[]; // umbrales de las hojas, de izquierda a derecha (hi de cada hoja salvo la última)
  val: number[]; // media de las etiquetas de cada hoja
}

/**
 * Árbol de regresión 1D sobre las filas idx. random = false: corte óptimo por mínimos cuadrados (punto medio);
 * random = true: umbral uniforme entre el mínimo y el máximo del nodo, rechazado (hoja) si deja menos de minLeaf
 * filas a un lado, como el divisor aleatorio de scikit-learn con una sola variable.
 */
export function growRTree(x: Float64Array, y: Float64Array, rows: ArrayLike<number>, minLeaf: number, random: boolean, g: Rng): RTree {
  const leaves: { lo: number; val: number }[] = [];
  const grow = (idx: number[], lo: number) => {
    const n = idx.length;
    let s = 0;
    for (const i of idx) s += y[i];
    const mean = s / n;
    let xmin = Infinity;
    let xmax = -Infinity;
    for (const i of idx) {
      xmin = Math.min(xmin, x[i]);
      xmax = Math.max(xmax, x[i]);
    }
    if (n < 2 * minLeaf || !(xmax > xmin)) {
      leaves.push({ lo, val: mean });
      return;
    }
    let t = NaN;
    if (random) {
      t = xmin + g.uniform() * (xmax - xmin);
      let nl = 0;
      for (const i of idx) if (x[i] <= t) nl++;
      if (nl < minLeaf || n - nl < minLeaf) {
        leaves.push({ lo, val: mean });
        return;
      }
    } else {
      const sIdx = idx.slice().sort((a, b) => x[a] - x[b]);
      let sl = 0;
      let best = -Infinity;
      for (let k = 0; k < n - 1; k++) {
        sl += y[sIdx[k]];
        const nl = k + 1;
        const nr = n - nl;
        if (nl < minLeaf || nr < minLeaf || !(x[sIdx[k + 1]] > x[sIdx[k]])) continue;
        const sr = s - sl;
        const gain = (sl * sl) / nl + (sr * sr) / nr;
        if (gain > best) {
          best = gain;
          t = x[sIdx[k]] / 2 + x[sIdx[k + 1]] / 2;
        }
      }
      if (!Number.isFinite(t)) {
        leaves.push({ lo, val: mean });
        return;
      }
    }
    const L: number[] = [];
    const R: number[] = [];
    for (const i of idx) (x[i] <= t ? L : R).push(i);
    grow(L, lo);
    grow(R, t);
  };
  grow(Array.from(rows), -Infinity);
  leaves.sort((a, b) => a.lo - b.lo);
  return { thr: leaves.slice(1).map((l) => l.lo), val: leaves.map((l) => l.val) };
}

/** Valor del árbol 1D en t (búsqueda binaria entre los umbrales). */
export function rtreeAt(T: RTree, t: number): number {
  let lo = 0;
  let hi = T.thr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t <= T.thr[mid]) hi = mid;
    else lo = mid + 1;
  }
  return T.val[lo];
}
