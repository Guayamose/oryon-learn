// Utilidades compartidas por los interactivos de m03-l06 (derivadas parciales, direccionales y gradiente).
import { createElement, Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { contours as d3contours } from 'd3-contour';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* React                                                               */
/* ------------------------------------------------------------------ */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Ancho en píxeles de un elemento (ResizeObserver). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Renderiza sus hijos solo en el cliente (MatrixInput del kit da avisos de hidratación en SSR). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const px = (x: number) => Math.round(x * 100) / 100;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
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

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

/** Número para LaTeX con signo menos y sin «-0». */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits);
}

/** Notación científica legible: 1.2 × 10⁻⁷. */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return '∞';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e <= 3) return x.toFixed(Math.max(0, digits + 1 - e)).replace('-', '−');
  const m = x / 10 ** e;
  const sup = String(e)
    .split('')
    .map((c) => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' })[c] ?? c)
    .join('');
  return `${m.toFixed(digits).replace('-', '−')} × 10${sup}`;
}

export const DEG = 180 / Math.PI;
export const dir = (t: number): Vec2 => [Math.cos(t), Math.sin(t)];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const nrm = (a: Vec2) => Math.hypot(a[0], a[1]);
export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sc = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s];
export const perp = (a: Vec2): Vec2 => [-a[1], a[0]];

/* ------------------------------------------------------------------ */
/* Funciones de R² en R con gradiente analítico                        */
/* ------------------------------------------------------------------ */

export type Fn2 = (x: number, y: number) => number;
export type Grad2 = (x: number, y: number) => Vec2;

export interface Landscape {
  key: string;
  label: string;
  tex: string;
  f: Fn2;
  grad: Grad2;
  /** dominio [x0, x1] × [y0, y1] (mismo ancho y alto) */
  x: [number, number];
  y: [number, number];
  /** separación uniforme entre niveles */
  dc: number;
  /** primer nivel dibujado */
  c0: number;
  /** escala de la flecha del gradiente: longitud dibujada = k ‖∇f‖ */
  arrow: number;
  /** punto inicial */
  p0: Vec2;
  /** mínimo (para marcarlo) */
  min?: Vec2;
}

const quad: Landscape = {
  key: 'quad',
  label: 'Cuadrática',
  tex: 'f(x, y) = \\tfrac12 x^2 + 0.4\\,xy + 1.2\\,y^2',
  f: (x, y) => 0.5 * x * x + 0.4 * x * y + 1.2 * y * y,
  grad: (x, y) => [x + 0.4 * y, 0.4 * x + 2.4 * y],
  x: [-2.5, 2.5],
  y: [-2.5, 2.5],
  dc: 0.5,
  c0: 0.5,
  arrow: 0.32,
  p0: [1.3, 0.9],
  min: [0, 0],
};

const ROS_B = 10;
const rosen: Landscape = {
  key: 'rosen',
  label: 'Rosenbrock (b = 10)',
  tex: 'f(x, y) = (1 - x)^2 + 10\\,(y - x^2)^2',
  f: (x, y) => (1 - x) ** 2 + ROS_B * (y - x * x) ** 2,
  grad: (x, y) => [-2 * (1 - x) - 4 * ROS_B * x * (y - x * x), 2 * ROS_B * (y - x * x)],
  x: [-1.6, 1.8],
  y: [-0.9, 2.5],
  dc: 3,
  c0: 1,
  arrow: 0.035,
  p0: [-0.9, 1.9],
  min: [1, 1],
};

/* Datos sintéticos (inventados para la figura, no proceden de ningún experimento): 12 puntos de R² con etiqueta ±1,
   no separables por una recta que pase por el origen, así que la pérdida logística tiene un mínimo interior. */
export const LOGI_X: Vec2[] = [
  [1.2, 0.8], [0.6, 1.5], [1.8, 0.2], [0.3, 0.4], [-0.4, 1.1], [-0.7, -0.5],
  [-1.0, -0.6], [-0.5, -1.4], [-1.6, 0.1], [0.4, -0.9], [0.9, 0.7], [0.2, -0.3],
];
export const LOGI_Y = [1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1];
const softplus = (t: number) => (t > 0 ? t + Math.log1p(Math.exp(-t)) : Math.log1p(Math.exp(t)));
const sigm = (t: number) => 0.5 * (1 + Math.tanh(0.5 * t));
export function logiLoss(w1: number, w2: number) {
  let s = 0;
  for (let i = 0; i < LOGI_X.length; i++) s += softplus(-LOGI_Y[i] * (w1 * LOGI_X[i][0] + w2 * LOGI_X[i][1]));
  return s / LOGI_X.length;
}
export function logiGrad(w1: number, w2: number): Vec2 {
  let g0 = 0;
  let g1 = 0;
  for (let i = 0; i < LOGI_X.length; i++) {
    const [a, b] = LOGI_X[i];
    const yi = LOGI_Y[i];
    const c = -yi * sigm(-yi * (w1 * a + w2 * b));
    g0 += c * a;
    g1 += c * b;
  }
  return [g0 / LOGI_X.length, g1 / LOGI_X.length];
}
const logi: Landscape = {
  key: 'logi',
  label: 'Pérdida logística',
  tex: 'L(w_1, w_2) = \\tfrac{1}{12}\\sum_i \\log\\big(1 + e^{-y_i\\,\\vb{w}\\T\\vb{x}_i}\\big)',
  f: logiLoss,
  grad: logiGrad,
  x: [-2.6, 3.4],
  y: [-1.2, 4.8],
  dc: 0.1,
  c0: 0.5,
  arrow: 2.2,
  p0: [-1.4, 0.2],
  min: [0.448, 1.754],
};

export const LANDSCAPES: Landscape[] = [quad, rosen, logi];

/* ------------------------------------------------------------------ */
/* Curvas de nivel como polilíneas abiertas (para 3D)                   */
/* ------------------------------------------------------------------ */

/**
 * Polilíneas de la curva de nivel f = c en el rectángulo dado. d3-contour devuelve anillos cerrados que recorren
 * el borde del dominio; aquí se cortan en los puntos del borde para quedarse solo con la curva de verdad.
 */
export function levelPolylines(f: Fn2, xd: [number, number], yd: [number, number], c: number, n = 120): Vec2[][] {
  const ny = n;
  const values = new Float64Array(n * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < n; i++) {
      const x = xd[0] + ((xd[1] - xd[0]) * (i + 0.5)) / n;
      const y = yd[1] - ((yd[1] - yd[0]) * (j + 0.5)) / ny;
      values[j * n + i] = f(x, y);
    }
  const [mp] = d3contours().size([n, ny]).thresholds([c])(Array.from(values));
  const out: Vec2[][] = [];
  if (!mp) return out;
  const onEdge = (gx: number, gy: number) => gx <= 0.51 || gx >= n - 0.51 || gy <= 0.51 || gy >= ny - 0.51;
  for (const poly of mp.coordinates)
    for (const ring of poly) {
      let cur: Vec2[] = [];
      for (const [gx, gy] of ring) {
        if (onEdge(gx, gy)) {
          if (cur.length > 1) out.push(cur);
          cur = [];
          continue;
        }
        cur.push([xd[0] + ((xd[1] - xd[0]) * gx) / n, yd[1] - ((yd[1] - yd[0]) * gy) / ny]);
      }
      if (cur.length > 1) out.push(cur);
    }
  return out;
}

/**
 * Distancia s > 0 a lo largo de la dirección unitaria u hasta que f alcanza el valor objetivo (bisección).
 * Devuelve null si no se alcanza antes de smax.
 */
export function distanceToLevel(f: Fn2, p: Vec2, u: Vec2, target: number, smax: number): number | null {
  const g = (s: number) => f(p[0] + s * u[0], p[1] + s * u[1]) - target;
  const g0 = g(0);
  const N = 400;
  let a = 0;
  for (let k = 1; k <= N; k++) {
    const b = (smax * k) / N;
    if (Math.sign(g(b)) !== Math.sign(g0)) {
      let lo = a;
      let hi = b;
      for (let it = 0; it < 60; it++) {
        const mid = (lo + hi) / 2;
        if (Math.sign(g(mid)) === Math.sign(g0)) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
    a = b;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Normas y máximo descenso                                            */
/* ------------------------------------------------------------------ */

export type Sym2 = [[number, number], [number, number]];
export type NormKey = 'l2' | 'linf' | 'l1' | 'P';

/** Cholesky de una 2×2 simétrica definida positiva: P = L Lᵀ, L = [[a, 0], [b, c]]. null si no es DP. */
export function chol2(P: Sym2): { a: number; b: number; c: number } | null {
  const p11 = P[0][0];
  const p12 = P[0][1];
  const p22 = P[1][1];
  if (!(p11 > 1e-9)) return null;
  const a = Math.sqrt(p11);
  const b = p12 / a;
  const r = p22 - b * b;
  if (!(r > 1e-9)) return null;
  return { a, b, c: Math.sqrt(r) };
}

export function solve2(P: Sym2, g: Vec2): Vec2 {
  const det = P[0][0] * P[1][1] - P[0][1] * P[1][0];
  return [(P[1][1] * g[0] - P[0][1] * g[1]) / det, (-P[1][0] * g[0] + P[0][0] * g[1]) / det];
}

export const quadForm = (P: Sym2, d: Vec2) => d[0] * (P[0][0] * d[0] + P[0][1] * d[1]) + d[1] * (P[1][0] * d[0] + P[1][1] * d[1]);

/** Norma de d. */
export function normOf(key: NormKey, d: Vec2, P: Sym2): number {
  if (key === 'l2') return Math.hypot(d[0], d[1]);
  if (key === 'l1') return Math.abs(d[0]) + Math.abs(d[1]);
  if (key === 'linf') return Math.max(Math.abs(d[0]), Math.abs(d[1]));
  return Math.sqrt(Math.max(0, quadForm(P, d)));
}

/** Norma dual de g. */
export function dualNorm(key: NormKey, g: Vec2, P: Sym2): number {
  if (key === 'l2') return Math.hypot(g[0], g[1]);
  if (key === 'l1') return Math.max(Math.abs(g[0]), Math.abs(g[1]));
  if (key === 'linf') return Math.abs(g[0]) + Math.abs(g[1]);
  return Math.sqrt(Math.max(0, dot(g, solve2(P, g))));
}

/** Dirección de máximo descenso: argmin de g·d sobre la bola unidad de la norma (un minimizador si hay empate). */
export function steepest(key: NormKey, g: Vec2, P: Sym2): Vec2 {
  if (key === 'l2') {
    const n = Math.hypot(g[0], g[1]) || 1;
    return [-g[0] / n, -g[1] / n];
  }
  if (key === 'linf') return [-Math.sign(g[0]), -Math.sign(g[1])];
  if (key === 'l1') return Math.abs(g[0]) >= Math.abs(g[1]) ? [-Math.sign(g[0]), 0] : [0, -Math.sign(g[1])];
  const d = solve2(P, g);
  const n = Math.sqrt(Math.max(1e-300, dot(g, d)));
  return [-d[0] / n, -d[1] / n];
}

/** Borde de la bola unidad de la norma, como polígono. */
export function unitBall(key: NormKey, P: Sym2, n = 160): Vec2[] {
  if (key === 'l1') return [[1, 0], [0, 1], [-1, 0], [0, -1]];
  if (key === 'linf') return [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  if (key === 'l2') return Array.from({ length: n }, (_, i) => dir((2 * Math.PI * i) / n));
  // dᵀPd = 1  ⇔  ‖Lᵀd‖ = 1  ⇔  d = L⁻ᵀ (cos t, sin t)
  const L = chol2(P);
  if (!L) return [];
  const { a, b, c } = L;
  // Lᵀ = [[a, b], [0, c]],  L⁻ᵀ = [[1/a, -b/(a c)], [0, 1/c]]
  return Array.from({ length: n }, (_, i) => {
    const [ct, st] = dir((2 * Math.PI * i) / n);
    return [ct / a - (b * st) / (a * c), st / c] as Vec2;
  });
}
