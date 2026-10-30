/*
  Utilidades compartidas por los interactivos de m05-l09 (intervalos de confianza).
  Contiene: marco SVG con ejes (el kit solo dibuja ejes dentro del plano), caminos SVG, funciones especiales (log Γ,
  beta y gamma incompletas regularizadas, normal, t de Student y χ², con sus cuantiles), los cuatro intervalos para una
  proporción (Wald, Wilson, Agresti-Coull y Clopper-Pearson), la cobertura exacta de un intervalo binomial como función
  de p, el intervalo de verosimilitud de una tasa exponencial y las tres poblaciones de los experimentos de simulación.
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

import { RichText } from '@/widgets/kit';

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

/** Lectura en dos líneas (etiqueta y valor) cuyo valor puede partirse: no se corta en pantallas estrechas. */
export function ReadRow({ label, value, color, emphasis = false }: { label: string; value: string; color?: string; emphasis?: boolean }) {
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', gap: '0.1rem', minWidth: 0 } },
    h(
      'span',
      { style: { display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--ink-2)', lineHeight: 1.3 } },
      color ? h('span', { 'aria-hidden': true, style: { width: '0.6rem', height: '0.6rem', borderRadius: 2, background: color, flex: 'none' } }) : null,
      h(RichText, { text: label }),
    ),
    h(
      'span',
      { style: { fontFamily: 'var(--font-mono)', fontSize: emphasis ? '0.86rem' : '0.8rem', fontWeight: emphasis ? 700 : 400, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)', overflowWrap: 'anywhere' } },
      value,
    ),
  );
}

/** Intervalo «[a, b]» con signo menos tipográfico. */
export const ivl = (a: number, b: number, d = 3) => `[${f2(a, d)}, ${f2(b, d)}]`;

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

/** Escala afín de [d0, d1] a [p0, p1], redondeada a centésimas. */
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

/** Área cerrada bajo y = f(x) hasta la base y0 (en datos). */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, base: number, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${cy(sy(base))}`;
  for (let i = 0; i < n; i++) d += `L${sx(xs[i])},${cy(sy(ys[i]))}`;
  return d + `L${sx(xs[n - 1])},${cy(sy(base))}Z`;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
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

/** Cuantil de la normal estándar (Acklam, refinado con un paso de Newton). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x: number;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = Phi(x) - p;
  return x - e / Math.max(phi(x), 1e-300);
}

/** Cuantil normal bilateral: z tal que P(|Z| ≤ z) = nivel. */
export const zOf = (level: number) => PhiInv(0.5 + level / 2);

/** log Γ(x) por Lanczos (g = 7, nueve coeficientes), x > 0. */
export function lgam(x: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgam(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Beta incompleta regularizada I_x(a, b) (fracción continua de Lentz). */
export function betaI(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lbt = lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x);
  const cf = (xx: number, aa: number, bb: number) => {
    const TINY = 1e-300;
    let c = 1;
    let d = 1 - ((aa + bb) * xx) / (aa + 1);
    if (Math.abs(d) < TINY) d = TINY;
    d = 1 / d;
    let hh = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m;
      let k = (m * (bb - m) * xx) / ((aa + m2 - 1) * (aa + m2));
      d = 1 + k * d;
      if (Math.abs(d) < TINY) d = TINY;
      c = 1 + k / c;
      if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d;
      hh *= d * c;
      k = (-(aa + m) * (aa + bb + m) * xx) / ((aa + m2) * (aa + m2 + 1));
      d = 1 + k * d;
      if (Math.abs(d) < TINY) d = TINY;
      c = 1 + k / c;
      if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d;
      const del = d * c;
      hh *= del;
      if (Math.abs(del - 1) < 1e-14) break;
    }
    return hh;
  };
  if (x < (a + 1) / (a + b + 2)) return (Math.exp(lbt) * cf(x, a, b)) / a;
  return 1 - (Math.exp(lbt) * cf(1 - x, b, a)) / b;
}

/** Cuantil de la beta(a, b): bisección sobre I_x(a, b). */
export function betaInv(p: number, a: number, b: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (betaI(mid, a, b) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Gamma incompleta inferior regularizada P(a, x). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  const gln = lgam(a);
  if (x < a + 1) {
    let ap = a;
    let del = 1 / a;
    let sum = del;
    for (let n = 0; n < 500; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-15) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  const TINY = 1e-300;
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let hh = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    hh *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gln) * hh;
}

/** Función de distribución de la χ² con k grados de libertad. */
export const chi2Cdf = (x: number, k: number) => gammaP(k / 2, x / 2);

/** Cuantil de la χ² con k grados de libertad (bisección). */
export function chi2Inv(p: number, k: number): number {
  let lo = 0;
  let hi = Math.max(10, k * 4);
  while (chi2Cdf(hi, k) < p) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (chi2Cdf(mid, k) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Función de distribución de la t de Student con ν grados de libertad. */
export function tCdf(t: number, nu: number): number {
  const x = nu / (nu + t * t);
  const tail = 0.5 * betaI(x, nu / 2, 0.5);
  return t >= 0 ? 1 - tail : tail;
}

/** Cuantil de la t de Student con ν grados de libertad (bisección; ν ≥ 1). */
export function tInv(p: number, nu: number): number {
  if (p === 0.5) return 0;
  if (p < 0.5) return -tInv(1 - p, nu);
  let lo = 0;
  let hi = 2;
  while (tCdf(hi, nu) < p && hi < 1e9) hi *= 2;
  for (let i = 0; i < 70; i++) {
    const mid = 0.5 * (lo + hi);
    if (tCdf(mid, nu) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/* ------------------------------------------------------------------ */
/* Poblaciones de los experimentos de simulación                       */
/* ------------------------------------------------------------------ */

export type Pop = 'normal' | 'expo' | 'lognormal';

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

export const LOGN_SIGMA = 1;

export interface PopInfo {
  label: string;
  mean: number;
  sd: number;
  /** densidad */
  pdf: (x: number) => number;
  /** cuantil */
  q: (p: number) => number;
  draw: (g: Gen) => number;
  /** curtosis (momento cuarto estandarizado) */
  kurt: number;
  skew: number;
}

export const POPS: Record<Pop, PopInfo> = {
  normal: {
    label: 'Normal',
    mean: 0,
    sd: 1,
    pdf: phi,
    q: PhiInv,
    draw: (g) => g.normal(),
    kurt: 3,
    skew: 0,
  },
  expo: {
    label: 'Exponencial',
    mean: 1,
    sd: 1,
    pdf: (x) => (x < 0 ? 0 : Math.exp(-x)),
    q: (p) => -Math.log(1 - p),
    draw: (g) => -Math.log(Math.max(1e-300, g.uniform())),
    kurt: 9,
    skew: 2,
  },
  lognormal: {
    label: 'Lognormal',
    mean: Math.exp(LOGN_SIGMA ** 2 / 2),
    sd: Math.sqrt((Math.exp(LOGN_SIGMA ** 2) - 1) * Math.exp(LOGN_SIGMA ** 2)),
    pdf: (x) => (x <= 0 ? 0 : Math.exp(-0.5 * (Math.log(x) / LOGN_SIGMA) ** 2) / (x * LOGN_SIGMA * SQ2PI)),
    q: (p) => Math.exp(LOGN_SIGMA * PhiInv(p)),
    draw: (g) => Math.exp(LOGN_SIGMA * g.normal()),
    kurt: Math.exp(4 * LOGN_SIGMA ** 2) + 2 * Math.exp(3 * LOGN_SIGMA ** 2) + 3 * Math.exp(2 * LOGN_SIGMA ** 2) - 3,
    skew: (Math.exp(LOGN_SIGMA ** 2) + 2) * Math.sqrt(Math.exp(LOGN_SIGMA ** 2) - 1),
  },
};

/* ------------------------------------------------------------------ */
/* Intervalos para una proporción                                      */
/* ------------------------------------------------------------------ */

export type Method = 'wald' | 'wilson' | 'ac' | 'cp';
export const METHODS: Method[] = ['wald', 'wilson', 'ac', 'cp'];
export const METHOD_LABEL: Record<Method, string> = { wald: 'Wald', wilson: 'Wilson', ac: 'Agresti-Coull', cp: 'Clopper-Pearson' };
export const METHOD_COLOR: Record<Method, string> = { wald: 'var(--viz-8)', wilson: 'var(--viz-1)', ac: 'var(--viz-7)', cp: 'var(--viz-2)' };

const c01 = (v: number) => Math.min(1, Math.max(0, v));

/** Los cuatro intervalos de nivel 1 − α para x éxitos en n pruebas, recortados a [0, 1]. */
export function propCI(method: Method, x: number, n: number, alpha = 0.05): [number, number] {
  const z = PhiInv(1 - alpha / 2);
  if (method === 'wald') {
    const p = x / n;
    const hw = z * Math.sqrt((p * (1 - p)) / n);
    return [c01(p - hw), c01(p + hw)];
  }
  if (method === 'wilson') {
    const p = x / n;
    const z2 = z * z;
    const c = (p + z2 / (2 * n)) / (1 + z2 / n);
    const hw = (z / (1 + z2 / n)) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
    return [c01(c - hw), c01(c + hw)];
  }
  if (method === 'ac') {
    const nt = n + z * z;
    const pt = (x + (z * z) / 2) / nt;
    const hw = z * Math.sqrt((pt * (1 - pt)) / nt);
    return [c01(pt - hw), c01(pt + hw)];
  }
  const lo = x === 0 ? 0 : betaInv(alpha / 2, x, n - x + 1);
  const hi = x === n ? 1 : betaInv(1 - alpha / 2, x + 1, n - x);
  return [lo, hi];
}

/** Tabla de intervalos de cada método para x = 0..n. */
export function intervalTable(n: number, alpha = 0.05): Record<Method, { lo: Float64Array; hi: Float64Array }> {
  const out = {} as Record<Method, { lo: Float64Array; hi: Float64Array }>;
  for (const m of METHODS) {
    const lo = new Float64Array(n + 1);
    const hi = new Float64Array(n + 1);
    for (let x = 0; x <= n; x++) {
      const [a, b] = propCI(m, x, n, alpha);
      lo[x] = a;
      hi[x] = b;
    }
    out[m] = { lo, hi };
  }
  return out;
}

/**
 * Cobertura exacta de cada método como función de p: C(p) = Σ_x Bin(x; n, p)·1[p ∈ IC(x)].
 * Solo se suman las x a menos de 9 desviaciones típicas de la media (el resto pesa menos de 1e-18).
 */
export function coverageCurves(n: number, ps: ArrayLike<number>, table: Record<Method, { lo: Float64Array; hi: Float64Array }>): Record<Method, Float64Array> {
  const lf = new Float64Array(n + 2);
  for (let k = 2; k <= n; k++) lf[k] = lf[k - 1] + Math.log(k);
  const out = {} as Record<Method, Float64Array>;
  for (const m of METHODS) out[m] = new Float64Array(ps.length);
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const sd = Math.sqrt(n * p * (1 - p));
    const a = Math.max(0, Math.floor(n * p - 9 * sd - 1));
    const b = Math.min(n, Math.ceil(n * p + 9 * sd + 1));
    const lp = Math.log(p);
    const lq = Math.log(1 - p);
    for (let x = a; x <= b; x++) {
      const pm = Math.exp(lf[n] - lf[x] - lf[n - x] + x * lp + (n - x) * lq);
      for (const m of METHODS) {
        const t = table[m];
        if (t.lo[x] <= p && p <= t.hi[x]) out[m][i] += pm;
      }
    }
  }
  return out;
}

/** Función de masa binomial. */
export function binomPmf(x: number, n: number, p: number): number {
  if (p <= 0) return x === 0 ? 1 : 0;
  if (p >= 1) return x === n ? 1 : 0;
  return Math.exp(lgam(n + 1) - lgam(x + 1) - lgam(n - x + 1) + x * Math.log(p) + (n - x) * Math.log(1 - p));
}

/* ------------------------------------------------------------------ */
/* Tasa exponencial: verosimilitud relativa e intervalos               */
/* ------------------------------------------------------------------ */

/** log-verosimilitud relativa de una tasa exponencial en función de t = λ / λ̂:  n (log t − t + 1). */
export const expoRelLL = (t: number, n: number) => n * (Math.log(t) - t + 1);

function bisect(f: (x: number) => number, lo: number, hi: number, it = 90): number {
  let flo = f(lo);
  for (let i = 0; i < it; i++) {
    const mid = 0.5 * (lo + hi);
    const fm = f(mid);
    if (fm === 0) return mid;
    if (fm * flo > 0) {
      lo = mid;
      flo = fm;
    } else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Intervalo de verosimilitud {t : n (log t − t + 1) ≥ −c} para t = λ/λ̂ (λ̂ = 1). */
export function expoLRInterval(n: number, c: number): [number, number] {
  const f = (t: number) => expoRelLL(t, n) + c;
  const lo = bisect(f, 1e-12, 1);
  let hiB = 2;
  while (f(hiB) > 0) hiB *= 2;
  return [lo, bisect(f, 1, hiB)];
}

/** P(T ≤ t) con T = λ/λ̂ ~ Gamma(n, escala 1/n): lo que hay que cubrir en el modelo exponencial. */
export const expoTCdf = (t: number, n: number) => gammaP(n, n * Math.max(0, t));
