/*
  Utilidades compartidas por los interactivos de m05-l06 (información de Fisher y cota de Cramér-Rao).
  Contiene: un marco SVG con ejes (el kit solo dibuja ejes dentro del plano), marcas lineales y logarítmicas,
  caminos SVG, la densidad normal, el log-verosímil binomial, muestreadores de familias de localización
  (normal, Laplace, logística), los estimadores de localización que se comparan (media, mediana, media
  recortada, EMV logístico por Newton) y la elipse de confianza de una covarianza 2 x 2.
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

/** Camino cerrado de una curva paramétrica ya calculada en coordenadas de datos. */
export function closedPath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  for (let i = 0; i < xs.length; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cy(sy(ys[i]))}`;
  return d + 'Z';
}

/* ------------------------------------------------------------------ */
/* Normal estándar y matemáticas pequeñas                              */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;

/** Cuantil 0.95 de una chi-cuadrado con 2 grados de libertad: -2 ln(0.05). */
export const CHI2_2_95 = -2 * Math.log(0.05);

/** Log-verosimilitud de una binomial (sin la constante combinatoria), tolerante a las fronteras. */
export function bernLogLik(k: number, n: number, p: number): number {
  const a = k === 0 ? 0 : k * Math.log(p);
  const b = n - k === 0 ? 0 : (n - k) * Math.log(1 - p);
  return a + b;
}

/**
 * Puntos de la elipse {x : (x − c)ᵀ S⁻¹ (x − c) = q} para una covarianza S = [[a, b], [b, d]].
 * Se usa la descomposición espectral de S.
 */
export function ellipsePoints(c: [number, number], S: [number, number, number], q: number, nPts = 96): [number[], number[]] {
  const [a, b, d] = S;
  const tr = a + d;
  const det = a * d - b * b;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(0, tr / 2 - disc);
  const ang = 0.5 * Math.atan2(2 * b, a - d);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < nPts; i++) {
    const t = (2 * Math.PI * i) / nPts;
    const u = Math.sqrt(q * l1) * Math.cos(t);
    const v = Math.sqrt(q * l2) * Math.sin(t);
    xs.push(c[0] + u * ca - v * sa);
    ys.push(c[1] + u * sa + v * ca);
  }
  return [xs, ys];
}

/** Forma cuadrática (x − c)ᵀ S⁻¹ (x − c) con S = [[a, b], [b, d]]. */
export function mahalanobis2(x: number, y: number, S: [number, number, number]): number {
  const [a, b, d] = S;
  const det = a * d - b * b;
  return (d * x * x - 2 * b * x * y + a * y * y) / det;
}

/* ------------------------------------------------------------------ */
/* Familias de localización y estimadores                              */
/* ------------------------------------------------------------------ */

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

export type FamKey = 'normal' | 'laplace' | 'logistic';

export interface Family {
  key: FamKey;
  label: string;
  /** escala del modelo: σ = 1, b = 1, s = 1 */
  info: number;
  /** varianza de una observación (la de la media por observación) */
  varObs: number;
  draw: (g: Gen) => number;
  /** eficiencias asintóticas (límite de n → ∞) de media, mediana y media recortada al 20 % */
  asympEff: { mean: number; median: number; trim: number };
}

/** Familias de localización con escala 1; la información de Fisher del parámetro de localización por observación. */
export const FAMILIES: Record<FamKey, Family> = {
  normal: {
    key: 'normal',
    label: 'Normal',
    info: 1,
    varObs: 1,
    draw: (g) => g.normal(),
    asympEff: { mean: 1, median: 2 / Math.PI, trim: 0.8736 },
  },
  laplace: {
    key: 'laplace',
    label: 'Laplace',
    info: 1,
    varObs: 2,
    draw: (g) => {
      const e = -Math.log(Math.max(1e-300, g.uniform()));
      return g.uniform() < 0.5 ? -e : e;
    },
    asympEff: { mean: 0.5, median: 1, trim: 0.7709 },
  },
  logistic: {
    key: 'logistic',
    label: 'Logística',
    info: 1 / 3,
    varObs: (Math.PI * Math.PI) / 3,
    draw: (g) => {
      const u = Math.min(1 - 1e-12, Math.max(1e-12, g.uniform()));
      return Math.log(u / (1 - u));
    },
    asympEff: { mean: 0.9119, median: 0.75, trim: 0.9739 },
  },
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

export const meanOf = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
};

/** EMV de la localización logística (escala 1) por Newton con la mediana como inicio: score Σ tanh((xᵢ − m)/2) = 0. */
export function logisticMle(x: ArrayLike<number>, start: number): number {
  let m = start;
  const n = x.length;
  for (let it = 0; it < 30; it++) {
    let s = 0;
    let q = 0;
    for (let i = 0; i < n; i++) {
      const t = Math.tanh((x[i] - m) / 2);
      s += t;
      q += 0.5 * (1 - t * t);
    }
    const step = s / q;
    m += step;
    if (Math.abs(step) < 1e-10) break;
  }
  return m;
}
