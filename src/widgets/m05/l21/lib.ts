/*
  Utilidades compartidas por los interactivos de m05-l21 (inferencia bayesiana).
  Contiene: marco SVG con ejes (el kit solo dibuja ejes dentro del plano), caminos SVG, funciones especiales (log Γ,
  beta y gamma incompletas regularizadas, normal y t de Student), densidades y cuantiles de beta y gamma, intervalos
  de credibilidad (de colas iguales y HPD exacto sobre celdas), la predictiva beta-binomial y el modelo normal con
  media y varianza desconocidas. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

import { RichText, rng } from '@/widgets/kit';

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
/* Densidades, cuantiles e intervalos de credibilidad                  */
/* ------------------------------------------------------------------ */

export type CdfFn = (x: number) => number;

export const lbeta = (a: number, b: number) => lgam(a) + lgam(b) - lgam(a + b);

/** Densidad beta(a, b); 0 fuera de (0, 1). */
export const betaPdf = (x: number, a: number, b: number) => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - lbeta(a, b)));

/** Densidad gamma con forma k y tasa r; 0 fuera de (0, ∞). */
export const gammaPdf = (x: number, k: number, r: number) => (x <= 0 ? 0 : Math.exp(k * Math.log(r) - lgam(k) + (k - 1) * Math.log(x) - r * x));

export const gammaCdf = (x: number, k: number, r: number) => gammaP(k, r * x);

/** Densidad de la t de Student con nu grados, posición m y escala s. */
export function tPdf(x: number, nu: number, m = 0, s = 1) {
  const z = (x - m) / s;
  return Math.exp(lgam((nu + 1) / 2) - lgam(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log(1 + (z * z) / nu)) / s;
}

/** Cuantil por bisección de una función de distribución creciente en [lo, hi]. */
export function quantileOf(cdf: CdfFn, lo: number, hi: number, p: number): number {
  let a = lo;
  let b = hi;
  for (let i = 0; i < 70; i++) {
    const mid = 0.5 * (a + b);
    if (cdf(mid) < p) a = mid;
    else b = mid;
  }
  return 0.5 * (a + b);
}

/** Intervalo de colas iguales de nivel `level` dentro de [lo, hi]. */
export function equalTail(cdf: CdfFn, lo: number, hi: number, level: number): [number, number] {
  const a = (1 - level) / 2;
  return [quantileOf(cdf, lo, hi, a), quantileOf(cdf, lo, hi, 1 - a)];
}

export interface Hpd {
  /** trozos disjuntos que forman la región HPD, de izquierda a derecha */
  parts: [number, number][];
  length: number;
}

/**
 * Región HPD de nivel `level` de una ley con función de distribución `cdf`, trabajando sobre `n` celdas iguales de
 * [lo, hi]: se ordenan las celdas por masa (la densidad es proporcional, porque todas miden lo mismo) y se acumulan las
 * más altas hasta alcanzar el nivel; la última se recorta para que la masa sea exactamente `level` (sobre la masa
 * contenida en [lo, hi]).
 */
export function hpdCells(cdf: CdfFn, lo: number, hi: number, level: number, n = 4000): Hpd {
  const dx = (hi - lo) / n;
  const F = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) F[i] = cdf(lo + i * dx);
  const total = F[n] - F[0];
  const m = new Float64Array(n);
  for (let i = 0; i < n; i++) m[i] = Math.max(0, F[i + 1] - F[i]);
  const idx = Array.from({ length: n }, (_, i) => i).sort((p, q) => m[q] - m[p]);
  const inc = new Uint8Array(n);
  let cum = 0;
  let last = -1;
  let frac = 1;
  const need = level * total;
  for (const i of idx) {
    if (cum + m[i] >= need) {
      last = i;
      frac = m[i] > 0 ? (need - cum) / m[i] : 1;
      inc[i] = 1;
      cum = need;
      break;
    }
    inc[i] = 1;
    cum += m[i];
  }
  const parts: [number, number][] = [];
  let i = 0;
  while (i < n) {
    if (!inc[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < n && inc[j + 1]) j++;
    let a = lo + i * dx;
    let b = lo + (j + 1) * dx;
    if (last >= i && last <= j && frac < 1) {
      if (i === j) {
        a = lo + last * dx + ((1 - frac) * dx) / 2;
        b = lo + (last + 1) * dx - ((1 - frac) * dx) / 2;
      } else if (last === j) b = lo + last * dx + frac * dx;
      else if (last === i) a = lo + (last + 1) * dx - frac * dx;
    }
    parts.push([a, b]);
    i = j + 1;
  }
  return { parts, length: parts.reduce((s, [a, b]) => s + (b - a), 0) };
}

/* ------------------------------------------------------------------ */
/* Beta-binomial                                                        */
/* ------------------------------------------------------------------ */

export const binomPmf = (k: number, n: number, p: number) => {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
};

/** Función de masa de la beta-binomial(m, a, b): la predictiva de m ensayos futuros con posterior beta(a, b). */
export const betaBinomPmf = (k: number, m: number, a: number, b: number) =>
  Math.exp(lgam(m + 1) - lgam(k + 1) - lgam(m - k + 1) + lbeta(k + a, m - k + b) - lbeta(a, b));

export const betaMode = (a: number, b: number) => (a > 1 && b > 1 ? (a - 1) / (a + b - 2) : a <= 1 && b > 1 ? 0 : b <= 1 && a > 1 ? 1 : NaN);

/** Rango de dibujo de una beta: de un cuantil minúsculo a otro, con un margen para que se vea. */
export function betaRange(a: number, b: number): [number, number] {
  const lo = betaInv(1e-4, a, b);
  const hi = betaInv(1 - 1e-4, a, b);
  return [Math.max(0, lo - 0.02), Math.min(1, hi + 0.02)];
}

/* ------------------------------------------------------------------ */
/* Modelo normal con media y desviación desconocidas                    */
/* ------------------------------------------------------------------ */

/** Datos simulados de una normal(3, 1.5²), reproducibles: los primeros n de una secuencia fija. */
export function normalSample(n: number, seed = 7, mu = 3, sigma = 1.5): number[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => mu + sigma * r.normal());
}

export interface NormalStats {
  n: number;
  mean: number;
  /** suma de cuadrados centrada */
  ss: number;
  /** varianza muestral con n − 1 */
  s2: number;
}

export function normalStats(ys: number[]): NormalStats {
  const n = ys.length;
  const mean = ys.reduce((a, b) => a + b, 0) / n;
  const ss = ys.reduce((a, y) => a + (y - mean) ** 2, 0);
  return { n, mean, ss, s2: ss / (n - 1) };
}

/** Log-verosimilitud normal en (mu, sigma) a partir de los estadísticos suficientes (sin constantes). */
export const normalLogLik = (st: NormalStats, mu: number, sigma: number) => -st.n * Math.log(sigma) - (st.ss + st.n * (st.mean - mu) ** 2) / (2 * sigma * sigma);

/** log Σ exp(v): normalización estable de la rejilla en escala logarítmica. */
export function logSumExp(v: ArrayLike<number>): number {
  let m = -Infinity;
  for (let i = 0; i < v.length; i++) if (v[i] > m) m = v[i];
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (let i = 0; i < v.length; i++) s += Math.exp(v[i] - m);
  return m + Math.log(s);
}

export interface Grid2D {
  mG: number;
  sG: number;
  /** masa de cada celda (suma 1), fila por sigma: índice = j * mG + i */
  mass: Float64Array;
  /** masa de cada celda dividida por la máxima (para pintar) */
  rel: Float64Array;
  margMu: Float64Array;
  margSig: Float64Array;
  mus: Float64Array;
  sigs: Float64Array;
  dMu: number;
  dSig: number;
}

/**
 * Posterior por rejilla del modelo normal con prior plano en (mu, log sigma), es decir, p(mu, sigma) proporcional a
 * 1/sigma. Los puntos son los centros de mG × sG celdas; se evalúa el logaritmo y se normaliza con log-sum-exp.
 */
export function gridNormal(st: NormalStats, mG: number, sG: number, muR: [number, number], sigR: [number, number]): Grid2D {
  const dMu = (muR[1] - muR[0]) / mG;
  const dSig = (sigR[1] - sigR[0]) / sG;
  const mus = new Float64Array(mG);
  const sigs = new Float64Array(sG);
  for (let i = 0; i < mG; i++) mus[i] = muR[0] + (i + 0.5) * dMu;
  for (let j = 0; j < sG; j++) sigs[j] = sigR[0] + (j + 0.5) * dSig;
  const lp = new Float64Array(mG * sG);
  for (let j = 0; j < sG; j++) for (let i = 0; i < mG; i++) lp[j * mG + i] = normalLogLik(st, mus[i], sigs[j]) - Math.log(sigs[j]);
  const lz = logSumExp(lp);
  const mass = new Float64Array(mG * sG);
  let mx = 0;
  for (let k = 0; k < lp.length; k++) {
    mass[k] = Math.exp(lp[k] - lz);
    if (mass[k] > mx) mx = mass[k];
  }
  const rel = new Float64Array(mG * sG);
  for (let k = 0; k < lp.length; k++) rel[k] = mass[k] / mx;
  const margMu = new Float64Array(mG);
  const margSig = new Float64Array(sG);
  for (let j = 0; j < sG; j++)
    for (let i = 0; i < mG; i++) {
      margMu[i] += mass[j * mG + i];
      margSig[j] += mass[j * mG + i];
    }
  return { mG, sG, mass, rel, margMu, margSig, mus, sigs, dMu, dSig };
}

/** Cuantil de una marginal discreta de celdas centradas en `pts` con paso `d` (interpolación lineal en la acumulada). */
export function gridQuantile(marg: Float64Array, pts: Float64Array, d: number, p: number): number {
  let c = 0;
  for (let i = 0; i < marg.length; i++) {
    if (c + marg[i] >= p) return pts[i] - d / 2 + (d * (p - c)) / Math.max(marg[i], 1e-300);
    c += marg[i];
  }
  return pts[pts.length - 1] + d / 2;
}
