/*
  Utilidades compartidas por los interactivos de m11-l17 (gradient boosting).
  Contiene: marco SVG con ejes y rótulos con halo (como en m11-l10), escalas y marcas, los modelos generadores
  explícitos de los datos 1D, un árbol de regresión 1D por mínimos cuadrados (cortes en el punto medio, como CART)
  y un gradient boosting 1D con las pérdidas L2, L1, Huber y cuantil, con las mismas reglas que la celda de la
  lección (inicialización, pseudo-residuos y valor óptimo de cada hoja). Todo es determinista: rng(seed) del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2 } from '@/widgets/kit';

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
/* Escalas y marcas                                                    */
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

/** Marcas en 1, 2, 5 × 10^k entre lo y hi. */
export function logTicks125(lo: number, hi: number): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(Math.log10(lo)); k <= Math.ceil(Math.log10(hi)); k++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** k;
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push({ v, label: v >= 1 ? String(v) : String(Number(v.toPrecision(3))) });
    }
  }
  return out;
}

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
  grid = true,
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
  grid?: boolean;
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
      ...(grid ? xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      ...(grid ? yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      yTicks.length ? h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }) : null,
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
/* Modelos generadores (los describe el texto de la lección)           */
/* ------------------------------------------------------------------ */

/** Función objetivo de los interactivos 1D: f(x) = sin(2πx) + 0.6x. */
export const fTrue = (x: number) => Math.sin(2 * Math.PI * x) + 0.6 * x;

export interface Data1D {
  x: Float64Array; // ordenados de menor a mayor
  y: Float64Array;
  outlier: Uint8Array; // 1 si el punto está contaminado
}

/**
 * n puntos con x ~ U[0, 1], y = f(x) + σ ε, ε ~ N(0, 1). Si pOut > 0, cada punto se contamina con probabilidad
 * pOut sumándole 2.5 + 1.5 U, U ~ U[0, 1] (outliers solo hacia arriba).
 */
export function sample1D(seed: number, n: number, sigma: number, pOut = 0): Data1D {
  const g = kitRng(seed);
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const x = g.uniform();
    let y = fTrue(x) + sigma * g.normal();
    let o = 0;
    if (pOut > 0) {
      const u = g.uniform();
      const v = g.uniform();
      if (u < pOut) {
        y += 2.5 + 1.5 * v;
        o = 1;
      }
    }
    pts.push([x, y, o]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  return { x: Float64Array.from(pts, (p) => p[0]), y: Float64Array.from(pts, (p) => p[1]), outlier: Uint8Array.from(pts, (p) => p[2]) };
}

/* ------------------------------------------------------------------ */
/* Árbol de regresión 1D y gradient boosting                           */
/* ------------------------------------------------------------------ */

export interface Leaf {
  lo: number; // corte izquierdo (−∞ en la primera hoja)
  hi: number; // corte derecho (+∞ en la última)
  i0: number; // primer índice (los datos están ordenados por x)
  i1: number; // uno más que el último
  mean: number; // media de los pseudo-residuos: lo que predice el árbol de mínimos cuadrados
  gamma: number; // valor óptimo de la hoja para la pérdida
}

/**
 * Árbol de regresión por mínimos cuadrados sobre datos 1D ordenados: en cada nodo, el corte que maximiza
 * S_L²/n_L + S_R²/n_R (equivalente a minimizar la suma de cuadrados), umbral en el punto medio, primer máximo
 * en caso de empate, nodos puros (varianza ≤ eps) como hojas.
 */
export function fitTree1D(x: Float64Array, r: Float64Array, depth: number, minLeaf = 1): Leaf[] {
  const leaves: Leaf[] = [];
  const grow = (i0: number, i1: number, lo: number, hi: number, d: number) => {
    const n = i1 - i0;
    let s = 0;
    let s2 = 0;
    for (let i = i0; i < i1; i++) {
      s += r[i];
      s2 += r[i] * r[i];
    }
    const mean = s / n;
    if (d >= depth || n < 2 * minLeaf || n < 2 || s2 / n - mean * mean <= 2.220446049250313e-16) {
      leaves.push({ lo, hi, i0, i1, mean, gamma: mean });
      return;
    }
    let best = -Infinity;
    let bk = -1;
    let sl = 0;
    for (let k = i0; k < i1 - 1; k++) {
      sl += r[k];
      const nl = k - i0 + 1;
      const nr = n - nl;
      if (nl < minLeaf || nr < minLeaf || !(x[k + 1] > x[k] + 1e-12)) continue;
      const sr = s - sl;
      const g = (nr * sl - nl * sr) ** 2 / (nl * nr);
      if (g > best) {
        best = g;
        bk = k;
      }
    }
    if (bk < 0) {
      leaves.push({ lo, hi, i0, i1, mean, gamma: mean });
      return;
    }
    const thr = x[bk] / 2 + x[bk + 1] / 2;
    grow(i0, bk + 1, lo, thr, d + 1);
    grow(bk + 1, i1, thr, hi, d + 1);
  };
  grow(0, x.length, -Infinity, Infinity, 0);
  return leaves;
}

/** Valor de un árbol (lista de hojas por intervalos) en el punto t, usando el valor de hoja elegido. */
export function treeAt(leaves: Leaf[], t: number, use: 'mean' | 'gamma' = 'gamma'): number {
  for (const L of leaves) if (t <= L.hi) return use === 'mean' ? L.mean : L.gamma;
  return use === 'mean' ? leaves[leaves.length - 1].mean : leaves[leaves.length - 1].gamma;
}

export type LossKind = 'l2' | 'l1' | 'huber' | 'quantile';

/** Cuantil «inverted_cdf» (el menor valor con F_n ≥ q), como np.quantile(method="inverted_cdf"). */
export function quantileLow(v: ArrayLike<number>, q: number): number {
  const s = Array.from(v).sort((a, b) => a - b);
  const k = Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length - 1e-12) - 1));
  return s[k];
}

/** Percentil con interpolación lineal (np.percentile por defecto). */
export function quantileLinear(v: ArrayLike<number>, q: number): number {
  const s = Array.from(v).sort((a, b) => a - b);
  const pos = q * (s.length - 1);
  const k = Math.floor(pos);
  return k + 1 < s.length ? s[k] + (pos - k) * (s[k + 1] - s[k]) : s[k];
}

export interface LossCfg {
  kind: LossKind;
  tau: number; // cuantil τ de la pérdida pinball
  alpha: number; // cuantil α que fija δ en Huber
}

export function lossValue(cfg: LossCfg, u: number, delta: number): number {
  switch (cfg.kind) {
    case 'l2':
      return 0.5 * u * u;
    case 'l1':
      return Math.abs(u);
    case 'huber':
      return Math.abs(u) <= delta ? 0.5 * u * u : delta * (Math.abs(u) - delta / 2);
    case 'quantile':
      return u >= 0 ? cfg.tau * u : (cfg.tau - 1) * u;
  }
}

export function initValue(cfg: LossCfg, y: Float64Array): number {
  switch (cfg.kind) {
    case 'l2':
      return y.reduce((a, b) => a + b, 0) / y.length;
    case 'l1':
    case 'huber':
      return quantileLinear(y, 0.5);
    case 'quantile':
      return quantileLinear(y, cfg.tau);
  }
}

/** Pseudo-residuos r_i = −∂ℓ/∂F en F_i, y el δ de Huber (α-cuantil de |y − F|) cuando procede. */
export function pseudoResiduals(cfg: LossCfg, y: Float64Array, F: Float64Array): { r: Float64Array; delta: number } {
  const n = y.length;
  const r = new Float64Array(n);
  let delta = NaN;
  if (cfg.kind === 'huber') {
    const a = new Float64Array(n);
    for (let i = 0; i < n; i++) a[i] = Math.abs(y[i] - F[i]);
    delta = quantileLow(a, cfg.alpha);
  }
  for (let i = 0; i < n; i++) {
    const u = y[i] - F[i];
    switch (cfg.kind) {
      case 'l2':
        r[i] = u;
        break;
      case 'l1':
        r[i] = Math.sign(u);
        break;
      case 'huber':
        r[i] = Math.abs(u) <= delta ? u : delta * Math.sign(u);
        break;
      case 'quantile':
        r[i] = u >= 0 ? cfg.tau : cfg.tau - 1;
        break;
    }
  }
  return { r, delta };
}

/** Valor óptimo de una hoja: argmin_γ Σ ℓ(y_i, F_i + γ) (aproximación de Friedman en Huber). */
export function leafValue(cfg: LossCfg, u: number[], r: number[], delta: number): number {
  switch (cfg.kind) {
    case 'l2':
      return r.reduce((a, b) => a + b, 0) / r.length;
    case 'l1':
      return quantileLow(u, 0.5);
    case 'quantile':
      return quantileLow(u, cfg.tau);
    case 'huber': {
      const med = quantileLow(u, 0.5);
      let s = 0;
      for (const v of u) s += Math.sign(v - med) * Math.min(delta, Math.abs(v - med));
      return med + s / u.length;
    }
  }
}

export interface Stage {
  F: Float64Array; // F_m en los puntos de entrenamiento (antes de añadir el árbol m+1)
  r: Float64Array; // pseudo-residuos que verá el árbol m+1
  delta: number;
  tree: Leaf[]; // árbol m+1 ajustado a r, con sus valores óptimos de hoja
  loss: number; // pérdida media de entrenamiento de F_m
}

export interface BoostRun {
  F0: number;
  stages: Stage[]; // stages[m] describe F_m y el paso que lleva a F_{m+1}; longitud M + 1
}

/** Gradient boosting 1D: M árboles de profundidad `depth` con tasa ν. */
export function boost1D(data: Data1D, cfg: LossCfg, nu: number, depth: number, M: number, minLeaf = 1): BoostRun {
  const { x, y } = data;
  const n = x.length;
  const F0 = initValue(cfg, y);
  let F = new Float64Array(n).fill(F0);
  const stages: Stage[] = [];
  for (let m = 0; m <= M; m++) {
    const { r, delta } = pseudoResiduals(cfg, y, F);
    let loss = 0;
    const dl = cfg.kind === 'huber' ? delta : NaN;
    for (let i = 0; i < n; i++) loss += lossValue(cfg, y[i] - F[i], dl);
    const tree = fitTree1D(x, r, depth, minLeaf);
    for (const L of tree) {
      const u: number[] = [];
      const rr: number[] = [];
      for (let i = L.i0; i < L.i1; i++) {
        u.push(y[i] - F[i]);
        rr.push(r[i]);
      }
      L.gamma = leafValue(cfg, u, rr, delta);
    }
    stages.push({ F, r, delta, tree, loss: loss / n });
    if (m === M) break;
    const G = new Float64Array(n);
    for (const L of tree) for (let i = L.i0; i < L.i1; i++) G[i] = F[i] + nu * L.gamma;
    F = G;
  }
  return { F0, stages };
}

/** Evalúa F_m en una rejilla de puntos t (ordenados) a partir de la secuencia de árboles. */
export function evalStages(run: BoostRun, nu: number, t: Float64Array, upTo: number): Float64Array[] {
  const out: Float64Array[] = [];
  let cur = new Float64Array(t.length).fill(run.F0);
  out.push(cur);
  for (let m = 0; m < upTo; m++) {
    const tree = run.stages[m].tree;
    const nxt = new Float64Array(t.length);
    let li = 0;
    for (let j = 0; j < t.length; j++) {
      while (li < tree.length - 1 && t[j] > tree[li].hi) li++;
      nxt[j] = cur[j] + nu * tree[li].gamma;
    }
    out.push(nxt);
    cur = nxt;
  }
  return out;
}
