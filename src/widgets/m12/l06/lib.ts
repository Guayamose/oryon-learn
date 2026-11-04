/*
  Utilidades de presentación de los interactivos de m12-l06: escalas, marcas, rótulos con halo, paleta de clusters y
  color divergente para pintar autovectores. El cálculo está en core.ts y los datos en data.ts.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import type { Pt } from './core';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0 || 1)) * (p1 - p0));

export const minus = (s: string) => (s.startsWith('-') ? `−${s.slice(1)}` : s);

export function linearTicks(lo: number, hi: number, target = 5): { v: number; label: string }[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  const out: { v: number; label: string }[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: minus(String(Math.abs(vv) < 1e-12 ? 0 : Number(vv.toPrecision(6)))) });
  }
  return out;
}

/** Escalas de un diagrama de dispersión con la misma unidad en x e y. */
export function fitScales(pts: Pt[], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale } {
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

/** Escalas independientes en x e y (para incrustaciones, cuyas coordenadas no tienen unidad común). */
export function fitScalesFree(pts: Pt[], w: number, hgt: number, pad = 14): { sx: Scale; sy: Scale } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  if (x1 - x0 < 1e-9) {
    x0 -= 1;
    x1 += 1;
  }
  if (y1 - y0 < 1e-9) {
    y0 -= 1;
    y1 += 1;
  }
  return { sx: scaleOf(x0, x1, pad, w - pad), sy: scaleOf(y0, y1, hgt - pad, pad) };
}

/** Colores de cluster. */
export const CLUSTER_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-8)', 'var(--viz-6)'];
export const NEUTRAL = 'var(--ink-3)';

/** Color divergente para el valor v de un autovector (escala: el máximo absoluto). Naranja positivo, azul negativo. */
export function divergingFill(v: number, scale: number): { fill: string; opacity: number } {
  const t = Math.min(1, Math.abs(v) / (scale || 1));
  return { fill: v >= 0 ? 'var(--viz-2)' : 'var(--viz-1)', opacity: p2(0.12 + 0.88 * t) };
}

/** Reetiqueta `pred` para que cada cluster tome el color del grupo verdadero con el que más coincide (solo para pintar). */
export function matchLabels(pred: number[], truth: number[], k: number): number[] {
  const M = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  pred.forEach((p, i) => {
    if (p < k && truth[i] < k) M[p][truth[i]]++;
  });
  // asignación voraz (k es pequeño): pares de mayor coincidencia primero
  const pairs: [number, number, number][] = [];
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) pairs.push([M[a][b], a, b]);
  pairs.sort((x, y) => y[0] - x[0]);
  const map = new Array<number>(k).fill(-1);
  const used = new Array<boolean>(k).fill(false);
  for (const [, a, b] of pairs)
    if (map[a] < 0 && !used[b]) {
      map[a] = b;
      used[b] = true;
    }
  return pred.map((p) => (map[p] >= 0 ? map[p] : p));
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
