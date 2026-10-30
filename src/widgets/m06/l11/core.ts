/*
  Núcleo numérico (sin React) de los interactivos de m06-l11: operadores proximales 1D y su envolvente de Moreau,
  lasso con ISTA y FISTA, problema compuesto 2D y umbral de valores singulares con una SVD de Jacobi.
*/
import { rng } from '@/widgets/kit/math';

export type Vec2 = [number, number];

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Umbral suave: el proximal de t·|·|. */
export const soft = (v: number, t: number) => (v > t ? v - t : v < -t ? v + t : 0);

/* ------------------------------------------------------------------ */
/* Catálogo 1D                                                         */
/* ------------------------------------------------------------------ */

export type FnId = 'abs' | 'box' | 'square' | 'hinge' | 'vee' | 'l0';

export interface Fn1 {
  id: FnId;
  /** etiqueta corta para los botones (admite $...$) */
  label: string;
  /** g en LaTeX */
  tex: string;
  /** proximal en LaTeX */
  proxTex: string;
  convex: boolean;
  g: (x: number) => number;
  prox: (v: number, lam: number) => number;
  /** subdiferencial en p (intervalo cerrado, extremos posiblemente infinitos); null si g no es convexa */
  sub: (p: number) => [number, number] | null;
  /** conjunto de minimizadores de g dentro de [-3.4, 3.4] */
  argmin: [number, number];
}

const EPS = 1e-9;

export const FNS: Record<FnId, Fn1> = {
  abs: {
    id: 'abs',
    label: '$\\abs{x}$',
    tex: '\\abs{x}',
    proxTex: '\\operatorname{sgn}(v)\\max(\\abs{v}-\\lambda,\\,0)',
    convex: true,
    g: (x) => Math.abs(x),
    prox: (v, l) => soft(v, l),
    sub: (p) => (p > EPS ? [1, 1] : p < -EPS ? [-1, -1] : [-1, 1]),
    argmin: [0, 0],
  },
  box: {
    id: 'box',
    label: '$\\iota_{[-1,1]}$',
    tex: '\\iota_{[-1,1]}(x)',
    proxTex: '\\operatorname{clip}(v,\\,-1,\\,1)',
    convex: true,
    g: (x) => (Math.abs(x) <= 1 + EPS ? 0 : Infinity),
    prox: (v) => clamp(v, -1, 1),
    sub: (p) => (p >= 1 - EPS ? [0, Infinity] : p <= -1 + EPS ? [-Infinity, 0] : [0, 0]),
    argmin: [-1, 1],
  },
  square: {
    id: 'square',
    label: '$x^2$',
    tex: 'x^2',
    proxTex: '\\dfrac{v}{1+2\\lambda}',
    convex: true,
    g: (x) => x * x,
    prox: (v, l) => v / (1 + 2 * l),
    sub: (p) => [2 * p, 2 * p],
    argmin: [0, 0],
  },
  hinge: {
    id: 'hinge',
    label: 'bisagra',
    tex: '\\max(0,\\,1-x)',
    proxTex: '\\begin{cases} v+\\lambda & v<1-\\lambda \\\\ 1 & 1-\\lambda \\le v \\le 1 \\\\ v & v>1 \\end{cases}',
    convex: true,
    g: (x) => Math.max(0, 1 - x),
    prox: (v, l) => (v < 1 - l ? v + l : v <= 1 ? 1 : v),
    sub: (p) => (p < 1 - EPS ? [-1, -1] : p > 1 + EPS ? [0, 0] : [-1, 0]),
    argmin: [1, 3.4],
  },
  vee: {
    id: 'vee',
    label: 'V asimétrica',
    tex: '\\max(-2x,\\,x)',
    proxTex: '\\begin{cases} v+2\\lambda & v<-2\\lambda \\\\ 0 & -2\\lambda \\le v \\le \\lambda \\\\ v-\\lambda & v>\\lambda \\end{cases}',
    convex: true,
    g: (x) => Math.max(-2 * x, x),
    prox: (v, l) => (v < -2 * l ? v + 2 * l : v > l ? v - l : 0),
    sub: (p) => (p > EPS ? [1, 1] : p < -EPS ? [-2, -2] : [-2, 1]),
    argmin: [0, 0],
  },
  l0: {
    id: 'l0',
    label: '$\\norm{x}_0$',
    tex: '\\ind[x \\neq 0]',
    proxTex: '\\begin{cases} v & \\abs{v} > \\sqrt{2\\lambda} \\\\ 0 & \\abs{v} \\le \\sqrt{2\\lambda} \\end{cases}',
    convex: false,
    g: (x) => (x === 0 ? 0 : 1),
    prox: (v, l) => (Math.abs(v) > Math.sqrt(2 * l) ? v : 0),
    sub: () => null,
    argmin: [0, 0],
  },
};
export const FN_ORDER: FnId[] = ['abs', 'box', 'square', 'hinge', 'vee', 'l0'];

/** Envolvente de Moreau M_{λg}(v) = g(p) + (p - v)²/(2λ) con p = prox_{λg}(v). */
export function moreau(fn: Fn1, v: number, lam: number): number {
  const p = fn.prox(v, lam);
  return fn.g(p) + ((p - v) * (p - v)) / (2 * lam);
}
/** Gradiente de la envolvente: (v - prox(v))/λ. */
export const moreauGrad = (fn: Fn1, v: number, lam: number) => (v - fn.prox(v, lam)) / lam;

/** Curva v ↦ prox(v) en trozos continuos (los saltos de la no convexa parten la polilínea). */
export function proxPieces(fn: Fn1, lam: number, a: number, b: number, n = 600): Vec2[][] {
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  let prev: number | null = null;
  for (let i = 0; i <= n; i++) {
    const v = a + ((b - a) * i) / n;
    const p = fn.prox(v, lam);
    if (prev !== null && Math.abs(p - prev) > 0.5) {
      out.push(cur);
      cur = [];
    }
    cur.push([v, p]);
    prev = p;
  }
  out.push(cur);
  return out;
}

/* ------------------------------------------------------------------ */
/* Lasso: 0.5/n ‖y - Xw‖² + λ‖w‖₁                                       */
/* ------------------------------------------------------------------ */

export interface Lasso {
  n: number;
  d: number;
  X: Float64Array; // n×d por filas
  y: Float64Array;
  wTrue: Float64Array;
  L: number;
  lamMax: number;
}

export function makeLasso(seed = 11, n = 40, d = 50, k = 6, rho = 0.75, noise = 0.1): Lasso {
  const r = rng(seed);
  const X = new Float64Array(n * d);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < d; j++) {
      const z = r.normal();
      X[i * d + j] = j === 0 ? z : rho * X[i * d + j - 1] + Math.sqrt(1 - rho * rho) * z;
    }
  }
  const wTrue = new Float64Array(d);
  const used = new Set<number>();
  while (used.size < k) used.add(r.int(0, d - 1));
  [...used].sort((a, b) => a - b).forEach((j, idx) => (wTrue[j] = (idx % 2 === 0 ? 1 : -1) * (1 + 0.8 * r.uniform())));
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < d; j++) s += X[i * d + j] * wTrue[j];
    y[i] = s + noise * r.normal();
  }
  const p: Lasso = { n, d, X, y, wTrue, L: 1, lamMax: 0 };
  // L = λmax(XᵀX)/n por iteración de la potencia
  let v = new Float64Array(d).fill(1);
  let L = 1;
  for (let it = 0; it < 300; it++) {
    const u = XtXv(p, v);
    let nrm = 0;
    for (let j = 0; j < d; j++) nrm += u[j] * u[j];
    nrm = Math.sqrt(nrm);
    L = nrm / Math.sqrt(v.reduce((a, b) => a + b * b, 0));
    v = u.map((q) => q / nrm);
  }
  p.L = (L / n) * 1.001;
  const g0 = Xt(p, p.y);
  p.lamMax = g0.reduce((m, q) => Math.max(m, Math.abs(q)), 0) / n;
  return p;
}

function Xv(p: Lasso, w: ArrayLike<number>): Float64Array {
  const out = new Float64Array(p.n);
  for (let i = 0; i < p.n; i++) {
    let s = 0;
    const o = i * p.d;
    for (let j = 0; j < p.d; j++) s += p.X[o + j] * w[j];
    out[i] = s;
  }
  return out;
}
function Xt(p: Lasso, r: ArrayLike<number>): Float64Array {
  const out = new Float64Array(p.d);
  for (let i = 0; i < p.n; i++) {
    const o = i * p.d;
    const ri = r[i];
    for (let j = 0; j < p.d; j++) out[j] += p.X[o + j] * ri;
  }
  return out;
}
function XtXv(p: Lasso, v: ArrayLike<number>): Float64Array {
  return Xt(p, Xv(p, v));
}

export function lassoF(p: Lasso, lam: number, w: ArrayLike<number>): number {
  const r = Xv(p, w);
  let s = 0;
  for (let i = 0; i < p.n; i++) s += (r[i] - p.y[i]) ** 2;
  let l1 = 0;
  for (let j = 0; j < p.d; j++) l1 += Math.abs(w[j]);
  return s / (2 * p.n) + lam * l1;
}

/** Gap de dualidad (en las unidades de la función objetivo): P(w) - D(θ) con θ = s·r escalado a ser dual-factible. */
export function lassoGap(p: Lasso, lam: number, w: ArrayLike<number>): number {
  const Xw = Xv(p, w);
  const r = new Float64Array(p.n);
  for (let i = 0; i < p.n; i++) r[i] = p.y[i] - Xw[i];
  const a = lam * p.n; // peso del ℓ1 en la forma sin normalizar ½‖y - Xw‖² + a‖w‖₁
  const c = Xt(p, r).reduce((m, q) => Math.max(m, Math.abs(q)), 0);
  const s = c > a ? a / c : 1;
  let rr = 0;
  let yy = 0;
  let ty = 0;
  for (let i = 0; i < p.n; i++) {
    rr += r[i] * r[i];
    yy += p.y[i] * p.y[i];
    ty += (p.y[i] - s * r[i]) ** 2;
  }
  let l1 = 0;
  for (let j = 0; j < p.d; j++) l1 += Math.abs(w[j]);
  const primal = 0.5 * rr + a * l1;
  const dual = 0.5 * yy - 0.5 * ty;
  return (primal - dual) / p.n;
}

export interface LassoRun {
  W: Float64Array[];
  F: number[];
}

/** ISTA o FISTA con paso 1/L; con restart=true, FISTA reinicia el momento cuando F sube. */
export function runLasso(p: Lasso, lam: number, method: 'ista' | 'fista', iters: number, restart = false): LassoRun {
  const { d, n, L } = p;
  let x: Float64Array = new Float64Array(d);
  let yv: Float64Array = x;
  let t = 1;
  const W: Float64Array[] = [x];
  let Fx = lassoF(p, lam, x);
  const F: number[] = [Fx];
  const step = (at: Float64Array) => {
    const res = Xv(p, at);
    for (let i = 0; i < n; i++) res[i] -= p.y[i];
    const g = Xt(p, res);
    const xn = new Float64Array(d);
    for (let j = 0; j < d; j++) xn[j] = soft(at[j] - g[j] / (n * L), lam / L);
    return xn;
  };
  for (let k = 0; k < iters; k++) {
    let xn = step(yv);
    let Fn = lassoF(p, lam, xn);
    if (method === 'fista' && restart && Fn > Fx) {
      // reinicio por función: se descarta el paso con momento y se repite sin él desde x_k (un paso de ISTA no sube F)
      t = 1;
      yv = x;
      xn = step(x);
      Fn = lassoF(p, lam, xn);
    }
    if (method === 'fista') {
      const tn = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
      const c = (t - 1) / tn;
      yv = new Float64Array(d);
      for (let j = 0; j < d; j++) yv[j] = xn[j] + c * (xn[j] - x[j]);
      t = tn;
    } else yv = xn;
    x = xn;
    Fx = Fn;
    W.push(x);
    F.push(Fn);
  }
  return { W, F };
}

/** Valor óptimo aproximado: FISTA con reinicio, muchas iteraciones. */
export function lassoSolve(p: Lasso, lam: number): { F: number; w: Float64Array } {
  const run = runLasso(p, lam, 'fista', 2500, true);
  let b = 0;
  for (let k = 1; k < run.F.length; k++) if (run.F[k] < run.F[b]) b = k;
  return { F: run.F[b], w: run.W[b] };
}

/* ------------------------------------------------------------------ */
/* Problema compuesto 2D: ½(x-c)ᵀA(x-c) + λ‖x‖₁                         */
/* ------------------------------------------------------------------ */

export interface Quad2 {
  A: [[number, number], [number, number]];
  c: Vec2;
}

/** A tiene autovalores 1 y 1/κ, con el autovector grande girado un ángulo θ. */
export function makeQuad2(kappa: number, theta = 0.6, c: Vec2 = [1.5, 0.9]): Quad2 {
  const co = Math.cos(theta);
  const si = Math.sin(theta);
  const m = 1 / kappa;
  return {
    A: [
      [co * co + m * si * si, co * si * (1 - m)],
      [co * si * (1 - m), si * si + m * co * co],
    ],
    c,
  };
}
export function f2(q: Quad2, x: Vec2): number {
  const dx = x[0] - q.c[0];
  const dy = x[1] - q.c[1];
  return 0.5 * (q.A[0][0] * dx * dx + 2 * q.A[0][1] * dx * dy + q.A[1][1] * dy * dy);
}
export function grad2(q: Quad2, x: Vec2): Vec2 {
  const dx = x[0] - q.c[0];
  const dy = x[1] - q.c[1];
  return [q.A[0][0] * dx + q.A[0][1] * dy, q.A[0][1] * dx + q.A[1][1] * dy];
}
export const F2 = (q: Quad2, lam: number, x: Vec2) => f2(q, x) + lam * (Math.abs(x[0]) + Math.abs(x[1]));

export interface Prox2Run {
  xs: Vec2[]; // x_k
  ys: Vec2[]; // punto donde se evalúa el gradiente en el paso k (y_k)
  zs: Vec2[]; // y_k - η∇f(y_k): resultado del paso de gradiente en el paso k
  F: number[];
}

/** ISTA/FISTA con paso η (L = 1 en este problema). */
export function runProx2(q: Quad2, lam: number, eta: number, x0: Vec2, method: 'ista' | 'fista', restart: boolean, N: number): Prox2Run {
  let x: Vec2 = [...x0];
  let yv: Vec2 = [...x0];
  let t = 1;
  const xs: Vec2[] = [x];
  const ys: Vec2[] = [yv];
  const zs: Vec2[] = [];
  const F: number[] = [F2(q, lam, x)];
  const step = (at: Vec2): { z: Vec2; xn: Vec2 } => {
    const g = grad2(q, at);
    const z: Vec2 = [at[0] - eta * g[0], at[1] - eta * g[1]];
    return { z, xn: [soft(z[0], eta * lam), soft(z[1], eta * lam)] };
  };
  for (let k = 0; k < N; k++) {
    let { z, xn } = step(yv);
    let Fn = F2(q, lam, xn);
    let from = yv;
    if (method === 'fista' && restart && Fn > F[F.length - 1]) {
      t = 1;
      from = x;
      ({ z, xn } = step(x));
      Fn = F2(q, lam, xn);
    }
    ys[ys.length - 1] = from;
    zs.push(z);
    if (method === 'fista') {
      const tn = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
      const c = (t - 1) / tn;
      yv = [xn[0] + c * (xn[0] - x[0]), xn[1] + c * (xn[1] - x[1])];
      t = tn;
    } else yv = [...xn];
    x = xn;
    xs.push(x);
    ys.push(yv);
    F.push(Fn);
  }
  return { xs, ys, zs, F };
}

export function star2(q: Quad2, lam: number): { x: Vec2; F: number } {
  const run = runProx2(q, lam, 1, [0, 0], 'fista', true, 6000);
  const i = run.F.reduce((b, v, j) => (v < run.F[b] ? j : b), 0);
  return { x: run.xs[i], F: run.F[i] };
}

/* ------------------------------------------------------------------ */
/* SVD de Jacobi por un lado (m ≥ n) y umbral de valores singulares     */
/* ------------------------------------------------------------------ */

export interface Svd {
  U: number[][]; // m×n
  s: number[]; // n, descendente
  V: number[][]; // n×n
}

export function svd(A: number[][]): Svd {
  const m = A.length;
  const n = A[0].length;
  const U = A.map((r) => r.slice());
  const V: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        let al = 0;
        let be = 0;
        let ga = 0;
        for (let i = 0; i < m; i++) {
          al += U[i][p] * U[i][p];
          be += U[i][q] * U[i][q];
          ga += U[i][p] * U[i][q];
        }
        if (Math.abs(ga) <= 1e-14 * Math.sqrt(al * be) || ga === 0) continue;
        rotated = true;
        const zeta = (be - al) / (2 * ga);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < m; i++) {
          const up = U[i][p];
          const uq = U[i][q];
          U[i][p] = c * up - s * uq;
          U[i][q] = s * up + c * uq;
        }
        for (let i = 0; i < n; i++) {
          const vp = V[i][p];
          const vq = V[i][q];
          V[i][p] = c * vp - s * vq;
          V[i][q] = s * vp + c * vq;
        }
      }
    }
    if (!rotated) break;
  }
  const sv = Array.from({ length: n }, (_, j) => Math.sqrt(U.reduce((a, r) => a + r[j] * r[j], 0)));
  const order = sv.map((_, j) => j).sort((a, b) => sv[b] - sv[a]);
  const s = order.map((j) => sv[j]);
  const Uo = U.map((r) => order.map((j) => (sv[j] > 1e-300 ? r[j] / sv[j] : 0)));
  const Vo = V.map((r) => order.map((j) => r[j]));
  return { U: Uo, s, V: Vo };
}

/** Reconstruye Σ w_i u_i v_iᵀ con los pesos w (por ejemplo, los valores singulares umbralizados). */
export function recompose(f: Svd, w: number[]): number[][] {
  const m = f.U.length;
  const n = f.V.length;
  return Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let s = 0;
      for (let k = 0; k < w.length; k++) if (w[k] !== 0) s += f.U[i][k] * w[k] * f.V[j][k];
      return s;
    }),
  );
}

export function frob(A: number[][], B: number[][]): number {
  let s = 0;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < A[0].length; j++) s += (A[i][j] - B[i][j]) ** 2;
  return Math.sqrt(s);
}

/** Matriz de rango r con valores singulares decrecientes más ruido gaussiano. */
export function makeLowRank(m: number, n: number, r: number, noise: number, seed: number): { truth: number[][]; noisy: number[][] } {
  const g = rng(seed);
  const U = Array.from({ length: m }, () => Array.from({ length: r }, () => g.normal()));
  const V = Array.from({ length: n }, () => Array.from({ length: r }, () => g.normal()));
  const sv = Array.from({ length: r }, (_, k) => 1 / Math.sqrt(m) * (3 - 0.5 * k) * 1.4);
  const truth = Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let s = 0;
      for (let k = 0; k < r; k++) s += sv[k] * U[i][k] * V[j][k];
      return s;
    }),
  );
  const noisy = truth.map((row) => row.map((v) => v + noise * g.normal()));
  return { truth, noisy };
}
