/*
  Utilidades compartidas por los interactivos de m06-l03 (funciones convexas, convexidad fuerte y suavidad).
  Spline cúbico con extremos parabólicos (reproduce exactamente las cuadráticas), texto SVG en coordenadas
  matemáticas, agrupación de tramos por signo y álgebra 2×2 simétrica.
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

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
/* Spline cúbico con extremos parabólicos                              */
/* ------------------------------------------------------------------ */

export interface Spline {
  xs: number[];
  ys: number[];
  /** segundas derivadas en los nodos */
  M: number[];
  h: number;
  f: (x: number) => number;
  d1: (x: number) => number;
  d2: (x: number) => number;
}

/**
 * Spline C² por nodos equiespaciados con la condición de extremo M₀ = M₁, Mₙ = Mₙ₋₁ (extremos parabólicos):
 * si los datos están sobre una parábola, el spline es esa parábola. Eso permite que «convexa» signifique convexa
 * de verdad en los ejemplos del interactivo.
 */
export function makeSpline(xs: number[], ys: number[]): Spline {
  const n = xs.length - 1;
  const h = xs[1] - xs[0];
  // sistema tridiagonal en M₁..Mₙ₋₁: Mᵢ₋₁ + 4Mᵢ + Mᵢ₊₁ = 6 Δ²yᵢ / h²
  const m = n - 1;
  const a = new Array(m).fill(1);
  const b = new Array(m).fill(4);
  const c = new Array(m).fill(1);
  const r = new Array(m).fill(0);
  for (let i = 1; i <= m; i++) r[i - 1] = (6 * (ys[i + 1] - 2 * ys[i] + ys[i - 1])) / (h * h);
  b[0] += 1; // M₀ = M₁
  b[m - 1] += 1; // Mₙ = Mₙ₋₁
  // algoritmo de Thomas
  for (let i = 1; i < m; i++) {
    const w = a[i] / b[i - 1];
    b[i] -= w * c[i - 1];
    r[i] -= w * r[i - 1];
  }
  const Mi = new Array(m).fill(0);
  Mi[m - 1] = r[m - 1] / b[m - 1];
  for (let i = m - 2; i >= 0; i--) Mi[i] = (r[i] - c[i] * Mi[i + 1]) / b[i];
  const M = [Mi[0], ...Mi, Mi[m - 1]];
  const seg = (x: number) => {
    const u = clamp((x - xs[0]) / h, 0, n - 1e-9);
    const i = Math.floor(u);
    return { i, t: u - i };
  };
  return {
    xs,
    ys,
    M,
    h,
    f: (x) => {
      const { i, t } = seg(x);
      return (1 - t) * ys[i] + t * ys[i + 1] + ((h * h) / 6) * (((1 - t) ** 3 - (1 - t)) * M[i] + (t ** 3 - t) * M[i + 1]);
    },
    d1: (x) => {
      const { i, t } = seg(x);
      return (ys[i + 1] - ys[i]) / h + (h / 6) * ((1 - 3 * (1 - t) ** 2) * M[i] + (3 * t * t - 1) * M[i + 1]);
    },
    d2: (x) => {
      const { i, t } = seg(x);
      return (1 - t) * M[i] + t * M[i + 1];
    },
  };
}

/* ------------------------------------------------------------------ */
/* Tramos                                                              */
/* ------------------------------------------------------------------ */

/** Agrupa índices consecutivos en los que `flag` es verdadero: devuelve pares [inicio, fin] inclusivos. */
export function runsOf(flags: boolean[]): [number, number][] {
  const out: [number, number][] = [];
  let s = -1;
  flags.forEach((f, i) => {
    if (f && s < 0) s = i;
    if (!f && s >= 0) {
      out.push([s, i - 1]);
      s = -1;
    }
  });
  if (s >= 0) out.push([s, flags.length - 1]);
  return out;
}

export const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/* ------------------------------------------------------------------ */
/* Cuadráticas 2×2 simétricas                                          */
/* ------------------------------------------------------------------ */

/** A = Q diag(l1, l2) Qᵀ con Q una rotación de ángulo th. Devuelve [[a, b], [b, d]]. */
export function symFrom(l1: number, l2: number, th: number): [[number, number], [number, number]] {
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [
    [l1 * c * c + l2 * s * s, (l1 - l2) * c * s],
    [(l1 - l2) * c * s, l1 * s * s + l2 * c * c],
  ];
}
