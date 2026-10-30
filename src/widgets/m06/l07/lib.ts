/*
  Utilidades compartidas por los interactivos de m06-l07 (descenso por gradiente y búsqueda lineal).
  Superficies de prueba con gradiente analítico, las cuatro reglas de paso (fijo, exacto, retroceso de Armijo y
  Wolfe fuerte con acotación y zoom), el bucle de descenso con contadores de evaluaciones, los cortes φ(α) de la
  figura de Armijo-Wolfe y texto SVG en coordenadas matemáticas.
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

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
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

/* ------------------------------------------------------------------ */
/* Superficies de prueba                                               */
/* ------------------------------------------------------------------ */

export type SurfaceKey = 'quad' | 'rosen' | 'himmel' | 'beale';

export interface Surface {
  key: SurfaceKey;
  label: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  x: [number, number];
  y: [number, number];
  start: Vec2;
  levels: number[];
  /** paso fijo que enseña algo en el estado inicial */
  eta0: number;
  /** mínimos globales (todas las superficies tienen f* = 0) */
  minima: Vec2[];
  note: string;
}

// cuadrática ½ xᵀAx con autovalores 1 y 20 y ejes girados 30°
const QC = Math.cos(Math.PI / 6);
const QS = Math.sin(Math.PI / 6);
export const QUAD_MU = 1;
export const QUAD_L = 20;
const QA00 = QUAD_MU * QC * QC + QUAD_L * QS * QS;
const QA11 = QUAD_MU * QS * QS + QUAD_L * QC * QC;
const QA01 = (QUAD_MU - QUAD_L) * QC * QS;

export const SURFACES: Record<SurfaceKey, Surface> = {
  quad: {
    key: 'quad',
    label: 'Cuadrática (κ = 20)',
    f: (x, y) => 0.5 * (QA00 * x * x + 2 * QA01 * x * y + QA11 * y * y),
    grad: (x, y) => [QA00 * x + QA01 * y, QA01 * x + QA11 * y],
    x: [-3, 3],
    y: [-2.2, 2.2],
    start: [-2.4, 1.2],
    levels: [0.5, 1.5, 3, 6, 10, 16, 24, 36, 50],
    eta0: 0.085,
    minima: [[0, 0]],
    note: 'Hessiano constante con autovalores 1 y 20: $2/L = 0.1$.',
  },
  rosen: {
    key: 'rosen',
    label: 'Rosenbrock',
    f: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
    grad: (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
    x: [-2, 2],
    y: [-1, 3],
    start: [-1.2, 1],
    levels: [0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 400, 800],
    eta0: 0.001,
    minima: [[1, 1]],
    note: 'Valle curvo; en el mínimo $\\kappa \\approx 2508$ y $2/L \\approx 0.002$.',
  },
  himmel: {
    key: 'himmel',
    label: 'Himmelblau',
    f: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
    grad: (x, y) => {
      const a = x * x + y - 11;
      const b = x + y * y - 7;
      return [4 * x * a + 2 * b, 2 * a + 4 * y * b];
    },
    x: [-5, 5],
    y: [-5, 5],
    start: [-0.3, 0.6],
    levels: [1, 5, 10, 20, 40, 80, 150, 250, 400, 700],
    eta0: 0.01,
    minima: [
      [3, 2],
      [-2.805118, 3.131312],
      [-3.779310, -3.283186],
      [3.584428, -1.848126],
    ],
    note: 'Cuatro mínimos globales: el punto de partida decide a cuál llegas.',
  },
  beale: {
    key: 'beale',
    label: 'Beale',
    f: (x, y) => (1.5 - x + x * y) ** 2 + (2.25 - x + x * y * y) ** 2 + (2.625 - x + x * y ** 3) ** 2,
    grad: (x, y) => {
      const a = 1.5 - x + x * y;
      const b = 2.25 - x + x * y * y;
      const c = 2.625 - x + x * y ** 3;
      return [2 * a * (y - 1) + 2 * b * (y * y - 1) + 2 * c * (y ** 3 - 1), 2 * a * x + 4 * b * x * y + 6 * c * x * y * y];
    },
    x: [-4.5, 4.5],
    y: [-4.5, 4.5],
    start: [1, 1],
    levels: [0.1, 0.5, 2, 5, 10, 20, 50, 100, 200, 500, 1000],
    eta0: 0.001,
    minima: [[3, 0.5]],
    note: 'Valle estrecho y plano hacia $(3, 0.5)$; muy empinada lejos del origen.',
  },
};

/* ------------------------------------------------------------------ */
/* Reglas de paso                                                      */
/* ------------------------------------------------------------------ */

export type Rule = 'fixed' | 'exact' | 'armijo' | 'wolfe';

export interface Counter {
  nf: number;
  ng: number;
}

/** Resultado de evaluar φ y φ' en un paso de prueba. */
export interface Probe {
  f: number;
  d: number;
}

/** Mínimo del interpolante cúbico de Hermite por (a0, f0, d0) y (a1, f1, d1); NaN si no existe. */
export function cubicMin(a0: number, f0: number, d0: number, a1: number, f1: number, d1: number): number {
  const d1c = d0 + d1 - (3 * (f0 - f1)) / (a0 - a1);
  const rad = d1c * d1c - d0 * d1;
  if (rad < 0) return NaN;
  const d2 = Math.sign(a1 - a0) * Math.sqrt(rad);
  return a1 - (a1 - a0) * ((d1 + d2 - d1c) / (d1 - d0 + 2 * d2));
}

/** Retroceso de Armijo: devuelve el paso aceptado y la lista de pasos de prueba. */
export function backtrack(
  phi: (a: number) => number,
  phi0: number,
  dphi0: number,
  a0: number,
  c1: number,
  beta: number,
  maxTrials = 60,
): { alpha: number; trials: number[]; ok: boolean } {
  const trials: number[] = [];
  let a = a0;
  for (let i = 0; i < maxTrials; i++) {
    trials.push(a);
    if (phi(a) <= phi0 + c1 * a * dphi0) return { alpha: a, trials, ok: true };
    a *= beta;
  }
  return { alpha: a, trials, ok: false };
}

/** Búsqueda exacta: acota la primera raíz de φ' con duplicaciones y la afina por bisección. */
export function exactSearch(dphi: (a: number) => number, a0 = 1e-3): number {
  let lo = 0;
  let hi = a0;
  let n = 0;
  while (dphi(hi) < 0 && n < 60) {
    lo = hi;
    hi *= 2;
    n++;
  }
  for (let i = 0; i < 45; i++) {
    const mid = 0.5 * (lo + hi);
    if (dphi(mid) < 0) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Búsqueda de Wolfe fuerte de Nocedal y Wright (algoritmos 3.5 y 3.6): acotación por duplicación y zoom con
 * interpolación cúbica protegida por bisección.
 */
export function strongWolfe(
  ev: (a: number) => Probe,
  f0: number,
  d0: number,
  a1: number,
  c1: number,
  c2: number,
  maxEvals = 40,
): { alpha: number; ok: boolean } {
  let evals = 0;
  const E = (a: number) => {
    evals++;
    return ev(a);
  };
  const zoom = (lo: number, flo: number, dlo: number, hi: number, fhi: number, dhi: number) => {
    while (evals < maxEvals) {
      const w = Math.abs(hi - lo);
      let a = cubicMin(lo, flo, dlo, hi, fhi, dhi);
      const mn = Math.min(lo, hi) + 0.1 * w;
      const mx = Math.max(lo, hi) - 0.1 * w;
      if (!Number.isFinite(a) || a < mn || a > mx) a = 0.5 * (lo + hi);
      const e = E(a);
      if (e.f > f0 + c1 * a * d0 || e.f >= flo) {
        hi = a;
        fhi = e.f;
        dhi = e.d;
      } else {
        if (Math.abs(e.d) <= -c2 * d0) return { alpha: a, ok: true };
        if (e.d * (hi - lo) >= 0) {
          hi = lo;
          fhi = flo;
          dhi = dlo;
        }
        lo = a;
        flo = e.f;
        dlo = e.d;
      }
      if (w < 1e-14) break;
    }
    return { alpha: lo, ok: false };
  };
  let aPrev = 0;
  let fPrev = f0;
  let dPrev = d0;
  let a = a1;
  for (let i = 1; evals < maxEvals; i++) {
    const e = E(a);
    if (e.f > f0 + c1 * a * d0 || (i > 1 && e.f >= fPrev)) return zoom(aPrev, fPrev, dPrev, a, e.f, e.d);
    if (Math.abs(e.d) <= -c2 * d0) return { alpha: a, ok: true };
    if (e.d >= 0) return zoom(a, e.f, e.d, aPrev, fPrev, dPrev);
    aPrev = a;
    fPrev = e.f;
    dPrev = e.d;
    a *= 2;
  }
  return { alpha: aPrev, ok: false };
}

/* ------------------------------------------------------------------ */
/* Bucle de descenso                                                   */
/* ------------------------------------------------------------------ */

export interface RunOpts {
  rule: Rule;
  /** paso fijo, o paso inicial de prueba para Armijo y Wolfe */
  eta: number;
  c1: number;
  c2: number;
  beta: number;
  maxIter: number;
  gtol: number;
}

export interface RunResult {
  path: Vec2[];
  f: number[];
  gn: number[];
  alpha: number[];
  nf: number;
  ng: number;
  status: 'converged' | 'diverged' | 'maxiter';
}

export function runDescent(s: Surface, start: Vec2, o: RunOpts): RunResult {
  let x = start[0];
  let y = start[1];
  const path: Vec2[] = [[x, y]];
  const fs: number[] = [s.f(x, y)];
  const gns: number[] = [];
  const alphas: number[] = [];
  const cnt: Counter = { nf: 0, ng: 0 };
  let status: RunResult['status'] = 'maxiter';
  for (let k = 0; k < o.maxIter; k++) {
    const g = s.grad(x, y);
    cnt.ng++;
    const gn = Math.hypot(g[0], g[1]);
    gns.push(gn);
    if (!(gn > o.gtol)) {
      status = Number.isFinite(gn) ? 'converged' : 'diverged';
      break;
    }
    const f0 = fs[k];
    const d0 = -gn * gn;
    const phi = (a: number) => {
      cnt.nf++;
      return s.f(x - a * g[0], y - a * g[1]);
    };
    const dphi = (a: number) => {
      cnt.ng++;
      const h = s.grad(x - a * g[0], y - a * g[1]);
      return -(h[0] * g[0] + h[1] * g[1]);
    };
    let a = o.eta;
    if (o.rule === 'armijo') a = backtrack(phi, f0, d0, o.eta, o.c1, o.beta).alpha;
    else if (o.rule === 'exact') a = exactSearch(dphi);
    else if (o.rule === 'wolfe')
      a = strongWolfe(
        (t) => {
          cnt.nf++;
          cnt.ng++;
          const xx = x - t * g[0];
          const yy = y - t * g[1];
          const h = s.grad(xx, yy);
          return { f: s.f(xx, yy), d: -(h[0] * g[0] + h[1] * g[1]) };
        },
        f0,
        d0,
        o.eta,
        o.c1,
        o.c2,
      ).alpha;
    alphas.push(a);
    x -= a * g[0];
    y -= a * g[1];
    const fn = s.f(x, y);
    path.push([x, y]);
    fs.push(fn);
    if (!Number.isFinite(fn) || Math.abs(fn) > 1e12 || Math.abs(x) > 1e6 || Math.abs(y) > 1e6) {
      status = 'diverged';
      break;
    }
  }
  if (gns.length < fs.length) {
    const g = s.grad(x, y);
    gns.push(Math.hypot(g[0], g[1]));
  }
  return { path, f: fs, gn: gns, alpha: alphas, nf: cnt.nf, ng: cnt.ng, status };
}

/* ------------------------------------------------------------------ */
/* Cortes φ(α) = f(x + αd) para la figura de Armijo y Wolfe             */
/* ------------------------------------------------------------------ */

export type SliceKey = 'quad' | 'rosen' | 'wavy';

export interface Slice {
  key: SliceKey;
  label: string;
  phi: (a: number) => number;
  dphi: (a: number) => number;
  /** dominio de α mostrado */
  amax: number;
  /** paso de prueba inicial sugerido para el retroceso */
  a0: number;
  note: string;
}

const ROS = SURFACES.rosen;
const R0: Vec2 = [-1.2, 1];
const Rg = ROS.grad(R0[0], R0[1]);
const Rn = Math.hypot(Rg[0], Rg[1]);
const Rd: Vec2 = [-Rg[0] / Rn, -Rg[1] / Rn];

export const SLICES: Record<SliceKey, Slice> = {
  quad: {
    key: 'quad',
    label: 'Parábola',
    phi: (a) => (1 - 0.8 * a) ** 2,
    dphi: (a) => -1.6 * (1 - 0.8 * a),
    amax: 3.2,
    a0: 3,
    note: '$\\varphi(\\alpha) = (1 - 0.8\\alpha)^2$: mínimo exacto en $\\alpha = 1.25$.',
  },
  rosen: {
    key: 'rosen',
    label: 'Rosenbrock',
    phi: (a) => ROS.f(R0[0] + a * Rd[0], R0[1] + a * Rd[1]),
    dphi: (a) => {
      const g = ROS.grad(R0[0] + a * Rd[0], R0[1] + a * Rd[1]);
      return g[0] * Rd[0] + g[1] * Rd[1];
    },
    amax: 0.5,
    a0: 0.5,
    note: 'Corte real de Rosenbrock desde $(-1.2, 1)$ en la dirección $-\\nabla f$ normalizada.',
  },
  wavy: {
    key: 'wavy',
    label: 'Dos valles',
    phi: (a) => 1 - 0.4 * Math.sin(2.1 * a) - 0.05 * a + 0.012 * a * a,
    dphi: (a) => -0.84 * Math.cos(2.1 * a) - 0.05 + 0.024 * a,
    amax: 5.5,
    a0: 5,
    note: 'Corte no convexo con dos valles: los pasos aceptables forman varios intervalos.',
  },
};

export type CurvatureMode = 'weak' | 'strong';

/** Agrupa índices consecutivos verdaderos en intervalos [a, b] sobre una malla uniforme de [0, amax]. */
export function intervalsOf(flags: boolean[], amax: number): [number, number][] {
  const n = flags.length;
  const out: [number, number][] = [];
  let s = -1;
  flags.forEach((v, i) => {
    if (v && s < 0) s = i;
    if ((!v || i === n - 1) && s >= 0) {
      const e = v ? i : i - 1;
      out.push([(s / (n - 1)) * amax, (e / (n - 1)) * amax]);
      s = -1;
    }
  });
  return out;
}

export interface Acceptance {
  armijo: [number, number][];
  curvature: [number, number][];
  both: [number, number][];
}

export function acceptance(sl: Slice, c1: number, c2: number, mode: CurvatureMode, n = 1200): Acceptance {
  const p0 = sl.phi(0);
  const d0 = sl.dphi(0);
  const A: boolean[] = [];
  const C: boolean[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * sl.amax;
    const okA = i > 0 && sl.phi(a) <= p0 + c1 * a * d0;
    const dp = sl.dphi(a);
    const okC = i > 0 && (mode === 'weak' ? dp >= c2 * d0 : Math.abs(dp) <= -c2 * d0);
    A.push(okA);
    C.push(okC);
  }
  return { armijo: intervalsOf(A, sl.amax), curvature: intervalsOf(C, sl.amax), both: intervalsOf(A.map((v, i) => v && C[i]), sl.amax) };
}

export const inIntervals = (a: number, iv: [number, number][]) => iv.some(([lo, hi]) => a >= lo - 1e-9 && a <= hi + 1e-9);

/* ------------------------------------------------------------------ */
/* Dinámica en una cuadrática: factores de contracción                  */
/* ------------------------------------------------------------------ */

/** Factor de contracción máximo max_i |1 − ηλ_i|. */
export const rho = (eta: number, lams: number[]) => Math.max(...lams.map((l) => Math.abs(1 - eta * l)));

/** Número de pasos para reducir el error por 10^-6 con factor ρ (∞ si ρ ≥ 1). */
export function stepsTo(rhoVal: number, tol = 1e-6): number {
  if (!(rhoVal < 1)) return Infinity;
  if (rhoVal <= 0) return 1;
  return Math.ceil(Math.log(tol) / Math.log(rhoVal));
}
