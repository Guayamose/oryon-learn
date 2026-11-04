/*
  Utilidades compartidas por los interactivos de m11-l24 (frontera tabular).
  Contiene: marco SVG con ejes (el mismo patrón que m11-l20), escalas y marcas, mapas de calor en canvas con los
  colores del tema, un árbol de regresión por histogramas (el mismo algoritmo que el árbol de Newton de m11-l20 con
  hessiana 1, es decir, mínimos cuadrados), un CART de clasificación con crecimiento por la mejor hoja y un MLP
  pequeño entrenado con Adam. Todo es determinista: la aleatoriedad la ponen los widgets con rng(seed) del kit.
*/
import { createElement as h, useId, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';

export { useNarrow, useWidth, num, clamp, r2, rng, pct } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Escalas, marcas y rutas                                             */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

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
  if (!(raw > 0) || !Number.isFinite(raw)) return [{ v: lo, label: fmt(lo) }];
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

export const pathOf = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${p2(x)},${p2(y)}`).join('');

/* ------------------------------------------------------------------ */
/* Marco SVG con ejes                                                  */
/* ------------------------------------------------------------------ */

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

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
  under,
  clip = true,
  onPointerDown,
  onPointerMove,
  style,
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
  /** contenido bajo la rejilla (un mapa de calor) */
  under?: ReactNode;
  clip?: boolean;
  onPointerDown?: (e: RPointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: RPointerEvent<SVGSVGElement>) => void;
  style?: CSSProperties;
}) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', ...style }, onPointerDown, onPointerMove },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    under ? h('g', null, under) : null,
    h(
      'g',
      { 'aria-hidden': true },
      ...(under ? [] : xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 }))),
      ...(under ? [] : yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 }))),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 + 10, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 } }, yLabel) : null,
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

/* ------------------------------------------------------------------ */
/* Mapas de calor en canvas con los colores del tema                   */
/* ------------------------------------------------------------------ */

export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hx = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hx.slice(0, 2), 16), parseInt(hx.slice(2, 4), 16), parseInt(hx.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
}

/** Escala divergente: t en [−1, 1] de neg (−1) a mid (0) a pos (+1). */
export function divergent(neg: string, mid: string, pos: string) {
  const a = parseColor(neg);
  const b = parseColor(mid);
  const c = parseColor(pos);
  return (t: number): [number, number, number] => {
    const u = Math.max(-1, Math.min(1, t));
    const [p, q, w] = u < 0 ? [b, a, -u] : [b, c, u];
    return [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w, p[2] + (q[2] - p[2]) * w];
  };
}

/**
  Imagen PNG (data URL) de una rejilla nx × ny; values[j * nx + i] es la casilla de la columna i (x creciente) y la
  fila j (y creciente, que se dibuja de abajo arriba). Solo en el navegador.
*/
export function heatmapURL(values: ArrayLike<number>, nx: number, ny: number, color: (v: number) => [number, number, number]): string {
  if (typeof document === 'undefined') return '';
  const cv = document.createElement('canvas');
  cv.width = nx;
  cv.height = ny;
  const ctx = cv.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(nx, ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [r, g, b] = color(values[j * nx + i]);
      const o = ((ny - 1 - j) * nx + i) * 4;
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

/* ------------------------------------------------------------------ */
/* Árbol de regresión por histogramas (mínimos cuadrados)              */
/* ------------------------------------------------------------------ */

/** Matriz por columnas: X[k][i] es la variable k del ejemplo i. */
export type Cols = Float64Array[];

/** Umbrales por cuantiles de cada variable: como mucho maxBins − 1 por variable. */
export function quantileEdges(X: Cols, maxBins: number): Float64Array[] {
  return X.map((col) => {
    const s = Float64Array.from(col).sort();
    const out: number[] = [];
    for (let j = 1; j < maxBins; j++) {
      const lo = s[Math.min(s.length - 1, Math.floor((j / maxBins) * s.length) - 1)];
      const hi = s[Math.min(s.length - 1, Math.floor((j / maxBins) * s.length))];
      const v = 0.5 * (lo + hi);
      if (!out.length || v > out[out.length - 1]) out.push(v);
    }
    return Float64Array.from(out);
  });
}

/** Contenedor de cada valor: el número de umbrales menores o iguales que él. */
export function binCodes(X: Cols, edges: Float64Array[]): Uint16Array[] {
  return X.map((col, k) => {
    const e = edges[k];
    const out = new Uint16Array(col.length);
    for (let i = 0; i < col.length; i++) {
      let lo = 0;
      let hi = e.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (e[mid] <= col[i]) lo = mid + 1;
        else hi = mid;
      }
      out[i] = lo;
    }
    return out;
  });
}

export interface TNode {
  w: number;
  f?: number;
  thr?: number;
  l?: number;
  r?: number;
}

/**
  Árbol de regresión por niveles que ajusta el objetivo t por mínimos cuadrados (hoja = media de t), con profundidad
  máxima y un mínimo de ejemplos por hoja, como DecisionTreeRegressor(max_depth, min_samples_leaf) pero con cortes
  restringidos a los umbrales por cuantiles.
*/
export function fitRegTree(B: Uint16Array[], edges: Float64Array[], t: Float64Array, idx: Int32Array, depthMax: number, minLeaf: number): TNode[] {
  const nodes: TNode[] = [];
  const d = B.length;
  const grow = (ids: Int32Array, depth: number): number => {
    let S = 0;
    for (const i of ids) S += t[i];
    const n = ids.length;
    const me = nodes.length;
    nodes.push({ w: n ? S / n : 0 });
    if (depth >= depthMax || n < 2 * minLeaf) return me;
    let best: { gain: number; f: number; j: number } | null = null;
    const base = (S * S) / n;
    for (let f = 0; f < d; f++) {
      const nb = edges[f].length + 1;
      const Sb = new Float64Array(nb);
      const Nb = new Float64Array(nb);
      const col = B[f];
      for (const i of ids) {
        Sb[col[i]] += t[i];
        Nb[col[i]] += 1;
      }
      let SL = 0;
      let NL = 0;
      for (let j = 0; j < nb - 1; j++) {
        SL += Sb[j];
        NL += Nb[j];
        const NR = n - NL;
        if (NL < minLeaf || NR < minLeaf) continue;
        const SR = S - SL;
        const gain = (SL * SL) / NL + (SR * SR) / NR - base;
        if (gain > 1e-12 && (!best || gain > best.gain)) best = { gain, f, j };
      }
    }
    if (!best) return me;
    const { f, j } = best;
    const L: number[] = [];
    const R: number[] = [];
    for (const i of ids) (B[f][i] <= j ? L : R).push(i);
    nodes[me].f = f;
    nodes[me].thr = edges[f][j];
    nodes[me].l = grow(Int32Array.from(L), depth + 1);
    nodes[me].r = grow(Int32Array.from(R), depth + 1);
    return me;
  };
  grow(idx, 0);
  return nodes;
}

/** Predicción de un árbol en el punto x (vector de d variables). */
export function treeAt(nodes: TNode[], x: ArrayLike<number>): number {
  let i = 0;
  for (;;) {
    const n = nodes[i];
    if (n.f === undefined) return n.w;
    i = x[n.f] < (n.thr as number) ? (n.l as number) : (n.r as number);
  }
}

/* ------------------------------------------------------------------ */
/* Funciones auxiliares                                                */
/* ------------------------------------------------------------------ */

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** Función de distribución de la normal estándar (Abramowitz y Stegun 7.1.26, error absoluto < 1.5e−7). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
export const normPdf = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
/** CRPS de N(mu, sigma²) en y (Gneiting y Raftery, 2007). */
export function crpsNormal(y: number, mu: number, sigma: number): number {
  const z = (y - mu) / sigma;
  return sigma * (z * (2 * normCdf(z) - 1) + 2 * normPdf(z) - 1 / Math.sqrt(Math.PI));
}
