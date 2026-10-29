/*
  Utilidades compartidas por los interactivos de m04-l06 (densidades, Radon-Nikodym y cambio de medida).
  Funciones especiales exactas (normal, gamma incompleta), la función de Cantor, momentos de normales truncadas
  y las primitivas de dibujo que el kit no trae: texto SVG sobre un <Plot> y rótulos de panel.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Texto con signo menos tipográfico y sin «−0». */
export function fx(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Notación científica corta para magnitudes que cruzan muchos órdenes. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  if (x === 0) return '0';
  if (Math.abs(x) >= 1e-3 && Math.abs(x) < 1e4) return fx(x, digits);
  const [m, e] = x.toExponential(digits - 1).split('e');
  return `${m.replace('-', '−')}·10${e.replace('-', '−').replace('+', '')}`;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

export const SQRT2PI = Math.sqrt(2 * Math.PI);

export const normPdf = (x: number, m = 0, s = 1) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * SQRT2PI);

/** erf con error absoluto < 1.2e-7 (Numerical Recipes, erfc de Chebyshev). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

export const normCdf = (x: number, m = 0, s = 1) => 0.5 * erfc(-(x - m) / (s * Math.SQRT2));

const LG = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
/** log Γ(x) para x > 0 (Lanczos). */
export function lgamma(x: number): number {
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += LG[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Densidad Gamma(k, 1) en x > 0 (θ = 1). */
export const gammaPdf = (x: number, k: number) => (x <= 0 ? (k === 1 ? 1 : 0) : Math.exp((k - 1) * Math.log(x) - x - lgamma(k)));

/** Función de distribución Gamma(k, 1): gamma incompleta regularizada P(k, x). */
export function gammaCdf(x: number, k: number): number {
  if (x <= 0) return 0;
  if (x < k + 1) {
    let ap = k;
    let del = 1 / k;
    let sum = del;
    for (let n = 0; n < 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
    }
    return sum * Math.exp(-x + k * Math.log(x) - lgamma(k));
  }
  let b = x + 1 - k;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 200; i++) {
    const an = -i * (i - k);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return 1 - Math.exp(-x + k * Math.log(x) - lgamma(k)) * h;
}

/** Función de distribución de Cantor (con x en [0, 1]). */
export function cantorF(x: number, digits = 40): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let out = 0;
  let w = 0.5;
  let t = x;
  for (let k = 0; k < digits; k++) {
    t *= 3;
    const d = Math.floor(t);
    t -= d;
    if (d >= 1) out += w;
    if (d === 1) break;
    w /= 2;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Mezclas gaussianas (el objetivo P del cambio de medida)             */
/* ------------------------------------------------------------------ */

export interface Comp {
  w: number;
  m: number;
  s: number;
}

export const mixPdf = (comps: Comp[], x: number) => comps.reduce((acc, c) => acc + c.w * normPdf(x, c.m, c.s), 0);

/** ∫_a^b g(x) p(x) dx para una mezcla gaussiana y g ∈ {1, x, x²} (momentos de normales truncadas, exactos). */
export function mixTruncMoment(comps: Comp[], a: number, b: number, order: 0 | 1 | 2): number {
  let tot = 0;
  for (const { w, m, s } of comps) {
    const za = Number.isFinite(a) ? (a - m) / s : -Infinity;
    const zb = Number.isFinite(b) ? (b - m) / s : Infinity;
    const dPhi = (Number.isFinite(zb) ? normCdf(zb) : 1) - (Number.isFinite(za) ? normCdf(za) : 0);
    const pa = Number.isFinite(za) ? normPdf(za) : 0;
    const pb = Number.isFinite(zb) ? normPdf(zb) : 0;
    const m1 = pa - pb; // ∫ z φ
    const zpb = Number.isFinite(zb) ? zb * pb : 0;
    const zpa = Number.isFinite(za) ? za * pa : 0;
    const m2 = dPhi - (zpb - zpa); // ∫ z² φ
    let v = dPhi;
    if (order === 1) v = m * dPhi + s * m1;
    if (order === 2) v = m * m * dPhi + 2 * m * s * m1 + s * s * m2;
    tot += w * v;
  }
  return tot;
}

/* ------------------------------------------------------------------ */
/* Primitivas de dibujo                                                */
/* ------------------------------------------------------------------ */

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

/** Pequeño rótulo de panel encima de un <Plot>. */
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
