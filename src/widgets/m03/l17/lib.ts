/*
  Utilidades compartidas por los interactivos de m03-l17 (sistemas lineales, exponencial de matriz y retratos de fase).
  Formato numérico con signo menos tipográfico, texto SVG en coordenadas matemáticas, exponencial de matriz por
  escalado y cuadrado (la misma idea que se implementa en la lección), clasificación de equilibrios planos y
  discretización exacta con retención de orden cero.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, type Mat2, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin "−0". */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Número para LaTeX (con "-" normal, que KaTeX convierte en menos). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Recorta ceros finales: 2.50 → 2.5, 3.00 → 3. */
export function short(x: number, digits = 2): string {
  return num(x, digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** Cifras significativas con notación científica legible. */
export function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e5) return String(Number(x.toPrecision(digits))).replace('-', '−');
  const [m, e] = x.toExponential(digits - 1).split('e');
  return `${m.replace('-', '−')}·10^${Number(e)}`;
}

/** Redondeo a centésimas para coordenadas de píxel (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Álgebra 2×2 y n×n                                                   */
/* ------------------------------------------------------------------ */

export const tr2 = (m: Mat2) => m[0][0] + m[1][1];
export const det2m = (m: Mat2) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const mm = (a: Mat2, b: Mat2): Mat2 => [
  [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
  [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
];
export const inv2m = (m: Mat2): Mat2 => {
  const d = det2m(m) || 1e-300;
  return [
    [m[1][1] / d, -m[0][1] / d],
    [-m[1][0] / d, m[0][0] / d],
  ];
};
export const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]);
  return n < 1e-15 ? [1, 0] : [v[0] / n, v[1] / n];
};

export type Matrix = number[][];

export const matMul = (A: Matrix, B: Matrix): Matrix => {
  const n = A.length;
  const m = B[0].length;
  const k = B.length;
  const C: Matrix = Array.from({ length: n }, () => Array(m).fill(0));
  for (let i = 0; i < n; i++) for (let l = 0; l < k; l++) {
    const a = A[i][l];
    if (a !== 0) for (let j = 0; j < m; j++) C[i][j] += a * B[l][j];
  }
  return C;
};

export const eye = (n: number): Matrix => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const normInf = (A: Matrix) => Math.max(...A.map((r) => r.reduce((s, x) => s + Math.abs(x), 0)));

/**
 * Exponencial de una matriz por escalado y cuadrado: se escala A hasta que ‖A/2^s‖ ≤ 1/2, se suma la serie de
 * Taylor (hasta B^16/16!, error de truncamiento por debajo de 3e-20) y se eleva al cuadrado s veces.
 */
export function expm(A: Matrix): Matrix {
  const n = A.length;
  const nrm = normInf(A);
  const s = nrm > 0.5 ? Math.max(0, Math.ceil(Math.log2(nrm / 0.5))) : 0;
  const B = A.map((r) => r.map((x) => x / 2 ** s));
  let term = eye(n);
  let sum = eye(n);
  for (let k = 1; k <= 16; k++) {
    term = matMul(term, B).map((r) => r.map((x) => x / k));
    sum = sum.map((r, i) => r.map((x, j) => x + term[i][j]));
  }
  for (let i = 0; i < s; i++) sum = matMul(sum, sum);
  return sum;
}

export const expm2 = (A: Mat2, t = 1): Mat2 => expm([[A[0][0] * t, A[0][1] * t], [A[1][0] * t, A[1][1] * t]]) as Mat2;

/* ------------------------------------------------------------------ */
/* Clasificación de equilibrios planos                                 */
/* ------------------------------------------------------------------ */

export type PortraitKind = 'saddle' | 'node' | 'star' | 'degenerate-node' | 'focus' | 'center' | 'line' | 'shear' | 'zero';

export interface Classification {
  kind: PortraitKind;
  /** estable asintóticamente (Re λ < 0 para los dos), neutra (centro) o inestable */
  stability: 'stable' | 'neutral' | 'unstable';
  name: string;
  tau: number;
  delta: number;
  disc: number;
}

/** Clasificación por traza y determinante. `tol` agrupa los casos de frontera. */
export function classify(tau: number, delta: number, scalar = false, tol = 1e-6): Classification {
  const disc = tau * tau - 4 * delta;
  const sc = Math.max(1, tau * tau, Math.abs(delta));
  const base = { tau, delta, disc };
  if (Math.abs(delta) <= tol * sc) {
    if (Math.abs(tau) <= tol * sc)
      return scalar
        ? { ...base, kind: 'zero', stability: 'neutral', name: 'A = 0' }
        : { ...base, kind: 'shear', stability: 'unstable', name: 'cizalla (λ = 0 doble)' };
    return { ...base, kind: 'line', stability: tau < 0 ? 'stable' : 'unstable', name: 'recta de equilibrios' };
  }
  if (delta < 0) return { ...base, kind: 'saddle', stability: 'unstable', name: 'silla' };
  if (Math.abs(disc) <= tol * sc) {
    const stab = Math.abs(tau) <= tol * sc ? 'neutral' : tau < 0 ? 'stable' : 'unstable';
    return { ...base, kind: scalar ? 'star' : 'degenerate-node', stability: stab, name: scalar ? (tau < 0 ? 'estrella estable' : 'estrella inestable') : tau < 0 ? 'degenerado estable' : 'degenerado inestable' };
  }
  if (disc > 0) return { ...base, kind: 'node', stability: tau < 0 ? 'stable' : 'unstable', name: tau < 0 ? 'nodo estable' : 'nodo inestable' };
  if (Math.abs(tau) <= tol * sc) return { ...base, kind: 'center', stability: 'neutral', name: 'centro' };
  return { ...base, kind: 'focus', stability: tau < 0 ? 'stable' : 'unstable', name: tau < 0 ? 'foco estable' : 'foco inestable' };
}

export interface EigInfo {
  kind: 'real' | 'repeated' | 'complex';
  l1: number;
  l2: number;
  re: number;
  im: number;
  v1: Vec2;
  v2: Vec2;
}

/** Autovalores y rectas propias (unitarias) de una 2×2 real. En el caso complejo, re ± i·im. */
export function eigReal(m: Mat2): EigInfo {
  const tau = tr2(m);
  const det = det2m(m);
  const disc = tau * tau - 4 * det;
  const sc = Math.max(1, tau * tau, Math.abs(det));
  const kernel = (l: number): Vec2 => {
    const B: Mat2 = [[m[0][0] - l, m[0][1]], [m[1][0], m[1][1] - l]];
    const r0 = Math.hypot(B[0][0], B[0][1]);
    const r1 = Math.hypot(B[1][0], B[1][1]);
    if (Math.max(r0, r1) < 1e-9) return [1, 0];
    const row = r0 >= r1 ? B[0] : B[1];
    return unit([-row[1], row[0]]);
  };
  if (disc < -1e-9 * sc) return { kind: 'complex', l1: tau / 2, l2: tau / 2, re: tau / 2, im: Math.sqrt(-disc) / 2, v1: [1, 0], v2: [0, 1] };
  if (Math.abs(disc) <= 1e-9 * sc) {
    const l = tau / 2;
    const v = kernel(l);
    return { kind: 'repeated', l1: l, l2: l, re: l, im: 0, v1: v, v2: v };
  }
  const s = Math.sqrt(disc);
  const q = tau >= 0 ? (tau + s) / 2 : (tau - s) / 2;
  const a = q;
  const b = det / q;
  const [l1, l2] = a >= b ? [a, b] : [b, a];
  return { kind: 'real', l1, l2, re: tau / 2, im: 0, v1: kernel(l1), v2: kernel(l2) };
}

/** Matriz real con traza τ y determinante δ dada en una base de autovectores (no ortogonal, para que se vea) fija. */
export function matrixFromTD(tau: number, delta: number, jordan: boolean, P: Mat2): Mat2 {
  const disc = tau * tau - 4 * delta;
  let C: Mat2;
  if (disc < -1e-9) {
    const b = Math.sqrt(-disc) / 2;
    C = [[tau / 2, b], [-b, tau / 2]];
  } else if (disc <= 1e-9) {
    C = jordan ? [[tau / 2, 1], [0, tau / 2]] : [[tau / 2, 0], [0, tau / 2]];
  } else {
    const s = Math.sqrt(disc);
    C = [[(tau + s) / 2, 0], [0, (tau - s) / 2]];
  }
  return mm(mm(P, C), inv2m(P));
}

/* ------------------------------------------------------------------ */
/* Discretización exacta con retención de orden cero (caso diagonal)   */
/* ------------------------------------------------------------------ */

/** (e^{Δλ}, (e^{Δλ} − 1)/λ) para un polo real λ, estable también para λ → 0. */
export function zohReal(lambda: number, dt: number): [number, number] {
  const z = lambda * dt;
  const a = Math.exp(z);
  const b = Math.abs(z) < 1e-8 ? dt * (1 + z / 2) : (a - 1) / lambda;
  return [a, b];
}

/* ------------------------------------------------------------------ */
/* Ganchos y SVG                                                       */
/* ------------------------------------------------------------------ */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo tras la hidratación (MatrixInput del kit pone propiedades personalizadas en cada celda). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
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
