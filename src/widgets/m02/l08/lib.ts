// Utilidades de los interactivos de la lección m02-l08 (proyecciones y mínimos cuadrados).
// Álgebra densa pequeña (QR de Householder, sistemas, matriz sombrero), ajuste de rectas por
// mínimos cuadrados y por desviaciones absolutas, y primitivas SVG para <Plot>.
// Sin three.js: lo 3D vive en lib3d.ts para no cargarlo en los widgets 2D.

import { createElement, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { usePlot, fmt, type Vec2, type Vec3 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Vectores en R³                                                      */
/* ------------------------------------------------------------------ */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit3 = (a: Vec3): Vec3 => {
  const n = norm3(a);
  return n > 1e-12 ? scale3(a, 1 / n) : [0, 0, 0];
};
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Proyección de b sobre el plano generado por a1 y a2 (ecuaciones normales 2x2).
 * Devuelve null si las columnas son (casi) paralelas.
 */
export function projectOntoPlane(a1: Vec3, a2: Vec3, b: Vec3) {
  const g11 = dot3(a1, a1);
  const g12 = dot3(a1, a2);
  const g22 = dot3(a2, a2);
  const det = g11 * g22 - g12 * g12;
  // seno al cuadrado del ángulo entre columnas: det / (|a1|² |a2|²)
  const sin2 = det / Math.max(1e-300, g11 * g22);
  if (!(sin2 > 1e-6)) return null;
  const r1 = dot3(a1, b);
  const r2 = dot3(a2, b);
  const xh: Vec2 = [(g22 * r1 - g12 * r2) / det, (g11 * r2 - g12 * r1) / det];
  const p = add3(scale3(a1, xh[0]), scale3(a2, xh[1]));
  return { xh, p, e: sub3(b, p), gram: [[g11, g12], [g12, g22]] as [[number, number], [number, number]], sin2 };
}

/** Base ortonormal (u, v) del plano generado por a1, a2 (Gram-Schmidt) y su normal unitaria n. */
export function planeFrame(a1: Vec3, a2: Vec3) {
  const u = unit3(a1);
  const v = unit3(sub3(a2, scale3(u, dot3(a2, u))));
  return { u, v, n: unit3(cross3(a1, a2)) };
}

/* ------------------------------------------------------------------ */
/* Matrices densas pequeñas                                            */
/* ------------------------------------------------------------------ */

export type Mat = number[][];

export const transpose = (A: Mat): Mat => (A[0] ?? []).map((_, j) => A.map((r) => r[j]));
export const matvec = (A: Mat, x: number[]) => A.map((r) => r.reduce((s, v, j) => s + v * x[j], 0));

/**
 * QR de Householder reducida: A (m x n, m >= n) = Q R con Q de columnas ortonormales (m x n)
 * y R triangular superior (n x n). Es la forma estable de resolver mínimos cuadrados (lección 9).
 */
export function householderQR(A: Mat): { Q: Mat; R: Mat } {
  const m = A.length;
  const n = A[0]?.length ?? 0;
  const R = A.map((r) => [...r]);
  const vs: number[][] = [];
  for (let k = 0; k < n; k++) {
    let norm = 0;
    for (let i = k; i < m; i++) norm += R[i][k] * R[i][k];
    norm = Math.sqrt(norm);
    const v = new Array(m).fill(0);
    if (norm < 1e-300) {
      vs.push(v);
      continue;
    }
    // signo que evita la cancelación
    const alpha = R[k][k] >= 0 ? -norm : norm;
    for (let i = k; i < m; i++) v[i] = R[i][k];
    v[k] -= alpha;
    let vn = 0;
    for (let i = k; i < m; i++) vn += v[i] * v[i];
    if (vn < 1e-300) {
      vs.push(new Array(m).fill(0));
      continue;
    }
    for (let j = k; j < n; j++) {
      let s = 0;
      for (let i = k; i < m; i++) s += v[i] * R[i][j];
      const f = (2 * s) / vn;
      for (let i = k; i < m; i++) R[i][j] -= f * v[i];
    }
    vs.push(v.map((x) => x / Math.sqrt(vn)));
  }
  // Q reducida: aplicar los reflectores, en orden inverso, a las n primeras columnas de la identidad
  const Q: Mat = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let k = n - 1; k >= 0; k--) {
    const v = vs[k];
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = k; i < m; i++) s += v[i] * Q[i][j];
      for (let i = k; i < m; i++) Q[i][j] -= 2 * s * v[i];
    }
  }
  return { Q, R: R.slice(0, n) };
}

/** Sustitución hacia atrás para R triangular superior. Devuelve null si la diagonal es (casi) nula. */
export function backSolve(R: Mat, y: number[]): number[] | null {
  const n = R.length;
  const x = new Array(n).fill(0);
  const scale = Math.max(...R.map((r, i) => Math.abs(r[i])), 1e-300);
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(R[i][i]) < 1e-12 * scale) return null;
    let s = y[i];
    for (let j = i + 1; j < n; j++) s -= R[i][j] * x[j];
    x[i] = s / R[i][i];
  }
  return x;
}

/**
 * Mínimos cuadrados por QR: x̂, p = A x̂, e = b − p y la diagonal de la matriz sombrero
 * H = Q Qᵀ (apalancamientos), calculada como normas de las filas de Q sin formar H.
 */
export function lstsq(A: Mat, b: number[]) {
  const { Q, R } = householderQR(A);
  const qtb = transpose(Q).map((c) => c.reduce((s, v, i) => s + v * b[i], 0));
  const x = backSolve(R, qtb);
  const p = Q.map((r) => r.reduce((s, v, j) => s + v * qtb[j], 0));
  const e = b.map((bi, i) => bi - p[i]);
  const h = Q.map((r) => r.reduce((s, v) => s + v * v, 0));
  return { x, p, e, h, Q, R };
}

/** Fila i de la matriz sombrero H = Q Qᵀ. */
export const hatRow = (Q: Mat, i: number) => Q.map((r) => r.reduce((s, v, j) => s + v * Q[i][j], 0));

/* ------------------------------------------------------------------ */
/* Rectas                                                              */
/* ------------------------------------------------------------------ */

export interface LineFit {
  C: number;
  D: number;
}

/** Recta y = C + D t de mínimos cuadrados (fórmulas cerradas con t centrado). Null si todas las t coinciden. */
export function fitLine(pts: Vec2[]): LineFit | null {
  const m = pts.length;
  const tb = pts.reduce((s, p) => s + p[0], 0) / m;
  const yb = pts.reduce((s, p) => s + p[1], 0) / m;
  let stt = 0;
  let sty = 0;
  for (const [t, y] of pts) {
    stt += (t - tb) * (t - tb);
    sty += (t - tb) * (y - yb);
  }
  if (stt < 1e-9) return null;
  const D = sty / stt;
  return { C: yb - D * tb, D };
}

/** Suma de cuadrados de los residuos de la recta (C, D). */
export const sse = (pts: Vec2[], C: number, D: number) => pts.reduce((s, [t, y]) => s + (y - C - D * t) ** 2, 0);

/**
 * Recta de desviaciones absolutas mínimas (ℓ1). El óptimo de este problema lineal se alcanza en un vértice,
 * que para dos parámetros es una recta que pasa por dos de los puntos: basta probar todos los pares.
 */
export function fitLineL1(pts: Vec2[]): LineFit | null {
  let best: LineFit | null = null;
  let bestV = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const [ti, yi] = pts[i];
      const [tj, yj] = pts[j];
      if (Math.abs(tj - ti) < 1e-9) continue;
      const D = (yj - yi) / (tj - ti);
      const C = yi - D * ti;
      const v = pts.reduce((s, [t, y]) => s + Math.abs(y - C - D * t), 0);
      if (v < bestV - 1e-12) {
        bestV = v;
        best = { C, D };
      }
    }
  return best;
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número para LaTeX con signo menos correcto. */
export const tn = (x: number, d = 2) => fmt(x, d).replace('−', '-');

/** Vector columna en LaTeX. */
export const texCol = (v: number[], d = 2) => `\\begin{bmatrix} ${v.map((x) => tn(x, d)).join(' \\\\ ')} \\end{bmatrix}`;

/** Matriz en LaTeX. */
export const texMat = (M: Mat, d = 2) => `\\begin{bmatrix} ${M.map((r) => r.map((x) => tn(x, d)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;

/** Grados con signo tipográfico. */
export const deg = (rad: number) => `${fmt((rad * 180) / Math.PI, 0)}°`;

/* ------------------------------------------------------------------ */
/* Tamaño de un elemento                                               */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Primitivas SVG para <Plot>                                          */
/* ------------------------------------------------------------------ */

/** Marca de ángulo recto en `at` con lados a lo largo de u y v (coordenadas matemáticas); tamaño en píxeles. */
export function RightAngleMark({ at, u, v, size = 9, color = 'var(--ink-2)' }: { at: Vec2; u: Vec2; v: Vec2; size?: number; color?: string }) {
  const { sx, sy } = usePlot();
  const nu = Math.hypot(u[0], u[1]);
  const nv = Math.hypot(v[0], v[1]);
  if (nu < 1e-9 || nv < 1e-9) return null;
  const du: Vec2 = [(u[0] / nu) * size, (-u[1] / nu) * size];
  const dv: Vec2 = [(v[0] / nv) * size, (-v[1] / nv) * size];
  const x = sx(at[0]);
  const y = sy(at[1]);
  return createElement('path', {
    d: `M${x + du[0]},${y + du[1]} L${x + du[0] + dv[0]},${y + du[1] + dv[1]} L${x + dv[0]},${y + dv[1]}`,
    fill: 'none',
    stroke: color,
    strokeWidth: 1.25,
  });
}

/** Texto SVG breve (no KaTeX) en coordenadas matemáticas, con halo del color de la superficie. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: sx(at[0]) + offset[0],
      y: sy(at[1]) + offset[1],
      textAnchor: anchor,
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
        fontWeight: 560,
        pointerEvents: 'none',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        ...style,
      },
    },
    children,
  );
}

/** Círculo en coordenadas matemáticas (radio en unidades del plano, que debe tener escala 1:1). */
export function MathCircle({ center, r, color = 'var(--ink-2)', width = 1.5, dashed = false, fill = 'none', fillOpacity = 0.1 }: { center: Vec2; r: number; color?: string; width?: number; dashed?: boolean; fill?: string; fillOpacity?: number }) {
  const { sx, sy, unit } = usePlot();
  return createElement('circle', {
    cx: sx(center[0]),
    cy: sy(center[1]),
    r: Math.max(0, r * unit),
    fill,
    fillOpacity,
    stroke: color,
    strokeWidth: width,
    strokeDasharray: dashed ? '5 4' : undefined,
  });
}

/** Estilo de los botones pequeños de preajustes. */
export const chipStyle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 12,
  fontWeight: 560,
  padding: '3px 9px',
  borderRadius: 6,
  border: '1px solid var(--line-strong)',
  background: 'var(--viz-surface)',
  color: 'var(--ink-2)',
  cursor: 'pointer',
};

/** Anima un valor de 0 a 1 en `ms` milisegundos (con suavizado) y llama a `onFrame` en cada fotograma. */
export function animate01(ms: number, onFrame: (s: number) => void): () => void {
  let raf = 0;
  const t0 = performance.now();
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ease = (t: number) => 1 - (1 - t) ** 3;
  const tick = (now: number) => {
    const t = reduce ? 1 : Math.min(1, (now - t0) / ms);
    onFrame(ease(t));
    if (t < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
