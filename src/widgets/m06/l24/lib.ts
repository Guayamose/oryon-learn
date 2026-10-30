import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/** true tras montar en el cliente: los cálculos pesados y el 3D se hacen solo en el navegador. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

const px = (v: number) => Math.round(v * 100) / 100;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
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
        fill: 'var(--ink-2)',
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

/** Círculo SVG en coordenadas matemáticas (el radio se da en unidades del eje x). */
export function MathCircle({ center, r, color, width = 1.5, dashed, fill, fillOpacity = 0.12 }: { center: Vec2; r: number; color: string; width?: number; dashed?: boolean; fill?: string; fillOpacity?: number }) {
  const { sx, sy } = usePlot();
  const rp = Math.abs(sx(center[0] + r) - sx(center[0]));
  return createElement('circle', {
    cx: px(sx(center[0])),
    cy: px(sy(center[1])),
    r: px(rp),
    fill: fill ?? 'none',
    fillOpacity: fill ? fillOpacity : undefined,
    stroke: color,
    strokeWidth: width,
    strokeDasharray: dashed ? '5 4' : undefined,
  });
}

/** Interpolación bilineal en una rejilla regular guardada por filas (fila = y, columna = x). */
export function bilinear(Z: ArrayLike<number>, nx: number, ny: number, x0: number, y0: number, hx: number, hy: number, x: number, y: number): number {
  const fx = Math.min(nx - 1.000001, Math.max(0, (x - x0) / hx));
  const fy = Math.min(ny - 1.000001, Math.max(0, (y - y0) / hy));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const tx = fx - i;
  const ty = fy - j;
  const z00 = Z[j * nx + i];
  const z10 = Z[j * nx + i + 1];
  const z01 = Z[(j + 1) * nx + i];
  const z11 = Z[(j + 1) * nx + i + 1];
  return (1 - ty) * ((1 - tx) * z00 + tx * z10) + ty * ((1 - tx) * z01 + tx * z11);
}

function hexToRgb(h: string): [number, number, number] {
  const s = h.trim().replace('#', '');
  const v = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  const n = parseInt(v.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Color de una rampa de colores hex para t ∈ [0, 1]. */
export function ramp(stops: string[], t: number): string {
  const u = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const k = Math.min(stops.length - 2, Math.floor(u));
  const a = hexToRgb(stops[k]);
  const b = hexToRgb(stops[k + 1]);
  const f = u - k;
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * f));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Formato compacto de pérdidas que abarcan varios órdenes de magnitud. */
export function fmtLoss(x: number): string {
  if (!Number.isFinite(x)) return '∞';
  if (x >= 100) return x.toFixed(0);
  if (x >= 10) return x.toFixed(1);
  if (x >= 0.1) return x.toFixed(3);
  if (x >= 0.001) return x.toFixed(4);
  return x.toExponential(1).replace('-', '−');
}

/** Signo menos tipográfico en lecturas. */
export const minus = (s: string) => s.replace(/^-/, '−');
