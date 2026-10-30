/*
  Utilidades compartidas por los interactivos de m05-l11 (tests óptimos y la trinidad asintótica).
  Contiene: marco SVG con ejes, caminos SVG, la normal y la χ² (densidad y cola por la gamma incompleta regularizada),
  la beta incompleta (para la F), un muestreador gamma, los modelos de un parámetro de la trinidad y el algoritmo EM
  de una mezcla de dos normales con varianza común.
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

/** Porcentaje con decimales fijos (espacio fino antes de %). */
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');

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

/** Escala logarítmica en base 10 de [d0, d1] (positivos) a [p0, p1]. */
export const logScaleOf = (d0: number, d1: number, p0: number, p1: number): Scale => {
  const l0 = Math.log10(d0);
  const l1 = Math.log10(d1);
  return (v) => p2(p0 + ((Math.log10(Math.max(v, d0 * 1e-3)) - l0) / (l1 - l0)) * (p1 - p0));
};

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

/** Gamma incompleta regularizada superior Q(a, x) (serie o fracción continua, Numerical Recipes). */
export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  const gln = lgam(a);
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
    return Math.max(0, 1 - sum * Math.exp(-x + a * Math.log(x) - gln));
  }
  let b = x + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let hh = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    hh *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * hh;
}

/** Cola de la χ² con k grados de libertad: P(χ²_k > x). */
export const chi2sf = (x: number, k: number) => (x <= 0 ? 1 : gammaQ(k / 2, x / 2));

/** Densidad de la χ² con k grados de libertad. */
export const chi2pdf = (x: number, k: number) => (x <= 0 ? 0 : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lgam(k / 2)));

/** Fracción continua de la beta incompleta (Numerical Recipes, betacf). */
function betacf(a: number, b: number, x: number): number {
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < 1e-300) d = 1e-300;
  d = 1 / d;
  let hh = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    hh *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    hh *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return hh;
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Función de distribución de la F(d1, d2). */
export const fCdf = (x: number, d1: number, d2: number) => (x <= 0 ? 0 : betaInc(d1 / 2, d2 / 2, (d1 * x) / (d1 * x + d2)));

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

/** χ²_k como 2·Gamma(k/2, 1). */
export const chi2Sample = (k: number, g: Gen) => 2 * gammaSample(k / 2, g);

/* ------------------------------------------------------------------ */
/* Modelos de un parámetro para la trinidad                            */
/* ------------------------------------------------------------------ */

export type ModelKey = 'normal' | 'poisson' | 'bernoulli' | 'exponential';

export interface OneParamModel {
  label: string;
  /** símbolo del parámetro natural (TeX) y del reparametrizado */
  sym: string;
  symLog: string;
  /** dominio del parámetro natural */
  lo: number;
  hi: number;
  /** rango del deslizador del EMV y valor inicial */
  mleLo: number;
  mleHi: number;
  mle0: number;
  theta00: number;
  /** log-verosimilitud por observación (salvo constante) en el parámetro natural, dada la estadística suficiente s */
  ll: (t: number, s: number) => number;
  /** información de Fisher por observación en el parámetro natural */
  info: (t: number) => number;
  /** score por observación */
  score: (t: number, s: number) => number;
  /** EMV a partir de s, y s a partir del EMV */
  sOfMle: (m: number) => number;
  /** reparametrización ψ = g(θ), su inversa y g′(θ); null si no tiene sentido */
  g: ((t: number) => number) | null;
  gInv: ((p: number) => number) | null;
  gPrime: ((t: number) => number) | null;
}

export const MODELS: Record<ModelKey, OneParamModel> = {
  normal: {
    label: 'Normal, σ = 1',
    sym: '\\mu',
    symLog: '\\mu',
    lo: -Infinity,
    hi: Infinity,
    mleLo: -1.5,
    mleHi: 1.5,
    mle0: 0.6,
    theta00: 0,
    ll: (t, s) => -0.5 * (s - t) ** 2,
    info: () => 1,
    score: (t, s) => s - t,
    sOfMle: (m) => m,
    g: null,
    gInv: null,
    gPrime: null,
  },
  poisson: {
    label: 'Poisson',
    sym: '\\lambda',
    symLog: '\\log\\lambda',
    lo: 0,
    hi: Infinity,
    mleLo: 0.3,
    mleHi: 6,
    mle0: 2,
    theta00: 1,
    ll: (t, s) => s * Math.log(t) - t,
    info: (t) => 1 / t,
    score: (t, s) => s / t - 1,
    sOfMle: (m) => m,
    g: Math.log,
    gInv: Math.exp,
    gPrime: (t) => 1 / t,
  },
  bernoulli: {
    label: 'Bernoulli',
    sym: 'p',
    symLog: '\\operatorname{logit} p',
    lo: 0,
    hi: 1,
    mleLo: 0.05,
    mleHi: 0.95,
    mle0: 0.8,
    theta00: 0.5,
    ll: (t, s) => s * Math.log(t) + (1 - s) * Math.log(1 - t),
    info: (t) => 1 / (t * (1 - t)),
    score: (t, s) => (s - t) / (t * (1 - t)),
    sOfMle: (m) => m,
    g: (t) => Math.log(t / (1 - t)),
    gInv: (p) => 1 / (1 + Math.exp(-p)),
    gPrime: (t) => 1 / (t * (1 - t)),
  },
  exponential: {
    label: 'Exponencial',
    sym: '\\lambda',
    symLog: '\\log\\lambda',
    lo: 0,
    hi: Infinity,
    mleLo: 0.3,
    mleHi: 4,
    mle0: 2,
    theta00: 1,
    // s = media muestral; EMV = 1/s
    ll: (t, s) => Math.log(t) - t * s,
    info: (t) => 1 / (t * t),
    score: (t, s) => 1 / t - s,
    sOfMle: (m) => 1 / m,
    g: Math.log,
    gInv: Math.exp,
    gPrime: (t) => 1 / t,
  },
};

/** Los tres estadísticos para H₀: θ = θ0 con n observaciones; Wald en la escala natural o en la de ψ = g(θ). */
export function trinity(M: OneParamModel, n: number, mle: number, t0: number, logScale: boolean) {
  const s = M.sOfMle(mle);
  const lr = 2 * n * (M.ll(mle, s) - M.ll(t0, s));
  const score = (n * M.score(t0, s) ** 2) / M.info(t0);
  let wald: number;
  if (logScale && M.g && M.gPrime) {
    const d = M.g(mle) - M.g(t0);
    // I_ψ(ψ̂) = I_θ(θ̂) / g′(θ̂)²
    wald = (n * d * d * M.info(mle)) / M.gPrime(mle) ** 2;
  } else wald = n * (mle - t0) ** 2 * M.info(mle);
  return { lr: Math.max(0, lr), wald, score };
}

/* ------------------------------------------------------------------ */
/* Mezcla de dos normales con varianza común: EM                       */
/* ------------------------------------------------------------------ */

const LOG2PI = Math.log(2 * Math.PI);

export interface MixFit {
  p: number;
  m1: number;
  m2: number;
  v: number;
  ll: number;
}

/** Log-verosimilitud de la mezcla p·N(m1, v) + (1 − p)·N(m2, v) en x[from..to). */
export function mixLogLik(x: ArrayLike<number>, f: Omit<MixFit, 'll'>, from = 0, to = x.length): number {
  const lp = Math.log(f.p);
  const lq = Math.log(1 - f.p);
  let s = 0;
  for (let i = from; i < to; i++) {
    const a = lp - (0.5 * (x[i] - f.m1) ** 2) / f.v;
    const b = lq - (0.5 * (x[i] - f.m2) ** 2) / f.v;
    const mx = Math.max(a, b);
    s += mx + Math.log(Math.exp(a - mx) + Math.exp(b - mx));
  }
  return s - 0.5 * (to - from) * (LOG2PI + Math.log(f.v));
}

/** EMV de una normal en x[from..to) y su log-verosimilitud. */
export function normalFit(x: ArrayLike<number>, from = 0, to = x.length) {
  const n = to - from;
  let m = 0;
  for (let i = from; i < to; i++) m += x[i];
  m /= n;
  let v = 0;
  for (let i = from; i < to; i++) v += (x[i] - m) ** 2;
  v /= n;
  return { m, v, ll: -0.5 * n * (LOG2PI + Math.log(v) + 1) };
}

/** Cuantil empírico (tipo 7) de un vector ordenado. */
const qSorted = (s: Float64Array, q: number) => {
  const pos = (s.length - 1) * q;
  const i = Math.floor(pos);
  const fr = pos - i;
  return i + 1 < s.length ? s[i] * (1 - fr) + s[i + 1] * fr : s[i];
};

/** EM con tres arranques por cuantiles (como la celda de Python); devuelve el mejor ajuste. */
export function mixEM(x: ArrayLike<number>, from = 0, to = x.length, iters = 150): MixFit {
  const n = to - from;
  const s = Float64Array.from({ length: n }, (_, i) => x[from + i]).sort();
  const q = [0.1, 0.25, 0.4, 0.6, 0.75, 0.9].map((u) => qSorted(s, u));
  const base = normalFit(x, from, to);
  let best: MixFit | null = null;
  for (const [i, j] of [
    [1, 4],
    [0, 5],
    [2, 3],
  ]) {
    let p = 0.5;
    let m1 = q[i];
    let m2 = q[j];
    let v = base.v;
    for (let it = 0; it < iters; it++) {
      const lp = Math.log(p);
      const lq = Math.log(1 - p);
      let sr = 0;
      let s1 = 0;
      let s2 = 0;
      for (let k = from; k < to; k++) {
        const a = lp - (0.5 * (x[k] - m1) ** 2) / v;
        const b = lq - (0.5 * (x[k] - m2) ** 2) / v;
        const r = 1 / (1 + Math.exp(b - a));
        sr += r;
        s1 += r * x[k];
        s2 += (1 - r) * x[k];
      }
      const nm1 = s1 / Math.max(sr, 1e-12);
      const nm2 = s2 / Math.max(n - sr, 1e-12);
      let vv = 0;
      for (let k = from; k < to; k++) {
        const a = lp - (0.5 * (x[k] - m1) ** 2) / v;
        const b = lq - (0.5 * (x[k] - m2) ** 2) / v;
        const r = 1 / (1 + Math.exp(b - a));
        vv += r * (x[k] - nm1) ** 2 + (1 - r) * (x[k] - nm2) ** 2;
      }
      p = Math.min(1 - 1e-6, Math.max(1e-6, sr / n));
      m1 = nm1;
      m2 = nm2;
      v = Math.max(vv / n, 1e-8);
    }
    const ll = mixLogLik(x, { p, m1, m2, v }, from, to);
    if (!best || ll > best.ll) best = { p, m1, m2, v, ll };
  }
  return best!;
}
