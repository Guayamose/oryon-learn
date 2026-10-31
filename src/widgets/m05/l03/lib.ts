/*
  Utilidades compartidas por los interactivos de m05-l03 (diseño muestral).
  Contiene: marco SVG con ejes (el kit solo dibuja ejes dentro del plano), marcas, caminos, funciones de la normal,
  muestreo sin reemplazamiento (Fisher-Yates parcial sobre un buffer reutilizable), histogramas suavizados y las
  fórmulas cerradas de cada diseño (MAS con corrección por población finita, estratificado con afijación de Neyman,
  conglomerados bietápicos, Horvitz-Thompson y tamaño efectivo de Kish). Todo es determinista (semillas).
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, pct, rng, clamp } from '@/widgets/kit';
import type { rng as RngFn } from '@/widgets/kit';
export type Rng = ReturnType<typeof RngFn>;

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


/* ------------------------------------------------------------------ */
/* Estadística elemental y muestreo                                    */
/* ------------------------------------------------------------------ */

export const meanOf = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : NaN;
};

/** Varianza con divisor n - ddof. */
export const varOf = (a: ArrayLike<number>, ddof = 1) => {
  const n = a.length;
  if (n - ddof <= 0) return 0;
  const m = meanOf(a);
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - m) * (a[i] - m);
  return s / (n - ddof);
};

/** Resta la media y divide por la desviación típica (divisor n - 1): media 0 y varianza muestral 1 exactas. */
export function standardize(a: number[]): number[] {
  const m = meanOf(a);
  const s = Math.sqrt(varOf(a)) || 1;
  return a.map((v) => (v - m) / s);
}

export const normalsOf = (g: Rng, n: number) => Array.from({ length: n }, () => g.normal());

export const identityPerm = (n: number) => {
  const b = new Int32Array(n);
  for (let i = 0; i < n; i++) b[i] = i;
  return b;
};

/** Fisher-Yates parcial: deja en buf[0..k) una muestra aleatoria simple sin reemplazamiento de las posiciones de buf. */
export function pickWithoutReplacement(g: Rng, buf: Int32Array, k: number, lo = 0, hi = buf.length) {
  const n = hi - lo;
  const kk = Math.min(k, n);
  for (let i = 0; i < kk; i++) {
    const j = lo + i + Math.floor(g.uniform() * (n - i));
    const t = buf[lo + i];
    buf[lo + i] = buf[j];
    buf[j] = t;
  }
}

/** Densidad estimada con histograma de nb cajas suavizado con el núcleo [1, 2, 1] / 4. */
export function densityOf(vals: ArrayLike<number>, lo: number, hi: number, nb = 48): { xs: number[]; ys: number[] } {
  const w = (hi - lo) / nb;
  const c = new Array<number>(nb).fill(0);
  let tot = 0;
  for (let i = 0; i < vals.length; i++) {
    const b = Math.floor((vals[i] - lo) / w);
    if (b >= 0 && b < nb) c[b]++;
    tot++;
  }
  const xs: number[] = [];
  const ys: number[] = [];
  for (let b = 0; b < nb; b++) {
    const l = b > 0 ? c[b - 1] : c[b];
    const r = b < nb - 1 ? c[b + 1] : c[b];
    xs.push(lo + (b + 0.5) * w);
    ys.push((l + 2 * c[b] + r) / 4 / (tot * w));
  }
  return { xs, ys };
}

/** Curva y área (hasta la línea base) de una densidad ya calculada. */
export function densityPaths(xs: number[], ys: number[], sx: Scale, sy: Scale): { line: string; area: string } {
  const line = linePath(xs, ys, sx, sy);
  const y0 = sy(0);
  const area = `${line}L${sx(xs[xs.length - 1])},${y0}L${sx(xs[0])},${y0}Z`;
  return { line, area };
}

/** Curva de la densidad normal N(mu, sd²) sobre [lo, hi]. */
export function normalCurve(mu: number, sd: number, lo: number, hi: number, sx: Scale, sy: Scale, pts = 120): string {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= pts; i++) {
    const x = lo + ((hi - lo) * i) / pts;
    xs.push(x);
    ys.push(normPdf((x - mu) / sd) / sd);
  }
  return linePath(xs, ys, sx, sy);
}

/** Mezcla de la escala divergente de Oryon Learn: z en [-1, 1], azul (negativo) a rojo (positivo) pasando por el neutro. */
export function divColor(z: number): string {
  const t = Math.max(-1, Math.min(1, z));
  const pctv = Math.round(Math.abs(t) * 100);
  return t < 0 ? `color-mix(in srgb, var(--div-neg) ${pctv}%, var(--div-mid))` : `color-mix(in srgb, var(--div-pos) ${pctv}%, var(--div-mid))`;
}

/* ------------------------------------------------------------------ */
/* Fórmulas cerradas de los diseños                                    */
/* ------------------------------------------------------------------ */

/** Varianza de la media bajo MAS sin reemplazamiento: (1 - n/N) S² / n. */
export const varSrsMean = (N: number, n: number, S2: number) => ((1 - n / N) * S2) / n;

/** Tamaño efectivo de Kish: (Σw)² / Σw². */
export function kishN(w: ArrayLike<number>): number {
  let s = 0;
  let s2 = 0;
  for (let i = 0; i < w.length; i++) {
    s += w[i];
    s2 += w[i] * w[i];
  }
  return s2 > 0 ? (s * s) / s2 : 0;
}

/** Afijación de Neyman con tope N_h y mínimo 2 por estrato (iterativa) y redondeo por restos mayores. Devuelve enteros que suman n. */
export function neymanAllocation(Nh: number[], Sh: number[], n: number, minPer = 2): number[] {
  const H = Nh.length;
  const alloc: (number | null)[] = new Array(H).fill(null);
  for (let it = 0; it < H + 1; it++) {
    let budget = n;
    let denom = 0;
    for (let h = 0; h < H; h++) {
      const a = alloc[h];
      if (a !== null) budget -= a;
      else denom += Nh[h] * Sh[h];
    }
    let changed = false;
    for (let h = 0; h < H; h++) {
      if (alloc[h] !== null) continue;
      const ideal = denom > 0 ? (budget * Nh[h] * Sh[h]) / denom : budget / H;
      if (ideal < minPer) {
        alloc[h] = Math.min(minPer, Nh[h]);
        changed = true;
      } else if (ideal > Nh[h]) {
        alloc[h] = Nh[h];
        changed = true;
      }
    }
    if (!changed) break;
  }
  let budget = n;
  let denom = 0;
  for (let h = 0; h < H; h++) {
    const a = alloc[h];
    if (a !== null) budget -= a;
    else denom += Nh[h] * Sh[h];
  }
  const out = new Array<number>(H).fill(0);
  const frac: { h: number; r: number }[] = [];
  let used = 0;
  for (let h = 0; h < H; h++) {
    const a = alloc[h];
    if (a !== null) out[h] = a;
    else {
      const ideal = denom > 0 ? (budget * Nh[h] * Sh[h]) / denom : budget / H;
      out[h] = Math.floor(ideal);
      frac.push({ h, r: ideal - out[h] });
    }
    used += out[h];
  }
  frac.sort((a, b) => b.r - a.r || a.h - b.h);
  for (let i = 0; used < n && i < frac.length * 3; i++) {
    const { h } = frac[i % frac.length];
    if (out[h] < Nh[h]) {
      out[h]++;
      used++;
    }
  }
  return out;
}

/** Afijación proporcional con restos mayores, con tope N_h. */
export function proportionalAllocation(Nh: number[], n: number): number[] {
  const tot = Nh.reduce((a, b) => a + b, 0);
  const ideal = Nh.map((v) => (n * v) / tot);
  const out = ideal.map((v, h) => Math.min(Nh[h], Math.floor(v)));
  let used = out.reduce((a, b) => a + b, 0);
  const order = ideal.map((v, h) => ({ h, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r || a.h - b.h);
  for (let i = 0; used < n && i < order.length * 3; i++) {
    const { h } = order[i % order.length];
    if (out[h] < Nh[h]) {
      out[h]++;
      used++;
    }
  }
  return out;
}
