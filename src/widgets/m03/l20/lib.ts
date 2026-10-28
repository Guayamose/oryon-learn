// Utilidades compartidas por los interactivos de m03-l20 (sensibilidades, método adjunto y Neural ODEs).
import { createElement, type CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

export type Field2 = (z: Vec2, t: number) => Vec2;

/** Un paso de RK4 para z' = f(z, t) en el plano. */
export function rk4Step(f: Field2, z: Vec2, t: number, h: number): Vec2 {
  const k1 = f(z, t);
  const k2 = f([z[0] + 0.5 * h * k1[0], z[1] + 0.5 * h * k1[1]], t + 0.5 * h);
  const k3 = f([z[0] + 0.5 * h * k2[0], z[1] + 0.5 * h * k2[1]], t + 0.5 * h);
  const k4 = f([z[0] + h * k3[0], z[1] + h * k3[1]], t + h);
  return [z[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), z[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
}

/** Trayectoria de RK4 de t0 a t1 con n pasos: devuelve los n + 1 puntos. */
export function rk4Path(f: Field2, z0: Vec2, t0: number, t1: number, n: number): Vec2[] {
  const h = (t1 - t0) / n;
  const out: Vec2[] = [z0];
  let z = z0;
  for (let i = 0; i < n; i++) {
    z = rk4Step(f, z, t0 + i * h, h);
    out.push(z);
  }
  return out;
}

/** RK4 genérico sobre vectores de longitud arbitraria, con una función de redondeo opcional tras cada operación. */
export function rk4N(F: (u: number[]) => number[], u: number[], h: number, R: (x: number) => number = (x) => x): number[] {
  const n = u.length;
  const ax = (a: number[], s: number, b: number[]) => {
    const o = new Array<number>(n);
    for (let i = 0; i < n; i++) o[i] = R(a[i] + R(s * b[i]));
    return o;
  };
  const k1 = F(u);
  const k2 = F(ax(u, R(0.5 * h), k1));
  const k3 = F(ax(u, R(0.5 * h), k2));
  const k4 = F(ax(u, h, k3));
  const o = new Array<number>(n);
  const h6 = R(h / 6);
  for (let i = 0; i < n; i++) o[i] = R(u[i] + R(h6 * R(R(k1[i] + R(2 * k2[i])) + R(R(2 * k3[i]) + k4[i]))));
  return o;
}

/** Notación científica compacta con signo menos tipográfico: 1.2·10⁻⁵ se escribe «1.2e−5». */
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'no numérico';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-2 && a < 1e4) return fixed(x, a >= 100 ? 1 : a >= 1 ? 3 : 4);
  const [m, e] = x.toExponential(digits).split('e');
  return `${m.replace('-', '−')}e${e.replace('+', '').replace('-', '−')}`;
}

export function fixed(x: number, d = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(d));
  const v = Math.abs(r) < 0.5 * 10 ** -d ? 0 : r;
  return v.toFixed(d).replace('-', '−');
}

/** Generador pseudoaleatorio determinista (mulberry32) y normal estándar por Box-Muller. */
export function makeRng(seed: number) {
  let s = seed >>> 0;
  const u = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    const a = Math.max(u(), 1e-12);
    return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * u());
  };
  return { u, normal };
}

/** Texto SVG anclado a coordenadas matemáticas, con halo para leerse sobre las curvas. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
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

/** Nube de puntos en coordenadas matemáticas, con coordenadas redondeadas (sin avisos de hidratación). */
export function Dots({ points, color, r = 3.2, opacity = 1, stroke = true }: { points: Vec2[]; color: string | ((i: number) => string); r?: number; opacity?: number; stroke?: boolean }) {
  const { sx, sy, xDomain, yDomain } = usePlot();
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < xDomain[0] - 1 || x > xDomain[1] + 1 || y < yDomain[0] - 1 || y > yDomain[1] + 1) continue;
    out.push(
      createElement('circle', {
        key: i,
        cx: r2(sx(x)),
        cy: r2(sy(y)),
        r,
        fill: typeof color === 'string' ? color : color(i),
        stroke: stroke ? 'var(--viz-surface)' : 'none',
        strokeWidth: stroke ? 1 : 0,
        opacity,
      }),
    );
  }
  return createElement('g', null, out);
}

/** Punto destacado con coordenadas redondeadas. */
export function Dot({ at, color, r = 5, hollow = false }: { at: Vec2; color: string; r?: number; hollow?: boolean }) {
  const { sx, sy } = usePlot();
  if (!Number.isFinite(at[0]) || !Number.isFinite(at[1])) return null;
  return createElement('circle', {
    cx: r2(sx(at[0])),
    cy: r2(sy(at[1])),
    r,
    fill: hollow ? 'var(--viz-surface)' : color,
    stroke: hollow ? color : 'var(--viz-surface)',
    strokeWidth: 2,
  });
}

/** Recorta una polilínea a una caja (los puntos fuera se convierten en cortes del trazo). */
export function clipPath(pts: Vec2[], box: [number, number, number, number]): Vec2[] {
  const [x0, x1, y0, y1] = box;
  return pts.map((p) => (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 ? p : [NaN, NaN]));
}

/** Convierte un color CSS «#rrggbb» o «rgb(r, g, b)» en componentes. */
export function parseColor(c: string): [number, number, number] {
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}

/** Rampa de color: t en [0, 1] interpolado entre las paradas dadas. */
export function ramp(stops: [number, number, number][], t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)}, ${Math.round(a[1] + (b[1] - a[1]) * f)}, ${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}
