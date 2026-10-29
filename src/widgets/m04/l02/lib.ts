/*
  Utilidades compartidas por los interactivos de m04-l02 (condicionamiento, Bayes e independencia).
  Probabilidades y log-odds, densidad y función de distribución normales (con cuantiles), correlaciones teóricas
  de una selección sobre dos normales independientes y formato numérico con signo menos tipográfico.
*/
import type { CSSProperties } from 'react';

export { num, pct, r2, useWidth, useNarrow } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Entero con espacio fino no separable como separador de miles: 9900 → «9 900». */
export function nf(n: number): string {
  const r = Math.round(n);
  const s = String(Math.abs(r));
  const withSep = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (r < 0 ? '−' : '') + withSep;
}

/** Recuento esperado: entero si es grande, un decimal si es pequeño y no entero. */
export function cnt(x: number): string {
  if (x >= 10 || Math.abs(x - Math.round(x)) < 0.05) return nf(x);
  return (Math.round(x * 10) / 10).toFixed(1);
}

/** Porcentaje con precisión adaptada a lo pequeño que sea. */
export function pctAuto(f: number): string {
  const p = 100 * f;
  const a = Math.abs(p);
  const d = a >= 10 ? 1 : a >= 1 ? 2 : a >= 0.1 ? 2 : 3;
  return `${p.toFixed(d).replace('-', '−')} %`;
}

/** Odds de una probabilidad escritos como «1 : 99» o «19 : 1». */
export function oddsText(p: number): string {
  if (p <= 0) return '0 : 1';
  if (p >= 1) return '1 : 0';
  const o = p / (1 - p);
  const trim = (s: string) => s.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  const f = (v: number) => (v >= 100 ? nf(v) : trim(v >= 10 ? v.toFixed(1) : v.toFixed(2)));
  return o < 1 ? `1 : ${f(1 / o)}` : `${f(o)} : 1`;
}

/* ------------------------------------------------------------------ */
/* Probabilidades y log-odds                                           */
/* ------------------------------------------------------------------ */

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const log2 = (x: number) => Math.log(x) / Math.LN2;
/** log-odds en bits */
export const logit2 = (p: number) => log2(p / (1 - p));
/** inversa de logit2 */
export const sigmoid2 = (b: number) => 1 / (1 + 2 ** -b);

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

export const normPdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** erfc con error relativo menor que 1.2e-7 (Numerical Recipes, erfcc). */
function erfc(x: number): number {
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

export const normCdf = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

/** Cuantil de la normal estándar por bisección (p en (0, 1)). */
export function normInv(p: number): number {
  let lo = -9;
  let hi = 9;
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ */
/* Selección sobre dos normales independientes (paradoja de Berkson)   */
/* ------------------------------------------------------------------ */

/** Regla de puntuación con la que se selecciona al mejor porcentaje de la población. */
export type Score = 'sum' | 'max' | 'min' | 'a';

export const scoreOf = (s: Score, a: number, b: number) => (s === 'sum' ? a + b : s === 'max' ? Math.max(a, b) : s === 'min' ? Math.min(a, b) : a);

/** Umbral teórico t tal que P(puntuación ≥ t) = f para A, B iid N(0, 1). */
export function thresholdFor(s: Score, f: number): number {
  if (f >= 1) return -Infinity;
  if (s === 'sum') return Math.SQRT2 * normInv(1 - f);
  if (s === 'max') return normInv(Math.sqrt(1 - f));
  if (s === 'min') return normInv(1 - Math.sqrt(f));
  return normInv(1 - f);
}

/** Correlación exacta entre A y B condicionada a seleccionar la fracción f con mayor puntuación. */
export function theoryCorr(s: Score, f: number): number {
  if (f >= 0.9999 || f <= 0) return 0;
  if (s === 'min' || s === 'a') return 0;
  const t = thresholdFor(s, f);
  if (s === 'sum') {
    // S = A + B ~ N(0, 2) y D = A − B son independientes: corr = (Var(S | sel) − 2) / (Var(S | sel) + 2)
    const alpha = t / Math.SQRT2;
    const lambda = normPdf(alpha) / (1 - normCdf(alpha));
    const vs = 2 * (1 + alpha * lambda - lambda * lambda);
    return (vs - 2) / (vs + 2);
  }
  // máximo: región {A ≥ t} ∪ {B ≥ t}, por inclusión y exclusión con el cuadrante {A ≥ t, B ≥ t}
  const Q = 1 - normCdf(t);
  const phi = normPdf(t);
  const pr = 2 * Q - Q * Q;
  const ma = (phi * (1 - Q)) / pr;
  const ea2 = ((Q + t * phi) * (1 - Q) + Q) / pr;
  const eab = (-phi * phi) / pr;
  const varA = ea2 - ma * ma;
  return (eab - ma * ma) / varA;
}

/** Coeficiente de correlación de Pearson de dos series. */
export function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/* ------------------------------------------------------------------ */
/* Estilo común de los paneles SVG propios                             */
/* ------------------------------------------------------------------ */

export const svgText: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11.5,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums',
};

/** Etiqueta con halo del color del lienzo para que se lea sobre cualquier fondo. */
export const svgHalo: CSSProperties = {
  ...svgText,
  paintOrder: 'stroke',
  stroke: 'var(--viz-surface)',
  strokeWidth: 3,
  strokeLinejoin: 'round',
};
