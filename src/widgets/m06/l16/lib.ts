// Utilidades numéricas de m06-l16 (métodos de punto interior): barrera logarítmica en 2D, camino central,
// método de barrera para LP de tamaño moderado y método primal-dual con paso hasta la frontera.
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

export type Vec = number[];
export type Mat = number[][];

const r2 = (v: number) => Math.round(v * 100) / 100;

/* ------------------------------------------------------------------ */
/* Álgebra lineal mínima                                                */
/* ------------------------------------------------------------------ */

/** Resuelve H x = g con Cholesky (H simétrica definida positiva). Devuelve null si H no lo es. */
export function cholSolve(H: Mat, g: Vec): Vec | null {
  const n = H.length;
  const L = new Float64Array(n * n);
  for (let j = 0; j < n; j++) {
    let d = H[j][j];
    for (let k = 0; k < j; k++) d -= L[j * n + k] * L[j * n + k];
    if (!(d > 0)) return null;
    const ljj = Math.sqrt(d);
    L[j * n + j] = ljj;
    for (let i = j + 1; i < n; i++) {
      let s = H[i][j];
      for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      L[i * n + j] = s / ljj;
    }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = g[i];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k];
    y[i] = s / L[i * n + i];
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k];
    x[i] = s / L[i * n + i];
  }
  return x;
}

const dot = (a: Vec, b: Vec) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/* ------------------------------------------------------------------ */
/* Poliedros en 2D                                                      */
/* ------------------------------------------------------------------ */

/** Envolvente convexa (cadena monótona de Andrew), en sentido antihorario. Devuelve índices. */
export function convexHull(pts: Vec2[]): number[] {
  const idx = pts.map((_, i) => i).sort((i, j) => pts[i][0] - pts[j][0] || pts[i][1] - pts[j][1]);
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: number[] = [];
  for (const i of idx) {
    while (lower.length >= 2 && cross(pts[lower[lower.length - 2]], pts[lower[lower.length - 1]], pts[i]) <= 1e-12) lower.pop();
    lower.push(i);
  }
  const upper: number[] = [];
  for (let k = idx.length - 1; k >= 0; k--) {
    const i = idx[k];
    while (upper.length >= 2 && cross(pts[upper[upper.length - 2]], pts[upper[upper.length - 1]], pts[i]) <= 1e-12) upper.pop();
    upper.push(i);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Un LP 2D en forma de desigualdades: min cᵀx s.a. aᵢᵀx ≤ bᵢ, con pesos wᵢ en la barrera (wᵢ = 1 salvo copias). */
export interface Poly2 {
  A: Vec2[];
  b: number[];
  w: number[];
  /** vértices del polígono en orden antihorario */
  verts: Vec2[];
}

/** Restricciones de las aristas de un polígono convexo antihorario, con normales unitarias exteriores. */
export function polyFromVerts(verts: Vec2[], weights?: number[]): Poly2 {
  const A: Vec2[] = [];
  const b: number[] = [];
  for (let k = 0; k < verts.length; k++) {
    const p = verts[k];
    const q = verts[(k + 1) % verts.length];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const L = Math.hypot(dx, dy) || 1;
    const a: Vec2 = [dy / L, -dx / L];
    A.push(a);
    b.push(a[0] * p[0] + a[1] * p[1]);
  }
  return { A, b, w: weights ?? A.map(() => 1), verts };
}

export const slacks = (P: Poly2, x: Vec2) => P.A.map((a, i) => P.b[i] - a[0] * x[0] - a[1] * x[1]);
export const inside = (P: Poly2, x: Vec2) => slacks(P, x).every((s) => s > 0);

/** Valor de t·cᵀx − Σ wᵢ log sᵢ (Infinity fuera del dominio). */
export function barrierObj(P: Poly2, c: Vec2, t: number, x: Vec2): number {
  let f = t * (c[0] * x[0] + c[1] * x[1]);
  for (let i = 0; i < P.b.length; i++) {
    const s = P.b[i] - P.A[i][0] * x[0] - P.A[i][1] * x[1];
    if (!(s > 0)) return Infinity;
    f -= P.w[i] * Math.log(s);
  }
  return f;
}

/**
 * Igual que barrierObj pero continuada fuera del dominio: por debajo de la holgura eps, −log s se prolonga por su
 * tangente. Sirve para trazar curvas de nivel sin escalones junto a las aristas (con un valor tope fuera del dominio,
 * la interpolación de las celdas de la frontera pega las curvas a los nodos de la rejilla).
 */
export function barrierObjExt(P: Poly2, c: Vec2, t: number, x: Vec2, eps = 0.01): number {
  let f = t * (c[0] * x[0] + c[1] * x[1]);
  const le = Math.log(eps);
  for (let i = 0; i < P.b.length; i++) {
    const s = P.b[i] - P.A[i][0] * x[0] - P.A[i][1] * x[1];
    f -= P.w[i] * (s > eps ? Math.log(s) : le + (s - eps) / eps);
  }
  return f;
}

/** Newton amortiguado para min t·cᵀx − Σ wᵢ log sᵢ en 2D, con retroceso que primero respeta el dominio. */
export function center2(P: Poly2, c: Vec2, t: number, x0: Vec2, tol = 1e-13, maxIter = 80): { x: Vec2; iters: number } {
  let x: Vec2 = [x0[0], x0[1]];
  for (let k = 0; k < maxIter; k++) {
    let g0 = t * c[0];
    let g1 = t * c[1];
    let h00 = 0;
    let h01 = 0;
    let h11 = 0;
    for (let i = 0; i < P.b.length; i++) {
      const a = P.A[i];
      const s = P.b[i] - a[0] * x[0] - a[1] * x[1];
      const w = P.w[i];
      g0 += (w * a[0]) / s;
      g1 += (w * a[1]) / s;
      const q = w / (s * s);
      h00 += q * a[0] * a[0];
      h01 += q * a[0] * a[1];
      h11 += q * a[1] * a[1];
    }
    const det = h00 * h11 - h01 * h01;
    const d0 = -(h11 * g0 - h01 * g1) / det;
    const d1 = -(-h01 * g0 + h00 * g1) / det;
    const lam2 = -(g0 * d0 + g1 * d1);
    if (!(lam2 / 2 > tol)) return { x, iters: k };
    let step = 1;
    while (!inside(P, [x[0] + step * d0, x[1] + step * d1])) step *= 0.5;
    const f = barrierObj(P, c, t, x);
    let it = 0;
    while (barrierObj(P, c, t, [x[0] + step * d0, x[1] + step * d1]) > f - 0.01 * step * lam2 && it < 60) {
      step *= 0.5;
      it++;
    }
    x = [x[0] + step * d0, x[1] + step * d1];
  }
  return { x, iters: maxIter };
}

/** Centro analítico: minimizador de −Σ wᵢ log sᵢ (t = 0), desde el centroide de los vértices. */
export function analyticCenter(P: Poly2): Vec2 {
  const n = P.verts.length;
  const g: Vec2 = [P.verts.reduce((s, v) => s + v[0], 0) / n, P.verts.reduce((s, v) => s + v[1], 0) / n];
  return center2(P, [0, 0], 0, g).x;
}

/** Vértice que minimiza cᵀx (el primero en caso de empate) y el valor óptimo p*. */
export function optimalVertex(P: Poly2, c: Vec2): { v: Vec2; p: number } {
  let best = P.verts[0];
  let p = Infinity;
  for (const v of P.verts) {
    const val = c[0] * v[0] + c[1] * v[1];
    if (val < p - 1e-12) {
      p = val;
      best = v;
    }
  }
  return { v: best, p };
}

/** Camino central para t en una rejilla logarítmica, con arranque en caliente desde el centro analítico. */
export function centralPath(P: Poly2, c: Vec2, logT: number[]): { x: Vec2[]; xc: Vec2 } {
  const xc = analyticCenter(P);
  let x = xc;
  const out: Vec2[] = [];
  for (const lt of logT) {
    x = center2(P, c, Number((10 ** lt).toPrecision(6)), x).x;
    out.push(x);
  }
  return { x: out, xc };
}

/* ------------------------------------------------------------------ */
/* Método de barrera para un LP de tamaño moderado (forma Ax ≤ b)       */
/* ------------------------------------------------------------------ */

export interface LP {
  A: Mat;
  b: Vec;
  c: Vec;
  /** punto estrictamente factible conocido (no centrado) */
  x0: Vec;
  m: number;
  n: number;
}

/** LP aleatorio acotado: x0 estrictamente factible y c = −Aᵀλ con λ > 0, de modo que el dual es factible. */
export function randomLP(m: number, n: number, seed: number): LP {
  const R = rng(seed);
  const A: Mat = Array.from({ length: m }, () => Array.from({ length: n }, () => R.normal()));
  const x0 = Array.from({ length: n }, () => R.normal());
  const b = A.map((row) => dot(row, x0) + 0.5 + R.uniform());
  const lam = Array.from({ length: m }, () => 0.1 + 0.9 * R.uniform());
  const c = Array.from({ length: n }, (_, j) => -A.reduce((s, row, i) => s + row[j] * lam[i], 0));
  return { A, b, c, x0, m, n };
}

function lpObj(lp: LP, t: number, x: Vec): number {
  let f = t * dot(lp.c, x);
  for (let i = 0; i < lp.m; i++) {
    const s = lp.b[i] - dot(lp.A[i], x);
    if (!(s > 0)) return Infinity;
    f -= Math.log(s);
  }
  return f;
}

/** Centrado por Newton amortiguado (α = 0.01, β = 0.5); para cuando λ²/2 ≤ tol. */
export function centerLP(lp: LP, t: number, x0: Vec, tol = 1e-6, maxIter = 80): { x: Vec; iters: number } {
  const { A, b, c, m, n } = lp;
  let x = x0.slice();
  for (let k = 0; k < maxIter; k++) {
    const g = c.map((v) => t * v);
    const H: Mat = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < m; i++) {
      const a = A[i];
      const s = b[i] - dot(a, x);
      const inv = 1 / s;
      const q = inv * inv;
      for (let p = 0; p < n; p++) {
        g[p] += a[p] * inv;
        const qa = q * a[p];
        const Hp = H[p];
        for (let r = 0; r <= p; r++) Hp[r] += qa * a[r];
      }
    }
    for (let p = 0; p < n; p++) for (let r = p + 1; r < n; r++) H[p][r] = H[r][p];
    const sol = cholSolve(H, g);
    if (!sol) return { x, iters: k };
    const d = sol.map((v) => -v);
    const lam2 = -dot(g, d);
    if (!(lam2 / 2 > tol)) return { x, iters: k };
    let step = 1;
    const feas = (z: Vec) => A.every((row, i) => b[i] - dot(row, z) > 0);
    const at = (st: number) => x.map((v, j) => v + st * d[j]);
    while (!feas(at(step))) step *= 0.5;
    const f = lpObj(lp, t, x);
    let it = 0;
    while (lpObj(lp, t, at(step)) > f - 0.01 * step * lam2 && it < 60) {
      step *= 0.5;
      it++;
    }
    // la disminución pedida está por debajo del redondeo de f: seguir no mejora nada
    if (it >= 60) return { x, iters: k + 1 };
    x = at(step);
  }
  return { x, iters: maxIter };
}

export interface BarrierRun {
  mu: number;
  /** t y pasos de Newton de cada centrado (el primero desde x0, sin centrar) */
  stages: { t: number; newton: number }[];
  total: number;
  /** puntos de la escalera (iteraciones acumuladas, gap m/t) */
  stairs: [number, number][];
}

/** Método de barrera: centrados sucesivos con t ← μ t hasta que m/t ≤ eps. */
export function barrierRun(lp: LP, mu: number, t0 = 1, eps = 1e-6): BarrierRun {
  let x = lp.x0;
  let t = t0;
  const stages: { t: number; newton: number }[] = [];
  let total = 0;
  const stairs: [number, number][] = [];
  for (let k = 0; k < 400; k++) {
    const r = centerLP(lp, t, x);
    x = r.x;
    total += r.iters;
    stages.push({ t, newton: r.iters });
    // durante el centrado k el certificado disponible es el de la etapa anterior
    if (k > 0) stairs.push([total, lp.m / (t / mu)]);
    stairs.push([total, lp.m / t]);
    if (lp.m / t <= eps) break;
    t *= mu;
  }
  return { mu, stages, total, stairs };
}

/* ------------------------------------------------------------------ */
/* Método primal-dual en 2D (forma Ax ≤ b, holguras s y duales z)       */
/* ------------------------------------------------------------------ */

export interface PDStep {
  x: Vec2;
  rp: number;
  rd: number;
  mu: number;
  /** paso dado desde este iterado y σ usado (NaN en el último) */
  alpha: number;
  sigma: number;
}

/**
 * Método primal-dual con arranque no factible para min cᵀx s.a. Ax + s = b, s ≥ 0. Residuos:
 * r_d = c + Aᵀz, r_p = Ax + s − b, μ = sᵀz/m. Cada iteración resuelve el sistema de Newton de las KKT perturbadas
 * (s_i z_i = σμ) y avanza una fracción η del paso máximo que mantiene s, z > 0. Con `mehrotra`, σ = (μ_af/μ)³ y
 * término corrector de segundo orden.
 */
export function primalDual2(P: Poly2, c: Vec2, x0: Vec2, opts: { sigma: number; mehrotra: boolean; eta?: number; tol?: number; maxIter?: number }): { steps: PDStep[]; converged: boolean } {
  const m = P.b.length;
  const eta = opts.eta ?? 0.99;
  const tol = opts.tol ?? 1e-9;
  const maxIter = opts.maxIter ?? 60;
  let x: Vec2 = [x0[0], x0[1]];
  let s = new Array<number>(m).fill(1);
  let z = new Array<number>(m).fill(1);
  const steps: PDStep[] = [];
  const maxStep = (v: number[], dv: number[]) => {
    let a = 1;
    for (let i = 0; i < v.length; i++) if (dv[i] < 0) a = Math.min(a, -v[i] / dv[i]);
    return a;
  };
  for (let k = 0; k <= maxIter; k++) {
    const rd: Vec2 = [c[0], c[1]];
    for (let i = 0; i < m; i++) {
      rd[0] += P.A[i][0] * z[i];
      rd[1] += P.A[i][1] * z[i];
    }
    const rp = P.A.map((a, i) => a[0] * x[0] + a[1] * x[1] + s[i] - P.b[i]);
    const mu = dot(s, z) / m;
    const nrp = Math.hypot(...rp);
    const nrd = Math.hypot(...rd);
    const step: PDStep = { x, rp: nrp, rd: nrd, mu, alpha: NaN, sigma: NaN };
    steps.push(step);
    if ((nrp < tol && nrd < tol && mu < tol) || k === maxIter) return { steps, converged: k < maxIter };
    // sistema reducido: (Aᵀ Z S⁻¹ A) Δx = −r_d − Aᵀ S⁻¹ (r_c + Z r_p), con r_c el lado derecho de la complementariedad
    let h00 = 0;
    let h01 = 0;
    let h11 = 0;
    for (let i = 0; i < m; i++) {
      const q = z[i] / s[i];
      const a = P.A[i];
      h00 += q * a[0] * a[0];
      h01 += q * a[0] * a[1];
      h11 += q * a[1] * a[1];
    }
    const det = h00 * h11 - h01 * h01;
    const solve = (rc: number[]) => {
      let g0 = -rd[0];
      let g1 = -rd[1];
      for (let i = 0; i < m; i++) {
        const w = (rc[i] + z[i] * rp[i]) / s[i];
        g0 -= P.A[i][0] * w;
        g1 -= P.A[i][1] * w;
      }
      const dx: Vec2 = [(h11 * g0 - h01 * g1) / det, (-h01 * g0 + h00 * g1) / det];
      const ds = P.A.map((a, i) => -rp[i] - a[0] * dx[0] - a[1] * dx[1]);
      const dz = ds.map((_, i) => (rc[i] - z[i] * ds[i]) / s[i]);
      return { dx, ds, dz };
    };
    let sigma = opts.sigma;
    let dir;
    if (opts.mehrotra) {
      const aff = solve(s.map((si, i) => -si * z[i]));
      const aa = Math.min(maxStep(s, aff.ds), maxStep(z, aff.dz));
      let muAff = 0;
      for (let i = 0; i < m; i++) muAff += (s[i] + aa * aff.ds[i]) * (z[i] + aa * aff.dz[i]);
      muAff /= m;
      sigma = Math.min(1, (muAff / mu) ** 3);
      dir = solve(s.map((si, i) => -si * z[i] - aff.ds[i] * aff.dz[i] + sigma * mu));
    } else {
      dir = solve(s.map((si, i) => -si * z[i] + sigma * mu));
    }
    const alpha = Math.min(1, eta * Math.min(maxStep(s, dir.ds), maxStep(z, dir.dz)));
    step.alpha = alpha;
    step.sigma = sigma;
    x = [x[0] + alpha * dir.dx[0], x[1] + alpha * dir.dx[1]];
    s = s.map((v, i) => v + alpha * dir.ds[i]);
    z = z.map((v, i) => v + alpha * dir.dz[i]);
  }
  return { steps, converged: false };
}

/* ------------------------------------------------------------------ */
/* Ayudas de presentación                                               */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico; notación científica compacta para valores muy pequeños o grandes. */
export function fnum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'n/d';
  const a = Math.abs(x);
  let s: string;
  if (a !== 0 && (a < 1e-3 || a >= 1e5)) {
    const [mant, ex] = x.toExponential(Math.max(0, digits - 2)).split('e');
    const e = Number(ex);
    const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    const supE = (e < 0 ? '⁻' : '') + String(Math.abs(e)).split('').map((d) => sup[Number(d)]).join('');
    s = `${mant}·10${supE}`;
  } else s = Number(x.toPrecision(digits)).toString();
  return s.replace(/-/g, '−');
}

/** Igual que fnum pero en LaTeX. */
export function tnum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '\\infty';
  const a = Math.abs(x);
  if (a !== 0 && (a < 1e-3 || a >= 1e5)) {
    const [mant, ex] = x.toExponential(Math.max(0, digits - 2)).split('e');
    return `${mant}\\cdot 10^{${Number(ex)}}`;
  }
  return Number(x.toPrecision(digits)).toString();
}

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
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
