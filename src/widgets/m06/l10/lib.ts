/*
  Utilidades compartidas por los interactivos de m06-l10 (optimización no diferenciable: subgradientes).
  Contiene: texto SVG en coordenadas matemáticas, funciones 1D con esquinas y su subdiferencial, normas 2D con el
  subdiferencial como conjunto convexo, el problema f(x, y) = |x| + 2|y| de la figura «un subgradiente que sube» y la
  regresión ℓ1 de 200 puntos (40 atípicos) con sus reglas de paso (constante, 1/√k, 1/k y Polyak).
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Texto numérico con el signo menos tipográfico. */
export function fnum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  let s: string;
  if (a === 0) s = '0';
  else if (a >= 1e5 || a < 1e-3) s = x.toExponential(Math.max(0, digits - 1)).replace('e+', 'e');
  else s = String(Number(x.toPrecision(digits)));
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  color,
  size = 12,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  color?: string;
  size?: number;
}) {
  const { sx, sy } = usePlot();
  const style: CSSProperties = {
    fill: color ?? 'var(--ink-2)',
    fontFamily: 'var(--font-sans)',
    fontSize: size,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    paintOrder: 'stroke',
    stroke: 'var(--viz-surface)',
    strokeWidth: 3,
    strokeLinejoin: 'round',
    pointerEvents: 'none',
  };
  return createElement(
    'text',
    { x: px(sx(at[0]) + offset[0]), y: px(sy(at[1]) + offset[1]), textAnchor: anchor, dominantBaseline: 'middle', style },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Funciones de una variable                                           */
/* ------------------------------------------------------------------ */

export type Fn1Key = 'abs' | 'max3' | 'hinge' | 'smooth' | 'concave';

export interface Fn1 {
  key: Fn1Key;
  label: string;
  /** fórmula en TeX */
  tex: string;
  f: (x: number) => number;
  /** subdiferencial en x como intervalo [lo, hi]; null si es vacío */
  sub: (x: number) => [number, number] | null;
  kinks: number[];
  /** ¿es convexa? */
  convex: boolean;
  /** dominio y rango de dibujo */
  xr: [number, number];
  yr: [number, number];
  /** punto inicial */
  x0: number;
}

const EPS = 1e-9;

export const FN1: Record<Fn1Key, Fn1> = {
  abs: {
    key: 'abs',
    label: '$\\abs{x}$',
    tex: '\\abs{x}',
    f: (x) => Math.abs(x),
    sub: (x) => (x > EPS ? [1, 1] : x < -EPS ? [-1, -1] : [-1, 1]),
    kinks: [0],
    convex: true,
    xr: [-3, 3],
    yr: [-0.6, 3.2],
    x0: 0,
  },
  max3: {
    key: 'max3',
    label: 'Máximo de 3 rectas',
    tex: '\\max\\{-2x - 1.5,\\ 0.5,\\ 1.5x - 1\\}',
    f: (x) => Math.max(-2 * x - 1.5, 0.5, 1.5 * x - 1),
    sub: (x) => {
      const a = -2 * x - 1.5;
      const b = 0.5;
      const c = 1.5 * x - 1;
      const m = Math.max(a, b, c);
      const sl: number[] = [];
      if (Math.abs(a - m) < EPS) sl.push(-2);
      if (Math.abs(b - m) < EPS) sl.push(0);
      if (Math.abs(c - m) < EPS) sl.push(1.5);
      return [Math.min(...sl), Math.max(...sl)];
    },
    kinks: [-1, 1],
    convex: true,
    xr: [-3, 3],
    yr: [-0.6, 4.2],
    x0: -1,
  },
  hinge: {
    key: 'hinge',
    label: 'Bisagra',
    tex: '\\max\\{0,\\ 1 - x\\}',
    f: (x) => Math.max(0, 1 - x),
    sub: (x) => (x < 1 - EPS ? [-1, -1] : x > 1 + EPS ? [0, 0] : [-1, 0]),
    kinks: [1],
    convex: true,
    xr: [-2, 4],
    yr: [-0.6, 3.2],
    x0: 1,
  },
  smooth: {
    key: 'smooth',
    label: 'Suave $x^2/2$',
    tex: 'x^2/2',
    f: (x) => (x * x) / 2,
    sub: (x) => [x, x],
    kinks: [],
    convex: true,
    xr: [-3, 3],
    yr: [-0.6, 4.6],
    x0: 1,
  },
  concave: {
    key: 'concave',
    label: 'No convexa $-\\abs{x}$',
    tex: '-\\abs{x}',
    f: (x) => -Math.abs(x),
    sub: () => null,
    kinks: [0],
    convex: false,
    xr: [-3, 3],
    yr: [-3.2, 1.2],
    x0: 0,
  },
};

/**
 * Margen de la recta soporte de pendiente s en x0: mín_y [ f(y) − f(x0) − s(y − x0) ] sobre el intervalo visible.
 * Es ≥ 0 si y solo si la recta queda por debajo de la gráfica (en lo visible); el valor negativo mide cuánto la corta.
 */
export function lineMargin(fn: Fn1, x0: number, s: number, n = 481): { margin: number; at: number } {
  let best = Infinity;
  let at = x0;
  const [a, b] = fn.xr;
  for (let i = 0; i <= n; i++) {
    const y = a + ((b - a) * i) / n;
    const v = fn.f(y) - fn.f(x0) - s * (y - x0);
    if (v < best) {
      best = v;
      at = y;
    }
  }
  return { margin: best, at };
}

/** Pone x0 sobre una esquina si está a menos de tol de ella (imán). */
export function snapKink(fn: Fn1, x: number, tol = 0.09): number {
  for (const k of fn.kinks) if (Math.abs(x - k) < tol) return k;
  return x;
}

/* ------------------------------------------------------------------ */
/* Normas en el plano y su subdiferencial                              */
/* ------------------------------------------------------------------ */

export type Norm2Key = 'l1' | 'l2' | 'linf';

export interface Norm2 {
  key: Norm2Key;
  label: string;
  tex: string;
  dualTex: string;
  value: (p: Vec2) => number;
  /** subdiferencial en p como conjunto convexo: polígono (1 vértice = punto, 2 = segmento) o disco */
  sub: (p: Vec2) => ConvexSet;
}

export type ConvexSet = { kind: 'poly'; pts: Vec2[] } | { kind: 'disk'; c: Vec2; r: number };

const Z = 1e-9;
const sgn = (v: number) => (v > Z ? 1 : v < -Z ? -1 : 0);

export const NORM2: Record<Norm2Key, Norm2> = {
  l1: {
    key: 'l1',
    label: '$\\norm{\\vb{x}}_1$',
    tex: '\\norm{\\vb{x}}_1',
    dualTex: '\\norm{\\vb{g}}_\\infty \\le 1',
    value: (p) => Math.abs(p[0]) + Math.abs(p[1]),
    sub: (p) => {
      const ix: [number, number] = sgn(p[0]) === 0 ? [-1, 1] : [sgn(p[0]), sgn(p[0])];
      const iy: [number, number] = sgn(p[1]) === 0 ? [-1, 1] : [sgn(p[1]), sgn(p[1])];
      const pts: Vec2[] = [];
      const add = (q: Vec2) => {
        if (!pts.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-9)) pts.push(q);
      };
      for (const a of [ix[0], ix[1]]) for (const b of iy[0] === iy[1] ? [iy[0]] : [iy[0], iy[1]]) add([a, b]);
      // orden antihorario para dibujar el cuadrado
      if (pts.length === 4) return { kind: 'poly', pts: [pts[0], pts[2], pts[3], pts[1]].sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0])) };
      return { kind: 'poly', pts };
    },
  },
  l2: {
    key: 'l2',
    label: '$\\norm{\\vb{x}}_2$',
    tex: '\\norm{\\vb{x}}_2',
    dualTex: '\\norm{\\vb{g}}_2 \\le 1',
    value: (p) => Math.hypot(p[0], p[1]),
    sub: (p) => {
      const n = Math.hypot(p[0], p[1]);
      if (n < Z) return { kind: 'disk', c: [0, 0], r: 1 };
      return { kind: 'poly', pts: [[p[0] / n, p[1] / n]] };
    },
  },
  linf: {
    key: 'linf',
    label: '$\\norm{\\vb{x}}_\\infty$',
    tex: '\\norm{\\vb{x}}_\\infty',
    dualTex: '\\norm{\\vb{g}}_1 \\le 1',
    value: (p) => Math.max(Math.abs(p[0]), Math.abs(p[1])),
    sub: (p) => {
      const n = Math.max(Math.abs(p[0]), Math.abs(p[1]));
      if (n < Z) {
        return {
          kind: 'poly',
          pts: [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
          ],
        };
      }
      const pts: Vec2[] = [];
      if (Math.abs(Math.abs(p[0]) - n) < 1e-6) pts.push([sgn(p[0]), 0]);
      if (Math.abs(Math.abs(p[1]) - n) < 1e-6) pts.push([0, sgn(p[1])]);
      return { kind: 'poly', pts };
    },
  },
};

/** Punto de un conjunto convexo más cercano a g. */
export function nearestInSet(set: ConvexSet, g: Vec2): Vec2 {
  if (set.kind === 'disk') {
    const d = Math.hypot(g[0] - set.c[0], g[1] - set.c[1]);
    if (d <= set.r) return g;
    return [set.c[0] + ((g[0] - set.c[0]) * set.r) / d, set.c[1] + ((g[1] - set.c[1]) * set.r) / d];
  }
  const pts = set.pts;
  if (pts.length === 1) return pts[0];
  const segs: [Vec2, Vec2][] = [];
  if (pts.length === 2) segs.push([pts[0], pts[1]]);
  else {
    // polígono convexo en orden angular: dentro si todos los productos vectoriales tienen el mismo signo
    let inside = true;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const cr = (b[0] - a[0]) * (g[1] - a[1]) - (b[1] - a[1]) * (g[0] - a[0]);
      if (cr < -1e-12) inside = false;
      segs.push([a, b]);
    }
    if (inside) return g;
  }
  let best: Vec2 = pts[0];
  let bd = Infinity;
  for (const [a, b] of segs) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((g[0] - a[0]) * dx + (g[1] - a[1]) * dy) / L2));
    const q: Vec2 = [a[0] + t * dx, a[1] + t * dy];
    const d = Math.hypot(g[0] - q[0], g[1] - q[1]);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

/**
 * Testigo de que g no es subgradiente de la norma en x: el punto y de la rejilla [-R, R]² donde más falla
 * f(y) ≥ f(x) + gᵀ(y − x). Devuelve también el margen mínimo (≥ 0 si g es subgradiente).
 */
export function worstWitness(nm: Norm2, x: Vec2, g: Vec2, R = 3, n = 61): { y: Vec2; margin: number } {
  const fx = nm.value(x);
  let best = Infinity;
  let by: Vec2 = x;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const y: Vec2 = [-R + (2 * R * i) / n, -R + (2 * R * j) / n];
      const v = nm.value(y) - fx - (g[0] * (y[0] - x[0]) + g[1] * (y[1] - x[1]));
      if (v < best) {
        best = v;
        by = y;
      }
    }
  }
  // el propio x también cuenta (margen 0)
  if (best > 0) return { y: x, margin: 0 };
  return { y: by, margin: best };
}

/* ------------------------------------------------------------------ */
/* f(x, y) = |x| + 2|y|: un subgradiente que sube                      */
/* ------------------------------------------------------------------ */

export const fND = (p: Vec2) => Math.abs(p[0]) + 2 * Math.abs(p[1]);
const T0 = 1e-12;

/**
 * Subgradiente en p. En los puntos de un eje (arista) el subdiferencial es un segmento y t ∈ [−1, 1] elige un punto de
 * él: en y = 0 es (±1, 2t); en x = 0 es (t, ±2). En el origen se usa (t, 2t).
 */
export function gND(p: Vec2, t: number): Vec2 {
  const sx = Math.abs(p[0]) < T0 ? t : Math.sign(p[0]);
  const sy = Math.abs(p[1]) < T0 ? t : Math.sign(p[1]);
  return [sx, 2 * sy];
}

export interface NDStep {
  x: Vec2;
  g: Vec2;
  eta: number;
  f: number;
  d: number;
}

/** K pasos del método del subgradiente en f(x, y) = |x| + 2|y| con paso constante o de Polyak (f* = 0). */
export function runND(x0: Vec2, eta: number, t: number, K: number, polyak: boolean): NDStep[] {
  const out: NDStep[] = [];
  let x = x0;
  for (let k = 0; k <= K; k++) {
    const g = gND(x, t);
    const gg = g[0] * g[0] + g[1] * g[1];
    const f = fND(x);
    const e = polyak ? (gg > 0 ? f / gg : 0) : eta;
    out.push({ x, g, eta: e, f, d: Math.hypot(x[0], x[1]) });
    x = [x[0] - e * g[0], x[1] - e * g[1]];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Regresión ℓ1 con 200 puntos y reglas de paso                         */
/* ------------------------------------------------------------------ */

export type RuleKey = 'const' | 'sqrt' | 'inv' | 'polyak';

export interface L1Problem {
  m: number;
  xs: number[];
  ys: number[];
  f: (w: Vec2) => number;
  grad: (w: Vec2) => Vec2;
  fstar: number;
  wstar: Vec2;
  /** cota de Lipschitz: media de las normas de las filas (x_i, 1) */
  G: number;
}

let CACHE: L1Problem | null = null;

/** mulberry32 con la misma secuencia que `rng` del kit (se repite aquí para que lib.ts no dependa del kit en pruebas). */
function mulberry(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = next();
    while (v === 0) v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return { uniform: next, normal };
}

/**
 * Regresión ℓ1 de una recta y ≈ a x + b con 200 puntos y 40 atípicos: f(a, b) = (1/m) Σ |a x_i + b − y_i|.
 * El mínimo exacto se halla enumerando los vértices: el óptimo de una función lineal a trozos convexa en el plano
 * pasa por (al menos) dos puntos de datos.
 */
export function l1Problem(): L1Problem {
  if (CACHE) return CACHE;
  const r = mulberry(11);
  const m = 200;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < m; i++) {
    const x = -2 + 4 * r.uniform();
    xs.push(x);
    ys.push(0.8 * x + 0.5 + 0.18 * r.normal());
  }
  // 40 atípicos (uno de cada cinco puntos): alternan hacia arriba y hacia abajo
  for (let j = 0; j < 40; j++) {
    const i = 5 * j + 2;
    ys[i] += (j % 2 === 0 ? 1 : -1) * (2 + 2 * r.uniform());
  }
  const f = (w: Vec2) => {
    let s = 0;
    for (let i = 0; i < m; i++) s += Math.abs(w[0] * xs[i] + w[1] - ys[i]);
    return s / m;
  };
  const grad = (w: Vec2): Vec2 => {
    let ga = 0;
    let gb = 0;
    for (let i = 0; i < m; i++) {
      const res = w[0] * xs[i] + w[1] - ys[i];
      const s = res > 0 ? 1 : res < 0 ? -1 : 0;
      ga += s * xs[i];
      gb += s;
    }
    return [ga / m, gb / m];
  };
  let fstar = Infinity;
  let wstar: Vec2 = [0, 0];
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      const dx = xs[j] - xs[i];
      if (Math.abs(dx) < 1e-9) continue;
      const a = (ys[j] - ys[i]) / dx;
      const b = ys[i] - a * xs[i];
      const v = f([a, b]);
      if (v < fstar) {
        fstar = v;
        wstar = [a, b];
      }
    }
  }
  let G = 0;
  for (let i = 0; i < m; i++) G += Math.hypot(xs[i], 1);
  CACHE = { m, xs, ys, f, grad, fstar, wstar, G: G / m };
  return CACHE;
}

export interface RuleParams {
  /** constante del paso: η, c/√(k+1), c/(k+1) */
  c: number;
  /** estimación f̂* = rho · f* para Polyak */
  rho: number;
}

export interface RuleRun {
  path: Vec2[];
  fvals: number[];
  /** mejor valor hasta la iteración k */
  best: number[];
}

export const W0: Vec2 = [-1.6, -2.4];

/** K iteraciones del método del subgradiente con la regla dada. Devuelve la trayectoria (K + 1 puntos). */
export function runRule(P: L1Problem, rule: RuleKey, prm: RuleParams, K: number, w0: Vec2 = W0): RuleRun {
  const path: Vec2[] = [w0];
  const fvals: number[] = [];
  const best: number[] = [];
  let w = w0;
  let b = Infinity;
  const fhat = prm.rho * P.fstar;
  for (let k = 0; k <= K; k++) {
    const f = P.f(w);
    fvals.push(f);
    b = Math.min(b, f);
    best.push(b);
    if (k === K) break;
    const g = P.grad(w);
    const gg = g[0] * g[0] + g[1] * g[1];
    let eta: number;
    if (rule === 'const') eta = prm.c;
    else if (rule === 'sqrt') eta = prm.c / Math.sqrt(k + 1);
    else if (rule === 'inv') eta = prm.c / (k + 1);
    else eta = gg > 0 ? Math.max(0, f - fhat) / gg : 0;
    w = [w[0] - eta * g[0], w[1] - eta * g[1]];
    path.push(w);
  }
  return { path, fvals, best };
}

/** Índices de muestreo logarítmico entre 0 y K (para dibujar curvas largas con pocos puntos). */
export function logIndices(K: number, n = 160): number[] {
  const s = new Set<number>();
  for (let i = 0; i <= n; i++) s.add(Math.min(K, Math.round(Math.pow(K, i / n))));
  s.add(0);
  return [...s].sort((p, q) => p - q);
}
