/*
  Utilidades compartidas por los interactivos de m07-l19 (information bottleneck).
  Información en bits salvo que se diga otra cosa. Convención 0 log 0 = 0.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { r2, rng, usePlot, type Vec2 } from '@/widgets/kit';

export const px = r2;
export const log2 = (x: number) => Math.log(x) / Math.LN2;

/** true solo en el cliente, tras el montaje: los cálculos iterativos largos no se hacen en SSR. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
      style: { fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 12, ...style },
    },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Información de distribuciones discretas                             */
/* ------------------------------------------------------------------ */

/** Información mutua en bits de una conjunta dada como matriz (filas a, columnas b). */
export function mutualInfo(pab: number[][]): number {
  const pa = pab.map((r) => r.reduce((s, v) => s + v, 0));
  const pb = pab[0].map((_, j) => pab.reduce((s, r) => s + r[j], 0));
  let I = 0;
  pab.forEach((r, i) =>
    r.forEach((v, j) => {
      if (v > 0) I += v * log2(v / (pa[i] * pb[j]));
    }),
  );
  return Math.max(0, I);
}

export const entropy = (p: number[]) => p.reduce((s, v) => (v > 0 ? s - v * log2(v) : s), 0);

/**
 * Cuadrado de la correlación máxima de Hirschfeld-Gebelein-Rényi: el segundo valor singular al cuadrado de
 * Q[x][y] = p(x, y) / sqrt(p(x) p(y)). El primero es siempre 1, con vector sqrt(p(y)); se deflacta y se itera
 * la potencia sobre QᵀQ (matriz pequeña |Y| × |Y|).
 */
export function maxCorr2(pxv: number[], pyx: number[][]): number {
  const m = pyx[0].length;
  const py = Array.from({ length: m }, (_, y) => pxv.reduce((s, p, x) => s + p * pyx[x][y], 0));
  const Q = pyx.map((row, x) => row.map((v, y) => (pxv[x] * v) / Math.sqrt(pxv[x] * py[y])));
  const G = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => Q.reduce((s, r) => s + r[i] * r[j], 0) - Math.sqrt(py[i] * py[j])));
  let v = Array.from({ length: m }, (_, i) => 1 + 0.37 * i - 0.21 * i * i);
  let lam = 0;
  for (let k = 0; k < 300; k++) {
    const w = G.map((r) => r.reduce((s, g, j) => s + g * v[j], 0));
    const n = Math.hypot(...w);
    if (n < 1e-15) return 0;
    lam = n / Math.hypot(...v);
    v = w.map((x) => x / n);
  }
  return Math.min(1, Math.max(0, lam));
}

/* ------------------------------------------------------------------ */
/* Information bottleneck iterativo con recocido en β                  */
/* ------------------------------------------------------------------ */

export interface IbGroup {
  /** índices t que comparten (casi) el mismo centroide */
  members: number[];
  /** p(y | t) del grupo */
  centroid: number[];
  /** p(t) acumulada del grupo */
  weight: number;
}

export interface IbStep {
  beta: number;
  /** I(X; T) en bits */
  ix: number;
  /** I(T; Y) en bits */
  iy: number;
  groups: IbGroup[];
  /** para cada x, el grupo de su t más probable */
  assign: number[];
  /** p(t | x) completa (filas x) */
  ptx: number[][];
}

/** Una actualización completa de las ecuaciones autoconsistentes: p(t), p(y|t) y p(t|x). */
export function ibUpdate(pxv: number[], pyx: number[][], ptx: number[][], beta: number): number[][] {
  const n = pxv.length;
  const M = ptx[0].length;
  const m = pyx[0].length;
  const pt = new Array(M).fill(0);
  const pyt = Array.from({ length: M }, () => new Array(m).fill(0));
  for (let x = 0; x < n; x++)
    for (let t = 0; t < M; t++) {
      const w = pxv[x] * ptx[x][t];
      pt[t] += w;
      for (let y = 0; y < m; y++) pyt[t][y] += w * pyx[x][y];
    }
  for (let t = 0; t < M; t++) for (let y = 0; y < m; y++) pyt[t][y] = pt[t] > 1e-300 ? pyt[t][y] / pt[t] : 1 / m;
  const out: number[][] = [];
  for (let x = 0; x < n; x++) {
    const lg = new Array(M);
    let mx = -Infinity;
    for (let t = 0; t < M; t++) {
      let D = 0;
      for (let y = 0; y < m; y++) {
        const p = pyx[x][y];
        if (p > 0) D += p * Math.log(p / Math.max(pyt[t][y], 1e-300));
      }
      lg[t] = Math.log(Math.max(pt[t], 1e-300)) - beta * D;
      if (lg[t] > mx) mx = lg[t];
    }
    let s = 0;
    for (let t = 0; t < M; t++) {
      lg[t] = Math.exp(lg[t] - mx);
      s += lg[t];
    }
    out.push(lg.map((v: number) => v / s));
  }
  return out;
}

/** I(X; T) e I(T; Y) en bits de un codificador p(t|x). */
export function ibInfo(pxv: number[], pyx: number[][], ptx: number[][]) {
  const pxt = ptx.map((r, x) => r.map((v) => pxv[x] * v));
  const M = ptx[0].length;
  const m = pyx[0].length;
  const pty = Array.from({ length: M }, (_, t) => Array.from({ length: m }, (_, y) => pxt.reduce((s, r, x) => s + r[t] * pyx[x][y], 0)));
  return { ix: mutualInfo(pxt), iy: mutualInfo(pty) };
}

function groupsOf(pxv: number[], pyx: number[][], ptx: number[][], tol: number) {
  const M = ptx[0].length;
  const m = pyx[0].length;
  const pt = Array.from({ length: M }, (_, t) => pxv.reduce((s, p, x) => s + p * ptx[x][t], 0));
  const pyt = Array.from({ length: M }, (_, t) => Array.from({ length: m }, (_, y) => (pt[t] > 1e-300 ? pxv.reduce((s, p, x) => s + p * ptx[x][t] * pyx[x][y], 0) / pt[t] : 1 / m)));
  const groups: IbGroup[] = [];
  const gOf = new Array(M).fill(-1);
  for (let t = 0; t < M; t++) {
    if (pt[t] < 1e-4) continue;
    const g = groups.findIndex((G) => G.centroid.reduce((s, c, y) => s + Math.abs(c - pyt[t][y]), 0) < tol);
    if (g >= 0) {
      const G = groups[g];
      const w = G.weight + pt[t];
      G.centroid = G.centroid.map((c, y) => (c * G.weight + pyt[t][y] * pt[t]) / w);
      G.weight = w;
      G.members.push(t);
      gOf[t] = g;
    } else {
      gOf[t] = groups.length;
      groups.push({ members: [t], centroid: pyt[t].slice(), weight: pt[t] });
    }
  }
  const assign = ptx.map((r) => {
    let best = 0;
    for (let t = 1; t < M; t++) if (r[t] > r[best]) best = t;
    return gOf[best] >= 0 ? gOf[best] : 0;
  });
  return { groups, assign };
}

/**
 * Recocido determinista: recorre β en orden creciente partiendo de la solución anterior, con una perturbación
 * multiplicativa pequeña en cada β para que una solución que ha dejado de ser estable pueda bifurcarse.
 * M es el número máximo de clusters (los t pueden coincidir: entonces cuentan como un solo grupo).
 */
export function annealIB(pxv: number[], pyx: number[][], betas: number[], { M = 8, iters = 120, seed = 7, tol = 0.03 } = {}): IbStep[] {
  const r = rng(seed);
  const n = pxv.length;
  let ptx = Array.from({ length: n }, () => {
    const row = Array.from({ length: M }, () => (1 / M) * (1 + 0.01 * r.normal()));
    const s = row.reduce((a, b) => a + b, 0);
    return row.map((v) => v / s);
  });
  const out: IbStep[] = [];
  for (const beta of betas) {
    ptx = ptx.map((row) => {
      const q = row.map((v) => Math.abs(v * (1 + 2e-3 * r.normal())) + 1e-12);
      const s = q.reduce((a, b) => a + b, 0);
      return q.map((v) => v / s);
    });
    for (let k = 0; k < iters; k++) ptx = ibUpdate(pxv, pyx, ptx, beta);
    const { ix, iy } = ibInfo(pxv, pyx, ptx);
    const { groups, assign } = groupsOf(pxv, pyx, ptx, tol);
    out.push({ beta, ix, iy, groups, assign, ptx });
  }
  return out;
}

export function logspace(a: number, b: number, n: number) {
  return Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1)));
}

/* ------------------------------------------------------------------ */
/* Símplex de probabilidades sobre tres etiquetas                      */
/* ------------------------------------------------------------------ */

const H3 = Math.sqrt(3) / 2;
/** p = (p1, p2, p3) -> punto del triángulo con vértices y1 = (0, 0), y2 = (1, 0), y3 = (1/2, √3/2). */
export const toXY = (p: number[]): Vec2 => [p[1] + 0.5 * p[2], H3 * p[2]];
/** Inversa de toXY, proyectada al interior con probabilidades de al menos pmin. */
export function fromXY(q: Vec2, pmin = 0.02): number[] {
  let p3 = q[1] / H3;
  let p2 = q[0] - 0.5 * p3;
  let p1 = 1 - p2 - p3;
  [p1, p2, p3] = [p1, p2, p3].map((v) => Math.max(pmin, v));
  const s = p1 + p2 + p3;
  return [p1 / s, p2 / s, p3 / s];
}
