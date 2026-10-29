/*
  Utilidades de presentación compartidas por los interactivos de m05-l01: formato numérico, texto SVG en coordenadas
  matemáticas, eje inferior con marcas dentro del recuadro de un <Plot> y montaje solo en cliente.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export { useNarrow } from '@/widgets/kit';

/** Número con signo menos tipográfico y sin "−0". */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Número grande o pequeño en notación compacta para lecturas (1.2e6 → «1.2·10⁶»). */
export function big(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return num(x);
  const a = Math.abs(x);
  if (a >= 1e5 || (a > 0 && a < 1e-3)) {
    const e = Math.floor(Math.log10(a));
    const m = x / 10 ** e;
    const sup = String(e)
      .replace('-', '⁻')
      .replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
    return `${num(m, digits)}·10${sup}`;
  }
  return num(x, digits);
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (evita avisos de hidratación en controles con estilos dinámicos). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

const px = (v: number) => Math.round(v * 100) / 100;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
  color,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
  color?: string;
}) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: color ?? 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** Rectángulo en coordenadas matemáticas (esquinas opuestas). */
export function Box({
  x0,
  x1,
  y0,
  y1,
  fill,
  fillOpacity = 1,
  stroke,
  strokeWidth = 1,
  onClick,
  title,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
  onClick?: () => void;
  title?: string;
}) {
  const { sx, sy } = usePlot();
  const xa = Math.min(sx(x0), sx(x1));
  const xb = Math.max(sx(x0), sx(x1));
  const ya = Math.min(sy(y0), sy(y1));
  const yb = Math.max(sy(y0), sy(y1));
  return createElement(
    'rect',
    {
      x: px(xa),
      y: px(ya),
      width: px(Math.max(0, xb - xa)),
      height: px(Math.max(0, yb - ya)),
      fill: fill ?? 'none',
      fillOpacity,
      stroke: stroke ?? 'none',
      strokeWidth,
      onClick,
      style: onClick ? { cursor: 'pointer', pointerEvents: 'auto' } : undefined,
    },
    title ? createElement('title', null, title) : null,
  );
}

/** Marcas «bonitas» entre lo y hi. */
export function niceTicks(lo: number, hi: number, count = 6): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9 * span; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/**
 * Eje horizontal con marcas y números dibujado con su línea base en y = at (coordenadas matemáticas); los números
 * quedan 14 px por debajo, así que el dominio vertical del <Plot> debe dejar ese hueco por debajo de `at`.
 */
export function XAxis({ at = 0, ticks, grid = false, format = (v: number) => num(v, Math.abs(v) < 10 && v % 1 !== 0 ? 1 : 0), top }: { at?: number; ticks?: number[]; grid?: boolean; format?: (v: number) => string; top?: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const all = ticks ?? niceTicks(xDomain[0], xDomain[1], 6);
  const ts = all.filter((t) => sx(t) > sx(xDomain[0]) + 12 && sx(t) < sx(xDomain[1]) - 12);
  const y = sy(at);
  return createElement(
    'g',
    { 'aria-hidden': true },
    grid && ts.map((t) => createElement('line', { key: `g${t}`, x1: sx(t), x2: sx(t), y1: sy(top ?? yDomain[1]), y2: y, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
    createElement('line', { x1: sx(xDomain[0]), x2: sx(xDomain[1]), y1: y, y2: y, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
    ts.map((t) => createElement('line', { key: `t${t}`, x1: sx(t), x2: sx(t), y1: y, y2: y + 4, stroke: 'var(--viz-axis)', strokeWidth: 1 })),
    ts.map((t) =>
      createElement(
        'text',
        { key: `l${t}`, x: sx(t), y: y + 15, textAnchor: 'middle', style: { fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11, fontVariantNumeric: 'tabular-nums' } },
        format(t),
      ),
    ),
  );
}

/** Eje vertical con marcas a la izquierda de x = at (el dominio horizontal debe dejar ~34 px a su izquierda). */
export function YAxis({ at, ticks, format = (v: number) => num(v, 1), grid = false }: { at?: number; ticks: number[]; format?: (v: number) => string; grid?: boolean }) {
  const { xDomain, sx, sy } = usePlot();
  const x = sx(at ?? xDomain[0]);
  return createElement(
    'g',
    { 'aria-hidden': true },
    grid && ticks.map((t) => createElement('line', { key: `g${t}`, x1: x, x2: sx(xDomain[1]), y1: sy(t), y2: sy(t), stroke: 'var(--viz-grid)', strokeWidth: 1 })),
    ticks.map((t) =>
      createElement(
        'text',
        { key: `l${t}`, x: x - 6, y: sy(t) + 4, textAnchor: 'end', style: { fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11, fontVariantNumeric: 'tabular-nums' } },
        format(t),
      ),
    ),
  );
}

/** Título pequeño de un gráfico dentro de un interactivo. */
export function PlotTitle({ children }: { children: ReactNode }) {
  return createElement('div', { style: { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.25rem' } }, children);
}
