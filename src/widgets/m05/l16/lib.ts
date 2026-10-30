/*
  Utilidades compartidas por los interactivos de m05-l16 (bootstrap y jackknife).
  Contiene: estilos y formato, un marco SVG con ejes (el kit solo dibuja ejes dentro del plano), caminos SVG,
  la normal estándar y su inversa, cuatro poblaciones de referencia (normal, exponencial, lognormal, bimodal)
  con sus cuantiles exactos, cuatro estadísticos (media, mediana, percentil 90, desviación típica), el remuestreo
  bootstrap, histogramas y la distancia de Kolmogorov entre muestras.
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos y formato                                                   */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

export const twoCols = (narrow: boolean, left = 1.25): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

/** Texto con signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');

/** Porcentaje con decimales fijos. */
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');

/** Entero con separador de miles (espacio fino sin salto). */
export const thousands = (x: number) => {
  if (!Number.isFinite(x)) return 'no definido';
  const s = String(Math.round(x));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

/** Escala afín de [d0, d1] a [p0, p1], redondeada a centésimas. */
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

/** Inversa de scaleOf (de píxeles a datos). */
export const invScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (p) =>
    d0 + ((p - p0) / (p1 - p0)) * (d1 - d0);

export interface Tick {
  v: number;
  label?: string;
  minor?: boolean;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

/** Marcas lineales «bonitas» entre lo y hi (unas `target`). */
export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

/** Marcas de una escala logarítmica (1, 2, 5 por década); `labelAll` etiqueta también el 2 y el 5. */
export function logTicks(lo: number, hi: number, fmt: (v: number) => string = fmtTick, labelAll = false): Tick[] {
  const out: Tick[] = [];
  const e0 = Math.floor(Math.log10(lo));
  const e1 = Math.ceil(Math.log10(hi));
  for (let e = e0; e <= e1; e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v < lo * 0.9999 || v > hi * 1.0001) continue;
      out.push({ v, label: m === 1 || labelAll ? fmt(v) : undefined, minor: m !== 1 });
    }
  }
  return out;
}

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface FrameProps {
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
  /** Hijos que no se recortan al área interior (rótulos, asas). */
  overlay?: ReactNode;
  svgProps?: Record<string, unknown>;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay, svgProps }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', touchAction: svgProps ? 'pan-y' : 'auto' }, ...(svgProps ?? {}) },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 - 6, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ?? null,
  );
}

/** Texto SVG con halo del color de fondo, para rótulos sobre curvas. */
export function SvgText({ x, y, children, anchor = 'start', color = 'var(--ink-2)', size = 11, weight = 600 }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; size?: number; weight?: number }) {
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

const PX_LIM = 5000;
const cy = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea; salta los puntos no finitos. */
export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${cy(sx(xs[i]))},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Área bajo y = f(x) entre xa y xb, cerrada sobre y = 0, recortada a [xa, xb]. */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, xa: number, xb: number, sx: Scale, sy: Scale): string {
  let d = '';
  let first = -1;
  let last = -1;
  for (let i = 0; i < xs.length; i++) {
    if (xs[i] < xa || xs[i] > xb) continue;
    if (first < 0) first = i;
    last = i;
    d += `${d ? 'L' : 'M'}${sx(xs[i])},${cy(sy(ys[i]))}`;
  }
  if (first < 0) return '';
  return `${d}L${sx(xs[last])},${sy(0)}L${sx(xs[first])},${sy(0)}Z`;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/** erfc con error relativo inferior a 1.2e-7 (Numerical Recipes, erfcc). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}
/** Función de distribución de la normal estándar. */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

/** Cuantil de la normal estándar (Acklam, refinado con un paso de Newton). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x: number;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = Phi(x) - p;
  return x - e / Math.max(phi(x), 1e-300);
}


/* ------------------------------------------------------------------ */
/* Poblaciones, estadísticos y remuestreo                              */
/* ------------------------------------------------------------------ */

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
  int: (lo: number, hi: number) => number;
}

export type PopKey = 'normal' | 'exp' | 'lognormal' | 'bimodal';

export interface Pop {
  key: PopKey;
  label: string;
  sample: (g: Gen) => number;
  quantile: (q: number) => number;
  mean: number;
  sd: number;
}

const LN_S = 0.75;
const BI_M = 1.2;
const BI_S = 0.5;
const biCdf = (x: number) => 0.5 * Phi((x + BI_M) / BI_S) + 0.5 * Phi((x - BI_M) / BI_S);

export const POPS: Record<PopKey, Pop> = {
  normal: { key: 'normal', label: 'Normal', sample: (g) => g.normal(), quantile: (q) => PhiInv(q), mean: 0, sd: 1 },
  exp: { key: 'exp', label: 'Exponencial', sample: (g) => -Math.log(1 - g.uniform()), quantile: (q) => -Math.log(1 - q), mean: 1, sd: 1 },
  lognormal: {
    key: 'lognormal',
    label: 'Lognormal',
    sample: (g) => Math.exp(LN_S * g.normal()),
    quantile: (q) => Math.exp(LN_S * PhiInv(q)),
    mean: Math.exp((LN_S * LN_S) / 2),
    sd: Math.sqrt((Math.exp(LN_S * LN_S) - 1) * Math.exp(LN_S * LN_S)),
  },
  bimodal: {
    key: 'bimodal',
    label: 'Bimodal',
    sample: (g) => (g.uniform() < 0.5 ? -BI_M : BI_M) + BI_S * g.normal(),
    quantile: (q) => {
      let lo = -8;
      let hi = 8;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (biCdf(mid) < q) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    },
    mean: 0,
    sd: Math.sqrt(BI_M * BI_M + BI_S * BI_S),
  },
};

export type StatKey = 'mean' | 'median' | 'p90' | 'sd';

/** Cuantil de nivel p de un vector ya ordenado (interpolación lineal, como numpy por defecto). */
export function quantSorted(s: ArrayLike<number>, n: number, p: number): number {
  const hh = (n - 1) * p;
  const lo = Math.floor(hh);
  const hi = Math.min(n - 1, lo + 1);
  return s[lo] + (hh - lo) * (s[hi] - s[lo]);
}

export const STATS: Record<StatKey, { label: string; f: (a: Float64Array, w: Float64Array) => number }> = {
  mean: {
    label: 'media',
    f: (a) => {
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i];
      return s / a.length;
    },
  },
  median: {
    label: 'mediana',
    f: (a, w) => {
      w.set(a);
      w.sort();
      return quantSorted(w, a.length, 0.5);
    },
  },
  p90: {
    label: 'percentil 90',
    f: (a, w) => {
      w.set(a);
      w.sort();
      return quantSorted(w, a.length, 0.9);
    },
  },
  sd: {
    label: 'desviación típica',
    f: (a) => {
      const n = a.length;
      let m = 0;
      for (let i = 0; i < n; i++) m += a[i];
      m /= n;
      let s = 0;
      for (let i = 0; i < n; i++) s += (a[i] - m) * (a[i] - m);
      return Math.sqrt(s / (n - 1));
    },
  },
};

/** Valor poblacional del estadístico (el parámetro que estima). */
export function truth(pop: Pop, stat: StatKey): number {
  if (stat === 'mean') return pop.mean;
  if (stat === 'median') return pop.quantile(0.5);
  if (stat === 'p90') return pop.quantile(0.9);
  return pop.sd;
}

export function drawSample(pop: Pop, n: number, g: Gen): Float64Array {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = pop.sample(g);
  return x;
}

/** B réplicas bootstrap no paramétricas de un estadístico. */
export function bootReps(x: Float64Array, stat: StatKey, B: number, g: Gen): Float64Array {
  const n = x.length;
  const f = STATS[stat].f;
  const buf = new Float64Array(n);
  const w = new Float64Array(n);
  const out = new Float64Array(B);
  for (let b = 0; b < B; b++) {
    for (let i = 0; i < n; i++) buf[i] = x[Math.floor(g.uniform() * n)];
    out[b] = f(buf, w);
  }
  return out;
}

export const meanOf = (a: ArrayLike<number>, k = a.length) => {
  let s = 0;
  for (let i = 0; i < k; i++) s += a[i];
  return s / k;
};

export const sdOf = (a: ArrayLike<number>, k = a.length) => {
  if (k < 2) return 0;
  const m = meanOf(a, k);
  let s = 0;
  for (let i = 0; i < k; i++) s += (a[i] - m) * (a[i] - m);
  return Math.sqrt(s / (k - 1));
};

export const sortedCopy = (a: ArrayLike<number>, k = a.length) => {
  const s = new Float64Array(k);
  for (let i = 0; i < k; i++) s[i] = a[i];
  return s.sort();
};

/** Recuentos de las primeras k réplicas en nb cajas de [lo, hi]. */
export function histogram(a: ArrayLike<number>, k: number, lo: number, hi: number, nb: number): Float64Array {
  const c = new Float64Array(nb);
  const w = (hi - lo) / nb;
  for (let i = 0; i < k; i++) {
    const b = Math.floor((a[i] - lo) / w);
    if (b >= 0 && b < nb) c[b]++;
  }
  return c;
}

/** Distancia de Kolmogorov entre las funciones de distribución empíricas de dos muestras. */
export function ksDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const sa = sortedCopy(a);
  const sb = sortedCopy(b);
  let i = 0;
  let j = 0;
  let d = 0;
  while (i < sa.length && j < sb.length) {
    const v = Math.min(sa[i], sb[j]);
    while (i < sa.length && sa[i] <= v) i++;
    while (j < sb.length && sb[j] <= v) j++;
    d = Math.max(d, Math.abs(i / sa.length - j / sb.length));
  }
  return d;
}

/** Barras de un histograma como rectángulos SVG. */
export function histBars(counts: ArrayLike<number>, lo: number, hi: number, sx: Scale, sy: Scale, fill: string, opacity: number, keyPrefix: string): ReactNode[] {
  const nb = counts.length;
  const w = (hi - lo) / nb;
  const out: ReactNode[] = [];
  for (let b = 0; b < nb; b++) {
    if (!counts[b]) continue;
    const x0 = sx(lo + b * w);
    const x1 = sx(lo + (b + 1) * w);
    const y = sy(counts[b]);
    out.push(h('rect', { key: `${keyPrefix}${b}`, x: p2(x0 + 0.5), y, width: Math.max(0.5, p2(x1 - x0 - 1)), height: Math.max(0, p2(sy(0) - y)), fill, fillOpacity: opacity }));
  }
  return out;
}

/** Contorno escalonado de un histograma (para superponer dos distribuciones). */
export function histOutline(counts: ArrayLike<number>, lo: number, hi: number, sx: Scale, sy: Scale): string {
  const nb = counts.length;
  const w = (hi - lo) / nb;
  let d = `M${sx(lo)},${sy(0)}`;
  for (let b = 0; b < nb; b++) d += `L${sx(lo + b * w)},${sy(counts[b])}L${sx(lo + (b + 1) * w)},${sy(counts[b])}`;
  return `${d}L${sx(hi)},${sy(0)}`;
}

/** log C(2n−1, n): número de multiconjuntos de tamaño n de un conjunto de n elementos. */
export function logMultisets(n: number): number {
  let s = 0;
  for (let i = 1; i <= n; i++) s += Math.log((n - 1 + i) / i);
  return s;
}

/** Número grande con separador de miles, o en notación científica (con exponente en superíndice) si supera diez millones. */
export const bigNum = (x: number) => {
  if (x < 1e7) return thousands(x);
  const e = Math.floor(Math.log10(x));
  const sup = String(e)
    .split('')
    .map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])
    .join('');
  return `${(x / 10 ** e).toFixed(1)} × 10${sup}`;
};
