/*
  Utilidades de los interactivos de m12-l18 (UMAP): decodificación de los datos precalculados, distancias, grafo difuso
  de UMAP, afinidades de t-SNE por perplejidad, un paso de t-SNE exacto con exageración, métricas (vecinos conservados,
  correlación de distancias) y piezas de presentación (escalas, colores de grupo, texto SVG con halo).
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

export { decodeEmb, decodeDigits, sqDists, knnFromD2, fuzzyRow, fuzzyGraph, tsneConditional, symmetrizeTsne, pca2, knnRecall, distCorr, separation, type FuzzyRow } from './umapMath';

/* ------------------------------------------------------------------ */
/* Presentación                                                        */
/* ------------------------------------------------------------------ */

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
  (d0: number, d1: number, q0: number, q1: number): Scale =>
  (v) =>
    p2(q0 + ((v - d0) / (d1 - d0 || 1)) * (q1 - q0));

/** Escalas con la misma unidad en x e y que encajan los puntos en w x hgt. */
export function fitScales(pts: ArrayLike<number>[], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale; k: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  // sin umbral absoluto: una incrustación colapsada (escala 1e-40) también se dibuja a tamaño completo
  const rx = x1 - x0 > 0 ? x1 - x0 : 1;
  const ry = y1 - y0 > 0 ? y1 - y0 : 1;
  const k = Math.min((w - 2 * pad) / rx, (hgt - 2 * pad) / ry);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { sx: (v) => p2(w / 2 + (v - cx) * k), sy: (v) => p2(hgt / 2 - (v - cy) * k), k };
}

/** Colores de grupo (10 clases). */
export const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-8)', 'var(--viz-6)', 'var(--ink-2)', 'var(--seq-300)'];

/** Rampa continua (violeta, aguamarina, amarillo) para u en [0, 1]. */
export function ramp(u: number): string {
  const v = Math.min(1, Math.max(0, u));
  if (v <= 0.5) return `color-mix(in oklab, var(--viz-3) ${Math.round(v * 200)}%, var(--viz-7))`;
  return `color-mix(in oklab, var(--viz-4) ${Math.round((v - 0.5) * 200)}%, var(--viz-3))`;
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

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/^-/, '−');

/** Marcas «bonitas» para un eje lineal. */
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
