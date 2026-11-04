/*
  Utilidades de presentación de los interactivos de m12-l08: marco de gráfica con ejes lineales o logarítmicos, trazados y
  rótulos con halo, y la paleta de componentes. El cálculo vive en core.ts y los datos en data.ts.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

/** Colores de componente (tokens categóricos): azul, naranja, aguamarina, magenta, violeta, rojo. */
export const COMP = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)'];

export const minus = (s: string) => (s.startsWith('-') ? `−${s.slice(1)}` : s);

export interface AxisDef {
  domain: [number, number];
  log?: boolean;
  ticks?: { v: number; label: string }[];
  label?: string;
}

export function linearTicks(lo: number, hi: number, target = 5): { v: number; label: string }[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: { v: number; label: string }[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: minus(String(Math.abs(vv) < 1e-12 ? 0 : Number(vv.toPrecision(6)))) });
  }
  return out;
}

/** Marcas logarítmicas (1, 10, 100...) con exponentes legibles. */
export function logTicks(lo: number, hi: number, mult: number[] = [1]): { v: number; label: string }[] {
  const out: { v: number; label: string }[] = [];
  for (let k = Math.floor(Math.log10(lo)) - 1; k <= Math.ceil(Math.log10(hi)); k++)
    for (const m of mult) {
      const v = m * 10 ** k;
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push({ v, label: k >= 4 || k <= -3 ? `${m}e${k}`.replace('e-', 'e−') : minus(String(Number(v.toPrecision(6)))) });
    }
  return out;
}

export type Scale = (v: number) => number;

export interface ChartCtx {
  sx: Scale;
  sy: Scale;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  ix: (px: number) => number;
}

function makeScale(ax: AxisDef, a: number, b: number): { f: Scale; inv: Scale } {
  const [d0, d1] = ax.domain;
  if (ax.log) {
    const l0 = Math.log(d0);
    const l1 = Math.log(d1);
    return { f: (v) => p2(a + ((Math.log(Math.max(v, 1e-300)) - l0) / (l1 - l0)) * (b - a)), inv: (p) => Math.exp(l0 + ((p - a) / (b - a)) * (l1 - l0)) };
  }
  return { f: (v) => p2(a + ((v - d0) / (d1 - d0)) * (b - a)), inv: (p) => d0 + ((p - a) / (b - a)) * (d1 - d0) };
}

/** Marco de gráfica: rejilla horizontal, ejes, marcas y recorte del área de trazado. */
export function Chart({
  width,
  height,
  x,
  y,
  margin,
  children,
  ariaLabel,
}: {
  width: number;
  height: number;
  x: AxisDef;
  y: AxisDef;
  margin?: { top?: number; right?: number; bottom?: number; left?: number };
  children: (c: ChartCtx) => ReactNode;
  ariaLabel?: string;
}) {
  const id = useId().replace(/:/g, '');
  const m = { top: 8, right: 10, bottom: x.label ? 36 : 22, left: y.label ? 46 : 38, ...margin };
  const x0 = m.left;
  const x1 = width - m.right;
  const y0 = height - m.bottom;
  const y1 = m.top;
  const { f: sx, inv: ix } = makeScale(x, x0, x1);
  const { f: sy } = makeScale(y, y0, y1);
  const ctx: ChartCtx = { sx, sy, x0, x1, y0, y1, ix };
  const xt = x.ticks ?? linearTicks(x.domain[0], x.domain[1], Math.max(3, Math.floor(width / 80)));
  const yt = y.ticks ?? linearTicks(y.domain[0], y.domain[1], 4);
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width: '100%', height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id: `clip${id}` }, h('rect', { x: x0, y: y1 - 2, width: Math.max(0, x1 - x0), height: Math.max(0, y0 - y1 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      yt.map((t) =>
        h(
          'g',
          { key: `y${t.v}` },
          h('line', { x1: x0, x2: x1, y1: sy(t.v), y2: sy(t.v), stroke: 'var(--viz-grid)', strokeWidth: 1 }),
          h('text', { x: x0 - 6, y: sy(t.v) + 3.5, textAnchor: 'end', style: TXT }, t.label),
        ),
      ),
      xt.map((t) =>
        h(
          'g',
          { key: `x${t.v}` },
          h('line', { x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y0 + 4, stroke: 'var(--viz-axis)', strokeWidth: 1 }),
          h('text', { x: sx(t.v), y: y0 + 15, textAnchor: 'middle', style: TXT }, t.label),
        ),
      ),
      h('line', { x1: x0, x2: x1, y1: y0, y2: y0, stroke: 'var(--viz-axis)', strokeWidth: 1.2 }),
      x.label ? h('text', { x: (x0 + x1) / 2, y: height - 4, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5 } }, x.label) : null,
      y.label ? h('text', { x: 11, y: (y0 + y1) / 2, textAnchor: 'middle', transform: `rotate(-90 11 ${(y0 + y1) / 2})`, style: { ...TXT, fontSize: 11.5 } }, y.label) : null,
    ),
    h('g', { clipPath: `url(#clip${id})` }, children(ctx)),
  );
}

/** Trazo d de una curva (xs, ys); los valores no finitos rompen el trazo y se recorta a clipY si se da. */
export function pathOf(xs: ArrayLike<number>, ys: ArrayLike<number>, c: { sx: Scale; sy: Scale }, clipY?: [number, number]): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    let v = ys[i];
    if (!Number.isFinite(v)) {
      pen = false;
      continue;
    }
    if (clipY) v = Math.min(clipY[1], Math.max(clipY[0], v));
    d += `${pen ? 'L' : 'M'}${c.sx(xs[i])},${c.sy(v)}`;
    pen = true;
  }
  return d;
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

/** Mínimo y máximo de una lista de números. */
export function extent(a: ArrayLike<number>): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < lo) lo = a[i];
    if (a[i] > hi) hi = a[i];
  }
  return [lo, hi];
}
