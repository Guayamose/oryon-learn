/*
  Utilidades compartidas por los interactivos de m11-l08 (validación cruzada, fugas y pipelines).
  Contiene: marco SVG con ejes, rótulos con halo, escalas y marcas, estadísticos básicos, generadores de
  índices de validación cruzada (los mismos algoritmos que las celdas de la lección) y un generador
  pseudoaleatorio con semilla. Todo es determinista.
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

export const note: CSSProperties = { marginTop: '0.4rem', fontSize: '0.82rem', color: 'var(--ink-2)', lineHeight: 1.5 };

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
export const corr = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
};

/** Esperanza del máximo de N normales estándar independientes (integración numérica por trapecios). */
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

/** Permutación aleatoria de 0..n-1 (Fisher-Yates). */
export function permutation(g: Rng, n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Generadores de pliegues (índices de validación por iteración)        */
/* ------------------------------------------------------------------ */

export interface Split {
  train: number[];
  val: number[];
}

const complementOf = (n: number, val: number[]) => {
  const inVal = new Uint8Array(n);
  for (const i of val) inVal[i] = 1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (!inVal[i]) out.push(i);
  return out;
};

export function kfoldSplits(n: number, k: number, g: Rng): Split[] {
  const perm = permutation(g, n);
  const out: Split[] = [];
  for (let f = 0; f < k; f++) {
    const val = perm.filter((_, j) => j % k === f).sort((a, b) => a - b);
    out.push({ val, train: complementOf(n, val) });
  }
  return out;
}

/** Estratificado: baraja dentro de cada clase, concatena las clases y reparte por turnos sin reiniciar el turno. */
export function stratifiedSplits(y: number[], k: number, g: Rng): Split[] {
  const n = y.length;
  const classes = [...new Set(y)].sort((a, b) => a - b);
  const order: number[] = [];
  for (const c of classes) {
    const idx = y.map((v, i) => (v === c ? i : -1)).filter((i) => i >= 0);
    const p = permutation(g, idx.length);
    for (const j of p) order.push(idx[j]);
  }
  const folds: number[][] = Array.from({ length: k }, () => []);
  order.forEach((i, j) => folds[j % k].push(i));
  return folds.map((val) => {
    const v = [...val].sort((a, b) => a - b);
    return { val: v, train: complementOf(n, v) };
  });
}

/** Por grupos: el grupo más grande primero, al pliegue con menos muestras (regla de GroupKFold sin barajar). */
export function groupSplits(groups: number[], k: number): Split[] {
  const n = groups.length;
  const labels = [...new Set(groups)].sort((a, b) => a - b);
  const counts = labels.map((l) => groups.filter((v) => v === l).length);
  const order = labels.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || b - a);
  const load = new Array(k).fill(0);
  const foldOf = new Map<number, number>();
  for (const i of order) {
    let f = 0;
    for (let j = 1; j < k; j++) if (load[j] < load[f]) f = j;
    foldOf.set(labels[i], f);
    load[f] += counts[i];
  }
  return Array.from({ length: k }, (_, f) => {
    const val = groups.map((v, i) => (foldOf.get(v) === f ? i : -1)).filter((i) => i >= 0);
    return { val, train: complementOf(n, val) };
  });
}

/** TimeSeriesSplit: k + 1 bloques; la iteración j valida el bloque j + 1. maxTrain = ventana deslizante. */
export function timeSplits(n: number, k: number, gap = 0, maxTrain?: number): Split[] {
  const test = Math.floor(n / (k + 1));
  const out: Split[] = [];
  for (let j = 0; j < k; j++) {
    const vs = n - (k - j) * test;
    const te = vs - gap;
    const ts = maxTrain === undefined ? 0 : Math.max(0, te - maxTrain);
    const train: number[] = [];
    for (let i = ts; i < te; i++) train.push(i);
    const val: number[] = [];
    for (let i = vs; i < vs + test; i++) val.push(i);
    out.push({ train, val });
  }
  return out;
}

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/-/g, '−');

/** Número con signo explícito (+ o −). */
export const signed = (x: number, digits = 1) => {
  const s = Math.abs(x).toFixed(digits);
  return Number(s) === 0 ? s : `${x >= 0 ? '+' : '−'}${s}`;
};
