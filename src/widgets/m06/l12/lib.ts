/*
  Utilidades compartidas por los interactivos de m06-l12 (gradiente proyectado, Frank-Wolfe y mirror descent).
  Contiene: colores por método, geometría del símplex de tres componentes dibujado como triángulo equilátero,
  proyección euclídea sobre el símplex, divergencia KL, polígonos convexos (envolvente, pertenencia, proyección),
  la cuadrática 2D del primer interactivo con su mínimo exacto sobre el polígono, y las tres trayectorias:
  gradiente proyectado, Frank-Wolfe (paso 2/(k + 2) o búsqueda lineal) y Frank-Wolfe con pasos de alejamiento.
*/
import { createElement, useId, type ReactNode } from 'react';
import { usePlot, type Vec2, type Mat2 } from '@/widgets/kit';

export type Vec3 = [number, number, number];

/** Un color por método o geometría, el mismo en los tres interactivos. */
export const COL = {
  pgd: 'var(--viz-1)', // proyección, geometría euclídea
  fw: 'var(--viz-2)', // Frank-Wolfe
  away: 'var(--viz-7)', // Frank-Wolfe con pasos de alejamiento
  eg: 'var(--viz-3)', // entropía: KL, gradiente exponenciado
  level: 'color-mix(in srgb, var(--viz-4) 60%, transparent)', // curvas de nivel de f, discretas frente a las trayectorias
  set: 'var(--ink-3)', // conjunto factible
};

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Notación científica compacta con exponente en superíndice. */
export function sci(v: number): string {
  if (!Number.isFinite(v)) return '∞';
  if (v <= 0) return '0';
  if (v >= 0.01 && v < 1000) return String(Number(v.toPrecision(3)));
  const e = Math.floor(Math.log10(v));
  const m = v / Math.pow(10, e);
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${Number(m.toPrecision(3))}·10${e < 0 ? '⁻' : ''}${sup}`;
}

/* ------------------------------------------------------------------ */
/* El símplex de tres componentes como triángulo                       */
/* ------------------------------------------------------------------ */

const H = Math.sqrt(3) / 2;
/** Vértices e₁ (abajo a la izquierda), e₂ (abajo a la derecha) y e₃ (arriba). Lado 1. */
export const TRI: Vec2[] = [
  [0, 0],
  [1, 0],
  [0.5, H],
];

/** Coordenadas baricéntricas (un punto del símplex) a coordenadas del plano. */
export const toXY = (b: ArrayLike<number>): Vec2 => [b[1] + 0.5 * b[2], H * b[2]];

/** Coordenadas del plano a baricéntricas (pueden salir negativas fuera del triángulo). */
export function toBary(p: Vec2): Vec3 {
  const b3 = p[1] / H;
  const b2 = p[0] - 0.5 * b3;
  return [1 - b2 - b3, b2, b3];
}

/** Lleva un punto del plano al triángulo con todas las coordenadas al menos `m` (para arrastrar centros interiores). */
export function clampToTri(p: Vec2, m = 0): Vec2 {
  const b = toBary(p).map((v) => v - m);
  const q = projSimplexArr(b.map((v) => v / (1 - 3 * m)));
  return toXY(q.map((v) => m + (1 - 3 * m) * v));
}

/**
 * Proyección euclídea sobre el símplex {x ≥ 0, Σx = 1}: x = max(y − τ, 0), con τ elegido para que sume 1.
 * Algoritmo por ordenación, O(n log n).
 */
export function projSimplexArr(y: ArrayLike<number>): number[] {
  const n = y.length;
  const u = Float64Array.from(y).sort().reverse();
  let css = 0;
  let tau = 0;
  for (let k = 0; k < n; k++) {
    css += u[k];
    const t = (css - 1) / (k + 1);
    if (u[k] - t > 0) tau = t;
  }
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = Math.max(y[i] - tau, 0);
  return out;
}

/** Proyección sobre el símplex que escribe en `out` (para los bucles largos de la figura de dimensión). */
export function projSimplexInto(y: Float64Array, out: Float64Array, work: Float64Array) {
  const n = y.length;
  work.set(y);
  work.sort();
  let css = 0;
  let tau = 0;
  for (let k = 0; k < n; k++) {
    const v = work[n - 1 - k];
    css += v;
    const t = (css - 1) / (k + 1);
    if (v - t > 0) tau = t;
  }
  for (let i = 0; i < n; i++) out[i] = Math.max(y[i] - tau, 0);
}

/** KL(x ‖ y) = Σ xᵢ log(xᵢ / yᵢ), con 0 log 0 = 0 y +∞ si xᵢ > 0 = yᵢ. */
export function kl(x: ArrayLike<number>, y: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] <= 0) continue;
    if (y[i] <= 0) return Infinity;
    s += x[i] * Math.log(x[i] / y[i]);
  }
  return s;
}

/** ½‖x − y‖² en ℝ³; en el triángulo de lado 1 coincide con la distancia del plano al cuadrado. */
export function halfSq(x: ArrayLike<number>, y: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += (x[i] - y[i]) ** 2;
  return s / 2;
}

/* ------------------------------------------------------------------ */
/* Recorte de un grupo SVG a un polígono (para curvas de nivel)        */
/* ------------------------------------------------------------------ */

export function ClipToPolygon({ poly, children }: { poly: Vec2[]; children?: ReactNode }) {
  const { sx, sy } = usePlot();
  const id = 'clp' + useId().replace(/:/g, '');
  const pts = poly.map((p) => `${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)}`).join(' ');
  return createElement(
    'g',
    null,
    createElement('defs', null, createElement('clipPath', { id }, createElement('polygon', { points: pts }))),
    createElement('g', { clipPath: `url(#${id})` }, children),
  );
}

/* ------------------------------------------------------------------ */
/* Polígonos convexos                                                  */
/* ------------------------------------------------------------------ */

const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Envolvente convexa (cadena monótona de Andrew), en sentido antihorario; devuelve índices de los puntos. */
export function hullIdx(pts: Vec2[]): number[] {
  const idx = pts.map((_, i) => i).sort((a, b) => pts[a][0] - pts[b][0] || pts[a][1] - pts[b][1]);
  const lower: number[] = [];
  for (const i of idx) {
    while (lower.length >= 2 && cross(pts[lower[lower.length - 2]], pts[lower[lower.length - 1]], pts[i]) <= 1e-12) lower.pop();
    lower.push(i);
  }
  const upper: number[] = [];
  for (let j = idx.length - 1; j >= 0; j--) {
    const i = idx[j];
    while (upper.length >= 2 && cross(pts[upper[upper.length - 2]], pts[upper[upper.length - 1]], pts[i]) <= 1e-12) upper.pop();
    upper.push(i);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export function insidePoly(p: Vec2, poly: Vec2[]): boolean {
  for (let i = 0; i < poly.length; i++) if (cross(poly[i], poly[(i + 1) % poly.length], p) < -1e-12) return false;
  return true;
}

/** Proyección euclídea sobre un polígono convexo: el propio punto si está dentro; si no, el más cercano de las aristas. */
export function projPoly(p: Vec2, poly: Vec2[]): Vec2 {
  if (insidePoly(p, poly)) return p;
  let best: Vec2 = poly[0];
  let bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const t = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]), 0, 1);
    const q: Vec2 = [a[0] + t * d[0], a[1] + t * d[1]];
    const dist = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (dist < bd) {
      bd = dist;
      best = q;
    }
  }
  return best;
}

/** Pesos de x como combinación convexa de los vértices (triangulación en abanico desde el vértice 0). */
export function convexWeights(x: Vec2, poly: Vec2[]): number[] {
  const w = new Array(poly.length).fill(0);
  for (let i = 1; i < poly.length - 1; i++) {
    const a = poly[0];
    const b = poly[i];
    const c = poly[i + 1];
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-14) continue;
    const l1 = ((x[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (x[1] - a[1])) / det;
    const l2 = ((b[0] - a[0]) * (x[1] - a[1]) - (x[0] - a[0]) * (b[1] - a[1])) / det;
    if (l1 >= -1e-9 && l2 >= -1e-9 && l1 + l2 <= 1 + 1e-9) {
      w[0] = Math.max(0, 1 - l1 - l2);
      w[i] = Math.max(0, l1);
      w[i + 1] = Math.max(0, l2);
      return w;
    }
  }
  w[0] = 1;
  return w;
}

/* ------------------------------------------------------------------ */
/* La cuadrática del primer interactivo                                */
/* ------------------------------------------------------------------ */

/** f(x) = ½ (x − c)ᵀ Q (x − c), con Q fija, simétrica y definida positiva. */
export const QF: Mat2 = [
  [1, 0.35],
  [0.35, 0.45],
];
const tr = QF[0][0] + QF[1][1];
const dt = QF[0][0] * QF[1][1] - QF[0][1] * QF[1][0];
/** Constantes de suavidad y convexidad fuerte: autovalores de Q. */
export const LQ = tr / 2 + Math.sqrt((tr * tr) / 4 - dt);
export const MUQ = tr / 2 - Math.sqrt((tr * tr) / 4 - dt);

export const fQ = (x: Vec2, c: Vec2) => {
  const d0 = x[0] - c[0];
  const d1 = x[1] - c[1];
  return 0.5 * (QF[0][0] * d0 * d0 + 2 * QF[0][1] * d0 * d1 + QF[1][1] * d1 * d1);
};
export const gQ = (x: Vec2, c: Vec2): Vec2 => {
  const d0 = x[0] - c[0];
  const d1 = x[1] - c[1];
  return [QF[0][0] * d0 + QF[0][1] * d1, QF[1][0] * d0 + QF[1][1] * d1];
};
const qform = (d: Vec2) => QF[0][0] * d[0] * d[0] + 2 * QF[0][1] * d[0] * d[1] + QF[1][1] * d[1] * d[1];

export type Where = 'interior' | 'arista' | 'vertice';

/** Mínimo exacto de f sobre el polígono: c si está dentro; si no, el mejor punto de las aristas (cuadrática en t). */
export function constrainedMin(c: Vec2, poly: Vec2[]): { x: Vec2; f: number; where: Where } {
  if (insidePoly(c, poly)) return { x: c, f: 0, where: 'interior' };
  let best = { x: poly[0], f: Infinity, where: 'vertice' as Where };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const ga = gQ(a, c);
    const t = clamp(-(ga[0] * d[0] + ga[1] * d[1]) / qform(d), 0, 1);
    const q: Vec2 = [a[0] + t * d[0], a[1] + t * d[1]];
    const v = fQ(q, c);
    if (v < best.f) best = { x: q, f: v, where: t < 1e-6 || t > 1 - 1e-6 ? 'vertice' : 'arista' };
  }
  return best;
}

export interface Run {
  pts: Vec2[];
  fs: number[];
}

/** Gradiente proyectado con paso 1/L. `pre` guarda cada punto antes de proyectar. */
export function runPGD(c: Vec2, poly: Vec2[], x0: Vec2, K: number): Run & { pre: Vec2[] } {
  const pts: Vec2[] = [x0];
  const pre: Vec2[] = [x0];
  const fs = [fQ(x0, c)];
  let x = x0;
  for (let k = 0; k < K; k++) {
    const g = gQ(x, c);
    const y: Vec2 = [x[0] - g[0] / LQ, x[1] - g[1] / LQ];
    x = projPoly(y, poly);
    pre.push(y);
    pts.push(x);
    fs.push(fQ(x, c));
  }
  return { pts, fs, pre };
}

const lmo = (g: Vec2, poly: Vec2[]) => {
  let best = 0;
  let bv = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const v = g[0] * poly[i][0] + g[1] * poly[i][1];
    if (v < bv - 1e-13) {
      bv = v;
      best = i;
    }
  }
  return best;
};

/** Frank-Wolfe con paso 2/(k + 2) («open») o búsqueda lineal exacta («ls»). Guarda el gap y el vértice elegido. */
export function runFW(c: Vec2, poly: Vec2[], x0: Vec2, K: number, mode: 'open' | 'ls'): Run & { gaps: number[]; s: number[] } {
  const pts: Vec2[] = [x0];
  const fs = [fQ(x0, c)];
  const gaps: number[] = [];
  const s: number[] = [];
  let x = x0;
  for (let k = 0; k <= K; k++) {
    const g = gQ(x, c);
    const i = lmo(g, poly);
    const d: Vec2 = [poly[i][0] - x[0], poly[i][1] - x[1]];
    gaps.push(Math.max(0, -(g[0] * d[0] + g[1] * d[1])));
    s.push(i);
    if (k === K) break;
    const den = qform(d);
    const gamma = mode === 'open' ? 2 / (k + 2) : den > 1e-15 ? clamp(-(g[0] * d[0] + g[1] * d[1]) / den, 0, 1) : 0;
    x = [x[0] + gamma * d[0], x[1] + gamma * d[1]];
    pts.push(x);
    fs.push(fQ(x, c));
  }
  return { pts, fs, gaps, s };
}

/** Frank-Wolfe con pasos de alejamiento (away steps) y búsqueda lineal exacta; mantiene los pesos de cada vértice. */
export function runAway(c: Vec2, poly: Vec2[], x0: Vec2, K: number): Run & { kind: ('fw' | 'away' | 'drop')[]; active: number[] } {
  let w = convexWeights(x0, poly);
  let x: Vec2 = [0, 0];
  const recompute = () => {
    x = [0, 0];
    w.forEach((wi, i) => {
      x[0] += wi * poly[i][0];
      x[1] += wi * poly[i][1];
    });
  };
  recompute();
  const pts: Vec2[] = [x];
  const fs = [fQ(x, c)];
  const kind: ('fw' | 'away' | 'drop')[] = [];
  const active: number[] = [w.filter((v) => v > 1e-12).length];
  for (let k = 0; k < K; k++) {
    const g = gQ(x, c);
    const sI = lmo(g, poly);
    let aI = -1;
    let av = -Infinity;
    w.forEach((wi, i) => {
      if (wi <= 1e-12) return;
      const v = g[0] * poly[i][0] + g[1] * poly[i][1];
      if (v > av) {
        av = v;
        aI = i;
      }
    });
    const dfw: Vec2 = [poly[sI][0] - x[0], poly[sI][1] - x[1]];
    const daw: Vec2 = [x[0] - poly[aI][0], x[1] - poly[aI][1]];
    const gfw = -(g[0] * dfw[0] + g[1] * dfw[1]);
    const gaw = -(g[0] * daw[0] + g[1] * daw[1]);
    let d: Vec2;
    let gmax: number;
    let isFw: boolean;
    if (gfw >= gaw) {
      d = dfw;
      gmax = 1;
      isFw = true;
    } else {
      d = daw;
      gmax = w[aI] < 1 - 1e-12 ? w[aI] / (1 - w[aI]) : 1e9;
      isFw = false;
    }
    const den = qform(d);
    const gamma = den > 1e-15 ? clamp(-(g[0] * d[0] + g[1] * d[1]) / den, 0, gmax) : 0;
    if (isFw) {
      w = w.map((wi) => (1 - gamma) * wi);
      w[sI] += gamma;
      kind.push('fw');
    } else {
      w = w.map((wi) => (1 + gamma) * wi);
      w[aI] -= gamma;
      kind.push(gamma >= gmax - 1e-12 ? 'drop' : 'away');
    }
    w = w.map((wi) => (wi < 1e-14 ? 0 : wi));
    recompute();
    pts.push(x);
    fs.push(fQ(x, c));
    active.push(w.filter((v) => v > 1e-12).length);
  }
  return { pts, fs, kind, active };
}
