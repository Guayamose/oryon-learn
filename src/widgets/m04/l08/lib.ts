/*
  Utilidades compartidas por los interactivos de m04-l08 (momentos: varianza, covarianza y correlación).
  Estadísticos muestrales (Pearson, Spearman, correlación de distancias, razón de correlación), autodescomposición
  de una covarianza 2×2, leyes con colas exactas para Markov y Chebyshev, y dos primitivas de dibujo que el kit no
  trae: nube de puntos y texto SVG en coordenadas matemáticas.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2, num, rng, clamp, range } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estadísticos muestrales                                             */
/* ------------------------------------------------------------------ */

export const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

/** Momentos de segundo orden de la medida empírica (divisor n): medias, varianzas y covarianza. */
export function moments2(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    sxx += a * a;
    syy += b * b;
    sxy += a * b;
  }
  const d = n || 1;
  return { n, mx, my, sxx: sxx / d, syy: syy / d, sxy: sxy / d };
}

/** Correlación de Pearson; null si alguna de las dos varianzas es (casi) cero. */
export function pearson(xs: number[], ys: number[]): number | null {
  const m = moments2(xs, ys);
  if (m.sxx < 1e-12 || m.syy < 1e-12) return null;
  return Math.max(-1, Math.min(1, m.sxy / Math.sqrt(m.sxx * m.syy)));
}

/** Rangos medios (los empates reparten la media de sus posiciones). */
export function ranks(a: number[]): number[] {
  const idx = a.map((_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Array<number>(a.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}

export const spearman = (xs: number[], ys: number[]) => pearson(ranks(xs), ranks(ys));

/** Matriz de distancias doblemente centrada (para la correlación de distancias de Székely). */
function centeredDistances(a: number[]): Float64Array {
  const n = a.length;
  const d = new Float64Array(n * n);
  const rowMean = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) {
      const v = Math.abs(a[i] - a[j]);
      d[i * n + j] = v;
      s += v;
    }
    rowMean[i] = s / n;
    total += s;
  }
  const grand = total / (n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) d[i * n + j] = d[i * n + j] - rowMean[i] - rowMean[j] + grand;
  return d;
}

/** Correlación de distancias (versión muestral con divisor n²): vale 0 en la población si y solo si X e Y son independientes. */
export function distanceCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const A = centeredDistances(xs);
  const B = centeredDistances(ys);
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let k = 0; k < n * n; k++) {
    ab += A[k] * B[k];
    aa += A[k] * A[k];
    bb += B[k] * B[k];
  }
  if (aa < 1e-14 || bb < 1e-14) return 0;
  return Math.sqrt(Math.max(0, ab) / Math.sqrt(aa * bb));
}

/** Razón de correlación empírica: fracción de la varianza de Y que explican las medias de Y por tramos de X (tramos de igual tamaño). */
export function etaSquared(xs: number[], ys: number[], bins = 10): number {
  const n = xs.length;
  const my = mean(ys);
  let tot = 0;
  for (const y of ys) tot += (y - my) * (y - my);
  if (tot < 1e-12) return 0;
  const order = xs.map((_, i) => i).sort((i, j) => xs[i] - xs[j]);
  let between = 0;
  for (let b = 0; b < bins; b++) {
    const lo = Math.floor((b * n) / bins);
    const hi = Math.floor(((b + 1) * n) / bins);
    if (hi <= lo) continue;
    let s = 0;
    for (let k = lo; k < hi; k++) s += ys[order[k]];
    const m = s / (hi - lo);
    between += (hi - lo) * (m - my) * (m - my);
  }
  return between / tot;
}

/** Medias de Y por tramos de X: puntos (media de x, media de y) para dibujar E[Y | X] estimada. */
export function binnedMeans(xs: number[], ys: number[], bins = 12): Vec2[] {
  const n = xs.length;
  const order = xs.map((_, i) => i).sort((i, j) => xs[i] - xs[j]);
  const out: Vec2[] = [];
  for (let b = 0; b < bins; b++) {
    const lo = Math.floor((b * n) / bins);
    const hi = Math.floor(((b + 1) * n) / bins);
    if (hi <= lo) continue;
    let sx = 0;
    let sy = 0;
    for (let k = lo; k < hi; k++) {
      sx += xs[order[k]];
      sy += ys[order[k]];
    }
    out.push([sx / (hi - lo), sy / (hi - lo)]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Covarianza 2×2                                                      */
/* ------------------------------------------------------------------ */

/** Autodescomposición de [[a, b], [b, c]]: λ1 ≥ λ2 y el ángulo del autovector de λ1 en (−π/2, π/2]. */
export function eigSym2(a: number, b: number, c: number) {
  const mid = (a + c) / 2;
  const rad = Math.hypot((a - c) / 2, b);
  const phi = 0.5 * Math.atan2(2 * b, a - c);
  return { l1: mid + rad, l2: mid - rad, phi };
}

/** uᵀΣu para u = (cos t, sin t). */
export const quadForm = (a: number, b: number, c: number, t: number) => {
  const co = Math.cos(t);
  const si = Math.sin(t);
  return a * co * co + 2 * b * co * si + c * si * si;
};

/* ------------------------------------------------------------------ */
/* Funciones especiales y leyes estandarizadas                         */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (Numerical Recipes). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? r : 2 - r;
}

export type LawKey = 'normal' | 'laplace' | 'exp' | 'unif' | 't3' | 'extreme';

export interface StdLaw {
  key: LawKey;
  label: string;
  /** densidad de Z = (X − μ)/σ (para la ley extrema, vacía: se dibuja con átomos) */
  pdf: (z: number) => number;
  /** P(|Z| ≥ k), exacta */
  tail: (k: number) => number;
  /** kurtosis no estandarizada (m4/σ⁴); Infinity si no existe */
  kurt: number;
  note: string;
}

const t3cdf = (t: number) => 0.5 + (1 / Math.PI) * ((t / Math.sqrt(3)) / (1 + (t * t) / 3) + Math.atan(t / Math.sqrt(3)));

/** Átomo exterior de la ley extrema para la distancia k: ±k si k ≥ 1; con k < 1 no hay ley de tres átomos
    (la masa 1/k² superaría 1) y la cota trivial 1 la alcanza la de dos átomos ±1. */
export const extremeAtom = (k: number) => Math.max(1, k);

export const stdLaws = (kSel: number): StdLaw[] => {
  const k0 = extremeAtom(kSel);
  return [
  {
    key: 'normal',
    label: 'Normal',
    pdf: (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI),
    tail: (k) => erfc(k / Math.SQRT2),
    kurt: 3,
    note: 'colas ligeras',
  },
  {
    key: 'laplace',
    label: 'Laplace',
    pdf: (z) => (Math.SQRT2 / 2) * Math.exp(-Math.SQRT2 * Math.abs(z)),
    tail: (k) => Math.exp(-Math.SQRT2 * k),
    kurt: 6,
    note: 'colas exponenciales',
  },
  {
    key: 'exp',
    label: 'Exponencial',
    pdf: (z) => (z > -1 ? Math.exp(-(z + 1)) : 0),
    tail: (k) => Math.exp(-(1 + k)) + (k < 1 ? 1 - Math.exp(-(1 - k)) : 0),
    kurt: 9,
    note: 'asimétrica',
  },
  {
    key: 'unif',
    label: 'Uniforme',
    pdf: (z) => (Math.abs(z) < Math.sqrt(3) ? 1 / (2 * Math.sqrt(3)) : 0),
    tail: (k) => Math.max(0, 1 - k / Math.sqrt(3)),
    kurt: 1.8,
    note: 'acotada',
  },
  {
    key: 't3',
    label: 't de Student (3 gl)',
    pdf: (z) => {
      const t = z * Math.sqrt(3);
      return (Math.sqrt(3) * 2) / (Math.PI * Math.sqrt(3)) / Math.pow(1 + (t * t) / 3, 2);
    },
    tail: (k) => 2 * (1 - t3cdf(k * Math.sqrt(3))),
    kurt: Infinity,
    note: 'cola pesada: varianza finita y cuarto momento infinito',
  },
  {
    key: 'extreme',
    label: 'Ley extrema',
    pdf: () => 0,
    tail: (k) => (k <= k0 + 1e-9 ? 1 / (k0 * k0) : 0),
    kurt: k0 * k0,
    note: kSel >= 1 ? 'tres átomos: la cota de Chebyshev se alcanza' : 'dos átomos ±1: la cota trivial 1 se alcanza',
  },
  ];
};

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

/** Nube de puntos dentro de un <Plot>. */
export function PointCloud({ points, r = 3.2, color = 'var(--viz-1)', opacity = 0.62, stroke = 'var(--viz-surface)' }: { points: Vec2[]; r?: number; color?: string; opacity?: number; stroke?: string }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    null,
    ...points.map((p, i) =>
      createElement('circle', { key: i, cx: px(sx(p[0])), cy: px(sy(p[1])), r, fill: color, fillOpacity: opacity, stroke, strokeWidth: 0.6, style: { pointerEvents: 'none' } }),
    ),
  );
}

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

/** Rótulo de panel encima de un <Plot>. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.1rem 0.25rem',
};

export const twoCols = (narrow: boolean): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
  gap: '0.5rem 1rem',
});

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
