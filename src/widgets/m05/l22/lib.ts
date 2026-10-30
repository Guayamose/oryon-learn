/*
  Utilidades compartidas por los interactivos de m05-l22 (priors, comparación de modelos y Bernstein-von Mises).
  Contiene: estilos y formato, un marco SVG con ejes, caminos SVG, funciones especiales (log Γ, normal estándar),
  densidades en escala logarítmica (beta, gamma, normal, χ² no centrada), utilidades de rejilla (normalizar,
  cuantiles, distancia de variación total) y generadores aleatorios (Poisson, gamma). Todo es determinista
  (semillas) y no depende de nada fuera del kit.
*/
import { createElement as h, useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';

/** true solo tras montar en el cliente (para no prerrenderizar cálculos sensibles al redondeo). */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export const p2 = (x: number) => Math.round(x * 100) / 100;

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

export const minus = (s: string) => s.replace(/-/g, '−');
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus((Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');
/** Número en notación compacta: 3.2e−7 si es muy grande o muy pequeño. */
export const sci = (x: number, d = 2) => {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : 'no definido';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e <= 4) return f2(x, Math.max(0, d - e));
  return `${minus((x / 10 ** e).toFixed(1))}e${minus(String(e))}`;
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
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

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** «10³», «10⁻²» */
export const pow10 = (e: number) => (e === 0 ? '1' : e === 1 ? '10' : `10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`);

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
  overlay?: ReactNode;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior y `overlay` no. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay }: FrameProps) {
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
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1 })),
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

/** Texto SVG con halo del color de fondo. */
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
const cy = (y: number) => p2(Math.max(-PX_LIM, Math.min(PX_LIM, y)));

/** Polilínea; corta en los puntos no finitos. */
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

/** Área entre la curva y la línea base y = base (por tramos finitos). */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale, base = 0): string {
  let out = '';
  let seg: number[] = [];
  const flush = () => {
    if (seg.length >= 2) {
      let d = `M${sx(xs[seg[0]])},${cy(sy(base))}`;
      for (const i of seg) d += `L${sx(xs[i])},${cy(sy(ys[i]))}`;
      d += `L${sx(xs[seg[seg.length - 1]])},${cy(sy(base))}Z`;
      out += d;
    }
    seg = [];
  };
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(ys[i])) seg.push(i);
    else flush();
  }
  flush();
  return out;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

const LG = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
/** log Γ(x) para x > 0 (Lanczos, g = 7). */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const z = x - 1;
  let a = 0.9999999999998099;
  const t = z + 7.5;
  for (let i = 0; i < 8; i++) a += LG[i] / (z + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}
export const lbeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b);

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

/** log de la densidad Beta(a, b) en p ∈ (0, 1). */
export const logBetaPdf = (p: number, a: number, b: number) => (a - 1) * Math.log(p) + (b - 1) * Math.log1p(-p) - lbeta(a, b);
/** log de la densidad Gamma(forma a, tasa b) en x > 0. */
export const logGammaPdf = (x: number, a: number, b: number) => a * Math.log(b) - lgamma(a) + (a - 1) * Math.log(x) - b * x;
/** log de la densidad N(m, s²). */
export const logNormPdf = (x: number, m: number, s: number) => -0.5 * ((x - m) / s) ** 2 - Math.log(s * SQ2PI);
export const sigmoid = (t: number) => (t >= 0 ? 1 / (1 + Math.exp(-t)) : Math.exp(t) / (1 + Math.exp(t)));

/** log de la densidad de la χ² no centrada con k grados de libertad y no centralidad lam (serie de Poisson). */
export function logNcChi2Pdf(t: number, k: number, lam: number): number {
  if (t <= 0) return -Infinity;
  const mu = lam / 2;
  const sd = Math.sqrt(Math.max(mu, 1));
  const j0 = Math.max(0, Math.floor(mu - 9 * sd));
  const j1 = Math.ceil(mu + 9 * sd);
  const lt = Math.log(t);
  let mx = -Infinity;
  const terms: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const lw = mu > 0 ? -mu + j * Math.log(mu) - lgamma(j + 1) : j === 0 ? 0 : -Infinity;
    const df = k + 2 * j;
    const lc = (df / 2 - 1) * lt - t / 2 - (df / 2) * Math.LN2 - lgamma(df / 2);
    const v = lw + lc;
    terms.push(v);
    if (v > mx) mx = v;
  }
  if (!Number.isFinite(mx)) return -Infinity;
  let s = 0;
  for (const v of terms) s += Math.exp(v - mx);
  return mx + Math.log(s);
}

/* ------------------------------------------------------------------ */
/* Rejillas                                                            */
/* ------------------------------------------------------------------ */

/** Rejilla equiespaciada de m puntos en [a, b]. */
export const grid = (a: number, b: number, m: number) => Float64Array.from({ length: m }, (_, i) => a + ((b - a) * i) / (m - 1));

/** Convierte log-densidades sin normalizar en densidades que integran 1 en la rejilla (regla del trapecio). */
export function normalizeLog(xs: Float64Array, logf: Float64Array): Float64Array {
  let mx = -Infinity;
  for (const v of logf) if (v > mx) mx = v;
  const f = Float64Array.from(logf, (v) => (Number.isFinite(v) ? Math.exp(v - mx) : 0));
  let z = 0;
  for (let i = 1; i < xs.length; i++) z += 0.5 * (f[i] + f[i - 1]) * (xs[i] - xs[i - 1]);
  for (let i = 0; i < f.length; i++) f[i] /= z || 1;
  return f;
}

/** Cuantil de una densidad tabulada en la rejilla (interpolación lineal de la CDF por trapecios). */
export function gridQuantile(xs: Float64Array, f: Float64Array, q: number): number {
  let acc = 0;
  let tot = 0;
  for (let i = 1; i < xs.length; i++) tot += 0.5 * (f[i] + f[i - 1]) * (xs[i] - xs[i - 1]);
  const target = q * tot;
  for (let i = 1; i < xs.length; i++) {
    const inc = 0.5 * (f[i] + f[i - 1]) * (xs[i] - xs[i - 1]);
    if (acc + inc >= target) {
      const t = inc > 0 ? (target - acc) / inc : 0;
      return xs[i - 1] + t * (xs[i] - xs[i - 1]);
    }
    acc += inc;
  }
  return xs[xs.length - 1];
}

/** Distancia de variación total ½∫|f − g| entre dos densidades tabuladas en la misma rejilla. */
export function tvDistance(xs: Float64Array, f: Float64Array, g: Float64Array): number {
  let s = 0;
  for (let i = 1; i < xs.length; i++) s += 0.5 * (Math.abs(f[i] - g[i]) + Math.abs(f[i - 1] - g[i - 1])) * (xs[i] - xs[i - 1]);
  return Math.min(1, 0.5 * s);
}

/* ------------------------------------------------------------------ */
/* Generadores aleatorios                                              */
/* ------------------------------------------------------------------ */

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/** Poisson de media mu por inversión secuencial (mu moderada). */
export function poissonDraw(mu: number, g: Gen): number {
  if (mu <= 0) return 0;
  if (mu > 200) return Math.max(0, Math.round(mu + Math.sqrt(mu) * g.normal()));
  const u = g.uniform();
  let k = 0;
  let p = Math.exp(-mu);
  let F = p;
  while (u > F && k < 2000) {
    k++;
    p *= mu / k;
    F += p;
  }
  return k;
}

/** Gamma(forma a, escala 1) por Marsaglia y Tsang. */
export function gammaDraw(a: number, g: Gen): number {
  if (a < 1) return gammaDraw(a + 1, g) * g.uniform() ** (1 / a);
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x = g.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = g.uniform();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
