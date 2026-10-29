/*
  Utilidades compartidas por los interactivos de m04-l05 (la integral de Lebesgue y la esperanza):
  formato numérico, texto SVG dentro de un <Plot>, rótulos de panel y funciones especiales (normal, sigmoide).
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2, useWidth } from '@/widgets/kit';

/** Número con signo menos tipográfico y sin «−0». */
export function fx(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

const px = (x: number) => Math.round(x * 100) / 100;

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

/** Rectángulo en coordenadas matemáticas: [x0, x1] × [y0, y1]. */
export function Rect({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 0 }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  const xa = sx(Math.min(x0, x1));
  const xb = sx(Math.max(x0, x1));
  const ya = sy(Math.max(y0, y1));
  const yb = sy(Math.min(y0, y1));
  return createElement('rect', {
    x: px(xa),
    y: px(ya),
    width: px(Math.max(0, xb - xa)),
    height: px(Math.max(0, yb - ya)),
    fill,
    opacity,
    stroke,
    strokeWidth,
    shapeRendering: 'crispEdges',
  });
}

/** Rótulo de panel encima de un <Plot>. */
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

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

export const SQRT2PI = Math.sqrt(2 * Math.PI);
/** Densidad de la normal estándar. */
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQRT2PI;
/** Función de distribución de la normal estándar (Abramowitz y Stegun 7.1.26, error < 1.5e-7). */
export const Phi = (x: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
};
/** Sigmoide logística. */
export const sigmoid = (u: number) => (u >= 0 ? 1 / (1 + Math.exp(-u)) : Math.exp(u) / (1 + Math.exp(u)));
/** Derivada de la sigmoide. */
export const dsigmoid = (u: number) => {
  const s = sigmoid(u);
  return s * (1 - s);
};
/** Número armónico H_n. */
export const harmonic = (n: number) => {
  let s = 0;
  for (let k = 1; k <= n; k++) s += 1 / k;
  return s;
};
