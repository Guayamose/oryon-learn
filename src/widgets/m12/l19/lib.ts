/*
  Utilidades de presentación de los interactivos de m12-l19: escalas, marcas, texto con halo, color de mapa de
  puntuaciones con tokens, contornos por marching squares y paleta de tipos de anomalía. El cálculo está en core.ts.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';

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

/** Colores de los tipos de anomalía (siempre con tokens). */
export const KIND_COLOR = {
  denso: 'var(--viz-1)',
  disperso: 'var(--viz-3)',
  global: 'var(--viz-8)',
  local: 'var(--viz-2)',
  micro: 'var(--viz-5)',
} as const;

/** Color de fondo de un mapa de puntuaciones: u ∈ [0, 1] es el percentil de la puntuación entre los datos. */
export function heat(u: number): string {
  const t = Math.min(1, Math.max(0, u));
  const a = Math.round(Math.pow(t, 2.2) * 62);
  return `color-mix(in oklab, var(--viz-8) ${a}%, var(--viz-surface))`;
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

/** Segmentos del contorno z = level de una rejilla nx × ny (valores z[j * nx + i]); coordenadas en índices fraccionarios. */
export function contourSegments(z: ArrayLike<number>, nx: number, ny: number, level: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const at = (i: number, j: number) => z[j * nx + i];
  const lerp = (a: number, b: number) => (Math.abs(b - a) < 1e-300 ? 0.5 : (level - a) / (b - a));
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const v00 = at(i, j);
      const v10 = at(i + 1, j);
      const v11 = at(i + 1, j + 1);
      const v01 = at(i, j + 1);
      const code = (v00 > level ? 1 : 0) | (v10 > level ? 2 : 0) | (v11 > level ? 4 : 0) | (v01 > level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const bottom: [number, number] = [i + lerp(v00, v10), j];
      const right: [number, number] = [i + 1, j + lerp(v10, v11)];
      const top: [number, number] = [i + lerp(v01, v11), j + 1];
      const left: [number, number] = [i, j + lerp(v00, v01)];
      const seg = (a: [number, number], b: [number, number]) => out.push([a[0], a[1], b[0], b[1]]);
      switch (code) {
        case 1:
        case 14:
          seg(left, bottom);
          break;
        case 2:
        case 13:
          seg(bottom, right);
          break;
        case 3:
        case 12:
          seg(left, right);
          break;
        case 4:
        case 11:
          seg(right, top);
          break;
        case 6:
        case 9:
          seg(bottom, top);
          break;
        case 7:
        case 8:
          seg(left, top);
          break;
        case 5:
          seg(left, top);
          seg(bottom, right);
          break;
        case 10:
          seg(left, bottom);
          seg(right, top);
          break;
      }
    }
  }
  return out;
}

/** Elipse {x : (x − μ)ᵀ Σ⁻¹ (x − μ) = c} como camino SVG cerrado, con una función de escala por eje. */
export function ellipsePath(mu: [number, number], S: [number, number, number], c: number, sx: Scale, sy: Scale, steps = 72): string {
  const a = S[0];
  const b = S[1];
  const d = S[2];
  const disc = Math.sqrt(Math.max(0, ((a - d) / 2) ** 2 + b * b));
  const l1 = (a + d) / 2 + disc;
  const l2 = Math.max(0, (a + d) / 2 - disc);
  const ang = 0.5 * Math.atan2(2 * b, a - d);
  const pts: string[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = (2 * Math.PI * k) / steps;
    const u = Math.sqrt(c * l1) * Math.cos(t);
    const v = Math.sqrt(c * l2) * Math.sin(t);
    const x = mu[0] + u * Math.cos(ang) - v * Math.sin(ang);
    const y = mu[1] + u * Math.sin(ang) + v * Math.cos(ang);
    pts.push(`${k ? 'L' : 'M'}${sx(x)},${sy(y)}`);
  }
  return pts.join('') + 'Z';
}
