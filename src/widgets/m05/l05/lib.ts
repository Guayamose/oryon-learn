/*
  Utilidades compartidas por los interactivos de m05-l05 (máxima verosimilitud).
  Contiene: estilos de panel, un marco SVG con ejes, caminos SVG, formato numérico y las piezas estadísticas que usan los
  cuatro interactivos: log-verosimilitud binomial y normal, log-suma-exponencial, mezcla gaussiana de dos componentes con
  EM, y softmax con entropía cruzada. Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp, range } from '@/widgets/kit';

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

export const twoCols = (narrow: boolean, left = 1): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, ${left}fr) minmax(0, 1fr)`,
  gap: '0.6rem 1.1rem',
});

export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con decimales fijos y signo menos tipográfico. */
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus(x.toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN');

/* ------------------------------------------------------------------ */
/* Escalas y marcas                                                    */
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

/* ------------------------------------------------------------------ */
/* Estadística                                                         */
/* ------------------------------------------------------------------ */

export const LOG_2PI = Math.log(2 * Math.PI);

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

/** log C(n, k). */
export const lchoose = (n: number, k: number) => lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1);

/** x·log(y) con el convenio 0·log 0 = 0. */
export const xlogy = (x: number, y: number) => (x === 0 ? 0 : x * Math.log(y));

/** log-suma-exponencial estable. */
export function logSumExp(a: ArrayLike<number>): number {
  let m = -Infinity;
  for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i];
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.exp(a[i] - m);
  return m + Math.log(s);
}

/** Log-densidad de la normal N(mu, sigma²). */
export const logNormalPdf = (x: number, mu: number, sigma: number) => -0.5 * LOG_2PI - Math.log(sigma) - (0.5 * (x - mu) ** 2) / (sigma * sigma);

/** Log-verosimilitud normal de una muestra, con las sumas ya calculadas: n, media y suma de cuadrados respecto a la media. */
export const normalLogLik = (n: number, xbar: number, ss: number, mu: number, sigma: number) =>
  -0.5 * n * LOG_2PI - n * Math.log(sigma) - (ss + n * (xbar - mu) ** 2) / (2 * sigma * sigma);

/** Parámetros de una mezcla de dos normales. */
export interface Mix2 {
  pi: number;
  mu1: number;
  s1: number;
  mu2: number;
  s2: number;
}

/** Log-verosimilitud de una mezcla de dos normales (con log-suma-exponencial). */
export function mixLogLik(x: ArrayLike<number>, m: Mix2): number {
  let t = 0;
  const a = [0, 0];
  for (let i = 0; i < x.length; i++) {
    a[0] = Math.log(m.pi) + logNormalPdf(x[i], m.mu1, m.s1);
    a[1] = Math.log(1 - m.pi) + logNormalPdf(x[i], m.mu2, m.s2);
    t += logSumExp(a);
  }
  return t;
}

/** Algoritmo EM para una mezcla de dos normales, con cota inferior sigma >= smin (la cota es una restricción dura). */
export function emMix2(x: ArrayLike<number>, init: Mix2, smin: number, iters = 200): Mix2 {
  let { pi, mu1, s1, mu2, s2 } = init;
  const n = x.length;
  const r = new Float64Array(n);
  const a = [0, 0];
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      a[0] = Math.log(pi) + logNormalPdf(x[i], mu1, s1);
      a[1] = Math.log(1 - pi) + logNormalPdf(x[i], mu2, s2);
      r[i] = Math.exp(a[0] - logSumExp(a));
    }
    let n1 = 0;
    let n2 = 0;
    let m1 = 0;
    let m2 = 0;
    for (let i = 0; i < n; i++) {
      n1 += r[i];
      n2 += 1 - r[i];
      m1 += r[i] * x[i];
      m2 += (1 - r[i]) * x[i];
    }
    if (n1 < 1e-9 || n2 < 1e-9) break;
    mu1 = m1 / n1;
    mu2 = m2 / n2;
    let v1 = 0;
    let v2 = 0;
    for (let i = 0; i < n; i++) {
      v1 += r[i] * (x[i] - mu1) ** 2;
      v2 += (1 - r[i]) * (x[i] - mu2) ** 2;
    }
    s1 = Math.max(smin, Math.sqrt(v1 / n1));
    s2 = Math.max(smin, Math.sqrt(v2 / n2));
    pi = Math.min(0.999, Math.max(0.001, n1 / n));
  }
  return { pi, mu1, s1, mu2, s2 };
}

/** Softmax estable. */
export function softmax(z: ArrayLike<number>): number[] {
  let m = -Infinity;
  for (let i = 0; i < z.length; i++) m = Math.max(m, z[i]);
  const e = Array.from(z, (v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Entropía cruzada H(p, q) = −Σ pᵢ log qᵢ en nats. */
export function crossEntropy(p: ArrayLike<number>, q: ArrayLike<number>): number {
  let t = 0;
  for (let i = 0; i < p.length; i++) t -= xlogy(p[i], q[i]);
  return t;
}

/** Entropía H(p) en nats. */
export const entropy = (p: ArrayLike<number>) => crossEntropy(p, p);
