/*
  Utilidades compartidas por los interactivos de m04-l19 (método de Chernoff y grandes desviaciones).
  Contiene: un marco SVG con ejes lineales o logarítmicos, marcas, caminos SVG, formato científico, y las funciones
  numéricas que necesitan los interactivos: logaritmo de la gamma, colas exactas (en logaritmos) de binomial, Poisson,
  Erlang y normal, divergencia de Kullback-Leibler de Bernoulli y las cumulantes con su transformada de Legendre.
  Todo es determinista y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, r2, num, rng, clamp, range, pct } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Colores y estilos comunes                                           */
/* ------------------------------------------------------------------ */

export const COL = {
  exact: 'var(--ink)',
  markov: 'var(--viz-4)',
  cheb: 'var(--viz-2)',
  chernoff: 'var(--viz-1)',
  clt: 'var(--viz-5)',
  hoeffding: 'var(--viz-3)',
  tilt: 'var(--viz-7)',
  warn: 'var(--viz-8)',
};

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
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const supNum = (k: number) =>
  (k < 0 ? '⁻' : '') +
  String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('');

/** Notación científica compacta con signo menos tipográfico: 2.06×10⁻⁷; los valores en [0.001, 1000) van en decimal. */
export function sci(x: number, digits = 2): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const ax = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (ax >= 0.001 && ax < 1000) {
    const s = Number(ax.toPrecision(digits + 1)).toString();
    return sign + s;
  }
  let e = Math.floor(Math.log10(ax));
  let m = ax / 10 ** e;
  if (Number(m.toFixed(digits - 1)) >= 10) {
    m /= 10;
    e += 1;
  }
  return `${sign}${m.toFixed(digits - 1)}×10${supNum(e)}`;
}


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

/** Etiqueta de 10^k. */
export const pow10Label = (k: number) => (k === 0 ? '1' : k === 1 ? '10' : `10${supNum(k)}`);

/** Marcas de un eje en unidades de log10: una por cada `step` décadas (y menores en 2..9 si step = 1 y se piden). */
export function logTicks(lo: number, hi: number, step = 1, minor = false): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.ceil(lo - 1e-9); k <= hi + 1e-9; k++) {
    if (k % step === 0 || k === 0) out.push({ v: k, label: pow10Label(k) });
  }
  if (minor)
    for (let k = Math.floor(lo); k <= Math.ceil(hi); k++)
      for (let m = 2; m <= 9; m++) {
        const v = k + Math.log10(m);
        if (v > lo && v < hi) out.push({ v, minor: true });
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

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior, y `overlay` se dibuja encima sin recortar. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%', touchAction: 'pan-y' } },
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

/** Región entre una curva y la línea base `y0` (en datos). */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, y0: number, sx: Scale, sy: Scale): string {
  const n = xs.length;
  let d = '';
  let first = -1;
  let last = -1;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(ys[i])) continue;
    if (first < 0) first = i;
    last = i;
    d += `${d ? 'L' : 'M'}${sx(xs[i])},${cy(sy(ys[i]))}`;
  }
  if (first < 0) return '';
  return `${d}L${sx(xs[last])},${sy(y0)}L${sx(xs[first])},${sy(y0)}Z`;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

const LANCZOS = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

/** ln Γ(x) para x > 0 (Lanczos, error relativo ~1e-15). */
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  const xx = x - 1;
  let a = 0.99999999999980993;
  const t = xx + 7.5;
  for (let i = 0; i < 8; i++) a += LANCZOS[i] / (xx + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (xx + 0.5) * Math.log(t) - t + Math.log(a);
}

const LF: number[] = [0];
/** ln(k!) con tabla incremental. */
export function lfact(k: number): number {
  while (LF.length <= k) LF.push(LF[LF.length - 1] + Math.log(LF.length));
  return LF[k];
}

export function logSumExp(a: ArrayLike<number>): number {
  let m = -Infinity;
  for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i];
  if (m === -Infinity) return -Infinity;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.exp(a[i] - m);
  return m + Math.log(s);
}

/** ln P(Z ≥ z) de una normal estándar: serie para |z| pequeño, fracción continua para z grande. */
export function logNormSf(z: number): number {
  if (z < -8) return Math.log1p(-Math.exp(logNormSf(-z)));
  if (z < 2) {
    // 1 − Φ(z) = 1/2 − (1/2) erf(z/√2); erf por su serie de Maclaurin
    const x = z / Math.SQRT2;
    let term = x;
    let sum = x;
    for (let n = 1; n < 60; n++) {
      term *= (-x * x) / n;
      sum += term / (2 * n + 1);
    }
    const erf = (2 / Math.sqrt(Math.PI)) * sum;
    return Math.log(0.5 - 0.5 * erf);
  }
  // fracción continua de Laplace: Φ̄(z) = φ(z) / (z + 1/(z + 2/(z + 3/(z + …))))
  let f = z;
  for (let k = 80; k >= 1; k--) f = z + k / f;
  return -0.5 * z * z - 0.5 * Math.log(2 * Math.PI) - Math.log(f);
}
export const normSf = (z: number) => Math.exp(logNormSf(z));

/* ------------------------------------------------------------------ */
/* Colas exactas (en logaritmos)                                       */
/* ------------------------------------------------------------------ */

/** Vector tail[k] = ln P(S ≥ k) para S ~ Binomial(n, p), k = 0..n+1 (tail[n+1] = −∞). */
export function binomLogTail(n: number, p: number): Float64Array {
  const t = new Float64Array(n + 2).fill(-Infinity);
  const lp = Math.log(p);
  const lq = Math.log1p(-p);
  let acc = -Infinity;
  for (let k = n; k >= 0; k--) {
    const lpmf = lfact(n) - lfact(k) - lfact(n - k) + k * lp + (n - k) * lq;
    acc = acc === -Infinity ? lpmf : Math.max(acc, lpmf) + Math.log1p(Math.exp(-Math.abs(acc - lpmf)));
    t[k] = acc;
  }
  return t;
}

/** Vector tail[k] = ln P(N ≥ k) para N ~ Poisson(m), k = 0..K (con la cola más allá de K ya despreciable). */
export function poisLogTail(m: number, K: number): Float64Array {
  const t = new Float64Array(K + 2).fill(-Infinity);
  const lm = Math.log(m);
  // la cola total en K+1 se aproxima por la serie hasta K + 80 términos
  let acc = -Infinity;
  for (let k = K + 80; k >= 0; k--) {
    const lpmf = -m + k * lm - lfact(k);
    acc = acc === -Infinity ? lpmf : Math.max(acc, lpmf) + Math.log1p(Math.exp(-Math.abs(acc - lpmf)));
    if (k <= K + 1) t[k] = acc;
  }
  return t;
}

/** ln P(Gamma(n, 1) ≥ t) = ln P(Poisson(t) ≤ n − 1), para n entero ≥ 1 y t > 0. */
export function erlangLogTail(n: number, t: number): number {
  if (t <= 0) return 0;
  const lt = Math.log(t);
  const terms = new Float64Array(n);
  for (let j = 0; j < n; j++) terms[j] = -t + j * lt - lfact(j);
  return Math.min(0, logSumExp(terms));
}

/* ------------------------------------------------------------------ */
/* Divergencia KL de Bernoulli y cumulantes                            */
/* ------------------------------------------------------------------ */

/** KL(Bern(a) ‖ Bern(p)) en nats, con los límites a = 0 y a = 1. */
export function klBern(a: number, p: number): number {
  if (a <= 0) return -Math.log1p(-p);
  if (a >= 1) return -Math.log(p);
  return a * Math.log(a / p) + (1 - a) * Math.log((1 - a) / (1 - p));
}

export type LawKey = 'bern' | 'pois' | 'norm' | 'exp' | 'rad' | 'pareto';

export interface Cgf {
  key: LawKey;
  label: string;
  /** media y varianza de X */
  mean: number;
  variance: number;
  /** ψ(λ) = ln E e^{λX}; +∞ fuera del dominio */
  psi: (l: number) => number;
  /** ψ'(λ) */
  dpsi: (l: number) => number;
  /** λ óptimo para el umbral t (solución de ψ'(λ) = t), o null si no existe en el interior */
  lamStar: (t: number) => number | null;
  /** extremo derecho del dominio de ψ (∞ si es toda la recta; 0 si ψ = ∞ para λ > 0) */
  lamMax: number;
  /** intervalo de λ en el deslizador */
  lamRange: [number, number];
  /** intervalo de t en el deslizador */
  tRange: [number, number];
  /** t por defecto */
  tDefault: number;
  /** fórmulas */
  psiTex: string;
  rateTex: string;
  meanText: string;
}

const P_BERN = 0.3;
const MU_POIS = 2;
const ALPHA_PARETO = 3;

export const CGF: Record<LawKey, Cgf> = {
  bern: {
    key: 'bern',
    label: 'Bernoulli(0.3)',
    mean: P_BERN,
    variance: P_BERN * (1 - P_BERN),
    psi: (l) => (l > 30 ? l + Math.log(P_BERN) : Math.log(1 - P_BERN + P_BERN * Math.exp(l))),
    dpsi: (l) => (P_BERN * Math.exp(l)) / (1 - P_BERN + P_BERN * Math.exp(l)),
    lamStar: (t) => (t > 0 && t < 1 ? Math.log((t * (1 - P_BERN)) / (P_BERN * (1 - t))) : null),
    lamMax: Infinity,
    lamRange: [0, 6],
    tRange: [0.31, 0.97],
    tDefault: 0.6,
    psiTex: String.raw`\psi(\lambda) = \ln(1 - p + p e^{\lambda})`,
    rateTex: String.raw`I(t) = t \ln\frac{t}{p} + (1-t)\ln\frac{1-t}{1-p}`,
    meanText: '0.3',
  },
  pois: {
    key: 'pois',
    label: 'Poisson(2)',
    mean: MU_POIS,
    variance: MU_POIS,
    psi: (l) => MU_POIS * (Math.exp(l) - 1),
    dpsi: (l) => MU_POIS * Math.exp(l),
    lamStar: (t) => (t > 0 ? Math.log(t / MU_POIS) : null),
    lamMax: Infinity,
    lamRange: [0, 3],
    tRange: [2.05, 9],
    tDefault: 5,
    psiTex: String.raw`\psi(\lambda) = \mu(e^{\lambda} - 1)`,
    rateTex: String.raw`I(t) = t\ln\frac{t}{\mu} - t + \mu`,
    meanText: '2',
  },
  norm: {
    key: 'norm',
    label: 'Normal(0, 1)',
    mean: 0,
    variance: 1,
    psi: (l) => (l * l) / 2,
    dpsi: (l) => l,
    lamStar: (t) => t,
    lamMax: Infinity,
    lamRange: [0, 4],
    tRange: [0.05, 3.5],
    tDefault: 1.5,
    psiTex: String.raw`\psi(\lambda) = \lambda^2/2`,
    rateTex: String.raw`I(t) = t^2/2`,
    meanText: '0',
  },
  exp: {
    key: 'exp',
    label: 'Exponencial(1)',
    mean: 1,
    variance: 1,
    psi: (l) => (l < 1 ? -Math.log1p(-l) : Infinity),
    dpsi: (l) => (l < 1 ? 1 / (1 - l) : Infinity),
    lamStar: (t) => (t > 0 ? 1 - 1 / t : null),
    lamMax: 1,
    lamRange: [0, 0.98],
    tRange: [1.05, 5],
    tDefault: 3,
    psiTex: String.raw`\psi(\lambda) = -\ln(1-\lambda),\ \lambda<1`,
    rateTex: String.raw`I(t) = t - 1 - \ln t`,
    meanText: '1',
  },
  rad: {
    key: 'rad',
    label: 'Rademacher (±1)',
    mean: 0,
    variance: 1,
    psi: (l) => Math.log(Math.cosh(l)),
    dpsi: (l) => Math.tanh(l),
    lamStar: (t) => (t > -1 && t < 1 ? Math.atanh(t) : null),
    lamMax: Infinity,
    lamRange: [0, 4],
    tRange: [0.02, 0.97],
    tDefault: 0.6,
    psiTex: String.raw`\psi(\lambda) = \ln\cosh\lambda`,
    rateTex: String.raw`I(t) = \tfrac{1+t}{2}\ln(1+t) + \tfrac{1-t}{2}\ln(1-t)`,
    meanText: '0',
  },
  pareto: {
    key: 'pareto',
    label: 'Pareto(α = 3)',
    mean: ALPHA_PARETO / (ALPHA_PARETO - 1),
    variance: ALPHA_PARETO / ((ALPHA_PARETO - 1) ** 2 * (ALPHA_PARETO - 2)),
    psi: (l) => (l <= 0 ? 0 : Infinity),
    dpsi: () => Infinity,
    lamStar: () => null,
    lamMax: 0,
    lamRange: [0, 1],
    tRange: [1.55, 6],
    tDefault: 3,
    psiTex: String.raw`\psi(\lambda) = +\infty \ (\lambda > 0)`,
    rateTex: String.raw`I(t) = 0`,
    meanText: '1.5',
  },
};

/** Transformada de Legendre I(t) = sup_{λ ≥ 0} {λt − ψ(λ)}; devuelve también el λ óptimo. Para ψ convexa, bisección sobre ψ'(λ) = t. */
export function legendre(c: Cgf, t: number): { I: number; lam: number } {
  if (t <= c.mean) return { I: 0, lam: 0 };
  if (c.key === 'pareto') return { I: 0, lam: 0 };
  const hiCap = c.lamMax === Infinity ? 60 : c.lamMax * (1 - 1e-12);
  let lo = 0;
  let hi = hiCap;
  if (c.dpsi(hi) < t) {
    // el supremo se alcanza en el borde del dominio (no ocurre con estas leyes y umbrales)
    return { I: hi * t - c.psi(hi), lam: hi };
  }
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (c.dpsi(mid) < t) lo = mid;
    else hi = mid;
  }
  const lam = 0.5 * (lo + hi);
  return { I: Math.max(0, lam * t - c.psi(lam)), lam };
}
