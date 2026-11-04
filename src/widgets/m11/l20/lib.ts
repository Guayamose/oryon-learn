/*
  Utilidades compartidas por los interactivos de m11-l20 (gradient boosting en la práctica).
  Contiene: marco SVG con ejes y rótulos con halo (el mismo patrón que m11-l18), escalas y marcas,
  y un GBDT de Newton mínimo con histogramas, restricciones monotónicas (cotas propagadas con el punto medio,
  como XGBoost y scikit-learn) y restricciones de interacción. Es el mismo algoritmo que las celdas
  «Un GBDT con restricciones desde cero» de la lección, traducido a TypeScript.
  Todo es determinista: la aleatoriedad la ponen los widgets con rng(seed) del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, clamp, r2, rng } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Escalas, marcas y rutas                                             */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));
export const logScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((Math.log(v) - Math.log(d0)) / (Math.log(d1) - Math.log(d0))) * (p1 - p0));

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

/** Marcas 1, 2, 5 por década para un eje logarítmico. */
export function logTicks(lo: number, hi: number, mult: number[] = [1, 2, 5]): Tick[] {
  const out: Tick[] = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of mult) {
      const v = m * 10 ** e;
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push({ v, label: fmtTick(Number(v.toPrecision(6))) });
    }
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
/* Pérdidas                                                            */
/* ------------------------------------------------------------------ */

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));
/** Pérdida logística media con márgenes F. */
export function logLoss(y: ArrayLike<number>, F: ArrayLike<number>) {
  let s = 0;
  for (let i = 0; i < y.length; i++) s += softplus(F[i]) - y[i] * F[i];
  return s / y.length;
}

/* ------------------------------------------------------------------ */
/* GBDT de Newton con histogramas y restricciones                      */
/* ------------------------------------------------------------------ */

/** Matriz por columnas: X[k][i] es la variable k del ejemplo i. */
export type Cols = Float64Array[];

/** Umbrales por cuantiles de cada variable (como hist o LightGBM): como mucho maxBins − 1 por variable. */
export function quantileEdges(X: Cols, maxBins: number): Float64Array[] {
  return X.map((col) => {
    const s = Float64Array.from(col).sort();
    const out: number[] = [];
    for (let j = 1; j < maxBins; j++) {
      const v = s[Math.min(s.length - 1, Math.floor((j / maxBins) * s.length))];
      if (!out.length || v > out[out.length - 1]) out.push(v);
    }
    return Float64Array.from(out);
  });
}

/** Contenedor de cada valor: el número de umbrales menores o iguales que él (contenedor ≤ j ⇔ x < umbral j). */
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

export interface TreeOpts {
  depth: number;
  lambda: number;
  minChild: number;
  /** +1 creciente, −1 decreciente, 0 libre, por variable */
  mono?: number[];
  /** conjuntos de variables que pueden interactuar (null: sin restricción) */
  inter?: number[][] | null;
}

const leafObj = (G: number, H: number, w: number, lam: number) => G * w + 0.5 * (H + lam) * w * w;

/** Un árbol de Newton por niveles. Devuelve los nodos (el 0 es la raíz). */
export function fitTree(B: Uint16Array[], edges: Float64Array[], g: Float64Array, hs: Float64Array, idx: Int32Array, o: TreeOpts): TNode[] {
  const nodes: TNode[] = [];
  const d = B.length;
  const mono = o.mono ?? new Array(d).fill(0);
  const grow = (ids: Int32Array, depth: number, lo: number, hi: number, used: Set<number>): number => {
    let G = 0;
    let H = 0;
    for (const i of ids) {
      G += g[i];
      H += hs[i];
    }
    const w = Math.min(hi, Math.max(lo, -G / (H + o.lambda)));
    const me = nodes.length;
    nodes.push({ w });
    if (depth >= o.depth) return me;
    let allowed: number[];
    if (!o.inter) allowed = [...Array(d).keys()];
    else {
      const s = new Set<number>();
      for (const S of o.inter) if ([...used].every((u) => S.includes(u))) S.forEach((v) => s.add(v));
      allowed = [...s].sort((a, b) => a - b);
    }
    const base = leafObj(G, H, w, o.lambda);
    let best: { gain: number; f: number; j: number; wL: number; wR: number } | null = null;
    for (const f of allowed) {
      const nb = edges[f].length + 1;
      const Gb = new Float64Array(nb);
      const Hb = new Float64Array(nb);
      const col = B[f];
      for (const i of ids) {
        Gb[col[i]] += g[i];
        Hb[col[i]] += hs[i];
      }
      let GL = 0;
      let HL = 0;
      for (let j = 0; j < nb - 1; j++) {
        GL += Gb[j];
        HL += Hb[j];
        const GR = G - GL;
        const HR = H - HL;
        if (HL < o.minChild || HR < o.minChild) continue;
        const wL = Math.min(hi, Math.max(lo, -GL / (HL + o.lambda)));
        const wR = Math.min(hi, Math.max(lo, -GR / (HR + o.lambda)));
        if (mono[f] > 0 && wL > wR) continue;
        if (mono[f] < 0 && wL < wR) continue;
        const gain = base - leafObj(GL, HL, wL, o.lambda) - leafObj(GR, HR, wR, o.lambda);
        if (gain > 1e-12 && (!best || gain > best.gain)) best = { gain, f, j, wL, wR };
      }
    }
    if (!best) return me;
    const { f, j, wL, wR } = best;
    const mid = 0.5 * (wL + wR);
    let bl: [number, number] = [lo, hi];
    let br: [number, number] = [lo, hi];
    if (mono[f] > 0) {
      bl = [lo, mid];
      br = [mid, hi];
    } else if (mono[f] < 0) {
      bl = [mid, hi];
      br = [lo, mid];
    }
    const L: number[] = [];
    const R: number[] = [];
    for (const i of ids) (B[f][i] <= j ? L : R).push(i);
    const u2 = new Set(used);
    u2.add(f);
    nodes[me].f = f;
    nodes[me].thr = edges[f][j];
    nodes[me].l = grow(Int32Array.from(L), depth + 1, bl[0], bl[1], u2);
    nodes[me].r = grow(Int32Array.from(R), depth + 1, br[0], br[1], u2);
    return me;
  };
  grow(idx, 0, -Infinity, Infinity, new Set());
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

export function treeCols(nodes: TNode[], X: Cols): Float64Array {
  const n = X[0].length;
  const out = new Float64Array(n);
  const x = new Float64Array(X.length);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < X.length; k++) x[k] = X[k][i];
    out[i] = treeAt(nodes, x);
  }
  return out;
}

export interface Model {
  F0: number;
  eta: number;
  trees: TNode[][];
}

export function predict(m: Model, x: ArrayLike<number>): number {
  let s = m.F0;
  for (const t of m.trees) s += m.eta * treeAt(t, x);
  return s;
}

/** Boosting logístico o cuadrático con árboles de Newton. */
export function fitGBDT(X: Cols, y: Float64Array, o: TreeOpts & { loss: 'logistic' | 'squared'; nTrees: number; eta: number; maxBins: number }): Model {
  const edges = quantileEdges(X, o.maxBins);
  const B = binCodes(X, edges);
  const n = y.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += y[i] / n;
  const F0 = o.loss === 'squared' ? mean : Math.log(mean / (1 - mean));
  const F = new Float64Array(n).fill(F0);
  const g = new Float64Array(n);
  const hs = new Float64Array(n);
  const idx = Int32Array.from({ length: n }, (_, i) => i);
  const trees: TNode[][] = [];
  for (let t = 0; t < o.nTrees; t++) {
    for (let i = 0; i < n; i++) {
      if (o.loss === 'squared') {
        g[i] = F[i] - y[i];
        hs[i] = 1;
      } else {
        const p = sigmoid(F[i]);
        g[i] = p - y[i];
        hs[i] = p * (1 - p);
      }
    }
    const tree = fitTree(B, edges, g, hs, idx, o);
    const pt = treeCols(tree, X);
    for (let i = 0; i < n; i++) F[i] += o.eta * pt[i];
    trees.push(tree);
  }
  return { F0, eta: o.eta, trees };
}

/** Margen del modelo en cada fila de X tras los primeros `upTo` árboles. */
export function marginCols(m: Model, X: Cols, upTo = m.trees.length): Float64Array {
  const n = X[0].length;
  const out = new Float64Array(n).fill(m.F0);
  for (let t = 0; t < upTo; t++) {
    const pt = treeCols(m.trees[t], X);
    for (let i = 0; i < n; i++) out[i] += m.eta * pt[i];
  }
  return out;
}
