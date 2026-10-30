/*
  Utilidades compartidas por los interactivos de m05-l10 (contrastes de hipótesis y valores p).
  Contiene: marco SVG con ejes, caminos (línea, área, histograma), normal estándar y su inversa, función beta
  incompleta regularizada (para la binomial exacta y Clopper-Pearson), los tres tests de una proporción (Wald, score,
  exacto) con sus intervalos directos, y formato numérico.
  Todo es determinista y sin dependencias fuera del kit.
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

/** Valor p legible: 0.0312, «< 0.0001». */
export const pfmt = (p: number) => (!Number.isFinite(p) ? 'no definido' : p < 1e-4 ? '< 0.0001' : p < 0.001 ? p.toFixed(4) : p < 0.1 ? p.toFixed(3) : p.toFixed(2));

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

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

/** Área bajo la curva y(x) entre las abscisas a y b (incluidas), cerrada sobre la base y = 0. */
export function areaUnder(f: (x: number) => number, a: number, b: number, sx: Scale, sy: Scale, steps = 80): string {
  if (!(b > a)) return '';
  let d = `M${sx(a)},${sy(0)}`;
  for (let i = 0; i <= steps; i++) {
    const x = a + ((b - a) * i) / steps;
    d += `L${sx(x)},${cy(sy(f(x)))}`;
  }
  return d + `L${sx(b)},${sy(0)}Z`;
}

/** Histograma en escalera cerrado sobre la base y = 0 (densidad por bin). */
export function histPath(dens: ArrayLike<number>, lo: number, bw: number, sx: Scale, sy: Scale): string {
  if (!dens.length) return '';
  let d = `M${sx(lo)},${sy(0)}`;
  for (let i = 0; i < dens.length; i++) {
    const y = cy(sy(dens[i]));
    d += `L${sx(lo + i * bw)},${y}L${sx(lo + (i + 1) * bw)},${y}`;
  }
  return d + `L${sx(lo + dens.length * bw)},${sy(0)}Z`;
}

/* ------------------------------------------------------------------ */
/* Normal                                                              */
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
/** Cola superior 1 − Φ(x), precisa en la cola. */
export const Qn = (x: number) => 0.5 * erfc(x / Math.SQRT2);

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

/* ------------------------------------------------------------------ */
/* Beta incompleta y binomial exacta                                   */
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
    if (Math.abs(del - 1) < 3e-14) break;
  }
  return hh;
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaI(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** P(X ≥ k) para X ~ Bin(n, p). */
export function binomSf(k: number, n: number, p: number): number {
  if (k <= 0) return 1;
  if (k > n) return 0;
  return betaI(p, k, n - k + 1);
}

/** P(X ≤ k) para X ~ Bin(n, p). */
export function binomCdf(k: number, n: number, p: number): number {
  if (k < 0) return 0;
  if (k >= n) return 1;
  return betaI(1 - p, n - k, k + 1);
}

/** P(X = k) para X ~ Bin(n, p). */
export function binomPmf(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

/** Cuantil de la beta(a, b) por bisección. */
export function betaInv(q: number, a: number, b: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (betaI(mid, a, b) < q) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Cola superior P(T ≥ t) de una t de Student con df grados de libertad. */
export function tSf(t: number, df: number): number {
  const tail = 0.5 * betaI(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? tail : 1 - tail;
}

/** Cuantil superior: el t con P(T ≥ t) = q. */
export function tUpper(q: number, df: number): number {
  let lo = -1e4;
  let hi = 1e4;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (tSf(mid, df) > q) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ */
/* Tres contrastes bilaterales de una proporción y sus intervalos      */
/* ------------------------------------------------------------------ */

export type PropTest = 'wald' | 'score' | 'exact';

/** Valor p bilateral de H0: π = p0 con x éxitos de n, según el contraste. */
export function propPValue(test: PropTest, x: number, n: number, p0: number): number {
  const ph = x / n;
  if (test === 'wald') {
    const se = Math.sqrt((ph * (1 - ph)) / n);
    if (se === 0) return Math.abs(p0 - ph) < 1e-12 ? 1 : 0;
    return 2 * Qn(Math.abs(ph - p0) / se);
  }
  if (test === 'score') {
    if (p0 <= 0 || p0 >= 1) return Math.abs(p0 - ph) < 1e-12 ? 1 : 0;
    return 2 * Qn(Math.abs(ph - p0) / Math.sqrt((p0 * (1 - p0)) / n));
  }
  // exacto de colas iguales: duplica la cola más pequeña
  const lower = binomCdf(x, n, p0);
  const upper = binomSf(x, n, p0);
  return Math.min(1, 2 * Math.min(lower, upper));
}

/** Intervalo «directo» (fórmula cerrada o cuantiles beta) de cada contraste, al nivel 1 − α. */
export function propInterval(test: PropTest, x: number, n: number, alpha: number): [number, number] {
  const ph = x / n;
  const z = PhiInv(1 - alpha / 2);
  if (test === 'wald') {
    const hw = z * Math.sqrt((ph * (1 - ph)) / n);
    return [ph - hw, ph + hw];
  }
  if (test === 'score') {
    const z2 = z * z;
    const centre = (ph + z2 / (2 * n)) / (1 + z2 / n);
    const hw = (z / (1 + z2 / n)) * Math.sqrt((ph * (1 - ph)) / n + z2 / (4 * n * n));
    return [centre - hw, centre + hw];
  }
  const lo = x === 0 ? 0 : betaInv(alpha / 2, x, n - x + 1);
  const hi = x === n ? 1 : betaInv(1 - alpha / 2, x + 1, n - x);
  return [lo, hi];
}
