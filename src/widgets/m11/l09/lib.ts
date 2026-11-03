/*
  Utilidades compartidas por los interactivos de m11-l09 (ajuste de hiperparámetros).
  Contiene: marco SVG con ejes, rótulos con halo, escalas lineales y logarítmicas, una rampa de color hecha con
  tokens, successive halving y los brackets de Hyperband (los mismos algoritmos que las celdas de la lección)
  y la decodificación de la matriz de aciertos de la celda «Sobreajustar la validación». Todo es determinista.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, r2 } from '@/widgets/kit';
export type Rng = ReturnType<typeof kitRng>;
export const makeRng = kitRng;

const p2 = (x: number) => Math.round(x * 100) / 100;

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
export const logScaleOf = (d0: number, d1: number, p0: number, p1: number): Scale => {
  const s = scaleOf(Math.log(d0), Math.log(d1), p0, p1);
  return (v) => s(Math.log(v));
};

export interface Tick {
  v: number;
  label?: string;
}

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  return minus(String(r));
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

/** Potencias de 10 entre 10^a y 10^b (exponentes enteros), rotuladas como 1e−3. */
export function decadeTicks(a: number, b: number): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.ceil(a - 1e-9); k <= Math.floor(b + 1e-9); k++) out.push({ v: k, label: k === 0 ? '1' : minus(`1e${k}`) });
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

/** Rampa secuencial hecha solo con tokens: t = 0 (bueno) azul intenso, t = 1 (malo) casi fondo. */
export const ramp = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  const k = Math.round(8 + 84 * (1 - c) ** 1.15);
  return `color-mix(in oklab, var(--viz-1) ${k}%, var(--viz-surface))`;
};

/* ------------------------------------------------------------------ */
/* Estadística                                                         */
/* ------------------------------------------------------------------ */

export const mean = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : NaN;
};

/** Permutación aleatoria de 0..n-1 (Fisher-Yates). */
export function permutation(g: Rng, n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Esperanza del máximo de N normales estándar independientes (trapecios). */
export function expectedMaxNormal(N: number): number {
  if (N <= 1) return 0;
  const a = -8;
  const b = 8;
  const steps = 1600;
  const dx = (b - a) / steps;
  let s = 0;
  for (let i = 0; i <= steps; i++) {
    const x = a + i * dx;
    const w = i === 0 || i === steps ? 0.5 : 1;
    s += w * x * N * normPdf(x) * normCdf(x) ** (N - 1);
  }
  return s * dx;
}
function erfc(x: number): number {
  // Numerical Recipes, error relativo < 1.2e-7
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

/* ------------------------------------------------------------------ */
/* Successive halving e Hyperband (como en las celdas)                 */
/* ------------------------------------------------------------------ */

export interface ShRound {
  r: number; // épocas a las que se evalúa en esta ronda
  alive: number[]; // configuraciones evaluadas en esta ronda
  kept: number[]; // las que pasan a la siguiente (vacío en la última)
  cost: number; // coste acumulado en épocas, reanudando
}

/**
 * Successive halving con reanudación: en cada ronda evalúa a las vivas tras r épocas, se queda con
 * max(1, floor(n / eta)) (empates: el orden de entrada) y multiplica r por eta. Para cuando queda una
 * o cuando r·eta superaría rMax. err(i, r) es el error de la configuración i tras r épocas.
 */
export function successiveHalving(ids: number[], err: (i: number, r: number) => number, rMin: number, eta: number, rMax: number) {
  let alive = [...ids];
  let r = rMin;
  let prev = 0;
  let cost = 0;
  const rounds: ShRound[] = [];
  for (;;) {
    cost += (r - prev) * alive.length;
    const order = alive.map((i, j) => ({ i, j, e: err(i, r) })).sort((a, b) => a.e - b.e || a.j - b.j);
    const last = alive.length === 1 || r * eta > rMax;
    const kept = last ? [] : order.slice(0, Math.max(1, Math.floor(alive.length / eta))).map((o) => o.i);
    rounds.push({ r, alive, kept, cost });
    if (last) return { best: order[0].i, bestErr: order[0].e, cost, rounds };
    alive = kept;
    prev = r;
    r *= eta;
  }
}

/** (s, n, r) de cada bracket de Hyperband (algoritmo 1 de Li et al., 2018). */
export function brackets(R: number, eta: number) {
  const sMax = Math.floor(Math.log(R) / Math.log(eta) + 1e-9);
  const B = (sMax + 1) * R;
  const out: { s: number; n: number; r: number }[] = [];
  for (let s = sMax; s >= 0; s--) out.push({ s, n: Math.ceil(((B / R) * eta ** s) / (s + 1)), r: Math.round(R * eta ** -s) });
  return out;
}

/* ------------------------------------------------------------------ */
/* Matriz de aciertos empaquetada                                      */
/* ------------------------------------------------------------------ */

/** Decodifica la salida de np.packbits(axis=1) en una matriz rows x cols de 0 y 1. */
export function unpackBits(b64: string, rows: number, cols: number, rowBytes: number): Uint8Array {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  let buf = 0;
  let nb = 0;
  for (const ch of b64) {
    const v = A.indexOf(ch);
    if (v < 0) continue; // '=' de relleno
    buf = ((buf << 6) | v) & 0xffffff;
    nb += 6;
    if (nb >= 8) {
      nb -= 8;
      bytes.push((buf >> nb) & 255);
    }
  }
  const out = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const byte = bytes[r * rowBytes + (c >> 3)];
      out[r * cols + c] = (byte >> (7 - (c & 7))) & 1;
    }
  }
  return out;
}
