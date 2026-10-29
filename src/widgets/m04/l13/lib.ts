/*
  Utilidades compartidas por los interactivos de m04-l13 (funciones generadoras, cumulantes y función característica).
  Aritmética compleja mínima, funciones características de leyes discretas, convolución, cuantil normal, cuadratura de
  Simpson y las primitivas de dibujo que el kit no trae (texto y rectángulos en coordenadas matemáticas, barras).
*/
import { createElement, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow, num, rng, clamp, range, r2, useWidth, linspace } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Números complejos como pares [re, im]                               */
/* ------------------------------------------------------------------ */

export type Cx = [number, number];

export const cMul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cAbs = (a: Cx) => Math.hypot(a[0], a[1]);
export const cArg = (a: Cx) => Math.atan2(a[1], a[0]);
export const cSub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
/** e^{iθ} */
export const cis = (theta: number): Cx => [Math.cos(theta), Math.sin(theta)];

/* ------------------------------------------------------------------ */
/* Leyes discretas sobre {0, 1, 2, ...}                                */
/* ------------------------------------------------------------------ */

/** Función característica de una pmf sobre {0, 1, ...}: φ(t) = Σ_k p_k e^{itk}. */
export function pmfCf(p: number[], t: number): Cx {
  let re = 0;
  let im = 0;
  for (let k = 0; k < p.length; k++) {
    re += p[k] * Math.cos(t * k);
    im += p[k] * Math.sin(t * k);
  }
  return [re, im];
}

/** Convolución de dos pmf: la ley de la suma de dos independientes. */
export function convolve(a: number[], b: number[]): number[] {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}

export const pmfMean = (p: number[]) => p.reduce((s, q, k) => s + k * q, 0);
export const pmfVar = (p: number[]) => {
  const m = pmfMean(p);
  return p.reduce((s, q, k) => s + (k - m) ** 2 * q, 0);
};

/** Sube la barra i a v y reparte el resto de la masa, en proporción, entre las demás: la pmf sigue sumando 1. */
export function setMass(p: number[], i: number, v: number): number[] {
  const vv = Math.min(1, Math.max(0, v));
  const rest = p.reduce((s, q, k) => (k === i ? s : s + q), 0);
  const n = p.length;
  return p.map((q, k) => {
    if (k === i) return vv;
    if (rest > 1e-12) return (q * (1 - vv)) / rest;
    return (1 - vv) / (n - 1);
  });
}

/* ------------------------------------------------------------------ */
/* Cuantil normal y cuadratura                                         */
/* ------------------------------------------------------------------ */

/** Inversa de la función de distribución normal estándar (algoritmo de Acklam, error relativo < 1.2e-9). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Regla de Simpson compuesta con n subintervalos (n par). */
export function simpson(f: (x: number) => number, a: number, b: number, n = 400): number {
  const m = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / m;
  let s = f(a) + f(b);
  for (let i = 1; i < m; i++) s += f(a + i * h) * (i % 2 === 0 ? 2 : 4);
  return (s * h) / 3;
}

/** Notación científica compacta con signo menos tipográfico: 2.2e−16. */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const [m, e] = x.toExponential(digits).split('e');
  const ex = Number(e);
  return `${m.startsWith('-') ? `−${m.slice(1)}` : m}e${ex < 0 ? '−' : '+'}${Math.abs(ex)}`;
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

/**
 * Marcas de los ejes dibujadas en el margen del <Plot>, fuera del recorte (los hijos de <Plot> se recortan al área
 * interior, así que un texto fuera de ella se cortaría). Se inyectan en el <svg> con un portal.
 * `xs` son marcas bajo el borde inferior; `ys`, a la izquierda del borde izquierdo. Pide margin bottom >= 24 y/o left >= 28.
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

/** Círculo (centro y radio en coordenadas matemáticas; el radio se da en píxeles). */
export function PlotDot({ at, r, fill, opacity = 1, stroke, strokeWidth = 0 }: { at: Vec2; r: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  return createElement('circle', { cx: px(sx(at[0])), cy: px(sy(at[1])), r: px(r), fill, fillOpacity: opacity, stroke, strokeWidth, style: { pointerEvents: 'none' } });
}

/** Cuadrícula de grids etiquetados (marcas del eje) para planos con `axes={false}`. */
export const tickStyle: CSSProperties = { fontWeight: 400, fontSize: 10.5, fill: 'var(--ink-3)' };

/** Circunferencia unidad como lista de puntos. */
export const unitCircle = (n = 160): Vec2[] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)] as Vec2);
