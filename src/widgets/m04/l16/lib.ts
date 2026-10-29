/*
  Utilidades compartidas por los interactivos de m04-l16 (modos de convergencia).
  Primitivas de dibujo que el kit no trae (texto, rectángulos y marcas de ejes en coordenadas matemáticas),
  funciones de la normal y una función de distribución empírica.
*/
import { createElement, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow, num, rng, clamp, range, r2, linspace } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

/** erf con el desarrollo de Abramowitz-Stegun 7.1.26 afinado (error < 1.5e-7). */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
export const normCdf = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
export const normPdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** Distancia de Kolmogorov sup|F_n − F| entre una muestra y una función de distribución F. */
export function kolmogorov(sample: ArrayLike<number>, F: (x: number) => number): number {
  const xs = Array.from(sample).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const n = xs.length;
  let d = 0;
  for (let i = 0; i < n; i++) {
    const f = F(xs[i]);
    d = Math.max(d, Math.abs((i + 1) / n - f), Math.abs(i / n - f));
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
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

/** Rectángulo en coordenadas matemáticas dentro de un <Plot>. */
export function PlotRect({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 0 }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  const X0 = sx(Math.min(x0, x1));
  const X1 = sx(Math.max(x0, x1));
  const Y0 = sy(Math.max(y0, y1));
  const Y1 = sy(Math.min(y0, y1));
  return createElement('rect', {
    x: px(X0),
    y: px(Y0),
    width: px(Math.max(0, X1 - X0)),
    height: px(Math.max(0, Y1 - Y0)),
    fill,
    fillOpacity: opacity,
    stroke,
    strokeWidth,
    style: { pointerEvents: 'none' },
  });
}

/** Círculo (centro en coordenadas matemáticas, radio en píxeles). */
export function PlotDot({ at, r, fill, opacity = 1, stroke, strokeWidth = 0 }: { at: Vec2; r: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  return createElement('circle', { cx: px(sx(at[0])), cy: px(sy(at[1])), r: px(r), fill, fillOpacity: opacity, stroke, strokeWidth, style: { pointerEvents: 'none' } });
}

/**
 * Marcas de ejes dibujadas en el margen del <Plot>, fuera del recorte. Se inyectan en el <svg> con un portal.
 * `xs` bajo el borde inferior; `ys` a la izquierda del borde izquierdo. Pide margin bottom >= 24 y/o left >= 28.
 */
export function AxisTicks({ xs = [], ys = [], xAt, yAt }: { xs?: [number, string][]; ys?: [number, string][]; xAt?: number; yAt?: number }) {
  const { sx, sy, xDomain, yDomain, svg } = usePlot();
  if (!svg) return null;
  const st: CSSProperties = { fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 400, fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' };
  const nodes = [
    ...xs.map(([v, label]) => createElement('text', { key: `x${v}`, x: px(sx(v)), y: px(sy(xAt ?? yDomain[0]) + 14), textAnchor: 'middle', style: st }, label)),
    ...ys.map(([v, label]) => createElement('text', { key: `y${v}`, x: px(sx(yAt ?? xDomain[0]) - 7), y: px(sy(v) + 4), textAnchor: 'end', style: st }, label)),
  ];
  return createPortal(createElement('g', { 'aria-hidden': true }, nodes), svg);
}

/** Subtítulo pequeño sobre un gráfico. */
export const panelTitle: CSSProperties = { font: '600 0.76rem var(--font-sans)', color: 'var(--ink-3)', marginBottom: 2 };
