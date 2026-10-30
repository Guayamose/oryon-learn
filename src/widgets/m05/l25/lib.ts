/*
  Utilidades compartidas por los interactivos de m05-l25 (experimentos secuenciales e inferencia válida en cualquier momento).
  Contiene: estilos y formato, un marco SVG con ejes (lineales o logarítmicos), caminos SVG, la normal (densidad, función de
  distribución y cuantil), la recursión numérica de los diseños secuenciales por grupos (Armitage, McPherson y Rowe) y las
  fronteras de mezcla normal de Robbins. Todo es determinista (semillas).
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

/** Número grande o pequeño legible (riqueza de un apostador). */
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** Notación científica con exponente en superíndice: 5.6 × 10⁻⁸. */
const sci = (x: number) => {
  const [m, e] = x.toExponential(1).split('e');
  return `${m} × 10${String(Number(e)).split('').map((c) => SUP[c] ?? c).join('')}`;
};
export const wealthFmt = (x: number) => {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  if (x >= 1e4) return sci(x);
  if (x >= 100) return x.toFixed(0);
  if (x >= 1) return x.toFixed(2);
  if (x >= 0.01) return x.toFixed(3);
  return sci(x);
};
/** Lo mismo en TeX (para `Readout tex` y para `$...$` en mensajes): 5.6 \times 10^{-8}. */
export const wealthTex = (x: number) => {
  if (!Number.isFinite(x)) return '\\infty';
  if (x !== 0 && (x >= 1e4 || x < 0.01)) {
    const [m, e] = x.toExponential(1).split('e');
    return `${m} \\times 10^{${Number(e)}}`;
  }
  return wealthFmt(x);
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

/** Escala logarítmica (base 10) de [d0, d1] a [p0, p1]. */
export const logScaleOf = (d0: number, d1: number, p0: number, p1: number): Scale => {
  const l0 = Math.log10(d0);
  const l1 = Math.log10(d1);
  return (v) => p2(p0 + ((Math.log10(Math.max(v, 1e-300)) - l0) / (l1 - l0)) * (p1 - p0));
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

/** Marcas logarítmicas: potencias de 10 con rótulo y 2 y 5 como marcas menores (con rótulo si `mid`). */
export function logTicks(lo: number, hi: number, mid = false): Tick[] {
  const out: Tick[] = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v < lo * 0.999 || v > hi * 1.001) continue;
      const lab = v >= 1 ? String(Math.round(v)) : String(Number(v.toPrecision(3)));
      out.push({ v, label: m === 1 || mid ? lab : undefined, minor: m !== 1 });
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
  /** Hijos que no se recortan al área interior (rótulos). */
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

/** Banda cerrada entre dos curvas lo(x) y hi(x). */
export function bandPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  const n = xs.length;
  if (n < 2) return '';
  let d = '';
  for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${sx(xs[i])},${cy(sy(hi[i]))}`;
  for (let i = n - 1; i >= 0; i--) d += `L${sx(xs[i])},${cy(sy(lo[i]))}`;
  return `${d}Z`;
}

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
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
/** Cola superior 1 − Φ(x), precisa también para x grande. */
export const PhiC = (x: number) => 0.5 * erfc(x / Math.SQRT2);

/** Cuantil de la normal estándar (Acklam, con un paso de Newton). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155211881];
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

export const Z975 = 1.959963984540054;

/* ------------------------------------------------------------------ */
/* Diseños secuenciales por grupos: recursión numérica                 */
/* ------------------------------------------------------------------ */

/*
  S(t) = B(t) + θ t con B un movimiento browniano y t ∈ (0, 1] la fracción de información. El análisis k mira
  Z_k = S(t_k)/√t_k y para si |Z_k| ≥ c_k. Se guarda la subdensidad de S(t_k) en la región de continuación sobre una
  rejilla de G puntos y se propaga con la regla del trapecio (Armitage, McPherson y Rowe, 1969).
*/
const GRID = 161;

export class GsRecursion {
  theta: number;
  x: Float64Array | null = null;
  pm: Float64Array | null = null;
  tprev = 0;
  constructor(theta = 0) {
    this.theta = theta;
  }
  /** Probabilidad de cruzar en el análisis siguiente (t, c), por arriba y por abajo. */
  cross(t: number, c: number): { up: number; down: number } {
    const dt = t - this.tprev;
    const mu = this.theta * dt;
    const sd = Math.sqrt(dt);
    const b = c * Math.sqrt(t);
    if (!this.x || !this.pm) return { up: PhiC((b - mu) / sd), down: PhiC((b + mu) / sd) };
    let up = 0;
    let down = 0;
    for (let i = 0; i < this.x.length; i++) {
      up += this.pm[i] * PhiC((b - this.x[i] - mu) / sd);
      down += this.pm[i] * PhiC((b + this.x[i] + mu) / sd);
    }
    return { up, down };
  }
  /** Avanza la subdensidad hasta el análisis (t, c). */
  advance(t: number, c: number) {
    const dt = t - this.tprev;
    const mu = this.theta * dt;
    const sd = Math.sqrt(dt);
    const b = c * Math.sqrt(t);
    const x = new Float64Array(GRID);
    const pm = new Float64Array(GRID);
    const hx = (2 * b) / (GRID - 1);
    for (let i = 0; i < GRID; i++) x[i] = -b + i * hx;
    for (let i = 0; i < GRID; i++) {
      let f = 0;
      if (!this.x || !this.pm) f = phi((x[i] - mu) / sd) / sd;
      else for (let j = 0; j < this.x.length; j++) f += (this.pm[j] * phi((x[i] - this.x[j] - mu) / sd)) / sd;
      pm[i] = f * hx * (i === 0 || i === GRID - 1 ? 0.5 : 1);
    }
    this.x = x;
    this.pm = pm;
    this.tprev = t;
  }
}

/** Bisección genérica de una función creciente o decreciente en [lo, hi]. */
function bisect(f: (x: number) => number, lo: number, hi: number, it = 50) {
  let a = lo;
  let b = hi;
  const fa = f(a);
  for (let i = 0; i < it; i++) {
    const m = 0.5 * (a + b);
    const fm = f(m);
    if (Math.sign(fm) === Math.sign(fa)) a = m;
    else b = m;
  }
  return 0.5 * (a + b);
}

export type SpendKind = 'sf-obf' | 'sf-pocock' | 'sf-lin';
export type DesignKind = 'pocock' | 'obf' | SpendKind;

/** Funciones de gasto de α de Lan y DeMets (bilaterales). */
export function spend(kind: SpendKind, t: number, alpha = 0.05): number {
  if (t <= 0) return 0;
  if (kind === 'sf-obf') return 2 * PhiC(PhiInv(1 - alpha / 2) / Math.sqrt(t));
  if (kind === 'sf-pocock') return alpha * Math.log(1 + (Math.E - 1) * Math.min(t, 1));
  return alpha * Math.min(t, 1);
}

/** Probabilidades de parar en cada análisis (por arriba, por abajo) con deriva θ. */
export function stopProbs(ts: number[], cs: number[], theta = 0) {
  const r = new GsRecursion(theta);
  const up: number[] = [];
  const down: number[] = [];
  ts.forEach((t, k) => {
    const p = r.cross(t, cs[k]);
    up.push(p.up);
    down.push(p.down);
    if (k < ts.length - 1) r.advance(t, cs[k]);
  });
  return { up, down };
}

/** Fronteras en escala z de un diseño con K análisis equiespaciados y α bilateral. */
export function boundaries(kind: DesignKind, K: number, alpha = 0.05): { ts: number[]; cs: number[] } {
  const ts = Array.from({ length: K }, (_, k) => (k + 1) / K);
  if (kind === 'pocock' || kind === 'obf') {
    const shape = ts.map((t) => (kind === 'pocock' ? 1 : Math.sqrt(1 / t)));
    const total = (c: number) => {
      const p = stopProbs(ts, shape.map((s) => s * c));
      return p.up.reduce((a, b) => a + b, 0) + p.down.reduce((a, b) => a + b, 0) - alpha;
    };
    const c = bisect(total, 1, 6, 36);
    return { ts, cs: shape.map((s) => s * c) };
  }
  const r = new GsRecursion(0);
  const cs: number[] = [];
  let prev = 0;
  ts.forEach((t, k) => {
    const target = spend(kind, t, alpha) - prev;
    const c = bisect((cc) => {
      const p = r.cross(t, cc);
      return p.up + p.down - target;
    }, 0.3, 9, 46);
    cs.push(c);
    prev = spend(kind, t, alpha);
    if (k < K - 1) r.advance(t, c);
  });
  return { ts, cs };
}

/**
 * Factor de inflación R (información máxima / información del diseño fijo) para alcanzar la potencia pedida y tamaños
 * muestrales esperados relativos al diseño fijo bajo H₁ y H₀.
 */
export function designStats(ts: number[], cs: number[], power = 0.8, alpha = 0.05) {
  const d = PhiInv(1 - alpha / 2) + PhiInv(power);
  const pw = (R: number) => stopProbs(ts, cs, d * Math.sqrt(R)).up.reduce((a, b) => a + b, 0);
  const R = bisect((R) => pw(R) - power, 0.6, 2.5, 30);
  const EN = (theta: number) => {
    const p = stopProbs(ts, cs, theta);
    let e = 0;
    let acc = 0;
    ts.forEach((t, k) => {
      const s = k < ts.length - 1 ? p.up[k] + p.down[k] : 1 - acc;
      acc += p.up[k] + p.down[k];
      e += s * t;
    });
    return R * e;
  };
  const p0 = stopProbs(ts, cs, 0);
  return { R, EN1: EN(d * Math.sqrt(R)), EN0: EN(0), drift: d * Math.sqrt(R), alphaPer: p0.up.map((u, k) => u + p0.down[k]) };
}

/* ------------------------------------------------------------------ */
/* Fronteras de mezcla normal (Robbins) y secuencias de confianza      */
/* ------------------------------------------------------------------ */

/**
 * Frontera de la martingala de mezcla normal para una suma S_t de incrementos σ-subgaussianos:
 * M_t = (1 + ρ²σ²t)^(-1/2) exp(ρ² S_t² / (2 (1 + ρ²σ²t))) ≥ 1/α  ⟺  |S_t| ≥ u(t).
 */
export function mixtureBound(t: number, sigma: number, rho: number, alpha = 0.05) {
  const v = sigma * sigma * t;
  return Math.sqrt((v + 1 / (rho * rho)) * (2 * Math.log(1 / alpha) + Math.log(1 + rho * rho * v)));
}

/** ρ que minimiza la frontera de mezcla en el instante t0 (búsqueda en escala logarítmica). */
export function bestRho(t0: number, sigma: number, alpha = 0.05) {
  let best = 1;
  let bv = Infinity;
  for (let i = 0; i <= 400; i++) {
    const rho = 10 ** (-4 + (6 * i) / 400);
    const v = mixtureBound(t0, sigma, rho, alpha);
    if (v < bv) {
      bv = v;
      best = rho;
    }
  }
  return best;
}

/** Paleta con significado en la lección. */
export const COL = {
  path: 'var(--viz-1)',
  bad: 'var(--viz-8)',
  good: 'var(--viz-3)',
  cs: 'var(--viz-3)',
  bet: 'var(--viz-5)',
  fixed: 'var(--viz-2)',
  bound: 'var(--viz-7)',
};
