/*
  Utilidades compartidas por los interactivos de m04-l10 (transformaciones de variables aleatorias).
  Funciones especiales (erf, log-gamma, beta, cola binomial), interpolación monótona C¹ con derivada (para dibujar
  una g arbitraria sin perder la fórmula de cambio de variables), el marco «gráfica + densidad de X debajo + densidad
  de Y a la derecha» y tres primitivas de dibujo que el kit no trae (texto SVG en coordenadas del plano, barras, rótulo).
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot } from '@/widgets/kit';

export { useNarrow, r2, num, clamp, rng, range, linspace } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico, sin «−0», para lecturas. */
export function fx(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

export const SQRT2PI = Math.sqrt(2 * Math.PI);
export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * SQRT2PI);

/** erf con error absoluto < 1.5e-7 (Abramowitz y Stegun 7.1.26): de sobra para dibujar y para lecturas a 3 cifras. */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const normCdf = (x: number, mu = 0, s = 1) => 0.5 * (1 + erf((x - mu) / (s * Math.SQRT2)));

/** log Γ(x) por Lanczos (x > 0). */
export function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

export const logChoose = (n: number, k: number) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);

/** Densidad Beta(a, b) en (0, 1). */
export function betaPdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) return a === 1 && x === 0 ? b : 0;
  return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) + lgamma(a + b) - lgamma(a) - lgamma(b));
}

/** Regla de Simpson compuesta (n par). */
export function simpson(f: (x: number) => number, a: number, b: number, n = 400): number {
  const m = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / m;
  let s = f(a) + f(b);
  for (let i = 1; i < m; i++) s += f(a + i * h) * (i % 2 === 0 ? 2 : 4);
  return (s * h) / 3;
}

/** Función de distribución de Beta(a, b) con a, b ≥ 1 enteros o reales, por cuadratura (suave: Simpson converge al instante). */
export const betaCdf = (x: number, a: number, b: number) => (x <= 0 ? 0 : x >= 1 ? 1 : simpson((t) => betaPdf(t, a, b), 0, x, 600));

/** P(Bin(n, p) = j). */
export function binomPmf(n: number, j: number, p: number): number {
  if (p <= 0) return j === 0 ? 1 : 0;
  if (p >= 1) return j === n ? 1 : 0;
  return Math.exp(logChoose(n, j) + j * Math.log(p) + (n - j) * Math.log(1 - p));
}
/** P(Bin(n, p) ≥ k). */
export function binomTail(n: number, k: number, p: number): number {
  let s = 0;
  for (let j = k; j <= n; j++) s += binomPmf(n, j, p);
  return Math.min(1, s);
}

/* ------------------------------------------------------------------ */
/* Interpolación monótona C¹ (Fritsch-Carlson) con derivada            */
/* ------------------------------------------------------------------ */

export interface Mono {
  g: (x: number) => number;
  dg: (x: number) => number;
  /** inversa por bisección (y dentro del recorrido de g sobre el dominio de los nodos, o fuera: se extrapola) */
  inv: (y: number) => number;
  increasing: boolean;
}

/** g(x) monótona que pasa por (xs[i], ys[i]); fuera de los nodos se prolonga con la pendiente del extremo. */
export function monoInterp(xs: number[], ys: number[]): Mono {
  const n = xs.length;
  const h: number[] = [];
  const del: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    del.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const increasing = ys[n - 1] >= ys[0];
  const sgn = increasing ? 1 : -1;
  const d = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (del[i - 1] * del[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      d[i] = (w1 + w2) / (w1 / del[i - 1] + w2 / del[i]);
    }
  }
  const edge = (h0: number, h1: number, d0: number, d1: number) => {
    let v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if (Math.sign(v) !== Math.sign(d0)) v = 0;
    else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(v) > 3 * Math.abs(d0)) v = 3 * d0;
    return v;
  };
  d[0] = edge(h[0], h[1], del[0], del[1]);
  d[n - 1] = edge(h[n - 2], h[n - 3], del[n - 2], del[n - 3]);
  // la pendiente nunca llega a 0 (si no, la densidad de Y se haría infinita en los extremos)
  d[0] = sgn * Math.max(Math.abs(d[0]), 0.15 * Math.abs(del[0]));
  d[n - 1] = sgn * Math.max(Math.abs(d[n - 1]), 0.15 * Math.abs(del[n - 2]));
  for (let i = 1; i < n - 1; i++) d[i] = sgn * Math.max(Math.abs(d[i]), 0.05 * Math.min(Math.abs(del[i - 1]), Math.abs(del[i])));

  const seg = (x: number) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    return i;
  };
  const g = (x: number) => {
    if (x <= xs[0]) return ys[0] + d[0] * (x - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + d[n - 1] * (x - xs[n - 1]);
    const i = seg(x);
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * d[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * d[i + 1];
  };
  const dg = (x: number) => {
    if (x <= xs[0]) return d[0];
    if (x >= xs[n - 1]) return d[n - 1];
    const i = seg(x);
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    return ((6 * t2 - 6 * t) * ys[i] + (3 * t2 - 4 * t + 1) * h[i] * d[i] + (-6 * t2 + 6 * t) * ys[i + 1] + (3 * t2 - 2 * t) * h[i] * d[i + 1]) / h[i];
  };
  const inv = (y: number) => {
    let lo = xs[0] - 12;
    let hi = xs[n - 1] + 12;
    for (let k = 0; k < 60; k++) {
      const mid = 0.5 * (lo + hi);
      if (g(mid) < y === increasing) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  };
  return { g, dg, inv, increasing };
}

/* ------------------------------------------------------------------ */
/* Densidad tabulada y cuantiles                                       */
/* ------------------------------------------------------------------ */

export interface Tabulated {
  xs: number[];
  pdf: number[];
  cdf: number[];
  /** cuantil por interpolación lineal de la cdf tabulada */
  Q: (u: number) => number;
  pdfAt: (x: number) => number;
}

/** Tabula una densidad en [a, b], la renormaliza para que integre exactamente 1 y calcula su cdf. */
export function tabulate(f: (x: number) => number, a: number, b: number, n = 1601): Tabulated {
  const xs = Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
  const raw = xs.map(f);
  const h = (b - a) / (n - 1);
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + 0.5 * h * (raw[i] + raw[i - 1]));
  const z = cum[n - 1];
  const pdf = raw.map((v) => v / z);
  const cdf = cum.map((v) => v / z);
  const Q = (u: number) => {
    if (u <= 0) return xs[0];
    if (u >= 1) return xs[n - 1];
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cdf[m] < u) lo = m;
      else hi = m;
    }
    const w = (u - cdf[lo]) / Math.max(1e-300, cdf[hi] - cdf[lo]);
    return xs[lo] + w * (xs[hi] - xs[lo]);
  };
  const pdfAt = (x: number) => {
    if (x <= a || x >= b) return 0;
    const t = ((x - a) / (b - a)) * (n - 1);
    const i = Math.min(n - 2, Math.floor(t));
    return pdf[i] + (t - i) * (pdf[i + 1] - pdf[i]);
  };
  return { xs, pdf, cdf, Q, pdfAt };
}

/* ------------------------------------------------------------------ */
/* Marco «gráfica de g, densidad de X debajo, densidad de Y a la derecha» */
/* ------------------------------------------------------------------ */

/** Geometría normalizada: la gráfica de g ocupa [0, 1]², la densidad de X cuelga debajo y la de Y a la derecha. */
export const PANEL = { xDom: [-0.07, 1.5] as [number, number], yDom: [-0.4, 1.04] as [number, number] };
export const Y_PANEL_X0 = 1.06;
export const X_PANEL_Y0 = -0.07;

export interface Frame {
  /** x real -> coordenada normalizada horizontal de la gráfica */
  X: (x: number) => number;
  /** y real -> coordenada normalizada vertical de la gráfica */
  Y: (y: number) => number;
  xr: [number, number];
  yr: [number, number];
}
export const frame = (xr: [number, number], yr: [number, number]): Frame => ({
  X: (x) => (x - xr[0]) / (xr[1] - xr[0]),
  Y: (y) => (y - yr[0]) / (yr[1] - yr[0]),
  xr,
  yr,
});

/* ------------------------------------------------------------------ */
/* Primitivas de dibujo (dentro de <Plot>)                              */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas del plano, con halo del color de fondo. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: [number, number]; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: [number, number]; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** Rectángulo en coordenadas del plano. */
export function Rect({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 0 }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  const xa = Math.min(sx(x0), sx(x1));
  const xb = Math.max(sx(x0), sx(x1));
  const ya = Math.min(sy(y0), sy(y1));
  const yb = Math.max(sy(y0), sy(y1));
  return createElement('rect', { x: px(xa), y: px(ya), width: px(Math.max(0.5, xb - xa)), height: px(Math.max(0.5, yb - ya)), fill, fillOpacity: opacity, stroke, strokeWidth });
}

/** Rótulo de panel encima de un bloque. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.1rem 0.25rem',
};

/** Rejilla de dos columnas que colapsa a una en pantallas estrechas. */
export const twoCols = (narrow: boolean): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
  gap: '0.5rem 1rem',
});

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
