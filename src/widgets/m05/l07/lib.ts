/*
  Utilidades compartidas por los interactivos de m05-l07 (suficiencia, familia exponencial y estimadores óptimos).
  Contiene: un marco SVG con ejes (el kit solo dibuja ejes dentro del plano), rótulos con halo, escalas y caminos SVG,
  log Γ, un muestreador de Poisson y las cuatro familias exponenciales de una dimensión que usa la lección
  (Bernoulli, Poisson, normal de varianza 1 y exponencial) con su log-partición y sus derivadas exactas.
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, r2, rng, clamp, range } from '@/widgets/kit';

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

export const twoCols = (narrow: boolean, left = 1.2): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN');

/** Número en notación compacta: fijo si es razonable, científico si es muy pequeño. */
export const fsig = (x: number, d = 3) => {
  if (!Number.isFinite(x)) return f2(x);
  if (Math.abs(x) >= 0.1 || x === 0) return f2(x, d);
  if (Math.abs(x) >= 1e-3) return minus(x.toPrecision(3));
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / 10 ** e;
  return `${minus(m.toFixed(2))}·10${supNum(e)}`;
};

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
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const supNum = (k: number) =>
  (k < 0 ? '⁻' : '') +
  String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('');

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  return minus(String(r));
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
  /** elementos que se dibujan encima sin recorte (rótulos) */
  overlay?: ReactNode;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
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
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 + 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ? h('g', null, overlay) : null,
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

/* ------------------------------------------------------------------ */
/* Caminos SVG                                                         */
/* ------------------------------------------------------------------ */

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
    d += `${pen ? 'L' : 'M'}${sx(xs[i])},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Área entre dos curvas. */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${cy(sy(hi[0]))}`;
  for (let i = 1; i < n; i++) d += `L${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return d + 'Z';
}

export const grid = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/* ------------------------------------------------------------------ */
/* Funciones especiales y muestreo                                     */
/* ------------------------------------------------------------------ */

/** log Γ(x) por Lanczos (x > 0). */
export function lgam(x: number): number {
  const co = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += co[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/** Poisson(λ) por el método de Knuth (λ moderado, hasta ~40). */
export function poissonSample(lambda: number, g: Gen): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  for (;;) {
    p *= g.uniform();
    if (p <= L) return k;
    k++;
  }
}

/** Densidad de la normal estándar. */
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/* ------------------------------------------------------------------ */
/* Familias exponenciales de dimensión 1                               */
/* ------------------------------------------------------------------ */

export type FamKey = 'bern' | 'pois' | 'normal' | 'expo';

export interface Family {
  key: FamKey;
  label: string;
  /** espacio natural (abierto) que se dibuja: [lo, hi] */
  etaRange: [number, number];
  /** borde del espacio natural, si lo hay dentro de la ventana */
  boundary?: number;
  A: (eta: number) => number;
  dA: (eta: number) => number;
  d2A: (eta: number) => number;
  /** parámetro natural a partir de la media de T */
  etaOfMean: (mu: number) => number;
  /** rango de medias empíricas; su EMV η̂ cae dentro del rango del deslizador de η del widget */
  meanRange: [number, number];
  /** fórmula de A(η) en TeX */
  aTex: string;
  /** cómo se lee η en el parámetro habitual, en TeX, en función del valor actual */
  paramTex: (eta: number) => string;
  /** ¿discreta? (masa en enteros) */
  discrete: boolean;
  /** masa o densidad de X en x cuando el parámetro natural es η */
  pdf: (x: number, eta: number) => number;
  /** ventana del soporte a dibujar */
  xRange: (eta: number) => [number, number];
  /** ventana vertical para A(η) */
  aRange: [number, number];
}

const sigm = (t: number) => 1 / (1 + Math.exp(-t));
const softplus = (t: number) => (t > 30 ? t : Math.log1p(Math.exp(t)));

export const FAMILIES: Record<FamKey, Family> = {
  bern: {
    key: 'bern',
    label: 'Bernoulli',
    etaRange: [-5, 5],
    A: softplus,
    dA: sigm,
    d2A: (t) => sigm(t) * (1 - sigm(t)),
    etaOfMean: (m) => Math.log(m / (1 - m)),
    meanRange: [0.03, 0.97],
    aTex: 'A(\\eta) = \\log(1 + e^{\\eta})',
    paramTex: (t) => `p = \\sigma(\\eta) = ${sigm(t).toFixed(3)}`,
    discrete: true,
    pdf: (x, t) => (x === 1 ? sigm(t) : x === 0 ? 1 - sigm(t) : 0),
    xRange: () => [-0.5, 1.5],
    aRange: [-0.4, 5.4],
  },
  pois: {
    key: 'pois',
    label: 'Poisson',
    etaRange: [-2, 2.6],
    A: Math.exp,
    dA: Math.exp,
    d2A: Math.exp,
    etaOfMean: Math.log,
    meanRange: [0.25, 9.9],
    aTex: 'A(\\eta) = e^{\\eta}',
    paramTex: (t) => `\\lambda = e^{\\eta} = ${Math.exp(t).toFixed(3)}`,
    discrete: true,
    pdf: (x, t) => {
      if (x < 0 || Math.round(x) !== x) return 0;
      const lam = Math.exp(t);
      return Math.exp(x * t - lam - lgam(x + 1));
    },
    xRange: (t) => [-0.5, Math.max(8.5, Math.ceil(Math.exp(t) + 4 * Math.sqrt(Math.exp(t)) + 1) + 0.5)],
    aRange: [-0.6, 14],
  },
  normal: {
    key: 'normal',
    label: 'Normal (σ² = 1)',
    etaRange: [-3, 3],
    A: (t) => 0.5 * t * t,
    dA: (t) => t,
    d2A: () => 1,
    etaOfMean: (m) => m,
    meanRange: [-2.5, 2.5],
    aTex: 'A(\\eta) = \\eta^2/2',
    paramTex: (t) => `\\mu = \\eta = ${minus(t.toFixed(3))}`,
    discrete: false,
    pdf: (x, t) => phi(x - t),
    xRange: () => [-6.5, 6.5],
    aRange: [-0.6, 5],
  },
  expo: {
    key: 'expo',
    label: 'Exponencial',
    etaRange: [-4, 0.6],
    boundary: 0,
    A: (t) => (t < 0 ? -Math.log(-t) : Infinity),
    dA: (t) => (t < 0 ? -1 / t : Infinity),
    d2A: (t) => (t < 0 ? 1 / (t * t) : Infinity),
    etaOfMean: (m) => -1 / m,
    meanRange: [0.3, 4],
    aTex: 'A(\\eta) = -\\log(-\\eta),\\ \\eta < 0',
    paramTex: (t) => `\\beta = -\\eta = ${(-t).toFixed(3)}`,
    discrete: false,
    pdf: (x, t) => (x < 0 ? 0 : -t * Math.exp(t * x)),
    xRange: (t) => [-0.3, Math.max(4, Math.min(16, 4.5 / -t))],
    aRange: [-2, 3.6],
  },
};
