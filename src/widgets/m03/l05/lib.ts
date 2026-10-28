/*
  Utilidades compartidas por los interactivos de m03-l05 (espacios métricos, compacidad y punto fijo de Banach).
  Normas ℓp en ℝ², normas matriciales inducidas 2×2, texto SVG en coordenadas matemáticas y montaje solo en cliente.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, type Mat2, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para coordenadas SVG (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico, en notación científica si es muy pequeño. */
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e4) return x.toFixed(a >= 100 ? 0 : a >= 1 ? 3 : 4).replace('-', '−');
  const [m, e] = x.toExponential(digits).split('e');
  return `${m.replace('-', '−')}·10${sup(Number(e))}`;
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (n: number) =>
  String(n)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');

/* ------------------------------------------------------------------ */
/* Normas en ℝ²                                                        */
/* ------------------------------------------------------------------ */

/** ‖x‖_p en ℝ² (para p < 1 no es una norma, pero la expresión sigue definida). */
export function lp(x: Vec2, p: number): number {
  const a = Math.abs(x[0]);
  const b = Math.abs(x[1]);
  if (!Number.isFinite(p)) return Math.max(a, b);
  const m = Math.max(a, b);
  if (m === 0) return 0;
  // forma estable: m (|a/m|^p + |b/m|^p)^{1/p}
  return m * ((a / m) ** p + (b / m) ** p) ** (1 / p);
}

/** Punto de la esfera unidad de ℓp en la dirección del ángulo t. */
export function lpSphere(t: number, p: number, r = 1): Vec2 {
  const d: Vec2 = [Math.cos(t), Math.sin(t)];
  const n = lp(d, p);
  return [(r * d[0]) / n, (r * d[1]) / n];
}

/** Polígono fino de la esfera ℓp de radio r centrada en c. */
export function lpPolygon(p: number, r = 1, c: Vec2 = [0, 0], samples = 360): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const s = lpSphere((2 * Math.PI * i) / samples, p, r);
    pts.push([c[0] + s[0], c[1] + s[1]]);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Matrices 2×2                                                        */
/* ------------------------------------------------------------------ */

export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];

/** ‖A‖₁: máxima suma de columna en valor absoluto. */
export const norm1 = (A: Mat2) => Math.max(Math.abs(A[0][0]) + Math.abs(A[1][0]), Math.abs(A[0][1]) + Math.abs(A[1][1]));
/** ‖A‖∞: máxima suma de fila en valor absoluto. */
export const normInf = (A: Mat2) => Math.max(Math.abs(A[0][0]) + Math.abs(A[0][1]), Math.abs(A[1][0]) + Math.abs(A[1][1]));
/** ‖A‖₂: mayor valor singular, raíz del mayor autovalor de AᵀA. */
export function norm2(A: Mat2): number {
  const [[a, b], [c, d]] = A;
  const p = a * a + c * c;
  const q = a * b + c * d;
  const r = b * b + d * d;
  const lmax = (p + r) / 2 + Math.sqrt(((p - r) / 2) ** 2 + q * q);
  return Math.sqrt(Math.max(0, lmax));
}
/** Radio espectral de una 2×2 real. */
export function spectralRadius(A: Mat2): number {
  const tr = A[0][0] + A[1][1];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const disc = tr * tr - 4 * det;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return Math.max(Math.abs((tr + s) / 2), Math.abs((tr - s) / 2));
  }
  return Math.sqrt(Math.max(0, det));
}
/** D A D⁻¹ con D = diag(1, w): la matriz de A en la norma ‖x‖ = ‖D x‖∞. */
export const weighted = (A: Mat2, w: number): Mat2 => [
  [A[0][0], A[0][1] / w],
  [A[1][0] * w, A[1][1]],
];

/* ------------------------------------------------------------------ */
/* Componentes                                                         */
/* ------------------------------------------------------------------ */

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (MatrixInput provoca un aviso de hidratación por su variable CSS). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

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

/** Polígono relleno con coordenadas redondeadas (el Polygon del kit no redondea). */
export function Poly({ points, fill, fillOpacity = 0.12, stroke, width = 1.5, dashed = false, strokeOpacity = 1 }: { points: Vec2[]; fill: string; fillOpacity?: number; stroke?: string; width?: number; dashed?: boolean; strokeOpacity?: number }) {
  const { sx, sy } = usePlot();
  return createElement('polygon', {
    points: points.map(([x, y]) => `${px(sx(x))},${px(sy(y))}`).join(' '),
    fill,
    fillOpacity,
    stroke: stroke ?? fill,
    strokeOpacity,
    strokeWidth: width,
    strokeLinejoin: 'round',
    strokeDasharray: dashed ? '5 4' : undefined,
  });
}

/** Rectángulo relleno en coordenadas matemáticas. */
export function Rect({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 1, rx = 0 }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number; rx?: number }) {
  const { sx, sy } = usePlot();
  const X0 = sx(Math.min(x0, x1));
  const X1 = sx(Math.max(x0, x1));
  const Y0 = sy(Math.max(y0, y1));
  const Y1 = sy(Math.min(y0, y1));
  return createElement('rect', {
    x: px(X0),
    y: px(Y0),
    width: px(Math.max(0.5, X1 - X0)),
    height: px(Math.max(0.5, Y1 - Y0)),
    rx,
    fill,
    fillOpacity: opacity,
    stroke,
    strokeWidth: stroke ? strokeWidth : 0,
  });
}
