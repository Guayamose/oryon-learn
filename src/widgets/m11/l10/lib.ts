/*
  Utilidades compartidas por los interactivos de m11-l10 (k vecinos más próximos y la maldición de la dimensionalidad).
  Contiene: marco SVG con ejes, rótulos con halo, escalas y marcas lineales y logarítmicas, funciones de la normal
  y la binomial (para los errores asintóticos exactos de Cover y Hart) y la mezcla de colores para los mapas de clases.
  Todo es determinista: la aleatoriedad sale de rng(seed) del kit.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2 } from '@/widgets/kit';
export type Rng = ReturnType<typeof kitRng>;
export const makeRng = kitRng;

const p2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico. */
export const sn = (x: number, digits = 2) => {
  const s = x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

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
export const logScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((Math.log10(v) - Math.log10(d0)) / (Math.log10(d1) - Math.log10(d0))) * (p1 - p0));

export interface Tick {
  v: number;
  label?: string;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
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

/** Marcas en las potencias de 10 entre lo y hi (con etiqueta 10^k abreviada). */
export function logTicks(lo: number, hi: number, every = 1): Tick[] {
  const out: Tick[] = [];
  const a = Math.ceil(Math.log10(lo) - 1e-9);
  const b = Math.floor(Math.log10(hi) + 1e-9);
  for (let k = a; k <= b; k++) {
    if ((k - a) % every !== 0) continue;
    const v = 10 ** k;
    const label = k >= 0 && k <= 3 ? String(v) : `1e${k < 0 ? '−' : ''}${Math.abs(k)}`;
    out.push({ v, label });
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
  grid = true,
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
  grid?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...(grid ? xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      ...(grid ? yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      yTicks.length ? h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }) : null,
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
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
/* Probabilidad                                                        */
/* ------------------------------------------------------------------ */

export const normPdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** Φ(x) con la aproximación de erf de Abramowitz y Stegun 7.1.26 (error absoluto < 1.5e-7). */
export function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

export const expit = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** P(Bin(k, p) ≤ m). */
export function binomCdf(m: number, k: number, p: number): number {
  let s = 0;
  let c = 1; // C(k, j)
  for (let j = 0; j <= m; j++) {
    if (j > 0) c = (c * (k - j + 1)) / j;
    s += c * p ** j * (1 - p) ** (k - j);
  }
  return Math.min(1, s);
}

/** Probabilidad de que la mayoría de k etiquetas Bernoulli(η) (k impar) no coincida con una etiqueta Bernoulli(η) independiente. */
export function majorityError(eta: number, k: number): number {
  const m = (k - 1) / 2;
  const pLow = binomCdf(m, k, eta); // la mayoría vota 0
  return eta * pLow + (1 - eta) * (1 - pLow);
}

/** Volumen de la bola unidad de R^d: π^{d/2} / Γ(d/2 + 1), por recurrencia V_d = V_{d−2} · 2π / d. */
export function unitBallVolume(d: number): number {
  let v = d % 2 === 0 ? 1 : 2;
  for (let j = d % 2 === 0 ? 2 : 3; j <= d; j += 2) v *= (2 * Math.PI) / j;
  return v;
}

/** log10 de la fracción del volumen de [0, 1]^d dentro de la bola inscrita de radio 1/2 (sin desbordamientos). */
export function log10BallFraction(d: number): number {
  let lv = d % 2 === 0 ? 0 : Math.log10(2);
  for (let j = d % 2 === 0 ? 2 : 3; j <= d; j += 2) lv += Math.log10((2 * Math.PI) / j);
  return lv - d * Math.log10(2);
}

/** Fracción en texto: porcentaje si es grande, notación 1e−k si no. */
export function fmtFraction(log10v: number): string {
  if (log10v > -3) return `${(100 * 10 ** log10v).toFixed(2)} %`;
  const e = Math.floor(log10v);
  const m = 10 ** (log10v - e);
  return `${m.toFixed(2)}e−${-e}`;
}

/* ------------------------------------------------------------------ */
/* Colores                                                             */
/* ------------------------------------------------------------------ */

/** Convierte '#rrggbb' o 'rgb(r, g, b)' en [r, g, b]. */
export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}

/** Mezcla a sobre b con peso t ∈ [0, 1]. */
export const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  Math.round(b[0] + (a[0] - b[0]) * t),
  Math.round(b[1] + (a[1] - b[1]) * t),
  Math.round(b[2] + (a[2] - b[2]) * t),
];
