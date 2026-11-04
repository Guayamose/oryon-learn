/*
  Utilidades de presentación de los interactivos de m12-l05: escalas, marcas, paleta de clusters y estilos de texto SVG.
  El cálculo está en core.ts (DBSCAN, OPTICS, HDBSCAN) y en levelset.ts (conjuntos de nivel), y los datos en data.ts.
*/
import type { CSSProperties } from 'react';
import type { Pt } from './core';

export { useNarrow, useWidth, num, pct, clamp, r2 } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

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

/** Colores de cluster (tokens categóricos). El ruido va en gris. */
export const CLUSTER_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)', 'var(--viz-4)', 'var(--viz-6)'];
export const NEUTRAL = 'var(--ink-3)';
export const colorOfLabel = (l: number) => (l < 0 ? NEUTRAL : CLUSTER_COLORS[l % CLUSTER_COLORS.length]);

/** Escalas con la misma unidad en x e y para un diagrama de dispersión. */
export function fitScales(pts: Pt[], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale; k: number } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / Math.max(1e-9, x1 - x0), (hgt - 2 * pad) / Math.max(1e-9, y1 - y0));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { sx: (v) => p2(w / 2 + (v - cx) * k), sy: (v) => p2(hgt / 2 - (v - cy) * k), k };
}

/** Altura (en píxeles) que pide un diagrama de dispersión de proporciones dadas para un ancho w. */
export function scatterHeight(pts: Pt[], w: number, pad = 12, min = 190, max = 330): number {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const ratio = (Math.max(...ys) - Math.min(...ys)) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs));
  return Math.round(Math.min(max, Math.max(min, ratio * (w - 2 * pad) + 2 * pad)));
}
