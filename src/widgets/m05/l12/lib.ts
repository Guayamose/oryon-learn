/*
  Utilidades compartidas por los interactivos de m05-l12 (potencia, tamaño del efecto y tamaño muestral).
  Contiene: estilos y formato, un marco SVG con ejes (el kit solo dibuja ejes dentro del plano), caminos SVG,
  la normal estándar y su inversa, log Γ, un muestreador gamma, y la distribución t no central por cuadratura
  (T = (Z + λ)/S con S = √(χ²_ν/ν), integrando sobre S), con la que se calculan la potencia exacta del test t,
  su cuantil crítico y el tamaño muestral exacto. También el retrodiseño de Gelman y Carlin (tipo S y M) y el
  tamaño muestral de dos proporciones.
  Todo es determinista (semillas) y sin dependencias fuera del kit.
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

/** Entero con separador de miles (espacio fino sin salto). */
export const thousands = (x: number) => {
  if (!Number.isFinite(x)) return 'no definido';
  const s = String(Math.round(x));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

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

/** Marcas de una escala logarítmica (1, 2, 5 por década); `labelAll` etiqueta también el 2 y el 5. */
export function logTicks(lo: number, hi: number, fmt: (v: number) => string = fmtTick, labelAll = false): Tick[] {
  const out: Tick[] = [];
  const e0 = Math.floor(Math.log10(lo));
  const e1 = Math.ceil(Math.log10(hi));
  for (let e = e0; e <= e1; e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v < lo * 0.9999 || v > hi * 1.0001) continue;
      out.push({ v, label: m === 1 || labelAll ? fmt(v) : undefined, minor: m !== 1 });
    }
  }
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
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', touchAction: svgProps ? 'pan-y' : 'auto' }, ...(svgProps ?? {}) },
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

/** Área bajo y = f(x) entre xa y xb, cerrada sobre y = 0, recortada a [xa, xb]. */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, xa: number, xb: number, sx: Scale, sy: Scale): string {
  let d = '';
  let first = -1;
  let last = -1;
  for (let i = 0; i < xs.length; i++) {
    if (xs[i] < xa || xs[i] > xb) continue;
    if (first < 0) first = i;
    last = i;
    d += `${d ? 'L' : 'M'}${sx(xs[i])},${cy(sy(ys[i]))}`;
  }
  if (first < 0) return '';
  return `${d}L${sx(xs[last])},${sy(0)}L${sx(xs[first])},${sy(0)}Z`;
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

/** Gamma(shape, 1) por Marsaglia y Tsang (shape ≥ 1; con el truco de potenciar para shape < 1). */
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

/* ------------------------------------------------------------------ */
/* Potencia del test z                                                 */
/* ------------------------------------------------------------------ */

/** Potencia del test z bilateral con parámetro de no centralidad λ = √n·δ/σ: Φ(λ − z) + Φ(−λ − z). */
export function powerZ(lam: number, alpha: number): number {
  const z = PhiInv(1 - alpha / 2);
  return Phi(lam - z) + Phi(-lam - z);
}

/** Tamaño muestral por grupo (dos muestras, aproximación normal) para el efecto estandarizado d. */
export function nZTwoSample(d: number, alpha: number, power: number): number {
  const s = PhiInv(1 - alpha / 2) + PhiInv(power);
  return (2 * s * s) / (d * d);
}

/** Tamaño muestral por grupo para comparar dos proporciones p1 y p2 (aproximación normal con varianzas separadas). */
export function nTwoProportions(p1: number, p2v: number, alpha: number, power: number): number {
  const za = PhiInv(1 - alpha / 2);
  const zb = PhiInv(power);
  const pb = (p1 + p2v) / 2;
  const num = za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(p1 * (1 - p1) + p2v * (1 - p2v));
  return (num * num) / ((p2v - p1) * (p2v - p1));
}

/* ------------------------------------------------------------------ */
/* La t no central por cuadratura                                      */
/* ------------------------------------------------------------------ */

interface SGrid {
  s: Float64Array;
  w: Float64Array;
}
const gridCache = new Map<number, SGrid>();

/** Nodos y pesos (Simpson) de la densidad de S = √(χ²_ν/ν). */
function sGrid(nu: number): SGrid {
  const hit = gridCache.get(nu);
  if (hit) return hit;
  const sd = 1 / Math.sqrt(2 * nu);
  const lo = Math.max(1e-6, 1 - 10 * sd);
  const hi = 1 + 12 * sd;
  const N = 400;
  const dx = (hi - lo) / N;
  const s = new Float64Array(N + 1);
  const w = new Float64Array(N + 1);
  const c0 = Math.LN2 + (nu / 2) * Math.log(nu / 2) - lgam(nu / 2);
  let tot = 0;
  for (let i = 0; i <= N; i++) {
    const x = lo + i * dx;
    s[i] = x;
    const f = Math.exp(c0 + (nu - 1) * Math.log(x) - (nu * x * x) / 2);
    const simpson = i === 0 || i === N ? 1 : i % 2 ? 4 : 2;
    w[i] = (f * simpson * dx) / 3;
    tot += w[i];
  }
  for (let i = 0; i <= N; i++) w[i] /= tot; // renormaliza (cola recortada)
  const g = { s, w };
  gridCache.set(nu, g);
  return g;
}

/** P(T ≤ t) para T ~ t_ν(λ): E[Φ(tS − λ)]. */
export function nctCdf(t: number, nu: number, lam: number): number {
  const { s, w } = sGrid(nu);
  let a = 0;
  for (let i = 0; i < s.length; i++) a += w[i] * Phi(t * s[i] - lam);
  return a;
}

/** Densidad de T ~ t_ν(λ) en t: E[S·φ(tS − λ)]. */
export function nctPdf(t: number, nu: number, lam: number): number {
  const { s, w } = sGrid(nu);
  let a = 0;
  for (let i = 0; i < s.length; i++) a += w[i] * s[i] * phi(t * s[i] - lam);
  return a;
}

const qCache = new Map<string, number>();

/** Cuantil de la t de Student central de ν grados de libertad. */
export function tQuantile(p: number, nu: number): number {
  const key = `${nu}|${p}`;
  const hit = qCache.get(key);
  if (hit !== undefined) return hit;
  let lo = 0;
  let hi = 60;
  if (p < 0.5) return -tQuantile(1 - p, nu);
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (nctCdf(mid, nu, 0) < p) lo = mid;
    else hi = mid;
  }
  const q = (lo + hi) / 2;
  qCache.set(key, q);
  return q;
}

/** Potencia exacta del test t bilateral de nivel α con ν grados de libertad y no centralidad λ. */
export function powerT(lam: number, nu: number, alpha: number): number {
  const c = tQuantile(1 - alpha / 2, nu);
  return 1 - nctCdf(c, nu, lam) + nctCdf(-c, nu, lam);
}

/** Potencia del test t de dos muestras con n por grupo, diferencia real δ y desviación σ. */
export function powerT2(delta: number, sigma: number, n: number, alpha: number): number {
  const lam = (delta / sigma) * Math.sqrt(n / 2);
  return powerT(lam, 2 * n - 2, alpha);
}

/** Menor n entero por grupo con potencia ≥ objetivo en el test t de dos muestras (d = δ/σ). */
export function nExactT2(d: number, alpha: number, power: number): number {
  let n = Math.max(2, Math.floor(nZTwoSample(d, alpha, power)) - 2);
  for (let guard = 0; guard < 400; guard++) {
    if (powerT(d * Math.sqrt(n / 2), 2 * n - 2, alpha) >= power) return n;
    n++;
  }
  return n;
}

/** Efecto mínimo detectable (en unidades de σ) del test t de dos muestras con n por grupo: bisección sobre la potencia. */
export function mdeT2(n: number, alpha: number, power: number): number {
  const nu = 2 * n - 2;
  const k = Math.sqrt(n / 2);
  let lo = 0;
  let hi = 12 / k + 3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (powerT(mid * k, nu, alpha) < power) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ */
/* Retrodiseño de Gelman y Carlin (tipo S y tipo M, aproximación normal) */
/* ------------------------------------------------------------------ */

export interface Retro {
  power: number;
  typeS: number;
  exaggeration: number;
}

/** Dado un efecto real θ > 0 y un error estándar s, con estimador D ~ N(θ, s²) y test bilateral de nivel α. */
export function retrodesign(theta: number, s: number, alpha: number): Retro {
  const z = PhiInv(1 - alpha / 2);
  const lam = theta / s;
  const upper = 1 - Phi(z - lam);
  const lower = Phi(-z - lam);
  const power = upper + lower;
  const typeS = lower / power;
  const num = lam * upper + phi(z - lam) - lam * lower + phi(z + lam);
  return { power, typeS, exaggeration: num / (lam * power) };
}
