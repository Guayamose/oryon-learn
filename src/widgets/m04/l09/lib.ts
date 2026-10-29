/*
  Utilidades compartidas por los interactivos de m04-l09 (catálogo de distribuciones).
  Funciones especiales (lgamma, beta y gamma incompletas, cola normal precisa), pmf y densidades de todas las leyes del
  catálogo, muestreadores a partir de uniformes (inversión, gammas de Marsaglia-Tsang) y primitivas de dibujo que el kit
  no trae: texto SVG en coordenadas matemáticas, histograma en escalones y nube de puntos.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2, num, rng, clamp, range } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012,
  9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** log Γ(x) por Lanczos (g = 7, 9 términos), error relativo del orden de 1e-15. */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const z = x - 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

export const lchoose = (n: number, k: number) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);

/** Cola normal estándar S(x) = Pr(Z > x), con error relativo pequeño también en las colas lejanas (hasta 1e-300). */
export function normSf(x: number): number {
  if (x < 0) return 1 - normSf(-x);
  if (x === 0) return 0.5;
  if (x < 2.5) {
    // erf(x) = 2/√π · e^{−x²} Σ 2ⁿ x^{2n+1}/(2n+1)!!  (serie sin cancelaciones)
    const y = x / Math.SQRT2;
    let term = y;
    let sum = y;
    for (let n = 1; n < 200; n++) {
      term *= (2 * y * y) / (2 * n + 1);
      sum += term;
      if (term < 1e-17 * sum) break;
    }
    return 0.5 * (1 - ((2 / Math.sqrt(Math.PI)) * Math.exp(-y * y) * sum));
  }
  // fracción continua del cociente de Mills: S(x) = φ(x) / (x + 1/(x + 2/(x + 3/(x + …))))
  let f = 0;
  for (let k = 120; k >= 1; k--) f = k / (x + f);
  return Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI) / (x + f);
}
export const normCdf = (x: number) => 1 - normSf(x);
export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

function betacf(a: number, b: number, x: number): number {
  const TINY = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 400; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-16) break;
  }
  return h;
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Gamma incompleta regularizada inferior P(a, x) = γ(a, x)/Γ(a). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x < a + 1) {
    let ap = a;
    let del = 1 / a;
    let sum = del;
    for (let n = 0; n < 500; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-16) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - lgamma(a));
  }
  return 1 - gammaQcf(a, x);
}

/** Gamma incompleta regularizada superior Q(a, x) = 1 − P(a, x). */
export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) return 1 - gammaP(a, x);
  return gammaQcf(a, x);
}

function gammaQcf(a: number, x: number): number {
  const TINY = 1e-300;
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}

/* ------------------------------------------------------------------ */
/* Masas y densidades                                                  */
/* ------------------------------------------------------------------ */

export function binomPmf(n: number, p: number, k: number): number {
  if (k < 0 || k > n || !Number.isInteger(k)) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p));
}
export function poisPmf(lam: number, k: number): number {
  if (k < 0 || !Number.isInteger(k)) return 0;
  if (lam <= 0) return k === 0 ? 1 : 0;
  return Math.exp(-lam + k * Math.log(lam) - lgamma(k + 1));
}
/** Geométrica que cuenta fracasos antes del primer éxito (soporte 0, 1, 2, …). */
export const geomFailPmf = (p: number, k: number) => (k < 0 || !Number.isInteger(k) ? 0 : p * Math.pow(1 - p, k));
/** Binomial negativa: fracasos antes del r-ésimo éxito. */
export function negbinPmf(r: number, p: number, k: number): number {
  if (k < 0 || !Number.isInteger(k)) return 0;
  return Math.exp(lgamma(k + r) - lgamma(r) - lgamma(k + 1) + r * Math.log(p) + k * Math.log1p(-p));
}
/** Hipergeométrica: k éxitos en n extracciones sin reemplazo de una población de N con K éxitos. */
export function hyperPmf(N: number, K: number, n: number, k: number): number {
  if (k < Math.max(0, n - (N - K)) || k > Math.min(n, K) || !Number.isInteger(k)) return 0;
  return Math.exp(lchoose(K, k) + lchoose(N - K, n - k) - lchoose(N, n));
}

export const expPdf = (lam: number, x: number) => (x < 0 ? 0 : lam * Math.exp(-lam * x));
export const gammaPdf = (a: number, rate: number, x: number) => (x <= 0 ? (a === 1 && x === 0 ? rate : 0) : Math.exp(a * Math.log(rate) + (a - 1) * Math.log(x) - rate * x - lgamma(a)));
export const gammaCdf = (a: number, rate: number, x: number) => gammaP(a, rate * x);
export const gammaSf = (a: number, rate: number, x: number) => gammaQ(a, rate * x);
export const chi2Pdf = (k: number, x: number) => gammaPdf(k / 2, 0.5, x);
export const betaPdf = (a: number, b: number, x: number) => (x <= 0 || x >= 1 ? 0 : Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x)));
export const laplacePdf = (b: number, x: number, mu = 0) => Math.exp(-Math.abs(x - mu) / b) / (2 * b);
export const tPdf = (nu: number, x: number) => Math.exp(lgamma((nu + 1) / 2) - lgamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log1p((x * x) / nu));
/** Cola de la t de Student, Pr(T > x). */
export function tSf(nu: number, x: number): number {
  const half = 0.5 * betaInc(nu / 2, 0.5, nu / (nu + x * x));
  return x >= 0 ? half : 1 - half;
}
export const cauchyPdf = (s: number, x: number) => s / (Math.PI * (s * s + x * x));
export const cauchySf = (x: number) => 0.5 - Math.atan(x) / Math.PI;
export const lognormPdf = (sigma: number, x: number, mu = 0) => (x <= 0 ? 0 : Math.exp(-0.5 * ((Math.log(x) - mu) / sigma) ** 2) / (x * sigma * Math.sqrt(2 * Math.PI)));
export const lognormSf = (sigma: number, x: number, mu = 0) => (x <= 0 ? 1 : normSf((Math.log(x) - mu) / sigma));
export const paretoPdf = (alpha: number, x: number, xm = 1) => (x < xm ? 0 : (alpha * Math.pow(xm, alpha)) / Math.pow(x, alpha + 1));
export const paretoSf = (alpha: number, x: number, xm = 1) => (x < xm ? 1 : Math.pow(xm / x, alpha));

/** Distancia de variación total entre dos pmf sobre {0, 1, …, kmax}: ½ Σ |p − q|. */
export function tvDistance(p: (k: number) => number, q: (k: number) => number, kmax: number): number {
  let s = 0;
  for (let k = 0; k <= kmax; k++) s += Math.abs(p(k) - q(k));
  return s / 2;
}

/* ------------------------------------------------------------------ */
/* Muestreadores a partir de uniformes                                 */
/* ------------------------------------------------------------------ */

export type Gen = { uniform: () => number; normal: (mu?: number, sigma?: number) => number };

/** Uniforme en (0, 1] (nunca 0): segura para logaritmos. */
export const unif1 = (g: Gen) => 1 - g.uniform();
export const sampleExp = (g: Gen, rate = 1) => -Math.log(unif1(g)) / rate;
export const sampleCauchy = (g: Gen, s = 1) => s * Math.tan(Math.PI * (g.uniform() - 0.5));
export const samplePareto = (g: Gen, alpha: number, xm = 1) => xm * Math.pow(unif1(g), -1 / alpha);
export const sampleLaplace = (g: Gen, b = 1) => (g.uniform() < 0.5 ? 1 : -1) * b * sampleExp(g, 1);

/** Gamma(a, 1) por Marsaglia-Tsang; para a < 1 se usa G(a) = G(a + 1)·U^{1/a}. */
export function sampleGamma(g: Gen, a: number): number {
  if (a < 1) return sampleGamma(g, a + 1) * Math.pow(unif1(g), 1 / a);
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = g.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = unif1(g);
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Dirichlet(α) por gammas normalizadas. */
export function sampleDirichlet(g: Gen, alpha: number[]): number[] {
  const gs = alpha.map((a) => sampleGamma(g, a));
  const s = gs.reduce((u, v) => u + v, 0);
  return gs.map((v) => v / s);
}

/** Frecuencias relativas de enteros (para leyes discretas). */
export function freqTable(samples: ArrayLike<number>): Map<number, number> {
  const m = new Map<number, number>();
  for (let i = 0; i < samples.length; i++) m.set(samples[i], (m.get(samples[i]) ?? 0) + 1);
  const n = samples.length;
  m.forEach((v, k) => m.set(k, v / n));
  return m;
}

/** Histograma de densidad (altura = frecuencia relativa / ancho, normalizada por TODAS las muestras). */
export function histDensity(samples: ArrayLike<number>, lo: number, hi: number, bins: number): { x0: number; x1: number; h: number }[] {
  const w = (hi - lo) / bins;
  const c = new Array<number>(bins).fill(0);
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const v = samples[i];
    if (v >= lo && v < hi) c[Math.min(bins - 1, Math.floor((v - lo) / w))]++;
  }
  return c.map((k, i) => ({ x0: lo + i * w, x1: lo + (i + 1) * w, h: k / n / w }));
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

/** Barras (rectángulos rellenos) en coordenadas matemáticas: x0, x1 y altura h. */
export function Bars({ bars, color = 'var(--viz-1)', opacity = 0.5, stroke = true, ymax }: { bars: { x0: number; x1: number; h: number }[]; color?: string; opacity?: number; stroke?: boolean; ymax?: number }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    null,
    ...bars.map((b, i) => {
      const h = ymax !== undefined ? Math.min(b.h, ymax) : b.h;
      const x0 = sx(b.x0);
      const x1 = sx(b.x1);
      const y1 = sy(h);
      const y0 = sy(0);
      return createElement('rect', {
        key: i,
        x: px(Math.min(x0, x1)),
        y: px(y1),
        width: px(Math.max(0.5, Math.abs(x1 - x0) - (stroke ? 0.8 : 0))),
        height: px(Math.max(0, y0 - y1)),
        fill: color,
        fillOpacity: opacity,
        stroke: stroke ? color : 'none',
        strokeWidth: 0.8,
        strokeOpacity: 0.9,
        style: { pointerEvents: 'none' },
      });
    }),
  );
}

/** Nube de puntos dentro de un <Plot>. */
export function PointCloud({ points, r = 3, color = 'var(--viz-1)', opacity = 0.7, stroke = 'var(--viz-surface)' }: { points: Vec2[]; r?: number; color?: string; opacity?: number; stroke?: string }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    null,
    ...points.map((p, i) =>
      createElement('circle', { key: i, cx: px(sx(p[0])), cy: px(sy(p[1])), r, fill: color, fillOpacity: opacity, stroke, strokeWidth: 0.5, style: { pointerEvents: 'none' } }),
    ),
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

/** Potencias de diez con exponente en superíndice (10⁻³, 10⁻¹², …). */
export function pow10Label(e: number): string {
  if (e === 0) return '1';
  const sup: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return '10' + String(e).split('').map((c) => sup[c] ?? c).join('');
}
