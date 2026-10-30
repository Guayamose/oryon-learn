/*
  Utilidades compartidas por los interactivos de m06-l08 (convergencia de los métodos de primer orden).
  Texto SVG en coordenadas matemáticas, ejes y rejilla en escala logarítmica (marcas 10^k), ajustes por mínimos
  cuadrados, descenso por gradiente genérico y un generador de sucesiones de error de métodos reales.
*/
import { createElement, Fragment, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { usePlot, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? a : a + ((b - a) * i) / (n - 1)));

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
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

/* ------------------------------------------------------------------ */
/* Marcas y ejes                                                       */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** 10^e con exponente en superíndice Unicode: «10⁻³». */
export function pow10Label(e: number): string {
  return '10' + String(Math.round(e)).split('').map((c) => SUP[c] ?? c).join('');
}

export interface Tick {
  v: number;
  label: string;
}

/** Exponentes enteros dentro de [lo, hi] (en log10), saltando décadas si no caben. */
export function decadeTicks(lo: number, hi: number, maxCount = 7): Tick[] {
  const k0 = Math.ceil(lo - 1e-9);
  const k1 = Math.floor(hi + 1e-9);
  const every = Math.max(1, Math.ceil((k1 - k0 + 1) / maxCount));
  const out: Tick[] = [];
  for (let k = k0; k <= k1; k += every) out.push({ v: k, label: pow10Label(k) });
  return out;
}

/** Marcas «bonitas» en escala lineal. */
export function niceTicks(lo: number, hi: number, count = 5, fmt?: (v: number) => string): Tick[] {
  const span = hi - lo || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
    out.push({ v: r, label: fmt ? fmt(r) : String(r).replace('-', '−') });
  }
  return out;
}

/** Rejilla y marcas propias (para ejes con escala logarítmica). Se coloca dentro de un <Plot axes={false} grid={false}>. */
export function AxesGrid({ xTicks, yTicks, xLabel, yLabel }: { xTicks: Tick[]; yTicks: Tick[]; xLabel?: string; yLabel?: string }) {
  const { sx, sy, xDomain, yDomain, overlay } = usePlot();
  const x0 = sx(xDomain[0]);
  const x1 = sx(xDomain[1]);
  const y0 = sy(yDomain[0]);
  const y1 = sy(yDomain[1]);
  const lab = (key: string, left: number, top: number, text: string, tx: string, bold = false) =>
    createElement(
      'div',
      {
        key,
        style: {
          position: 'absolute',
          left: px(left),
          top: px(top),
          transform: tx,
          whiteSpace: 'nowrap',
          fontFamily: 'var(--font-sans)',
          fontSize: 11,
          fontWeight: bold ? 600 : 400,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--viz-text)',
          pointerEvents: 'none',
        } as CSSProperties,
      },
      text,
    );
  const lines = createElement(
    'g',
    { 'aria-hidden': 'true' },
    ...yTicks.map((t) => createElement('line', { key: `y${t.v}`, x1: x0, x2: x1, y1: sy(t.v), y2: sy(t.v), stroke: 'var(--viz-grid)', strokeWidth: 1 })),
    ...xTicks.map((t) => createElement('line', { key: `x${t.v}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
    createElement('line', { key: 'ax', x1: x0, x2: x1, y1: y0, y2: y0, stroke: 'var(--viz-axis)', strokeWidth: 1.5 }),
    createElement('line', { key: 'ay', x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.5 }),
  );
  // las marcas van por el portal HTML porque el contenido del <Plot> se recorta al área interior
  const labels = overlay
    ? createPortal(
        createElement(
          'div',
          { 'aria-hidden': 'true' },
          ...yTicks.map((t) => lab(`ty${t.v}`, x0 - 7, sy(t.v), t.label, 'translate(-100%, -50%)')),
          ...xTicks.map((t) => lab(`tx${t.v}`, sx(t.v), y0 + 4, t.label, 'translate(-50%, 0)')),
          xLabel ? lab('xl', x1, y0 + 19, xLabel, 'translate(-100%, 0)', true) : null,
          yLabel ? lab('yl', x0 - 40, y1 - 19, yLabel, 'translate(0, 0)', true) : null,
        ),
        overlay,
      )
    : null;
  return createElement(Fragment, null, lines, labels);
}

/* ------------------------------------------------------------------ */
/* Ajustes                                                             */
/* ------------------------------------------------------------------ */

export interface LineFit {
  slope: number;
  intercept: number;
  /** coeficiente de determinación */
  r2: number;
}

/** Recta de mínimos cuadrados y = a + b x. */
export function fitLine(xs: number[], ys: number[]): LineFit {
  const n = xs.length;
  if (n < 2) return { slope: NaN, intercept: NaN, r2: NaN };
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
    syy += (ys[i] - my) ** 2;
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy < 1e-300 ? 1 : (sxy * sxy) / (sxx * syy);
  return { slope, intercept, r2 };
}

/* ------------------------------------------------------------------ */
/* Descenso por gradiente                                              */
/* ------------------------------------------------------------------ */

export type Vec = number[];

/** n+1 iterados de GD con paso fijo. Se detiene si el iterado deja de ser finito o se sale de `bound`. */
export function gdPath(grad: (x: Vec) => Vec, x0: Vec, eta: number, n: number, bound = 1e6): Vec[] {
  const out: Vec[] = [x0.slice()];
  let x = x0.slice();
  for (let k = 0; k < n; k++) {
    const g = grad(x);
    x = x.map((xi, i) => xi - eta * g[i]);
    if (!x.every((v) => Number.isFinite(v) && Math.abs(v) < bound)) break;
    out.push(x);
  }
  return out;
}

export const norm = (v: Vec) => Math.sqrt(v.reduce((s, a) => s + a * a, 0));

/* ------------------------------------------------------------------ */
/* Funciones de prueba                                                 */
/* ------------------------------------------------------------------ */

/** g(x) = x² + 3 sin² x: no convexa, L = 8 y PL (ejemplo de Karimi, Nutini y Schmidt). */
export const gPL = {
  f: (x: number) => x * x + 3 * Math.sin(x) ** 2,
  d1: (x: number) => 2 * x + 3 * Math.sin(2 * x),
  d2: (x: number) => 2 + 6 * Math.cos(2 * x),
  L: 8,
};

export const softplus = (x: number) => (x > 30 ? x : Math.log1p(Math.exp(x)));
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
