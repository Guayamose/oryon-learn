/*
  Utilidades compartidas por los interactivos de m05-l04 (estimadores: sesgo, varianza, ECM, consistencia y momentos).
  Contiene: un marco SVG con ejes lineales o logarítmicos (el kit solo dibuja ejes dentro del plano), marcas, caminos SVG,
  la normal estándar, muestreadores (gamma, t de Student, leyes estandarizadas con curtosis conocida), las fórmulas exactas
  del ECM de c·Σ(Xᵢ − X̄)², las varianzas asintóticas de media, mediana y media recortada bajo una t de Student, y
  pequeñas utilidades estadísticas (mediana, media recortada, histograma, cuantiles).
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, r2, num, rng, clamp, range, pct } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos comunes de panel                                            */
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

/** Texto de lectura con signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN');

/* ------------------------------------------------------------------ */
/* Escalas, marcas y formato                                           */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

/** Escala afín de [d0, d1] a [p0, p1]. */
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

export interface Tick {
  v: number;
  label?: string;
  minor?: boolean;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const supNum = (k: number) =>
  String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('')
    .replace(/^/, k < 0 ? '⁻' : '');

/** Etiqueta de 10^k. */
export const pow10Label = (k: number) => (k >= -3 && k <= 3 ? String(10 ** k) : `10${supNum(k)}`);

/** Marcas de un eje logarítmico (en unidades de log10) entre lo y hi: mayores en los enteros, menores en 2..9. */
export function logTicks(lo: number, hi: number, minor = true): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) {
    if (k >= lo - 1e-9 && k <= hi + 1e-9) out.push({ v: k, label: pow10Label(k) });
    if (minor)
      for (let m = 2; m <= 9; m++) {
        const v = k + Math.log10(m);
        if (v > lo && v < hi) out.push({ v, minor: true });
      }
  }
  return out;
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

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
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

/* ------------------------------------------------------------------ */
/* Caminos SVG                                                         */
/* ------------------------------------------------------------------ */

const PX_LIM = 5000;
const cy = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea con los puntos ya en coordenadas de datos; salta los no finitos. */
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

/** Área entre dos curvas y = lo(x) e y = hi(x). */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${cy(sy(hi[0]))}`;
  for (let i = 1; i < n; i++) d += `L${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return d + 'Z';
}

/** Histograma en escalera como camino (densidad ya calculada por bin). */
export function stepPath(dens: ArrayLike<number>, lo: number, bw: number, sx: Scale, sy: Scale): string {
  let d = '';
  for (let i = 0; i < dens.length; i++) {
    const x0 = sx(lo + i * bw);
    const x1 = sx(lo + (i + 1) * bw);
    const y = cy(sy(dens[i]));
    d += i === 0 ? `M${x0},${y}` : `L${x0},${y}`;
    d += `L${x1},${y}`;
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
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

/* ------------------------------------------------------------------ */
/* Muestreadores                                                       */
/* ------------------------------------------------------------------ */

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/** Gamma(shape, 1) por Marsaglia y Tsang (con el truco de potenciar para shape < 1). */
export function gammaSample(shape: number, g: Gen): number {
  if (shape < 1) {
    const u = Math.max(1e-300, g.uniform());
    return gammaSample(shape + 1, g) * u ** (1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = g.normal();
    const v = (1 + c * x) ** 3;
    if (v <= 0) continue;
    const u = g.uniform();
    if (Math.log(Math.max(u, 1e-300)) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

/** t de Student con ν grados de libertad (ν = Infinity da la normal). */
export function tSample(nu: number, g: Gen): number {
  const z = g.normal();
  if (nu === Infinity) return z;
  const chi = 2 * gammaSample(nu / 2, g);
  return z / Math.sqrt(chi / nu);
}

export type LawKey = 'normal' | 'laplace' | 'expo' | 'unif';

export interface LawInfo {
  key: LawKey;
  label: string;
  /** curtosis en exceso */
  kappa: number;
  /** muestra una variable con media 0 y varianza 1 */
  draw: (g: Gen) => number;
}

/** Leyes estandarizadas (media 0, varianza 1) con distinta curtosis. */
export const LAWS: Record<LawKey, LawInfo> = {
  normal: { key: 'normal', label: 'Normal', kappa: 0, draw: (g) => g.normal() },
  laplace: {
    key: 'laplace',
    label: 'Laplace',
    kappa: 3,
    draw: (g) => {
      const u = Math.max(1e-300, g.uniform());
      const e = -Math.log(u);
      return (g.uniform() < 0.5 ? -e : e) / Math.SQRT2;
    },
  },
  expo: { key: 'expo', label: 'Exponencial', kappa: 6, draw: (g) => -Math.log(Math.max(1e-300, g.uniform())) - 1 },
  unif: { key: 'unif', label: 'Uniforme', kappa: -1.2, draw: (g) => (g.uniform() - 0.5) * Math.sqrt(12) },
};

/* ------------------------------------------------------------------ */
/* ECM exacto de c·Σ(Xᵢ − X̄)² como estimador de σ²                    */
/* ------------------------------------------------------------------ */

export interface BiasVar {
  bias2: number;
  variance: number;
  ecm: number;
}

/**
 * Estimador SS/d de σ² (SS = Σ(Xᵢ − X̄)²), en unidades de σ⁴, con curtosis en exceso κ.
 * E[SS] = (n − 1)σ²; Var(SS) = σ⁴ [2(n − 1) + κ(n − 1)²/n].
 */
export function divisorEcm(n: number, d: number, kappa: number): BiasVar {
  const bias = (n - 1) / d - 1;
  const variance = (2 * (n - 1) + (kappa * (n - 1) ** 2) / n) / (d * d);
  return { bias2: bias * bias, variance, ecm: bias * bias + variance };
}

/** Divisor que minimiza el ECM: n + 1 + κ(n − 1)/n. */
export const optimalDivisor = (n: number, kappa: number) => n + 1 + (kappa * (n - 1)) / n;

/* ------------------------------------------------------------------ */
/* Estadísticos de una muestra                                         */
/* ------------------------------------------------------------------ */

export const mean = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
};

/** Mediana de un vector YA ORDENADO. */
export const medianSorted = (a: ArrayLike<number>) => {
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : 0.5 * (a[n / 2 - 1] + a[n / 2]);
};

/** Media recortada de un vector YA ORDENADO: descarta ⌊αn⌋ valores por cada lado. */
export const trimmedSorted = (a: ArrayLike<number>, alpha: number) => {
  const n = a.length;
  const g = Math.min(Math.floor(alpha * n), Math.floor((n - 1) / 2));
  let s = 0;
  for (let i = g; i < n - g; i++) s += a[i];
  return s / (n - 2 * g);
};

/** Cuantil por interpolación lineal de un vector ordenado. */
export const quantileSorted = (a: ArrayLike<number>, p: number) => {
  const pos = p * (a.length - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < a.length ? a[i] * (1 - f) + a[i + 1] * f : a[a.length - 1];
};

/** Densidad empírica en nb cajas de [lo, hi): fuera de la ventana no cuenta, pero sí en el denominador. */
export function densityBins(values: ArrayLike<number>, lo: number, hi: number, nb: number): { dens: Float64Array; bw: number; outside: number } {
  const counts = new Float64Array(nb);
  const bw = (hi - lo) / nb;
  let out = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v >= lo && v < hi) counts[Math.floor((v - lo) / bw)]++;
    else out++;
  }
  const dens = counts.map((k) => k / (values.length * bw));
  return { dens, bw, outside: out / values.length };
}

/* ------------------------------------------------------------------ */
/* Varianzas asintóticas bajo una t de Student                         */
/* ------------------------------------------------------------------ */

/** Densidad de la t de Student con ν grados de libertad como cierre (la constante se calcula una vez). */
export function tPdfFn(nu: number): (x: number) => number {
  if (nu === Infinity) return phi;
  const c = Math.exp(lgam((nu + 1) / 2) - lgam(nu / 2)) / Math.sqrt(nu * Math.PI);
  return (x) => c * (1 + (x * x) / nu) ** (-(nu + 1) / 2);
}

/** Densidad de la t de Student con ν grados de libertad (ν = Infinity da la normal). */
export const tPdf = (x: number, nu: number) => tPdfFn(nu)(x);

function simpson(f: (x: number) => number, a: number, b: number, n = 240): number {
  const hh = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * hh) * (i % 2 ? 4 : 2);
  return (s * hh) / 3;
}

/** Varianza asintótica (de √n(T − θ)) de la media: ν/(ν − 2), infinita si ν ≤ 2. */
export const avMean = (nu: number) => (nu === Infinity ? 1 : nu > 2 ? nu / (nu - 2) : Infinity);

/** De la mediana: 1/(4 f(0)²). */
export const avMedian = (nu: number) => 1 / (4 * tPdf(0, nu) ** 2);

/**
 * De la media α-recortada para una ley simétrica t_ν:
 * [∫_{−ξ}^{ξ} x² f + 2αξ²] / (1 − 2α)², con ξ el cuantil 1 − α.
 */
export function avTrimmed(nu: number, alpha: number): number {
  const f = tPdfFn(nu);
  let lo = 0;
  let hi = 60;
  for (let k = 0; k < 44; k++) {
    const mid = 0.5 * (lo + hi);
    if (simpson(f, 0, mid, 160) < 0.5 - alpha) lo = mid;
    else hi = mid;
  }
  const xi = 0.5 * (lo + hi);
  const inner = 2 * simpson((x) => x * x * f(x), 0, xi);
  return (inner + 2 * alpha * xi * xi) / (1 - 2 * alpha) ** 2;
}
