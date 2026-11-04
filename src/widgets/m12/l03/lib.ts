/*
  Utilidades de presentación de los interactivos de m12-l03: escalas, marcas, rótulos con halo, paleta de clusters y el
  dibujo del dendrograma. El cálculo está en core.ts y los datos en data.ts.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import type { Merge } from './core';

export { useNarrow, useWidth, num, pct, clamp, r2 } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

export interface Tick {
  v: number;
  label: string;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: fmtTick(vv) });
  }
  return out;
}

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Colores de cluster (todos los tokens categóricos; en gris, lo que no tiene identidad propia). */
export const CLUSTER_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)', 'var(--viz-4)', 'var(--viz-6)'];
export const NEUTRAL = 'var(--ink-3)';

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

export interface DendroGeom {
  /** posición horizontal en píxeles de cada nodo (hojas 0..n-1 y fusiones n..2n-2) */
  x: number[];
  /** altura (en datos) de cada nodo: 0 para las hojas */
  y: number[];
  sx: Scale;
  sy: Scale;
}

/** Trazo en U de la fusión s: de cada hijo sube hasta la altura de la fusión y los dos se unen en horizontal. */
export function mergePath(g: DendroGeom, merges: Merge[], s: number): string {
  const m = merges[s];
  const xa = g.sx(g.x[m.a]);
  const xb = g.sx(g.x[m.b]);
  const ya = g.sy(g.y[m.a]);
  const yb = g.sy(g.y[m.b]);
  const yh = g.sy(m.h);
  return `M${xa},${ya}L${xa},${yh}L${xb},${yh}L${xb},${yb}`;
}

/** Escalas de un diagrama de dispersión con la misma unidad en x e y (para que las distancias se lean bien). */
export function fitScales(pts: [number, number][], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / Math.max(1e-9, x1 - x0), (hgt - 2 * pad) / Math.max(1e-9, y1 - y0));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { sx: (v) => p2(w / 2 + (v - cx) * k), sy: (v) => p2(hgt / 2 - (v - cy) * k) };
}
