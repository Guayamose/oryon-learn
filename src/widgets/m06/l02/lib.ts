/*
  Utilidades compartidas por los interactivos de m06-l02 (conjuntos convexos y conos).
  Geometría plana (envolvente convexa, recorte por semiplanos, distancia entre polígonos),
  proyecciones euclídeas exactas (caja, bola l2, bola l1, símplex, politopo) y la envolvente cónica en el plano.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export type P = Vec2;

/** Redondeo a micras de unidad: servidor y navegador coinciden en el último bit de sin/cos. */
export const q6 = (x: number) => Math.round(x * 1e6) / 1e6;
export const px = (x: number) => Math.round(x * 100) / 100;

export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: P, s: number): P => [a[0] * s, a[1] * s];
export const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: P, b: P) => a[0] * b[1] - a[1] * b[0];
export const norm = (a: P) => Math.hypot(a[0], a[1]);
export const unit = (a: P): P => {
  const n = norm(a);
  return n < 1e-12 ? [1, 0] : [a[0] / n, a[1] / n];
};
export const dir = (t: number): P => [q6(Math.cos(t)), q6(Math.sin(t))];
export const DEG = 180 / Math.PI;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: P; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: P; style?: CSSProperties }) {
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
/* Polígonos                                                           */
/* ------------------------------------------------------------------ */

/** Envolvente convexa (cadena monótona), en sentido antihorario y sin vértices colineales. */
export function convexHull(pts: P[]): P[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length <= 2) return s;
  const turn = (o: P, a: P, b: P) => cross(sub(a, o), sub(b, o));
  const lower: P[] = [];
  for (const p of s) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper: P[] = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Área con signo (positiva si el polígono va en sentido antihorario). */
export function area(poly: P[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += cross(poly[i], poly[(i + 1) % poly.length]);
  return s / 2;
}

/** ¿El polígono (simple) es convexo? */
export function isConvexPoly(poly: P[]): boolean {
  const n = poly.length;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const c = cross(sub(poly[(i + 1) % n], poly[i]), sub(poly[(i + 2) % n], poly[(i + 1) % n]));
    if (Math.abs(c) < 1e-9) continue;
    const s = Math.sign(c);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** Recorta un polígono con el semiplano {x : n·x >= c} (Sutherland-Hodgman, vale para polígonos convexos). */
export function clipHalfPlane(poly: P[], n: P, c: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = dot(n, a) - c;
    const db = dot(n, b) - c;
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

export const bigBox = (r: number): P[] => [
  [-r, -r],
  [r, -r],
  [r, r],
  [-r, r],
];

/** Punto en polígono simple (regla par-impar). */
export function pointInPolygon(p: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function closestOnSegment(p: P, a: P, b: P): P {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-18) return a;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return [a[0] + t * ab[0], a[1] + t * ab[1]];
}

function segCross(a: P, b: P, c: P, d: P): boolean {
  const d1 = cross(sub(b, a), sub(c, a));
  const d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c));
  const d4 = cross(sub(d, c), sub(b, c));
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Punto más cercano a p sobre la frontera de un polígono. */
export function nearestOnBoundary(p: P, poly: P[]): P {
  let best: P = poly[0];
  let bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const c = closestOnSegment(p, poly[i], poly[(i + 1) % poly.length]);
    const d = norm(sub(p, c));
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

/** Proyección euclídea sobre un polígono convexo (relleno). */
export function projectPolygon(p: P, poly: P[]): P {
  if (poly.length === 0) return p;
  if (poly.length === 1) return poly[0];
  if (poly.length === 2) return closestOnSegment(p, poly[0], poly[1]);
  return pointInPolygon(p, poly) ? p : nearestOnBoundary(p, poly);
}

/**
 * Distancia entre dos polígonos simples (rellenos) y un par de puntos que la alcanza.
 * Si se solapan (un borde cruza otro, o uno contiene al otro), la distancia es 0.
 */
export function polyDist(A: P[], B: P[]): { d: number; a: P; b: P; overlap: boolean } {
  let overlap = pointInPolygon(A[0], B) || pointInPolygon(B[0], A);
  for (let i = 0; i < A.length && !overlap; i++) {
    for (let j = 0; j < B.length && !overlap; j++) {
      if (segCross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) overlap = true;
    }
  }
  if (overlap) return { d: 0, a: A[0], b: A[0], overlap: true };
  let best = { d: Infinity, a: A[0], b: B[0] };
  for (let i = 0; i < A.length; i++) {
    const a1 = A[i];
    const a2 = A[(i + 1) % A.length];
    for (const v of B) {
      const c = closestOnSegment(v, a1, a2);
      const d = norm(sub(v, c));
      if (d < best.d) best = { d, a: c, b: v };
    }
  }
  for (let j = 0; j < B.length; j++) {
    const b1 = B[j];
    const b2 = B[(j + 1) % B.length];
    for (const v of A) {
      const c = closestOnSegment(v, b1, b2);
      const d = norm(sub(v, c));
      if (d < best.d) best = { d, a: v, b: c };
    }
  }
  return { ...best, overlap: false };
}

/* ------------------------------------------------------------------ */
/* Envolvente cónica en el plano                                       */
/* ------------------------------------------------------------------ */

export type ConeKind = 'origin' | 'ray' | 'line' | 'wedge' | 'halfplane' | 'plane';
export interface Cone2 {
  kind: ConeKind;
  /** ángulo (rad) del primer borde y apertura (rad), para ray (apertura 0), wedge y halfplane */
  a0: number;
  span: number;
}

/** Cono generado por vectores del plano: la clasificación sale del mayor hueco angular entre direcciones. */
export function conicHull2D(vs: P[]): Cone2 {
  const eps = 1e-9;
  const angs = vs.filter((v) => norm(v) > 1e-9).map((v) => Math.atan2(v[1], v[0]));
  if (angs.length === 0) return { kind: 'origin', a0: 0, span: 0 };
  angs.sort((a, b) => a - b);
  let gap = -1;
  let k = 0;
  for (let i = 0; i < angs.length; i++) {
    const next = i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI;
    if (next - angs[i] > gap) {
      gap = next - angs[i];
      k = i;
    }
  }
  const a0 = angs[(k + 1) % angs.length]; // el borde que sigue al mayor hueco
  const span = 2 * Math.PI - gap;
  if (span < 1e-7) return { kind: 'ray', a0, span: 0 };
  if (span < Math.PI - 1e-7) return { kind: 'wedge', a0, span };
  if (span < Math.PI + 1e-7) {
    const wrap = (t: number) => ((t - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const inner = angs.some((t) => wrap(t) > eps * 10 && wrap(t) < Math.PI - 1e-7);
    return inner ? { kind: 'halfplane', a0, span: Math.PI } : { kind: 'line', a0, span: Math.PI };
  }
  return { kind: 'plane', a0: 0, span: 2 * Math.PI };
}

/** ¿v pertenece al cono? */
export function inCone2(c: Cone2, v: P, tol = 1e-9): boolean {
  if (norm(v) < tol) return true;
  switch (c.kind) {
    case 'origin':
      return false;
    case 'plane':
      return true;
    case 'line': {
      const d = dir(c.a0);
      return Math.abs(cross(d, v)) < 1e-7 * Math.max(1, norm(v));
    }
    default: {
      const t = (((Math.atan2(v[1], v[0]) - c.a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      return t <= c.span + 1e-9 || t >= 2 * Math.PI - 1e-9;
    }
  }
}

/** Polígono grande que recubre el cono (para rellenarlo dentro de la vista). null si el cono no tiene área. */
export function conePolygon(c: Cone2, R = 40): P[] | null {
  if (c.kind === 'plane') return bigBox(R);
  if (c.kind === 'wedge' || c.kind === 'halfplane') {
    const pts: P[] = [[0, 0]];
    const n = 6;
    for (let i = 0; i <= n; i++) pts.push(mul(dir(c.a0 + (c.span * i) / n), R));
    return pts;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Proyecciones euclídeas                                              */
/* ------------------------------------------------------------------ */

export const projBox = (v: number[], lo: number[], hi: number[]): number[] => v.map((x, i) => Math.min(hi[i], Math.max(lo[i], x)));

export function projBall2(v: number[], c: number[], r: number): number[] {
  const d = v.map((x, i) => x - c[i]);
  const n = Math.hypot(...d);
  return n <= r ? [...v] : d.map((x, i) => c[i] + (r * x) / n);
}

/** Proyección sobre {x >= 0, sum x = z}: devuelve el resultado y el umbral θ de x = max(v - θ, 0). */
export function projSimplex(v: number[], z = 1): { x: number[]; theta: number } {
  const u = [...v].sort((a, b) => b - a);
  let css = 0;
  let theta = 0;
  for (let j = 0; j < u.length; j++) {
    css += u[j];
    const t = (css - z) / (j + 1);
    if (u[j] - t > 0) theta = t;
  }
  return { x: v.map((x) => Math.max(x - theta, 0)), theta };
}

/** Proyección sobre la bola l1 de radio r (umbral blando, con θ del símplex de |v|). */
export function projL1(v: number[], r: number): { x: number[]; theta: number } {
  const s = v.reduce((a, x) => a + Math.abs(x), 0);
  if (s <= r) return { x: [...v], theta: 0 };
  const { x, theta } = projSimplex(v.map(Math.abs), r);
  return { x: x.map((xi, i) => Math.sign(v[i]) * xi), theta };
}
