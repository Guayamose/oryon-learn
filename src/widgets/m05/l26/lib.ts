/*
  Utilidades compartidas por los interactivos de m05-l26 (propagación, tolerancia, meta-análisis y barras de error).
  Contiene: estilos y formato, un marco SVG con ejes, caminos SVG, funciones especiales (normal, t de Student, gamma incompleta, ji cuadrado) y pequeñas utilidades estadísticas (media, desviación típica, histogramas). Todo es determinista (semillas).
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos y formato                                                   */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

export const twoCols = (narrow: boolean, left = 1.25): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

/** Texto con signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');

/** Porcentaje con decimales fijos. */
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');

/** Valor p legible: «< 0.001» si es muy pequeño. */
export const pfmt = (p: number) => (!Number.isFinite(p) ? 'no definido' : p < 0.001 ? '< 0.001' : p.toFixed(3));

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

/** Escala afín de [d0, d1] a [p0, p1], redondeada a centésimas. */
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

/** Inversa de scaleOf (de píxeles a datos). */
export const invScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (p) =>
    d0 + ((p - p0) / (p1 - p0)) * (d1 - d0);

export interface Tick {
  v: number;
  label?: string;
  minor?: boolean;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

/** Marcas lineales «bonitas» entre lo y hi (unas `target`). */
export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface FrameProps {
  width: number;
  height: number;
  m: Margin;
  sx: Scale;
  sy: Scale;
  xTicks: Tick[];
  yTicks: Tick[];
  xLabel?: string;
  yLabel?: string;
  ariaLabel: string;
  children?: ReactNode;
  /** Hijos que no se recortan al área interior (rótulos, asas). */
  overlay?: ReactNode;
  svgProps?: Record<string, unknown>;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay, svgProps }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', touchAction: 'pan-y' }, ...(svgProps ?? {}) },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1, opacity: t.minor ? 0.7 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 - 6, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ?? null,
  );
}

/** Texto SVG con halo del color de fondo, para rótulos sobre curvas. */
export function SvgText({ x, y, children, anchor = 'start', color = 'var(--ink-2)', size = 11, weight = 600 }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; size?: number; weight?: number }) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

const PX_LIM = 5000;
const cy = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea; salta los puntos no finitos. */
export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${cy(sx(xs[i]))},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Banda cerrada entre dos curvas lo(x) y hi(x). */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (n < 2) return '';
  let d = '';
  for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return `${d}Z`;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales: normal, t de Student y F de Fisher            */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/** erfc con error relativo inferior a 1.2e-7 (Numerical Recipes, erfcc). */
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
/** Función de distribución de la normal estándar. */
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

/** Logaritmo de la función gamma (Lanczos). */
export function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let t = x + 5.5;
  t -= (x + 0.5) * Math.log(t);
  let s = 1.000000000190015;
  for (let j = 0; j < 6; j++) s += c[j] / ++y;
  return -t + Math.log((2.5066282746310005 * s) / x);
}

/** Fracción continua de la beta incompleta (Numerical Recipes, betacf). */
function betacf(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let hh = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    hh *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    hh *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return hh;
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Función de distribución de la t de Student con df grados de libertad. */
export function tCdf(t: number, df: number): number {
  const x = df / (df + t * t);
  const tail = 0.5 * betaInc(x, df / 2, 0.5);
  return t > 0 ? 1 - tail : tail;
}

/** Cuantil de la t de Student (bisección sobre la función de distribución). */
export function tQuantile(p: number, df: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  let lo = -1e4;
  let hi = 1e4;
  for (let i = 0; i < 90; i++) {
    const mid = 0.5 * (lo + hi);
    if (tCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Valor p bilateral de un estadístico t. */
export const tPvalue = (t: number, df: number) => 2 * (1 - tCdf(Math.abs(t), df));

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Utilidades estadísticas                                             */
/* ------------------------------------------------------------------ */

export const mean = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : NaN;
};

/** Desviación típica muestral (ddof = 1). */
export const sdev = (a: ArrayLike<number>) => {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return a.length > 1 ? Math.sqrt(s / (a.length - 1)) : NaN;
};

/** Densidad empírica en `nb` cajas iguales sobre [lo, hi]: devuelve centros y alturas (área 1). */
export function density(vals: ArrayLike<number>, lo: number, hi: number, nb: number) {
  const w = (hi - lo) / nb;
  const cnt = new Array(nb).fill(0);
  for (let i = 0; i < vals.length; i++) {
    const k = Math.floor((vals[i] - lo) / w);
    if (k >= 0 && k < nb) cnt[k] += 1;
  }
  const centers = cnt.map((_, k) => lo + (k + 0.5) * w);
  const heights = cnt.map((c) => c / (vals.length * w));
  return { centers, heights, w };
}

/** Escalera (histograma como área): trazo `line` y polígono cerrado `fill`. */
export function stepArea(centers: number[], heights: number[], w: number, sx: Scale, sy: Scale): { fill: string; line: string } {
  const pts: string[] = [];
  centers.forEach((c, k) => {
    pts.push(`${sx(c - w / 2)},${sy(heights[k])}`, `${sx(c + w / 2)},${sy(heights[k])}`);
  });
  const line = `M${pts.join('L')}`;
  const first = sx(centers[0] - w / 2);
  const last = sx(centers[centers.length - 1] + w / 2);
  const fill = `M${first},${sy(0)}L${pts.join('L')}L${last},${sy(0)}Z`;
  return { fill, line };
}


/* ------------------------------------------------------------------ */
/* Más funciones especiales: cuantil normal, gamma incompleta, ji cuadrado */
/* ------------------------------------------------------------------ */

/** Cuantil de la normal estándar (bisección sobre Phi). */
export function zQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  let lo = -9;
  let hi = 9;
  for (let i = 0; i < 70; i++) {
    const mid = 0.5 * (lo + hi);
    if (Phi(mid) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Gamma incompleta regularizada inferior P(a, x) (serie y fracción continua, Numerical Recipes). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  const gln = lgamma(a);
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 0; n < 500; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  const FPMIN = 1e-300;
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let hh = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    hh *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gln) * hh;
}

/** Cuantil de la ji cuadrado con nu grados de libertad (bisección). */
export function chi2Quantile(p: number, nu: number): number {
  let lo = 0;
  let hi = Math.max(10, nu * 10 + 50);
  for (let i = 0; i < 90; i++) {
    const mid = 0.5 * (lo + hi);
    if (gammaP(nu / 2, mid / 2) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Valor p (cola derecha) de una ji cuadrado. */
export const chi2Sf = (x: number, nu: number) => 1 - gammaP(nu / 2, x / 2);

/** Factor k de tolerancia bilateral normal (aproximación de Howe): [x̄ − k s, x̄ + k s] cubre al menos una proporción beta con confianza gamma. */
export function toleranceK(n: number, beta: number, gamma: number): number {
  const nu = n - 1;
  return zQuantile((1 + beta) / 2) * Math.sqrt((nu * (1 + 1 / n)) / chi2Quantile(1 - gamma, nu));
}

/** Confianza de que [mín, máx] de una muestra de tamaño n cubra al menos una proporción beta de la población (sin supuestos de distribución). */
export const npConfidence = (n: number, beta: number) => 1 - n * beta ** (n - 1) + (n - 1) * beta ** n;

/** Cuantil por interpolación lineal de un vector ya ordenado. */
export function quantileSorted(a: ArrayLike<number>, p: number): number {
  const n = a.length;
  const pos = p * (n - 1);
  const i = Math.floor(pos);
  const fr = pos - i;
  return i + 1 < n ? a[i] * (1 - fr) + a[i + 1] * fr : a[n - 1];
}

/** Asimetría muestral (momento estandarizado de orden 3). */
export function skewness(a: ArrayLike<number>): number {
  const m = mean(a);
  let s2 = 0;
  let s3 = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - m;
    s2 += d * d;
    s3 += d * d * d;
  }
  const n = a.length;
  return s2 > 0 ? (s3 / n) / Math.pow(s2 / n, 1.5) : 0;
}

/** Rutas de color de la lección. */
export const COL = {
  a: 'var(--viz-1)',
  b: 'var(--viz-2)',
  lin: 'var(--viz-7)',
  mc: 'var(--viz-3)',
  fe: 'var(--viz-2)',
  re: 'var(--viz-5)',
  bad: 'var(--viz-8)',
  good: 'var(--viz-6)',
};

/* ------------------------------------------------------------------ */
/* Meta-análisis: efecto fijo, DerSimonian-Laird, Q, I² e intervalo de predicción */
/* ------------------------------------------------------------------ */

export interface MetaResult {
  k: number;
  wFE: number[];
  wRE: number[];
  fe: number;
  seFE: number;
  re: number;
  seRE: number;
  Q: number;
  pQ: number;
  I2: number;
  tau2: number;
  /** intervalo de predicción de un estudio nuevo (t con k − 2 grados de libertad); null si k < 3 */
  pred: [number, number] | null;
}

export function metaAnalysis(est: number[], se: number[]): MetaResult {
  const k = est.length;
  const wFE = se.map((s) => 1 / (s * s));
  const sw = wFE.reduce((a, b) => a + b, 0);
  const fe = est.reduce((a, y, i) => a + wFE[i] * y, 0) / sw;
  const Q = est.reduce((a, y, i) => a + wFE[i] * (y - fe) ** 2, 0);
  const sw2 = wFE.reduce((a, w) => a + w * w, 0);
  const tau2 = Math.max(0, (Q - (k - 1)) / (sw - sw2 / sw));
  const wRE = se.map((s) => 1 / (s * s + tau2));
  const swr = wRE.reduce((a, b) => a + b, 0);
  const re = est.reduce((a, y, i) => a + wRE[i] * y, 0) / swr;
  const seRE = Math.sqrt(1 / swr);
  const I2 = Q > 0 ? Math.max(0, (Q - (k - 1)) / Q) : 0;
  const pQ = k > 1 ? chi2Sf(Q, k - 1) : 1;
  const pred: [number, number] | null = k >= 3 ? (() => {
    const tq = tQuantile(0.975, k - 2);
    const r = tq * Math.sqrt(tau2 + seRE * seRE);
    return [re - r, re + r] as [number, number];
  })() : null;
  return { k, wFE, wRE, fe, seFE: Math.sqrt(1 / sw), re, seRE, Q, pQ, I2, tau2, pred };
}
