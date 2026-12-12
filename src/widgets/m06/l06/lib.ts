/*
  Utilidades compartidas por los interactivos de m06-l06 (dualidad lagrangiana).
  Matemática pura, sin importar nada del kit en tiempo de ejecución (solo tipos), para poder comprobarla con Node
  frente a NumPy y SciPy.
*/
import type { Vec2 } from '@/widgets/kit';

export type V2 = Vec2;

/** Redondeo a centésimas para coordenadas SVG calculadas a mano (hidratación). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico y sin «−0». */
export function nf(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const z = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return z.toFixed(digits).replace('-', '−');
}

/** Notación científica corta con menos tipográfico: 3.2e−3. */
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  if (x === 0) return '0';
  return x.toExponential(digits).replace('e+', 'e').replace(/-/g, '−');
}

/** Notación científica para dentro de $...$: 3.2\cdot 10^{-3}. */
export function texSci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  if (x === 0) return '0';
  const [mant, ex] = x.toExponential(digits).split('e');
  return `${mant}\\cdot 10^{${Number(ex)}}`;
}

const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/* ------------------------------------------------------------------ */
/* 1. El plano (u, t): G = {(f₁(x), f₀(x))}                             */
/* ------------------------------------------------------------------ */

export type UtKey = 'convex' | 'wells' | 'slater';

export interface UtModel {
  key: UtKey;
  /** puntos de G (ordenados por u) */
  pts: V2[];
  /** frontera de A = G + R²₊: mínimo corrido de t */
  boundary: V2[];
  /** frontera de la envolvente convexa de A */
  hull: V2[];
  pStar: number;
  dStar: number;
  lamStar: number;
  g: (lam: number) => number;
  /** puntos de G donde la recta de pendiente −λ toca por debajo */
  touch: (lam: number) => V2[];
  view: { u: [number, number]; t: [number, number] };
  lamMax: number;
  gCurve: V2[];
  /** el caso sin Slater: A es el cuadrante abierto más un punto sobre el eje t */
  quadrant: boolean;
}

/** Envolvente convexa inferior (cadena monótona) de puntos ordenados por u. */
export function lowerHull(p: V2[]): V2[] {
  const h: V2[] = [];
  for (const q of p) {
    while (h.length >= 2) {
      const a = h[h.length - 2];
      const b = h[h.length - 1];
      const cr = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
      if (cr <= 0) h.pop();
      else break;
    }
    h.push(q);
  }
  return h;
}

/** f₀(x) = x² − κ·exp(−x²/(2·0.5²)); la restricción es f₁(x) = 1 − x ≤ 0. */
export const wellF0 = (x: number, kappa: number) => x * x - kappa * Math.exp(-(x * x) / 0.5);

export function buildUt(key: UtKey, kappa = 3.5): UtModel {
  const lamMax = 7;
  const quadrant = key === 'slater';
  let pts: V2[] = [];
  if (!quadrant) {
    const n = 1401;
    pts = linspace(-2.5, 4.5, n).map((x): V2 => {
      const xr = Math.round(x * 1e6) / 1e6;
      return [1 - xr, key === 'convex' ? xr * xr : wellF0(xr, kappa)];
    });
    pts.sort((a, b) => a[0] - b[0]);
  } else {
    pts = [[0, 1]];
  }

  // g(λ) = ínfimo de t + λu sobre G (para «slater», el ínfimo de la región abierta es 0 y no se alcanza)
  const g = (lam: number): number => {
    if (quadrant) return 0;
    let m = Infinity;
    for (const [u, t] of pts) {
      const v = t + lam * u;
      if (v < m) m = v;
    }
    return m;
  };
  const touch = (lam: number): V2[] => {
    if (quadrant) return [];
    const gv = g(lam);
    const tol = 2e-3 + 1e-3 * Math.abs(gv);
    const hits = pts.filter(([u, t]) => t + lam * u <= gv + tol);
    const groups: V2[][] = [];
    for (const h of hits) {
      const last = groups[groups.length - 1];
      if (last && h[0] - last[last.length - 1][0] < 0.08) last.push(h);
      else groups.push([h]);
    }
    return groups.map((gr) => gr.reduce((a, b) => (b[1] + lam * b[0] < a[1] + lam * a[0] ? b : a)));
  };

  // p*: mejor t entre los puntos factibles (u ≤ 0)
  let pStar = Infinity;
  for (const [u, t] of pts) if (u <= 1e-9 && t < pStar) pStar = t;

  // d*: máximo de la cóncava g (búsqueda ternaria)
  let lo = 0;
  let hi = lamMax;
  if (!quadrant) {
    for (let i = 0; i < 70; i++) {
      const m1 = lo + (hi - lo) / 3;
      const m2 = hi - (hi - lo) / 3;
      if (g(m1) < g(m2)) lo = m1;
      else hi = m2;
    }
  }
  // la rejilla de G deja una meseta minúscula en el máximo: se redondea a centésimas si no empeora g
  const lamRaw = (lo + hi) / 2;
  const lamRound = Math.round(lamRaw * 100) / 100;
  const lamStar = quadrant ? 0 : g(lamRound) >= g(lamRaw) - 1e-9 ? lamRound : lamRaw;
  const dStar = g(lamStar);

  // frontera de A: mínimo corrido
  const boundary: V2[] = [];
  if (!quadrant) {
    let run = Infinity;
    for (const [u, t] of pts) {
      run = Math.min(run, t);
      boundary.push([u, run]);
    }
  }
  const hull = quadrant ? [] : lowerHull(boundary.filter((_, i) => i % 2 === 0 || i === boundary.length - 1));
  const gCurve = linspace(0, lamMax, 141).map((l): V2 => [l, g(l)]);

  const view =
    key === 'convex'
      ? { u: [-3, 3] as [number, number], t: [-1.5, 8] as [number, number] }
      : key === 'wells'
        ? { u: [-3, 3] as [number, number], t: [-5, 8] as [number, number] }
        : { u: [-1.5, 3] as [number, number], t: [-1, 4] as [number, number] };
  return { key, pts, boundary, hull, pStar, dStar, lamStar, g, touch, view, lamMax, gCurve, quadrant };
}

/** Valor de la envolvente convexa de la frontera en u (interpolación lineal). */
export function hullAt(hull: V2[], u: number): number {
  if (!hull.length) return NaN;
  for (let i = 1; i < hull.length; i++) {
    if (hull[i][0] >= u) {
      const [u0, t0] = hull[i - 1];
      const [u1, t1] = hull[i];
      return u1 === u0 ? t1 : t0 + ((t1 - t0) * (u - u0)) / (u1 - u0);
    }
  }
  return hull[hull.length - 1][1];
}

/* ------------------------------------------------------------------ */
/* 2. Conjugada convexa unidimensional                                  */
/* ------------------------------------------------------------------ */

export type ConjKey = 'quad' | 'abs' | 'quadabs' | 'exp' | 'softplus' | 'well';

export interface ConjFun {
  key: ConjKey;
  label: string;
  f: (x: number) => number;
  /** conjugada exacta (Infinity fuera de su dominio); undefined si solo se calcula numéricamente */
  fStar?: (y: number) => number;
  /** rango visible del plano (x, f) y del barrido de la pendiente y */
  x: [number, number];
  fy: [number, number];
  y: [number, number];
  starY: [number, number];
  convex: boolean;
  tex: string;
  texStar: string;
  story: string;
  y0: number;
}

const X_GRID = linspace(-10, 10, 4001);

export const CONJ: Record<ConjKey, ConjFun> = {
  quad: {
    key: 'quad',
    label: '$\\tfrac12 x^2$',
    f: (x) => 0.5 * x * x,
    fStar: (y) => 0.5 * y * y,
    x: [-3, 3],
    fy: [-1, 5],
    y: [-3, 3],
    starY: [-0.5, 5],
    convex: true,
    tex: '\\tfrac12 x^2',
    texStar: '\\tfrac12 y^2',
    story: 'Es su propia conjugada: la única función con $f^* = f$. La recta de pendiente $y$ toca en $x = y$.',
    y0: 1.2,
  },
  abs: {
    key: 'abs',
    label: '$\\lvert x\\rvert$',
    f: (x) => Math.abs(x),
    fStar: (y) => (Math.abs(y) <= 1 + 1e-12 ? 0 : Infinity),
    x: [-3, 3],
    fy: [-1, 4],
    y: [-2, 2],
    starY: [-1, 3],
    convex: true,
    tex: '\\lvert x\\rvert',
    texStar: '\\mathbb{1}_{[-1,1]}(y)',
    story: 'Una norma tiene por conjugada la indicadora de la bola dual: $0$ si $\\lvert y\\rvert \\le 1$ y $+\\infty$ si no (con pendiente mayor que $1$ la recta cruza $f$).',
    y0: 0.6,
  },
  quadabs: {
    key: 'quadabs',
    label: '$\\tfrac12x^2 + \\lvert x\\rvert$',
    f: (x) => 0.5 * x * x + Math.abs(x),
    fStar: (y) => 0.5 * Math.max(0, Math.abs(y) - 1) ** 2,
    x: [-3, 3],
    fy: [-1, 6],
    y: [-3, 3],
    starY: [-0.5, 3],
    convex: true,
    tex: '\\tfrac12 x^2 + \\lvert x\\rvert',
    texStar: '\\tfrac12 (\\lvert y\\rvert - 1)_+^2',
    story: 'Suma de funciones: la conjugada es la inf-convolución de las conjugadas. Con $\\lvert y\\rvert \\le 1$ la recta toca en el vértice $x = 0$ y $f^*(y) = 0$.',
    y0: 3,
  },
  exp: {
    key: 'exp',
    label: '$e^x$',
    f: (x) => Math.exp(x),
    fStar: (y) => (y > 0 ? y * Math.log(y) - y : y === 0 ? 0 : Infinity),
    x: [-3, 3],
    fy: [-1, 8],
    y: [-0.5, 4],
    starY: [-1.2, 4],
    convex: true,
    tex: 'e^x',
    texStar: 'y\\ln y - y',
    story: 'La conjugada de la exponencial es una entropía negativa: $y\\ln y - y$ para $y > 0$. Con $y < 0$ ninguna recta queda por debajo de $e^x$ ($f^* = +\\infty$); con $y = 0$, $f^*(0) = 0$ pero la recta horizontal no toca nunca.',
    y0: 1.5,
  },
  softplus: {
    key: 'softplus',
    label: '$\\log(1 + e^x)$',
    f: (x) => (x > 30 ? x : Math.log1p(Math.exp(x))),
    fStar: (y) => (y > 0 && y < 1 ? y * Math.log(y) + (1 - y) * Math.log(1 - y) : y === 0 || y === 1 ? 0 : Infinity),
    x: [-4, 4],
    fy: [-1, 5],
    y: [-0.3, 1.3],
    starY: [-0.9, 1.5],
    convex: true,
    tex: '\\log(1 + e^x)',
    texStar: 'y\\ln y + (1-y)\\ln(1-y)',
    story: 'El log-sum-exp de dos términos. Su conjugada es la entropía negativa de una Bernoulli($y$) y vive solo en $[0, 1]$: el símplex. La pendiente de la tangente es la sigmoide de $x$.',
    y0: 0.7,
  },
  well: {
    key: 'well',
    label: 'no convexa',
    f: (x) => (x * x - 1) ** 2,
    x: [-2, 2],
    fy: [-0.5, 5],
    y: [-3, 3],
    starY: [-1, 5],
    convex: false,
    tex: '(x^2-1)^2',
    texStar: '(f)^*',
    story: 'Doble pozo: ninguna recta toca el pico central desde abajo. La conjugada «ve» solo lo que toca, y $f^{**}$ es la envolvente convexa: el pozo se aplana en $[-1, 1]$.',
    y0: 0,
  },
};

export interface ConjPoint {
  finite: boolean;
  value: number;
  xs: number[];
}

/** Conjugada en y: valor exacto si se conoce (si no, numérico) y abscisas donde la recta toca por debajo. */
export function conjAt(p: ConjFun, y: number): ConjPoint {
  let best = -Infinity;
  const vals = new Float64Array(X_GRID.length);
  for (let i = 0; i < X_GRID.length; i++) {
    const v = y * X_GRID[i] - p.f(X_GRID[i]);
    vals[i] = v;
    if (v > best) best = v;
  }
  const exact = p.fStar ? p.fStar(y) : best;
  if (!Number.isFinite(exact)) return { finite: false, value: Infinity, xs: [] };
  const tol = 1e-6 + 1e-7 * Math.abs(best);
  const xs: number[] = [];
  let lastIdx = -10;
  for (let i = 0; i < X_GRID.length; i++) {
    if (vals[i] >= best - tol) {
      // ignora el borde de la rejilla: allí la conjugada exacta se alcanza solo en el límite
      if (i === 0 || i === X_GRID.length - 1) continue;
      if (i - lastIdx > 40 || xs.length === 0) xs.push(X_GRID[i]);
      lastIdx = i;
    }
  }
  return { finite: true, value: exact, xs: xs.slice(0, 3) };
}

/** Bi-conjugada numérica f**(x) = sup_y xy − f*(y), con f* exacta (o numérica). */
export function biconjugate(p: ConjFun, xs: number[]): number[] {
  const ys = linspace(-30, 30, 3001);
  const fs = ys.map((y) => {
    if (p.fStar) return p.fStar(y);
    let m = -Infinity;
    for (let i = 0; i < X_GRID.length; i += 2) m = Math.max(m, y * X_GRID[i] - p.f(X_GRID[i]));
    return m;
  });
  return xs.map((x) => {
    let m = -Infinity;
    for (let j = 0; j < ys.length; j++) if (Number.isFinite(fs[j])) m = Math.max(m, x * ys[j] - fs[j]);
    return m;
  });
}

/** Trozos continuos de f* (finitos) en el rango dado, para dibujarla. */
export function starSegments(p: ConjFun, n = 241): { segs: V2[][]; infiniteRanges: V2[] } {
  const ys = linspace(p.y[0], p.y[1], n);
  const segs: V2[][] = [];
  const infiniteRanges: V2[] = [];
  let cur: V2[] = [];
  let infStart: number | null = null;
  for (const y of ys) {
    const c = conjAt(p, y);
    if (c.finite) {
      cur.push([y, c.value]);
      if (infStart !== null) {
        infiniteRanges.push([infStart, y]);
        infStart = null;
      }
    } else {
      if (cur.length) segs.push(cur);
      cur = [];
      if (infStart === null) infStart = y;
    }
  }
  if (cur.length) segs.push(cur);
  if (infStart !== null) infiniteRanges.push([infStart, ys[ys.length - 1]]);
  return { segs, infiniteRanges };
}

/* ------------------------------------------------------------------ */
/* 3. LP de producción de dos variables y dos recursos                  */
/* ------------------------------------------------------------------ */

/** max 5x + 4y  s.a.  6x + 4y ≤ b₁,  x + 2y ≤ b₂,  x, y ≥ 0. */
export const LP = {
  c: [5, 4] as V2,
  A: [
    [6, 4],
    [1, 2],
  ] as [V2, V2],
  b0: [24, 6] as V2,
  resources: ['materia prima', 'horas de máquina'],
  bMax: [44, 14] as V2,
};

export interface LpSolution {
  obj: number;
  x: V2;
  /** multiplicadores de los dos recursos (una solución dual óptima) */
  lam: V2;
  /** multiplicadores de x ≥ 0, y ≥ 0 */
  mu: V2;
  polygon: V2[];
  degenerate: boolean;
  basis: string;
}

type Row = { a: V2; b: number; tag: string };

export function solveLp(b: V2): LpSolution {
  const rows: Row[] = [
    { a: LP.A[0], b: b[0], tag: 'r1' },
    { a: LP.A[1], b: b[1], tag: 'r2' },
    { a: [-1, 0], b: 0, tag: 'x' },
    { a: [0, -1], b: 0, tag: 'y' },
  ];
  const verts: { p: V2; act: number[] }[] = [];
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const [a1, a2] = [rows[i].a, rows[j].a];
      const det = a1[0] * a2[1] - a1[1] * a2[0];
      if (Math.abs(det) < 1e-12) continue;
      const x = (rows[i].b * a2[1] - a1[1] * rows[j].b) / det;
      const y = (a1[0] * rows[j].b - rows[i].b * a2[0]) / det;
      if (rows.every((r) => r.a[0] * x + r.a[1] * y <= r.b + 1e-9)) {
        const act = rows.map((r, k) => (Math.abs(r.a[0] * x + r.a[1] * y - r.b) < 1e-7 ? k : -1)).filter((k) => k >= 0);
        if (!verts.some((v) => Math.hypot(v.p[0] - x, v.p[1] - y) < 1e-9)) verts.push({ p: [x, y], act });
      }
    }
  }
  let best = verts[0];
  for (const v of verts) if (LP.c[0] * v.p[0] + LP.c[1] * v.p[1] > LP.c[0] * best.p[0] + LP.c[1] * best.p[1] + 1e-12) best = v;
  // multiplicadores: c = Σ_k mult_k a_k sobre un par de activas con ambos ≥ 0
  let lam: V2 = [0, 0];
  let mu: V2 = [0, 0];
  let basis = '';
  outer: for (let ii = 0; ii < best.act.length; ii++) {
    for (let jj = ii + 1; jj < best.act.length; jj++) {
      const i = best.act[ii];
      const j = best.act[jj];
      const a1 = rows[i].a;
      const a2 = rows[j].a;
      const det = a1[0] * a2[1] - a2[0] * a1[1];
      if (Math.abs(det) < 1e-12) continue;
      // c = m_i a_i + m_j a_j
      const mi = (LP.c[0] * a2[1] - a2[0] * LP.c[1]) / det;
      const mj = (a1[0] * LP.c[1] - LP.c[0] * a1[1]) / det;
      if (mi >= -1e-9 && mj >= -1e-9) {
        const m = [0, 0, 0, 0];
        m[i] = Math.max(0, mi);
        m[j] = Math.max(0, mj);
        lam = [m[0], m[1]];
        mu = [m[2], m[3]];
        basis = [rows[i].tag, rows[j].tag].join('+');
        break outer;
      }
    }
  }
  // polígono factible ordenado por ángulo
  const cx = verts.reduce((s, v) => s + v.p[0], 0) / verts.length;
  const cy = verts.reduce((s, v) => s + v.p[1], 0) / verts.length;
  const polygon = verts
    .map((v) => v.p)
    .sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
  return { obj: LP.c[0] * best.p[0] + LP.c[1] * best.p[1], x: best.p, lam, mu, polygon, degenerate: best.act.length > 2, basis };
}

export interface PriceCurve {
  grid: number[];
  p: number[];
  /** pendientes por tramo entre muestras consecutivas */
  slopes: number[];
  /** abscisas de los cambios de pendiente */
  breaks: number[];
}

/** Valor óptimo en función de un recurso (idx 0 ó 1), con el otro fijo. */
export function priceCurve(idx: 0 | 1, other: number): PriceCurve {
  const hi = LP.bMax[idx];
  const step = 0.25;
  const n = Math.round(hi / step) + 1;
  const grid = Array.from({ length: n }, (_, i) => i * step);
  const p = grid.map((v) => solveLp(idx === 0 ? [v, other] : [other, v]).obj);
  const slopes = grid.slice(1).map((_, i) => (p[i + 1] - p[i]) / step);
  const breaks: number[] = [];
  for (let i = 1; i < slopes.length; i++) if (Math.abs(slopes[i] - slopes[i - 1]) > 1e-7) breaks.push(grid[i]);
  return { grid, p, slopes, breaks };
}

/** Tramo (entre cambios de base) que contiene a v. */
export function regimeAt(curve: PriceCurve, v: number): { lo: number; hi: number; slope: number } {
  const edges = [0, ...curve.breaks, curve.grid[curve.grid.length - 1]];
  let k = 0;
  while (k < edges.length - 2 && v >= edges[k + 1] - 1e-9) k++;
  const i = Math.min(curve.slopes.length - 1, Math.max(0, Math.floor((edges[k] + edges[k + 1]) / 2 / 0.25)));
  return { lo: edges[k], hi: edges[k + 1], slope: curve.slopes[i] };
}

/* ------------------------------------------------------------------ */
/* 4. Lasso: método primal-dual con certificado                         */
/* ------------------------------------------------------------------ */

export interface Lasso {
  m: number;
  n: number;
  A: Float64Array[]; // filas
  b: Float64Array;
  lam: number;
  L: number;
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    let v = 0;
    while (u === 0) u = next();
    while (v === 0) v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  return { next, normal };
}

export function makeLasso(seed = 7, m = 40, n = 60, frac = 0.06): Lasso {
  const r = mulberry(seed);
  const common = Array.from({ length: m }, () => r.normal());
  const A = Array.from({ length: m }, (_, i) => Float64Array.from({ length: n }, () => (0.7 * r.normal() + 0.7 * common[i]) / Math.sqrt(m)));
  const xt = new Float64Array(n);
  for (let k = 0; k < 5; k++) xt[Math.floor(r.next() * n)] = (r.next() < 0.5 ? -1 : 1) * (1 + r.next());
  const b = Float64Array.from({ length: m }, (_, i) => {
    let s = 0;
    for (let j = 0; j < n; j++) s += A[i][j] * xt[j];
    return s + 0.05 * r.normal();
  });
  // λ = frac · ‖Aᵀb‖∞ ; L = ‖A‖₂² por iteración de potencias
  const Atb = atv(A, b, n);
  const lam = frac * Math.max(...Array.from(Atb, Math.abs));
  let v = Float64Array.from({ length: n }, (_, j) => 1 + 0.01 * j);
  let L = 1;
  for (let it = 0; it < 200; it++) {
    const w = atv(A, av(A, v), n);
    const nw = Math.hypot(...w);
    L = nw / Math.hypot(...v);
    v = Float64Array.from(w, (x) => x / nw);
  }
  return { m, n, A, b, lam, L: L * 1.001 };
}

function av(A: Float64Array[], x: Float64Array): Float64Array {
  return Float64Array.from(A, (row) => {
    let s = 0;
    for (let j = 0; j < row.length; j++) s += row[j] * x[j];
    return s;
  });
}
function atv(A: Float64Array[], r: Float64Array, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < A.length; i++) for (let j = 0; j < n; j++) out[j] += A[i][j] * r[i];
  return out;
}
const soft = (z: number, t: number) => (z > t ? z - t : z < -t ? z + t : 0);

export function primal(P: Lasso, x: Float64Array): number {
  const r = av(P.A, x);
  let s = 0;
  let l1 = 0;
  for (let i = 0; i < P.m; i++) s += (r[i] - P.b[i]) ** 2;
  for (let j = 0; j < P.n; j++) l1 += Math.abs(x[j]);
  return 0.5 * s + P.lam * l1;
}

/** Valor dual D(ν) = −½‖ν‖² − bᵀν, con ν = α·(Ax − b); α = 1 (sin escalar) o el escalado factible. */
export function dualValue(P: Lasso, x: Float64Array, scaled: boolean): { D: number; alpha: number } {
  const r = Float64Array.from(av(P.A, x), (v, i) => v - P.b[i]);
  let alpha = 1;
  if (scaled) {
    const c = atv(P.A, r, P.n);
    const mx = Math.max(...Array.from(c, Math.abs));
    alpha = mx > 0 ? Math.min(1, P.lam / mx) : 1;
  }
  let nn = 0;
  let bn = 0;
  for (let i = 0; i < P.m; i++) {
    const v = alpha * r[i];
    nn += v * v;
    bn += P.b[i] * v;
  }
  return { D: -0.5 * nn - bn, alpha };
}

export interface LassoRun {
  K: number;
  P: number[];
  Dscaled: number[];
  Dbest: number[];
  Dunscaled: number[];
  nnz: number[];
  pStar: number;
}

/** K iteraciones de descenso proximal (ISTA) con paso 1/L y referencia primal aproximada por FISTA. */
export function runLasso(P: Lasso, K = 800): LassoRun {
  const step = 1 / P.L;
  let x: Float64Array = new Float64Array(P.n);
  const out: LassoRun = { K, P: [], Dscaled: [], Dbest: [], Dunscaled: [], nnz: [], pStar: 0 };
  let best = -Infinity;
  for (let k = 0; k <= K; k++) {
    out.P.push(primal(P, x));
    const d = dualValue(P, x, true).D;
    best = Math.max(best, d);
    out.Dscaled.push(d);
    out.Dbest.push(best);
    out.Dunscaled.push(dualValue(P, x, false).D);
    out.nnz.push(Array.from(x).filter((v) => v !== 0).length);
    const g = atv(P.A, Float64Array.from(av(P.A, x), (v, i) => v - P.b[i]), P.n);
    x = Float64Array.from(x, (v, j) => soft(v - step * g[j], P.lam * step));
  }
  // Referencia primal tras un número finito de pasos de FISTA.
  let y: Float64Array = new Float64Array(P.n);
  let xf: Float64Array = new Float64Array(P.n);
  let t = 1;
  for (let k = 0; k < 6000; k++) {
    const g = atv(P.A, Float64Array.from(av(P.A, y), (v, i) => v - P.b[i]), P.n);
    const xn = Float64Array.from(y, (v, j) => soft(v - step * g[j], P.lam * step));
    const tn = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    y = Float64Array.from(xn, (v, j) => v + ((t - 1) / tn) * (v - xf[j]));
    xf = xn;
    t = tn;
  }
  out.pStar = primal(P, xf);
  return out;
}
