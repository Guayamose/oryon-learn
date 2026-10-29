/*
  Utilidades compartidas por los interactivos de m05-l02 (modelos estadísticos y distribuciones muestrales).
  Contiene: marco SVG con ejes (lineales o logarítmicos), marcas, caminos SVG, la normal estándar, las funciones especiales
  que hacen falta para la t de Student (log-gamma, beta incompleta regularizada, distribución y cuantiles), las poblaciones
  de la simulación «repite el experimento» con sus momentos y cuantiles, y los estadísticos con su error estándar teórico.
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, r2, num, rng, clamp, range, pct } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos de panel                                                    */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

export const twoCols = (narrow: boolean, left = 1): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

/* ------------------------------------------------------------------ */
/* Escalas y marcas                                                    */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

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

export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

/** Marcas de un eje en log10: etiquetas en 1, 2 y 5 por década (y menores sin etiqueta en el resto). */
export function logTicks(lo: number, hi: number): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(lo) - 1; k <= Math.ceil(hi); k++) {
    for (let m = 1; m <= 9; m++) {
      const v = k + Math.log10(m);
      if (v < lo - 1e-9 || v > hi + 1e-9) continue;
      if (m === 1 || m === 2 || m === 5) out.push({ v, label: fmtTick(m * 10 ** k) });
      else out.push({ v, minor: true });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Marco SVG con ejes                                                  */
/* ------------------------------------------------------------------ */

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
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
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
      yLabel ? h('text', { x: x0, y: 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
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
const cyc = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${sx(xs[i])},${cyc(sy(y))}`;
    pen = true;
  }
  return d;
}

export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, base: number, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${sy(base)}`;
  for (let i = 0; i < n; i++) d += `L${sx(xs[i])},${cyc(sy(ys[i]))}`;
  return d + `L${sx(xs[n - 1])},${sy(base)}Z`;
}

/** Polígono cerrado con puntos ya en coordenadas de datos. */
export function polyPath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  for (let i = 0; i < xs.length; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cyc(sy(ys[i]))}`;
  return d + 'Z';
}

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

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
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);

export function qnorm(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -qnorm(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ------------------------------------------------------------------ */
/* t de Student: log-gamma, beta incompleta, densidad, distribución    */
/* ------------------------------------------------------------------ */

const LG = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
export function lgamma(x: number): number {
  let y = x;
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += LG[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(x: number, a: number, b: number): number {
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
    if (Math.abs(del - 1) < 3e-14) break;
  }
  return hh;
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(x, a, b)) / a : 1 - (bt * betacf(1 - x, b, a)) / b;
}

export const tPdf = (t: number, nu: number) => Math.exp(lgamma((nu + 1) / 2) - lgamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log(1 + (t * t) / nu));

export function tCdf(t: number, nu: number): number {
  const x = nu / (nu + t * t);
  const tail = 0.5 * betaInc(x, nu / 2, 0.5);
  return t > 0 ? 1 - tail : tail;
}

export function tQuantile(p: number, nu: number): number {
  if (p === 0.5) return 0;
  let lo = -1e6;
  let hi = 1e6;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (tCdf(mid, nu) < p) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-10 * Math.max(1, Math.abs(mid))) break;
  }
  return 0.5 * (lo + hi);
}

/** Cobertura exacta del intervalo X̄ ± z·S/√n (z = 1.96) en una muestra normal de tamaño n. */
export const coverageZ = (n: number, z = 1.959963984540054) => 2 * tCdf(z, n - 1) - 1;

/* ------------------------------------------------------------------ */
/* Poblaciones y estadísticos de «repite el experimento»               */
/* ------------------------------------------------------------------ */

export type PopKey = 'normal' | 'exp' | 'pareto' | 'bimodal';
export type StatKey = 'mean' | 'median' | 'max' | 'var' | 'p95';

export interface Pop {
  label: string;
  tex: string;
  draw: (r: { uniform: () => number; normal: () => number }) => number;
  pdf: (x: number) => number;
  quantile: (p: number) => number;
  mean: number;
  /** desviación típica (Infinity si la varianza no existe) */
  sd: number;
  /** momento central de orden 4 (Infinity si no existe) */
  mu4: number;
  domain: [number, number];
}

const BIM_A = 1.5;
const BIM_S = 0.6;
const bimCdf = (x: number) => 0.5 * Phi((x + BIM_A) / BIM_S) + 0.5 * Phi((x - BIM_A) / BIM_S);
function bimQuantile(p: number) {
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (bimCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}
const PARETO_A = 1.5;

export const POPS: Record<PopKey, Pop> = {
  normal: {
    label: 'Normal',
    tex: '\\Normal(0, 1)',
    draw: (r) => r.normal(),
    pdf: phi,
    quantile: qnorm,
    mean: 0,
    sd: 1,
    mu4: 3,
    domain: [-4, 4],
  },
  exp: {
    label: 'Exponencial',
    tex: '\\mathrm{Exp}(1)',
    draw: (r) => -Math.log(1 - r.uniform()),
    pdf: (x) => (x < 0 ? 0 : Math.exp(-x)),
    quantile: (p) => -Math.log(1 - p),
    mean: 1,
    sd: 1,
    mu4: 9,
    domain: [0, 6],
  },
  pareto: {
    label: 'Pareto (α = 1.5)',
    tex: '\\mathrm{Pareto}(1.5)',
    draw: (r) => (1 - r.uniform()) ** (-1 / PARETO_A),
    pdf: (x) => (x < 1 ? 0 : PARETO_A * x ** (-PARETO_A - 1)),
    quantile: (p) => (1 - p) ** (-1 / PARETO_A),
    mean: PARETO_A / (PARETO_A - 1),
    sd: Infinity,
    mu4: Infinity,
    domain: [1, 9],
  },
  bimodal: {
    label: 'Bimodal',
    tex: '\\tfrac12\\Normal(-1.5, 0.6^2) + \\tfrac12\\Normal(1.5, 0.6^2)',
    draw: (r) => (r.uniform() < 0.5 ? -BIM_A : BIM_A) + BIM_S * r.normal(),
    pdf: (x) => 0.5 * (phi((x + BIM_A) / BIM_S) + phi((x - BIM_A) / BIM_S)) / BIM_S,
    quantile: bimQuantile,
    mean: 0,
    sd: Math.sqrt(BIM_A ** 2 + BIM_S ** 2),
    mu4: BIM_A ** 4 + 6 * BIM_A ** 2 * BIM_S ** 2 + 3 * BIM_S ** 4,
    domain: [-4, 4],
  },
};

export const STAT_LABEL: Record<StatKey, string> = {
  mean: 'Media',
  median: 'Mediana',
  max: 'Máximo',
  var: 'Varianza muestral',
  p95: 'Percentil 95',
};

const quantile7 = (sorted: Float64Array, p: number) => {
  const n = sorted.length;
  const hh = (n - 1) * p;
  const lo = Math.floor(hh);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (hh - lo) * (sorted[hi] - sorted[lo]);
};

export function statOf(stat: StatKey, x: Float64Array): number {
  const n = x.length;
  if (stat === 'mean') {
    let s = 0;
    for (let i = 0; i < n; i++) s += x[i];
    return s / n;
  }
  if (stat === 'max') {
    let m = -Infinity;
    for (let i = 0; i < n; i++) if (x[i] > m) m = x[i];
    return m;
  }
  if (stat === 'var') {
    let s = 0;
    for (let i = 0; i < n; i++) s += x[i];
    const mu = s / n;
    let q = 0;
    for (let i = 0; i < n; i++) q += (x[i] - mu) ** 2;
    return n > 1 ? q / (n - 1) : 0;
  }
  const sorted = Float64Array.from(x).sort();
  return quantile7(sorted, stat === 'median' ? 0.5 : 0.95);
}

/** Valor poblacional al que apunta el estadístico (null si no tiene objetivo claro o no existe). */
export function targetOf(pop: Pop, stat: StatKey): number | null {
  if (stat === 'mean') return pop.mean;
  if (stat === 'median') return pop.quantile(0.5);
  if (stat === 'p95') return pop.quantile(0.95);
  if (stat === 'var') return Number.isFinite(pop.sd) ? pop.sd ** 2 : null;
  return null;
}

/** Error estándar teórico (exacto para la media y la varianza; asintótico para la mediana y el percentil). null si no existe o no hay fórmula. */
export function seTheory(pop: Pop, stat: StatKey, n: number): number | null {
  if (stat === 'mean') return Number.isFinite(pop.sd) ? pop.sd / Math.sqrt(n) : null;
  if (stat === 'median') {
    const f = pop.pdf(pop.quantile(0.5));
    return 1 / (2 * f * Math.sqrt(n));
  }
  if (stat === 'p95') {
    const f = pop.pdf(pop.quantile(0.95));
    return Math.sqrt(0.95 * 0.05) / (f * Math.sqrt(n));
  }
  if (stat === 'var') {
    if (!Number.isFinite(pop.mu4) || n < 2) return null;
    return Math.sqrt(Math.max(0, pop.mu4 - (pop.sd ** 4 * (n - 3)) / (n - 1)) / n);
  }
  return null;
}

/** Muestra número i de tamaño n de la población (determinista). */
export function sampleAt(pop: Pop, n: number, seed: number, i: number): Float64Array {
  const r = rng((seed * 2654435761 + i * 40503 + n * 9973) >>> 0);
  const x = new Float64Array(n);
  for (let k = 0; k < n; k++) x[k] = pop.draw(r);
  return x;
}

/** Valores del estadístico en `count` réplicas. */
export function replicate(pop: Pop, stat: StatKey, n: number, seed: number, count: number): Float64Array {
  const out = new Float64Array(count);
  for (let i = 0; i < count; i++) out[i] = statOf(stat, sampleAt(pop, n, seed, i));
  return out;
}

export function sdOf(v: ArrayLike<number>, upto = v.length): number {
  let m = 0;
  for (let i = 0; i < upto; i++) m += v[i];
  m /= upto;
  let s = 0;
  for (let i = 0; i < upto; i++) s += (v[i] - m) ** 2;
  return upto > 1 ? Math.sqrt(s / (upto - 1)) : 0;
}
