/*
  Utilidades compartidas por los interactivos de m11-l23 (selección de características).
  Contiene: marco SVG con ejes, rótulos con halo, escalas y marcas, estadísticos básicos, la función digamma y el
  estimador de información mutua por vecinos más próximos entre variables continuas y una etiqueta discreta
  (Ross, 2014; variante de Kraskov, Stögbauer y Grassberger, 2004) que usa la lección en sus celdas de Python.
  Todo es determinista.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2 } from '@/widgets/kit';
export type Rng = ReturnType<typeof kitRng>;
export const makeRng = kitRng;

const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos de panel                                                    */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/* ------------------------------------------------------------------ */
/* Escalas y marcas                                                    */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

/** Escala logarítmica (base 10) de [d0, d1] a [p0, p1]. */
export const logScaleOf = (d0: number, d1: number, p0: number, p1: number): Scale => {
  const a = Math.log10(d0);
  const b = Math.log10(d1);
  return (v) => p2(p0 + ((Math.log10(Math.max(v, 1e-12)) - a) / (b - a)) * (p1 - p0));
};

export interface Tick {
  v: number;
  label?: string;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function linearTicks(lo: number, hi: number, target = 5, fmt: (v: number) => string = fmtTick): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: fmt(vv) });
  }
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

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export function Frame({
  width,
  height,
  m,
  sx,
  sy,
  xTicks,
  yTicks,
  xLabel,
  yLabel,
  ariaLabel,
  children,
  clip = true,
  svgRef,
  svgProps,
}: {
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
  clip?: boolean;
  svgRef?: (el: SVGSVGElement | null) => void;
  svgProps?: Record<string, unknown>;
}) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' }, ref: svgRef, ...svgProps },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      yTicks.length ? h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }) : null,
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0, y: 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', clip ? { clipPath: `url(#${id})` } : null, children),
  );
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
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
/* Estadística                                                         */
/* ------------------------------------------------------------------ */

export const mean = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : NaN;
};
export const sd = (a: ArrayLike<number>, ddof = 1) => {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return a.length > ddof ? Math.sqrt(s / (a.length - ddof)) : NaN;
};

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/* ------------------------------------------------------------------ */
/* Digamma e información mutua por vecinos                             */
/* ------------------------------------------------------------------ */

/** ψ(x) para x > 0: recurrencia hasta x >= 6 y desarrollo asintótico (error < 1e-10). */
export function digamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r -= 1 / x;
    x += 1;
  }
  const f = 1 / (x * x);
  return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f * (1 / 240 - f / 132))));
}

/**
 * Información mutua (en nats) entre un vector continuo de d columnas y una etiqueta discreta: estimador de Ross (2014).
 * cols[j] es la columna j (longitud n); se estandarizan y la distancia es la de Chebyshev. Es el algoritmo de la lección:
 * ψ(n) + ⟨ψ(k_i)⟩ − ⟨ψ(N_{y_i})⟩ − ⟨ψ(m_i)⟩, con m_i los puntos (de cualquier clase) a distancia <= la del k-ésimo vecino de su clase.
 */
export function miClass(cols: ArrayLike<number>[], y: ArrayLike<number>, k = 3): number {
  const d = cols.length;
  const n = y.length;
  const Z = cols.map((c) => {
    const m = mean(c);
    const s = Math.sqrt(sd(c) ** 2 * ((n - 1) / n)) || 1;
    const o = new Float64Array(n);
    for (let i = 0; i < n; i++) o[i] = (c[i] - m) / s;
    return o;
  });
  const cnt = new Map<number, number>();
  for (let i = 0; i < n; i++) cnt.set(y[i], (cnt.get(y[i]) ?? 0) + 1);
  const dist = new Float64Array(n);
  const best = new Float64Array(k);
  let sumK = 0;
  let sumN = 0;
  let sumM = 0;
  let used = 0;
  for (let i = 0; i < n; i++) {
    const Ny = cnt.get(y[i]) ?? 0;
    if (Ny < 2) continue;
    const kc = Math.min(k, Ny - 1);
    best.fill(Infinity);
    for (let j = 0; j < n; j++) {
      let dm = 0;
      for (let c = 0; c < d; c++) {
        const dd = Math.abs(Z[c][i] - Z[c][j]);
        if (dd > dm) dm = dd;
      }
      dist[j] = dm;
      if (j !== i && y[j] === y[i] && dm < best[kc - 1]) {
        let t = kc - 1;
        while (t > 0 && best[t - 1] > dm) {
          best[t] = best[t - 1];
          t--;
        }
        best[t] = dm;
      }
    }
    const rad = best[kc - 1];
    let m = -1;
    for (let j = 0; j < n; j++) if (dist[j] <= rad) m++;
    sumK += digamma(kc);
    sumN += digamma(Ny);
    sumM += digamma(m);
    used++;
  }
  if (!used) return 0;
  return Math.max(0, digamma(used) + sumK / used - sumN / used - sumM / used);
}
