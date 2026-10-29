/*
  Utilidades compartidas por los interactivos de m04-l15 (la gaussiana multivariante II).
  Álgebra 2×2 y n×n (Cholesky tolerante, inversa, complementos de Schur), densidad normal, muestras
  reproducibles y primitivas de dibujo que el kit no trae: nube de puntos, texto SVG en coordenadas
  matemáticas, región rellena con borde y elipses de Mahalanobis.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

export { useNarrow, num, rng, clamp, range } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;
const q4 = (x: number) => Math.round(x * 10000) / 10000;

/* ------------------------------------------------------------------ */
/* Álgebra 2×2 (matrices como [a, b, c, d] = [[a, b], [c, d]])         */
/* ------------------------------------------------------------------ */

export type M2 = [number, number, number, number];

export const mapply = (A: M2, p: Vec2): Vec2 => [A[0] * p[0] + A[1] * p[1], A[2] * p[0] + A[3] * p[1]];
export const mdet = (A: M2) => A[0] * A[3] - A[1] * A[2];
export const minv2 = (A: M2): M2 => {
  const d = mdet(A);
  return [A[3] / d, -A[1] / d, -A[2] / d, A[0] / d];
};

/** Autodescomposición de [[a, b], [b, c]]: λ1 ≥ λ2 y el ángulo del autovector de λ1. */
export function eigSym2(a: number, b: number, c: number) {
  const mid = (a + c) / 2;
  const rad = Math.hypot((a - c) / 2, b);
  const phi = 0.5 * Math.atan2(2 * b, a - c);
  return { l1: mid + rad, l2: Math.max(0, mid - rad), phi };
}

/** Factor de Cholesky inferior de una simétrica semidefinida 2×2. */
export function chol2(S: M2): M2 {
  const l11 = Math.sqrt(Math.max(0, S[0]));
  const l21 = l11 > 1e-12 ? S[2] / l11 : 0;
  const l22 = Math.sqrt(Math.max(0, S[3] - l21 * l21));
  return [l11, 0, l21, l22];
}

/** LaTeX de una matriz 2×2 con `d` decimales. */
export const bmat2 = (A: M2, d = 2) => {
  const f = (x: number) => {
    const r = Number(x.toFixed(d));
    return (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -d ? 0 : r).toFixed(d);
  };
  return String.raw`\begin{bmatrix} ${f(A[0])} & ${f(A[1])} \\ ${f(A[2])} & ${f(A[3])} \end{bmatrix}`;
};

/** Puntos de la elipse {x : (x − c)ᵀ (A Aᵀ)⁻¹ (x − c) = r²}, imagen por A de la circunferencia de radio r. */
export function ellipsePoints(A: M2, r: number, n = 96, c: Vec2 = [0, 0]): Vec2[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    const p = mapply(A, [r * Math.cos(t), r * Math.sin(t)]);
    return [q4(c[0] + p[0]), q4(c[1] + p[1])] as Vec2;
  });
}

/* ------------------------------------------------------------------ */
/* Álgebra n×n                                                         */
/* ------------------------------------------------------------------ */

export type Mat = number[][];

export const zeros = (n: number, m = n): Mat => Array.from({ length: n }, () => new Array(m).fill(0));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const sub = (A: Mat, rows: number[], cols: number[] = rows): Mat => rows.map((i) => cols.map((j) => A[i][j]));
export const matmul = (A: Mat, B: Mat): Mat => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((row) => row[j]));
export const matvec = (A: Mat, v: number[]) => A.map((row) => row.reduce((s, a, k) => s + a * v[k], 0));

/**
  Cholesky inferior tolerante: si un pivote es ≤ tol (matriz semidefinida o con redondeo), la columna se anula
  en lugar de fallar. Sirve para muestrear de covarianzas singulares, como la posterior sin ruido.
*/
export function cholesky(S: Mat, tol = 1e-12): Mat {
  const n = S.length;
  const L = zeros(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = S[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) L[i][i] = s > tol ? Math.sqrt(s) : 0;
      else L[i][j] = L[j][j] > 0 ? s / L[j][j] : 0;
    }
  }
  return L;
}

/** Resuelve A X = B con A simétrica definida positiva (Cholesky y dos sustituciones). B puede tener varias columnas. */
export function cholSolve(A: Mat, B: Mat): Mat {
  const L = cholesky(A, 0);
  const n = A.length;
  const m = B[0].length;
  const X = zeros(n, m);
  for (let c = 0; c < m; c++) {
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = B[i][c];
      for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
      y[i] = s / L[i][i];
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i];
      for (let k = i + 1; k < n; k++) s -= L[k][i] * X[k][c];
      X[i][c] = s / L[i][i];
    }
  }
  return X;
}

export const invSPD = (A: Mat) => cholSolve(A, eye(A.length));

/** Complemento de Schur de A[b, b] en A, restringido a los índices `a`: A_aa − A_ab A_bb⁻¹ A_ba. */
export function schur(A: Mat, a: number[], b: number[]): Mat {
  if (b.length === 0) return sub(A, a);
  const G = cholSolve(sub(A, b), sub(A, b, a)); // A_bb⁻¹ A_ba
  const Aab = sub(A, a, b);
  const C = matmul(Aab, G);
  return a.map((_, i) => a.map((__, j) => A[a[i]][a[j]] - C[i][j]));
}

/** log-determinante a partir de un Cholesky. */
export const logdetChol = (L: Mat) => 2 * L.reduce((s, row, i) => s + Math.log(row[i]), 0);

/* ------------------------------------------------------------------ */
/* Probabilidad                                                        */
/* ------------------------------------------------------------------ */

export const normPdf = (x: number, m = 0, s = 1) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (Math.sqrt(2 * Math.PI) * s);

/** n puntos de N(0, I_2) con semilla fija. */
export function stdSample2(n: number, seed: number): Vec2[] {
  const g = rng(seed);
  return Array.from({ length: n }, () => [g.normal(), g.normal()] as Vec2);
}

/** Vector de n normales estándar con semilla fija. */
export function stdVec(n: number, seed: number): number[] {
  const g = rng(seed);
  return Array.from({ length: n }, () => g.normal());
}

/** Notación científica compacta con signo menos tipográfico: 2.2·10⁻¹⁶. */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / 10 ** e;
  const sup = String(e)
    .split('')
    .map((ch) => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' })[ch] ?? ch)
    .join('');
  return `${m.toFixed(digits).replace('-', '−')}·10${sup}`;
}

/** Notación científica en LaTeX: 2.2 \cdot 10^{-16}. */
export function sciTex(x: number, digits = 1): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  return String.raw`${(x / 10 ** e).toFixed(digits)} \cdot 10^{${e}}`;
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

/** Nube de puntos dentro de un <Plot>. */
export function PointCloud({ points, r = 2.2, color = 'var(--viz-1)', opacity = 0.5 }: { points: Vec2[]; r?: number; color?: string; opacity?: number }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    { style: { pointerEvents: 'none' } },
    ...points.map((p, i) => createElement('circle', { key: i, cx: px(sx(p[0])), cy: px(sy(p[1])), r, fill: color, fillOpacity: opacity })),
  );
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

/** Región cerrada con relleno translúcido y borde propio (coordenadas redondeadas). */
export function Region2({
  points,
  fill = 'var(--viz-1)',
  fillOpacity = 0.1,
  stroke,
  width = 1.5,
  dashed = false,
  opacity = 1,
}: {
  points: Vec2[];
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  width?: number;
  dashed?: boolean;
  opacity?: number;
}) {
  const { sx, sy } = usePlot();
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(sx(q4(x)))},${px(sy(q4(y)))}`).join('') + 'Z';
  return createElement('path', {
    d,
    fill,
    fillOpacity,
    stroke: stroke ?? 'none',
    strokeWidth: width,
    strokeLinejoin: 'round',
    strokeDasharray: dashed ? '5 4' : undefined,
    opacity,
    style: { pointerEvents: 'none' },
  });
}

/** Polilínea abierta con coordenadas redondeadas (para curvas que cambian en cada fotograma). */
export function Path2({ points, color = 'var(--viz-1)', width = 2, dashed = false, opacity = 1 }: { points: Vec2[]; color?: string; width?: number; dashed?: boolean; opacity?: number }) {
  const { sx, sy } = usePlot();
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(sx(q4(x)))},${px(sy(q4(y)))}`).join('');
  return createElement('path', {
    d,
    fill: 'none',
    stroke: color,
    strokeWidth: width,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    strokeDasharray: dashed ? '5 4' : undefined,
    opacity,
    style: { pointerEvents: 'none' },
  });
}

/** Rótulo de panel encima de un <Plot>. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.15rem 0.25rem',
};

export const smallNote: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.74rem',
  color: 'var(--ink-3)',
  lineHeight: 1.45,
};

export const cols = (narrow: boolean, wide: string): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : wide,
  gap: '0.5rem 1rem',
  alignItems: 'start',
});
