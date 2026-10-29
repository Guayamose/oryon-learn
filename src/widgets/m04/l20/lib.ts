/*
  Utilidades compartidas por los interactivos de m04-l20 (subgaussianas, Hoeffding y Bernstein).
  Contiene: un marco SVG con ejes lineales o logarítmicos (el kit solo dibuja ejes dentro del plano), marcas, caminos,
  funciones especiales (erfc, Φ, Φ⁻¹, log Γ), las anchuras de los intervalos no asintóticos (Hoeffding, Bernstein,
  Bernstein empírico, Chernoff-KL), el catálogo de leyes de «¿Es subgaussiana?» y las simulaciones del máximo de
  gaussianas y de la cobertura. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, rng, clamp } from '@/widgets/kit';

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

/* ------------------------------------------------------------------ */
/* Escalas, marcas y formato                                           */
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

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const supNum = (k: number) =>
  (k < 0 ? '⁻' : '') +
  String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('');

/** Etiqueta de 10^k: «1», «10», «100», «1000», «0.1», «0.01» y, fuera de ese rango, «10⁵». */
export const pow10Label = (k: number) => (k >= 0 && k <= 3 ? String(10 ** k) : k < 0 && k >= -2 ? String(Number((10 ** k).toPrecision(1))) : `10${supNum(k)}`);

/** Marcas de un eje logarítmico (en unidades de log10) entre lo y hi. */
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

/** Número compacto con tres cifras significativas como mucho y signo menos tipográfico. */
export function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  let s: string;
  if (a >= 1e5 || a < 1e-3) {
    const e = Math.floor(Math.log10(a));
    const m = x / 10 ** e;
    s = `${Number(m.toPrecision(digits))}·10${supNum(e)}`;
  } else s = String(Number(x.toPrecision(digits)));
  return s.replace('-', '−');
}

/** Entero con separador de miles fino: 26 492. */
export const intFmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '∞');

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

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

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

/** Polilínea en coordenadas de datos; los puntos no finitos cortan el trazo. */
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

/** Banda entre dos curvas sobre las mismas abscisas. */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (!n) return '';
  let d = '';
  for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return d + 'Z';
}

/** Cuantil q de un vector ya ordenado (interpolación lineal). */
export function quantileSorted(a: ArrayLike<number>, q: number): number {
  const n = a.length;
  if (!n) return NaN;
  const pos = q * (n - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < n ? a[i] * (1 - f) + a[i + 1] * f : a[n - 1];
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** erfc con error relativo < 1.2e-7 (Numerical Recipes, Chebyshev). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}
export const normCdf = (z: number) => 0.5 * erfc(-z / Math.SQRT2);
export const normPdf = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** Φ⁻¹ (Acklam), error relativo ~1e-9. */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** log Γ(x) para x > 0 (Lanczos, g = 7). */
export function lnGamma(x: number): number {
  const g = 7;
  const cf = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  const xx = x - 1;
  let a = cf[0];
  const t = xx + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += cf[i] / (xx + i);
  return 0.5 * Math.log(2 * Math.PI) + (xx + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Bisección de una función creciente f en [lo, hi] para f(x) = target. */
export function bisect(f: (x: number) => number, target: number, lo: number, hi: number, iters = 70): number {
  let a = lo;
  let b = hi;
  for (let i = 0; i < iters; i++) {
    const m = 0.5 * (a + b);
    if (f(m) < target) a = m;
    else b = m;
  }
  return 0.5 * (a + b);
}

/* ------------------------------------------------------------------ */
/* Anchuras de intervalos para medias de variables en [0, 1]           */
/* ------------------------------------------------------------------ */

/** Semianchura bilateral de Hoeffding para variables en un intervalo de longitud `range`. */
export const hoeffdingHalf = (n: number, delta: number, range = 1) => range * Math.sqrt(Math.log(2 / delta) / (2 * n));

/**
 * Semianchura bilateral de Bernstein con varianza conocida σ² y |X − μ| ≤ b, en forma de cuantil (subgamma):
 * P(X̄ − μ ≥ √(2σ²L/n) + bL/(3n)) ≤ e^{−L} en cada cola, con L = log(2/δ).
 */
export function bernsteinHalf(n: number, sigma2: number, b: number, delta: number) {
  const L = Math.log(2 / delta);
  const gauss = Math.sqrt((2 * sigma2 * L) / n);
  const range = (b * L) / (3 * n);
  return { eps: gauss + range, gauss, range };
}

/** Semianchura bilateral de Bernstein empírico (Maurer y Pontil, 2009) con δ/2 por lado. */
export const empBernsteinHalf = (n: number, v: number, delta: number) => {
  const L = Math.log(4 / delta);
  return Math.sqrt((2 * v * L) / n) + (7 * L) / (3 * (n - 1));
};

/** Bernstein con la varianza muestral enchufada como si fuera la verdadera (b = 1). NO tiene garantía. */
export const pluginBernsteinHalf = (n: number, v: number, delta: number) => {
  const L = Math.log(2 / delta);
  return Math.sqrt((2 * v * L) / n) + L / (3 * n);
};

/** kl(p ‖ q) entre Bernoulli. */
export function klBern(p: number, q: number): number {
  const e = 1e-15;
  const qq = Math.min(1 - e, Math.max(e, q));
  let s = 0;
  if (p > 0) s += p * Math.log(p / qq);
  if (p < 1) s += (1 - p) * Math.log((1 - p) / (1 - qq));
  return s;
}

/** Intervalo de Chernoff-KL: {q : kl(p̂ ‖ q) ≤ c}, por bisección a cada lado de p̂. */
export function klInterval(ph: number, c: number): [number, number] {
  let a = ph;
  let b = 1;
  for (let i = 0; i < 50; i++) {
    const m = 0.5 * (a + b);
    if (klBern(ph, m) <= c) a = m;
    else b = m;
  }
  const hi = a;
  a = 0;
  b = ph;
  for (let i = 0; i < 50; i++) {
    const m = 0.5 * (a + b);
    if (klBern(ph, m) <= c) b = m;
    else a = m;
  }
  return [b, hi];
}

/** Desviaciones de Chernoff-KL alrededor de la media verdadera p: ε± con kl(p ± ε ‖ p) = L/n. */
export function klDeviations(p: number, n: number, delta: number): [number, number] {
  const c = Math.log(2 / delta) / n;
  const up = klBern(1, p) <= c ? 1 - p : bisect((x) => klBern(p + x, p), c, 0, 1 - p);
  const down = klBern(0, p) <= c ? p : bisect((x) => klBern(p - x, p), c, 0, p);
  return [down, up];
}

/* ------------------------------------------------------------------ */
/* «¿Es subgaussiana?»: seis leyes centradas y de varianza 1            */
/* ------------------------------------------------------------------ */

export type LawKey = 'rad' | 'unif' | 'normal' | 'bern' | 'exp' | 't5';

export interface Law {
  label: string;
  /** log E e^{λX}; Infinity si no existe */
  logMgf: (lam: number) => number;
  /** P(|X| > t) */
  tail: (t: number) => number;
  /** ‖X‖_p = (E|X|^p)^{1/p}; Infinity si no existe */
  lp: (p: number) => number;
  /** E e^{s X²} (s > 0) */
  mgfSq: (s: number) => number;
  /** E e^{s |X|} (s > 0) */
  mgfAbs: (s: number) => number;
}

const SQ3 = Math.sqrt(3);
const logCosh = (x: number) => Math.abs(x) + Math.log1p(Math.exp(-2 * Math.abs(x))) - Math.LN2;

/** Simpson en [a, b] con n subintervalos (par). */
export function simpson(f: (x: number) => number, a: number, b: number, n = 400): number {
  const hh = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * hh);
  return (s * hh) / 3;
}

/** CDF de la t de Student con 5 grados (forma cerrada para ν impar). */
const t5Cdf = (t: number) => {
  const th = Math.atan(t / Math.sqrt(5));
  const c = Math.cos(th);
  return 0.5 + (th + Math.sin(th) * c * (1 + (2 / 3) * c * c)) / Math.PI;
};

export function makeLaw(key: LawKey, q = 0.1): Law {
  switch (key) {
    case 'rad':
      return {
        label: 'Rademacher',
        logMgf: logCosh,
        tail: (t) => (t < 1 ? 1 : 0),
        lp: () => 1,
        mgfSq: (s) => Math.exp(s),
        mgfAbs: (s) => Math.exp(s),
      };
    case 'unif':
      return {
        label: 'Uniforme',
        logMgf: (l) => {
          const x = SQ3 * Math.abs(l);
          return x < 1e-6 ? (x * x) / 6 : x + Math.log1p(-Math.exp(-2 * x)) - Math.LN2 - Math.log(x);
        },
        tail: (t) => Math.max(0, 1 - t / SQ3),
        lp: (p) => SQ3 / (p + 1) ** (1 / p),
        mgfSq: (s) => simpson((x) => Math.exp(s * x * x), 0, SQ3, 200) / SQ3,
        mgfAbs: (s) => (s < 1e-9 ? 1 : Math.expm1(s * SQ3) / (s * SQ3)),
      };
    case 'normal':
      return {
        label: 'Gaussiana',
        logMgf: (l) => (l * l) / 2,
        tail: (t) => erfc(t / Math.SQRT2),
        lp: (p) => Math.exp((0.5 * p * Math.LN2 + lnGamma((p + 1) / 2) - 0.5 * Math.log(Math.PI)) / p),
        mgfSq: (s) => (s < 0.5 ? 1 / Math.sqrt(1 - 2 * s) : Infinity),
        mgfAbs: (s) => 2 * Math.exp((s * s) / 2) * normCdf(s),
      };
    case 'bern': {
      const sd = Math.sqrt(q * (1 - q));
      const hi = (1 - q) / sd;
      const lo = q / sd;
      return {
        label: `Bernoulli(${q}) tipificada`,
        logMgf: (l) => {
          // log((1−q) e^{−λ lo} + q e^{λ hi}) de forma estable
          const a = Math.log(1 - q) - l * lo;
          const b = Math.log(q) + l * hi;
          const m = Math.max(a, b);
          return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
        },
        tail: (t) => (t < hi ? q : 0) + (t < lo ? 1 - q : 0),
        lp: (p) => (q * hi ** p + (1 - q) * lo ** p) ** (1 / p),
        mgfSq: (s) => q * Math.exp(s * hi * hi) + (1 - q) * Math.exp(s * lo * lo),
        mgfAbs: (s) => q * Math.exp(s * hi) + (1 - q) * Math.exp(s * lo),
      };
    }
    case 'exp':
      return {
        label: 'Exponencial − 1',
        logMgf: (l) => (l < 1 ? -l - Math.log1p(-l) : Infinity),
        tail: (t) => Math.exp(-1 - t) + (t < 1 ? 1 - Math.exp(t - 1) : 0),
        lp: (p) => {
          // E|X − 1|^p = e^{-1} (∫_0^1 u^p e^u du + Γ(p + 1))
          const i1 = simpson((u) => u ** p * Math.exp(u), 0, 1, 200);
          return Math.exp((Math.log(i1 + Math.exp(lnGamma(p + 1))) - 1) / p);
        },
        mgfSq: () => Infinity,
        mgfAbs: (s) => (s < 1 ? (Math.exp(s) * (1 - Math.exp(-(1 + s)))) / (1 + s) + Math.exp(-1) / (1 - s) : Infinity),
      };
    case 't5':
    default: {
      const k = Math.sqrt(5 / 3);
      return {
        label: 't de Student (5) tipificada',
        logMgf: (l) => (Math.abs(l) < 1e-12 ? 0 : Infinity),
        tail: (t) => 2 * (1 - t5Cdf(t * k)),
        // E|T|^p para T ~ t5 reescalada a varianza 1: 3^{p/2} Γ((p+1)/2) Γ((5−p)/2) / (√π Γ(5/2))
        lp: (p) => (p < 5 ? Math.exp((0.5 * p * Math.log(3) + lnGamma((p + 1) / 2) + lnGamma((5 - p) / 2) - 0.5 * Math.log(Math.PI) - lnGamma(2.5)) / p) : Infinity),
        mgfSq: () => Infinity,
        mgfAbs: () => Infinity,
      };
    }
  }
}

/** Proxy de varianza óptimo σ²_opt = sup_λ 2 log E e^{λX} / λ² (sobre una rejilla densa). */
export function sigmaOpt(law: Law): number {
  let best = 0;
  for (let i = 1; i <= 1600; i++) {
    const l = (i / 1600) * 40;
    for (const s of [1, -1]) {
      const v = (2 * law.logMgf(s * l)) / (l * l);
      if (!Number.isFinite(v)) return Infinity;
      if (v > best) best = v;
    }
  }
  return best;
}

/** Norma de Orlicz: ψ₂ si `which = 2` (E e^{X²/t²} ≤ 2), ψ₁ si `which = 1` (E e^{|X|/t} ≤ 2). */
export function orliczNorm(law: Law, which: 1 | 2): number {
  const f = which === 2 ? law.mgfSq : law.mgfAbs;
  // s = 1/t² o 1/t; si incluso s muy pequeño da ∞, la norma es infinita
  if (!Number.isFinite(f(1e-4))) return Infinity;
  let hi = 1e-4;
  while (hi < 1e4 && Number.isFinite(f(hi)) && f(hi) < 2) hi *= 2;
  const g = (s: number) => {
    const v = f(s);
    return Number.isFinite(v) ? v : 1e300;
  };
  const s = bisect(g, 2, hi / 2 > 1e-4 ? hi / 2 : 0, hi);
  return which === 2 ? 1 / Math.sqrt(s) : 1 / s;
}

/* ------------------------------------------------------------------ */
/* El máximo de n gaussianas                                           */
/* ------------------------------------------------------------------ */

export const MAX_N = 100000;
export const MAX_REPS = 100;

/** Puntos de control: 10 por década de 1 a 10⁵ (enteros sin repetir). */
export const MAX_CPS: number[] = (() => {
  const out: number[] = [];
  for (let i = 0; i <= 50; i++) {
    const v = Math.round(10 ** (i / 10));
    if (!out.length || v > out[out.length - 1]) out.push(v);
  }
  return out;
})();

/**
 * Máximos acumulados en los puntos de control, para MAX_REPS réplicas.
 * mode 'iid': X_i = Z_i. mode 'window': X_i = (Z_i + … + Z_{i+w−1}) / √w (medias móviles, correlación 1 − |i − j|/w).
 * Devuelve también Z₀ de cada réplica, con el que se construye el caso equicorrelacionado sin volver a simular.
 */
export function simulateMax(mode: 'iid' | 'window', w: number, seed: number): { max: Float64Array[]; z0: Float64Array } {
  const C = MAX_CPS.length;
  const max = MAX_CPS.map(() => new Float64Array(MAX_REPS));
  const z0 = new Float64Array(MAX_REPS);
  const buf = new Float64Array(Math.max(1, w));
  for (let r = 0; r < MAX_REPS; r++) {
    const g = rng(seed * 1000 + r + 1);
    z0[r] = g.normal();
    let m = -Infinity;
    let c = 0;
    if (mode === 'iid') {
      for (let i = 1; i <= MAX_N; i++) {
        const x = g.normal();
        if (x > m) m = x;
        if (i === MAX_CPS[c]) {
          max[c][r] = m;
          c++;
          if (c >= C) break;
        }
      }
    } else {
      let s = 0;
      for (let j = 0; j < w; j++) {
        buf[j] = g.normal();
        s += buf[j];
      }
      const k = 1 / Math.sqrt(w);
      let pos = 0;
      for (let i = 1; i <= MAX_N; i++) {
        const x = s * k;
        if (x > m) m = x;
        if (i === MAX_CPS[c]) {
          max[c][r] = m;
          c++;
          if (c >= C) break;
        }
        const z = g.normal();
        s += z - buf[pos];
        buf[pos] = z;
        pos = (pos + 1) % w;
      }
    }
  }
  return { max, z0 };
}

/** E[max de n gaussianas estándar independientes] por cuadratura: ∫ x n φ(x) Φ(x)^{n−1} dx. */
export function expectedMaxIid(n: number): number {
  if (n <= 1) return 0;
  const a = -7;
  const b = 8;
  const N = 1500;
  const hh = (b - a) / N;
  let s = 0;
  for (let i = 0; i <= N; i++) {
    const x = a + i * hh;
    const F = normCdf(x);
    const f = x * n * normPdf(x) * (F > 0 ? Math.exp((n - 1) * Math.log(F)) : 0);
    s += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * f;
  }
  return (s * hh) / 3;
}
