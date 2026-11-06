/*
  Utilidades de presentación de los interactivos de m12-l16: escalas, marcas, rótulos con halo, rampas de color con
  tokens y paleta de grupos. El cálculo está en core.ts y los datos en data.ts.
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

/** Escalas con la misma unidad en x e y que encajan los puntos en w × hgt. */
export function fitScales(pts: ArrayLike<number>[], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale } {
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

/** Escalas independientes en x e y (para incrustaciones, cuyas coordenadas no comparten unidad). */
export function fitScalesFree(pts: ArrayLike<number>[], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  if (x1 - x0 < 1e-12) {
    x0 -= 1;
    x1 += 1;
  }
  if (y1 - y0 < 1e-12) {
    y0 -= 1;
    y1 += 1;
  }
  return { sx: scaleOf(x0, x1, pad, w - pad), sy: scaleOf(y0, y1, hgt - pad, pad) };
}

/** Colores de grupo. */
export const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-8)', 'var(--viz-6)', 'var(--ink-2)', 'var(--seq-300)'];

/** Rampa continua de tres paradas (violeta, aguamarina, amarillo) para un parámetro u ∈ [0, 1]. */
export function ramp(u: number): string {
  const v = Math.min(1, Math.max(0, u));
  if (v <= 0.5) return `color-mix(in oklab, var(--viz-3) ${Math.round(v * 200)}%, var(--viz-7))`;
  return `color-mix(in oklab, var(--viz-4) ${Math.round((v - 0.5) * 200)}%, var(--viz-3))`;
}

/** Color divergente (azul negativo, rojo positivo) para v con escala `scale`. */
export function diverging(v: number, scale: number): string {
  const t = Math.min(1, Math.abs(v) / (scale || 1));
  const c = v >= 0 ? 'var(--div-pos)' : 'var(--div-neg)';
  return `color-mix(in oklab, ${c} ${Math.round(t * 100)}%, var(--div-mid))`;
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

/** Correlación de Pearson. */
export function corr(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i] / n;
    mb += b[i] / n;
  }
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb || 1);
}
