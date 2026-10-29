/*
  Utilidades compartidas por los interactivos de m04-l22 (concentración en alta dimensión y Johnson-Lindenstrauss).
  Contiene: un marco SVG con ejes lineales o logarítmicos (el kit solo dibuja ejes dentro del plano), marcas, caminos,
  funciones especiales en escala logarítmica (log Γ, beta incompleta regularizada, gamma incompleta inferior), un
  muestreador de la gamma con semilla y las leyes exactas que usan las figuras (χ, ángulo entre vectores aleatorios,
  masa de una banda ecuatorial). Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, rng, clamp } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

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
export function logTicks(lo: number, hi: number, minor = true, every = 1): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) {
    if (k >= lo - 1e-9 && k <= hi + 1e-9) out.push({ v: k, label: (k - Math.floor(lo)) % every === 0 ? pow10Label(k) : undefined, minor: (k - Math.floor(lo)) % every !== 0 });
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
export function linearTicks(lo: number, hi: number, target = 5, fmt: (v: number) => string = fmtTick): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmt(Number(v.toPrecision(10))) });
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

/** Un número dado por su log10 (puede ser enorme o diminuto): «3.2·10⁴⁵», «0.0012», «1 234». */
export function fromLog10(l: number, digits = 2): string {
  if (!Number.isFinite(l)) return l > 0 ? '∞' : '0';
  if (l >= -3 && l < 5) return sig(10 ** l, digits + 1);
  const e = Math.floor(l);
  let m = 10 ** (l - e);
  let ee = e;
  if (Number(m.toPrecision(digits)) >= 10) {
    m /= 10;
    ee += 1;
  }
  return `${Number(m.toPrecision(digits))}·10${supNum(ee)}`;
}

/** Entero con separador de miles fino: 26 492. */
export const intFmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '∞');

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

/** Área entre una curva y la línea base y = base. */
export function areaPath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale, base = 0): string {
  const n = xs.length;
  if (!n) return '';
  let d = `M${sx(xs[0])},${cy(sy(base))}`;
  for (let i = 0; i < n; i++) d += `L${sx(xs[i])},${cy(sy(Number.isFinite(ys[i]) ? ys[i] : base))}`;
  return d + `L${sx(xs[n - 1])},${cy(sy(base))}Z`;
}

/** Barras de un histograma (cuentas por intervalo) escaladas a densidad. */
export function histBars(counts: ArrayLike<number>, lo: number, hi: number, total: number, sx: Scale, sy: Scale): { x: number; y: number; w: number; h: number }[] {
  const B = counts.length;
  const bw = (hi - lo) / B;
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let k = 0; k < B; k++) {
    if (!counts[k]) continue;
    const dens = counts[k] / (total * bw);
    const x0 = sx(lo + k * bw);
    const x1 = sx(lo + (k + 1) * bw);
    const y = sy(dens);
    out.push({ x: p2(x0 + 0.4), y, w: p2(Math.max(0.6, x1 - x0 - 0.8)), h: p2(Math.max(0, sy(0) - y)) });
  }
  return out;
}

/** Cuentas por intervalo de un vector de valores. */
export function binCounts(vals: ArrayLike<number>, lo: number, hi: number, B: number): Float64Array {
  const c = new Float64Array(B);
  const w = (hi - lo) / B;
  for (let i = 0; i < vals.length; i++) {
    const k = Math.floor((vals[i] - lo) / w);
    if (k >= 0 && k < B) c[k]++;
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* Funciones especiales (en escala logarítmica cuando hace falta)      */
/* ------------------------------------------------------------------ */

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

/** Fracción continua de la beta incompleta (Lentz modificado, Numerical Recipes). */
function betacf(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const EPS = 1e-14;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let hh = d;
  for (let m = 1; m <= 600; m++) {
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
    if (Math.abs(del - 1) < EPS) break;
  }
  return hh;
}

/** log de la beta incompleta regularizada I_x(a, b), precisa también en colas diminutas. */
export function logBetaInc(a: number, b: number, x: number): number {
  if (x <= 0) return -Infinity;
  if (x >= 1) return 0;
  const lbt = lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log1p(-x);
  if (x < (a + 1) / (a + b + 2)) return lbt + Math.log(betacf(a, b, x)) - Math.log(a);
  const comp = Math.exp(lbt + Math.log(betacf(b, a, 1 - x)) - Math.log(b));
  return Math.log1p(-Math.min(comp, 1 - 1e-300));
}
export const betaInc = (a: number, b: number, x: number) => Math.exp(logBetaInc(a, b, x));

/** log de la gamma incompleta inferior regularizada P(a, x) para x < a + 1 (serie). */
export function logGammaPSeries(a: number, x: number): number {
  if (x <= 0) return -Infinity;
  let ap = a;
  let sum = 1 / a;
  let del = sum;
  for (let n = 0; n < 2000; n++) {
    ap += 1;
    del *= x / ap;
    sum += del;
    if (Math.abs(del) < Math.abs(sum) * 1e-15) break;
  }
  return -x + a * Math.log(x) - lnGamma(a) + Math.log(sum);
}

/* ------------------------------------------------------------------ */
/* Leyes exactas                                                       */
/* ------------------------------------------------------------------ */

/** log de la densidad de la ley χ con d grados de libertad (la de ‖Z‖, Z ~ N(0, I_d)). */
export const logChiPdf = (r: number, d: number) => (r <= 0 ? (d === 1 ? Math.log(Math.sqrt(2 / Math.PI)) : -Infinity) : (d - 1) * Math.log(r) - (r * r) / 2 - (d / 2 - 1) * Math.LN2 - lnGamma(d / 2));

/** Moda de la ley χ_d: √(d − 1). */
export const chiMode = (d: number) => Math.sqrt(Math.max(0, d - 1));

/** E‖Z‖ = √2 Γ((d+1)/2) / Γ(d/2). */
export const chiMean = (d: number) => Math.SQRT2 * Math.exp(lnGamma((d + 1) / 2) - lnGamma(d / 2));

/** log P(|⟨u, v⟩| ≥ t) para u uniforme en S^{d−1} y v unitario fijo (d ≥ 2): I_{1−t²}((d−1)/2, 1/2). */
export const logCosTail = (d: number, t: number) => (t <= 0 ? 0 : t >= 1 ? -Infinity : logBetaInc((d - 1) / 2, 0.5, 1 - t * t));

/** P(|u₁| ≤ t) para u uniforme en la esfera S^{d−1} (d ≥ 2): u₁² ~ Beta(1/2, (d − 1)/2). */
export const sphereBand = (d: number, t: number) => (t >= 1 ? 1 : betaInc(0.5, (d - 1) / 2, t * t));

/** P(|x₁| ≤ t) para x uniforme en la bola B^d: x₁² ~ Beta(1/2, (d + 1)/2). */
export const ballBand = (d: number, t: number) => (t >= 1 ? 1 : betaInc(0.5, (d + 1) / 2, t * t));

/** log de la densidad del ángulo θ ∈ (0, π) entre dos vectores aleatorios de ℝ^d: sin^{d−2}θ / W_d. */
export const logAnglePdf = (theta: number, d: number) => {
  const s = Math.sin(theta);
  if (s <= 0) return -Infinity;
  return (d - 2) * Math.log(s) - (0.5 * Math.log(Math.PI) + lnGamma((d - 1) / 2) - lnGamma(d / 2));
};

/* ------------------------------------------------------------------ */
/* Muestreo                                                            */
/* ------------------------------------------------------------------ */

export type Rng = ReturnType<typeof rng>;

/** Gamma(a, 1) por Marsaglia y Tsang (con el truco de a < 1). */
export function sampleGamma(r: Rng, a: number): number {
  if (a < 1) {
    const u = r.uniform();
    return sampleGamma(r, a + 1) * Math.pow(u > 0 ? u : 1e-300, 1 / a);
  }
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x = r.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = r.uniform();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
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
/* Johnson-Lindenstrauss: cotas                                        */
/* ------------------------------------------------------------------ */

/** Exponente por par de la cota de la χ²: P(|‖Gx‖²/k − 1| ≥ ε) ≤ 2 exp(−k c(ε)), c(ε) = ε²/4 − ε³/6. */
export const jlRate = (eps: number) => (eps * eps) / 4 - (eps * eps * eps) / 6;

/** k del teorema de la lección: (2 log n + log(1/δ)) / (ε²/4 − ε³/6). */
export const jlK = (n: number, eps: number, delta: number) => (2 * Math.log(n) + Math.log(1 / delta)) / jlRate(eps);

/** k de sklearn.random_projection.johnson_lindenstrauss_min_dim: 4 log n / (ε²/2 − ε³/3). */
export const jlKSklearn = (n: number, eps: number) => (4 * Math.log(n)) / ((eps * eps) / 2 - (eps * eps * eps) / 3);

/** ε garantizado por el teorema con k filas (NaN si haría falta ε ≥ 1). */
export function jlEps(n: number, k: number, delta: number): number {
  const need = (2 * Math.log(n) + Math.log(1 / delta)) / k;
  if (jlRate(0.999) < need) return NaN;
  return bisect((e) => jlRate(e), need, 1e-6, 0.999);
}

/** ε de la fórmula de sklearn con k filas (NaN si no hay solución con ε < 1). */
export function jlEpsSklearn(n: number, k: number): number {
  const need = (4 * Math.log(n)) / k;
  const g = (e: number) => (e * e) / 2 - (e * e * e) / 3;
  if (g(0.999) < need) return NaN;
  return bisect(g, need, 1e-6, 0.999);
}
