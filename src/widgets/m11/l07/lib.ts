import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades de m11-l07 (métricas de evaluación).
  Todo sale de modelos explícitos que la lección describe:
  - modelo binormal: puntuación de los negativos ~ N(0, 1) y de los positivos ~ N(d', 1);
  - muestras finitas de ese modelo con rng(semilla) del kit;
  - distribución lognormal para las métricas de regresión.
*/

export const POS = 'var(--viz-2)'; // clase positiva (naranja)
export const NEG = 'var(--viz-1)'; // clase negativa (azul)
export const ROC_C = 'var(--viz-7)'; // curva ROC (violeta)
export const PR_C = 'var(--viz-3)'; // curva PR (aguamarina)
export const GOOD = 'var(--viz-6)'; // par bien ordenado (verde)
export const BAD = 'var(--viz-8)'; // par invertido (rojo)
export const TIE = 'var(--viz-4)'; // empate (amarillo)

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (aproximación de Chebyshev de Numerical Recipes). */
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

/** Φ(x) */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);
/** 1 − Φ(x), sin cancelación en la cola derecha */
export const PhiSf = (x: number) => 0.5 * erfc(x / Math.SQRT2);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** Φ⁻¹(p), algoritmo de Acklam (error relativo < 1.2e-9). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const logit = (p: number) => Math.log(p / (1 - p));

/** d' del modelo binormal con un AUC dado: AUC = Φ(d'/√2). */
export const dprimeFromAuc = (auc: number) => Math.SQRT2 * PhiInv(auc);

/* ------------------------------------------------------------------ */
/* Muestras finitas y curvas empíricas                                 */
/* ------------------------------------------------------------------ */

/** Puntuaciones de una muestra del modelo binormal: negativos N(0,1), positivos N(d',1). */
export function binormalSample(seed: number, nPos: number, nNeg: number, dprime: number) {
  const R = rng(seed);
  // se generan siempre los mismos ruidos y se desplazan, para que al cambiar d' solo se muevan los positivos
  const pos = Array.from({ length: nPos }, () => R.normal() + dprime);
  const neg = Array.from({ length: nNeg }, () => R.normal());
  return { pos, neg };
}

export interface CurvePoint {
  thr: number; // se predice positivo si s ≥ thr
  tp: number;
  fp: number;
}

/**
 * Barrido del umbral en O(n log n): un punto por puntuación distinta (los empates avanzan en diagonal),
 * empezando en (0, 0) con umbral +∞. Es el algoritmo de la lección (y el de sklearn.metrics.roc_curve).
 */
export function sweep(pos: number[], neg: number[]): CurvePoint[] {
  const all = [...pos.map((s) => ({ s, y: 1 })), ...neg.map((s) => ({ s, y: 0 }))].sort((a, b) => b.s - a.s);
  const pts: CurvePoint[] = [{ thr: Infinity, tp: 0, fp: 0 }];
  let tp = 0;
  let fp = 0;
  for (let i = 0; i < all.length; i++) {
    if (all[i].y === 1) tp++;
    else fp++;
    if (i === all.length - 1 || all[i + 1].s !== all[i].s) pts.push({ thr: all[i].s, tp, fp });
  }
  return pts;
}

/** AUC por trapecios sobre los puntos del barrido. */
export function aucOf(pts: CurvePoint[], P: number, N: number) {
  let a = 0;
  for (let i = 1; i < pts.length; i++) a += ((pts[i].fp - pts[i - 1].fp) / N) * ((pts[i].tp + pts[i - 1].tp) / (2 * P));
  return a;
}

/** Precisión media (sin interpolar): Σ (R_k − R_{k−1}) P_k. */
export function apOf(pts: CurvePoint[], P: number) {
  let a = 0;
  for (let i = 1; i < pts.length; i++) {
    const dr = (pts[i].tp - pts[i - 1].tp) / P;
    if (dr > 0) a += dr * (pts[i].tp / (pts[i].tp + pts[i].fp));
  }
  return a;
}

/** Recuentos con el umbral τ (positivo si s ≥ τ). */
export function countsAt(pos: number[], neg: number[], tau: number) {
  let tp = 0;
  let fp = 0;
  for (const s of pos) if (s >= tau) tp++;
  for (const s of neg) if (s >= tau) fp++;
  return { tp, fn: pos.length - tp, fp, tn: neg.length - fp };
}

/** Histograma con bordes fijos. */
export function histogram(values: number[], lo: number, hi: number, bins: number) {
  const h = new Array(bins).fill(0);
  const w = (hi - lo) / bins;
  for (const v of values) {
    const k = Math.floor((v - lo) / w);
    if (k >= 0 && k < bins) h[k]++;
  }
  return { counts: h, width: w };
}

/* ------------------------------------------------------------------ */
/* Lognormal: métricas de regresión de una predicción constante         */
/* ------------------------------------------------------------------ */

/** E|X − a| para X ~ LogNormal(m, s²), a > 0. */
export function lognormalAbsDev(a: number, m: number, s: number) {
  const mean = Math.exp(m + (s * s) / 2);
  const z = (Math.log(a) - m) / s;
  const F = Phi(z); // P(X ≤ a)
  const partial = mean * Phi(z - s); // E[X; X ≤ a]
  return mean - a + 2 * (a * F - partial);
}

/* ------------------------------------------------------------------ */
/* Texto dentro de un Plot                                             */
/* ------------------------------------------------------------------ */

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
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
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

/** Barras de histograma en coordenadas del Plot. */
export function Bars({ lo, width, counts, scale = 1, color, opacity = 0.35 }: { lo: number; width: number; counts: number[]; scale?: number; color: string; opacity?: number }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    null,
    counts.map((c, k) => {
      if (c <= 0) return null;
      const x0 = sx(lo + k * width);
      const x1 = sx(lo + (k + 1) * width);
      const y1 = sy(c * scale);
      const y0 = sy(0);
      return createElement('rect', {
        key: k,
        x: r2(x0 + 0.5),
        y: r2(y1),
        width: r2(Math.max(0, x1 - x0 - 1)),
        height: r2(Math.max(0, y0 - y1)),
        fill: color,
        fillOpacity: opacity,
        stroke: color,
        strokeOpacity: 0.9,
        strokeWidth: 1,
      });
    }),
  );
}

/** Rectángulo en coordenadas del Plot. */
export function RectXY({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 1 }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  const X0 = sx(Math.min(x0, x1));
  const X1 = sx(Math.max(x0, x1));
  const Y0 = sy(Math.max(y0, y1));
  const Y1 = sy(Math.min(y0, y1));
  return createElement('rect', { x: r2(X0), y: r2(Y0), width: r2(X1 - X0), height: r2(Y1 - Y0), fill, fillOpacity: opacity, stroke, strokeWidth });
}
