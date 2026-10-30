/*
  Utilidades numéricas de la lección m06-l14 (quasi-Newton y Newton inexacto).
  Autocontenido (sin importar el kit) para poder probarlo en Node.
  Cuatro bloques: (1) álgebra básica y búsqueda de Wolfe; (2) BFGS en el plano;
  (3) L-BFGS en una regresión logística; (4) Newton-CG (gradiente conjugado truncado).
*/

export type Vec = number[];
export type Mat = number[][];
export type M2 = [[number, number], [number, number]];
export type Fg = (x: Vec) => [number, Vec];

/* ------------------------------------------------------------------ */
/* 1. Álgebra y búsqueda lineal                                        */
/* ------------------------------------------------------------------ */

export const dot = (a: Vec, b: Vec) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
export const norm = (a: Vec) => Math.sqrt(dot(a, a));
/** y + a x */
export const axpy = (a: number, x: Vec, y: Vec): Vec => y.map((v, i) => v + a * x[i]);
export const scale = (a: number, x: Vec): Vec => x.map((v) => a * v);

export function makeRng(seed: number) {
  let s = seed >>> 0;
  const u = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    const a = Math.max(u(), 1e-12);
    const b = u();
    return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
  };
  return { u, normal };
}

export interface LsResult {
  a: number;
  f: number;
  g: Vec;
  evals: number;
}

/** Búsqueda de Wolfe fuerte (acotación y zoom por bisección, Nocedal y Wright 3.5 y 3.6). */
export function wolfeSearch(fg: Fg, x: Vec, f0: number, g0: Vec, d: Vec, a1 = 1, c1 = 1e-4, c2 = 0.9, maxEval = 25): LsResult {
  const d0 = dot(g0, d);
  let evals = 0;
  type P = { a: number; f: number; g: Vec; dp: number };
  const phi = (a: number): P => {
    evals++;
    const [f, g] = fg(axpy(a, d, x));
    return { a, f, g, dp: dot(g, d) };
  };
  const out = (p: P): LsResult => ({ a: p.a, f: p.f, g: p.g, evals });
  const zoom = (lo0: P, hi0: P): P => {
    let lo = lo0;
    let hi = hi0;
    for (let i = 0; i < maxEval; i++) {
      const p = phi(0.5 * (lo.a + hi.a));
      if (p.f > f0 + c1 * p.a * d0 || p.f >= lo.f) hi = p;
      else {
        if (Math.abs(p.dp) <= -c2 * d0) return p;
        if (p.dp * (hi.a - lo.a) >= 0) hi = lo;
        lo = p;
      }
    }
    return lo;
  };
  let prev: P = { a: 0, f: f0, g: g0, dp: d0 };
  let p = phi(a1);
  for (let i = 0; i < maxEval; i++) {
    if (p.f > f0 + c1 * p.a * d0 || (i > 0 && p.f >= prev.f)) return out(zoom(prev, p));
    if (Math.abs(p.dp) <= -c2 * d0) return out(p);
    if (p.dp >= 0) return out(zoom(p, prev));
    prev = p;
    p = phi(2 * p.a);
  }
  return out(prev);
}

/* ------------------------------------------------------------------ */
/* 2. BFGS en el plano                                                 */
/* ------------------------------------------------------------------ */

export const mul2 = (a: M2, b: M2): M2 => [
  [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
  [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
];
export const mulv2 = (a: M2, v: Vec): Vec => [a[0][0] * v[0] + a[0][1] * v[1], a[1][0] * v[0] + a[1][1] * v[1]];
export const det2 = (a: M2) => a[0][0] * a[1][1] - a[0][1] * a[1][0];
export const inv2 = (a: M2): M2 => {
  const d = det2(a);
  return [
    [a[1][1] / d, -a[0][1] / d],
    [-a[1][0] / d, a[0][0] / d],
  ];
};

/** Autovalores (ordenados) y autovectores de una simétrica 2x2. */
export function eigSym2(a: M2): { vals: [number, number]; vecs: [Vec, Vec] } {
  const p = a[0][0];
  const q = a[0][1];
  const r = a[1][1];
  const m = 0.5 * (p + r);
  const h = Math.hypot(0.5 * (p - r), q);
  const l1 = m - h;
  const l2 = m + h;
  const th = 0.5 * Math.atan2(2 * q, p - r); // ángulo del autovector de l2
  const v2: Vec = [Math.cos(th), Math.sin(th)];
  const v1: Vec = [-Math.sin(th), Math.cos(th)];
  return { vals: [l1, l2], vecs: [v1, v2] };
}

export interface Prob2 {
  id: string;
  f: (x: Vec) => number;
  grad: (x: Vec) => Vec;
  hess: (x: Vec) => M2;
  /** si es cuadrática: paso de búsqueda exacta a lo largo de d */
  exact?: (x: Vec, d: Vec) => number;
}

export function quadraticProb(kappa: number, theta: number): Prob2 {
  // autovalores 1/sqrt(kappa) y sqrt(kappa): H_0 = I queda "en medio" del espectro, sin favorecer a ninguna dirección
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const a = 1 / Math.sqrt(kappa);
  const A: M2 = [
    [a * (c * c + kappa * s * s), a * (1 - kappa) * c * s],
    [a * (1 - kappa) * c * s, a * (s * s + kappa * c * c)],
  ];
  return {
    id: 'quad',
    f: (x) => 0.5 * dot(x, mulv2(A, x)),
    grad: (x) => mulv2(A, x),
    hess: () => A,
    exact: (x, d) => -dot(mulv2(A, x), d) / dot(d, mulv2(A, d)),
  };
}

export const rosenProb: Prob2 = {
  id: 'rosen',
  f: (x) => (1 - x[0]) ** 2 + 100 * (x[1] - x[0] ** 2) ** 2,
  grad: (x) => [-2 * (1 - x[0]) - 400 * x[0] * (x[1] - x[0] ** 2), 200 * (x[1] - x[0] ** 2)],
  hess: (x) => [
    [2 - 400 * x[1] + 1200 * x[0] ** 2, -400 * x[0]],
    [-400 * x[0], 200],
  ],
};

export interface BStep {
  x: Vec;
  f: number;
  g: Vec;
  gn: number;
  /** aproximación de la inversa, H_k */
  H: M2;
  /** dirección de BFGS, -H_k g */
  dB: Vec | null;
  /** dirección de Newton -hess^{-1} g (null si el hessiano real no es definido positivo) */
  dN: Vec | null;
  /** hessiano real en x_k */
  Ht: M2;
  /** número de condición de H_k * hess(x_k) (null si el hessiano no es definido positivo) */
  cond: number | null;
  /** paso dado en esta iteración, y s^T y del par que produce */
  alpha: number;
  sy: number;
  /** par (s, y) de la iteración anterior (null en k = 0) */
  pair: { s: Vec; y: Vec } | null;
  /** evaluaciones acumuladas de f y su gradiente al terminar esta iteración */
  evals: number;
}

export interface BfgsOpts {
  ls: 'wolfe' | 'exact';
  h0: 'I' | 'scaled';
  maxIter: number;
  tol: number;
}

const condHA = (H: M2, Ht: M2): number | null => {
  const e = eigSym2(Ht);
  if (!(e.vals[0] > 1e-12)) return null;
  const P = mul2(H, Ht);
  const tr = P[0][0] + P[1][1];
  const dt = det2(P);
  const disc = Math.sqrt(Math.max(tr * tr - 4 * dt, 0));
  const l1 = 0.5 * (tr - disc);
  const l2 = 0.5 * (tr + disc);
  return l1 > 0 ? l2 / l1 : null;
};

export function bfgsRun2(prob: Prob2, x0: Vec, o: BfgsOpts): BStep[] {
  const steps: BStep[] = [];
  let x = x0.slice();
  let f = prob.f(x);
  let g = prob.grad(x);
  let H: M2 = [
    [1, 0],
    [0, 1],
  ];
  let evals = 1;
  let pair: BStep['pair'] = null;
  const fg: Fg = (z) => [prob.f(z), prob.grad(z)];
  for (let k = 0; k <= o.maxIter; k++) {
    const gn = norm(g);
    const Ht = prob.hess(x);
    const eT = eigSym2(Ht);
    let dN: Vec | null = null;
    if (eT.vals[0] > 1e-12) dN = scale(-1, mulv2(inv2(Ht), g));
    const rec: BStep = { x, f, g, gn, H, dB: null, dN, Ht, cond: condHA(H, Ht), alpha: 0, sy: 0, pair, evals };
    steps.push(rec);
    if (gn <= o.tol || k === o.maxIter) break;
    const d = scale(-1, mulv2(H, g));
    rec.dB = d;
    let a: number;
    let fn: number;
    let gnew: Vec;
    if (o.ls === 'exact' && prob.exact) {
      a = prob.exact(x, d);
      const xn = axpy(a, d, x);
      fn = prob.f(xn);
      gnew = prob.grad(xn);
      evals += 1;
    } else {
      const r = wolfeSearch(fg, x, f, g, d, k === 0 ? Math.min(1, 1 / gn) : 1);
      a = r.a;
      fn = r.f;
      gnew = r.g;
      evals += r.evals;
    }
    const s = scale(a, d);
    const y = gnew.map((v, i) => v - g[i]);
    const sy = dot(s, y);
    rec.alpha = a;
    rec.sy = sy;
    rec.evals = evals;
    if (a === 0 || !(sy > 1e-14 * norm(s) * norm(y))) {
      // sin curvatura utilizable: no se actualiza
      x = axpy(a, d, x);
      f = fn;
      g = gnew;
      pair = null;
      continue;
    }
    if (k === 0 && o.h0 === 'scaled') {
      const gam = sy / dot(y, y);
      H = [
        [gam, 0],
        [0, gam],
      ];
    }
    const rho = 1 / sy;
    const Hy = mulv2(H, y);
    const yHy = dot(y, Hy);
    const nH: M2 = [
      [0, 0],
      [0, 0],
    ];
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) nH[i][j] = H[i][j] + (1 + rho * yHy) * rho * s[i] * s[j] - rho * (Hy[i] * s[j] + s[i] * Hy[j]);
    H = nH;
    x = axpy(a, d, x);
    f = fn;
    g = gnew;
    pair = { s, y };
  }
  return steps;
}

/** Descenso por gradiente con búsqueda de Wolfe: norma del gradiente por iteración (para comparar). */
export function gdRun2(prob: Prob2, x0: Vec, maxIter: number, tol: number): number[] {
  const fg: Fg = (z) => [prob.f(z), prob.grad(z)];
  let x = x0.slice();
  let [f, g] = fg(x);
  const out = [norm(g)];
  for (let k = 0; k < maxIter; k++) {
    if (norm(g) <= tol) break;
    const d = scale(-1, g);
    const r = wolfeSearch(fg, x, f, g, d, k === 0 ? Math.min(1, 1 / norm(g)) : 1);
    if (r.a === 0) break;
    x = axpy(r.a, d, x);
    f = r.f;
    g = r.g;
    out.push(norm(g));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 3. Regresión logística y L-BFGS                                     */
/* ------------------------------------------------------------------ */

export interface Logistic {
  n: number;
  d: number;
  X: Float64Array;
  y: Float64Array;
  lam: number;
}

/** Datos con espectro de características que decae como j^(-p): un hessiano con muchas escalas. */
export function makeLogistic(n: number, d: number, p: number, lam: number, seed: number, noise = 0.3): Logistic {
  const r = makeRng(seed);
  const sv = Array.from({ length: d }, (_, j) => 1 / Math.pow(1 + j, p));
  const nsv = Math.sqrt(sv.reduce((a, b) => a + b * b, 0));
  const sc = (3 * Math.sqrt(d)) / nsv;
  const X = new Float64Array(n * d);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) X[i * d + j] = r.normal() * sv[j] * sc;
  const w0 = sv.map((s) => ((r.normal() / s) / Math.sqrt(d)) * 0.3);
  for (let i = 0; i < n; i++) {
    let z = 0;
    for (let j = 0; j < d; j++) z += X[i * d + j] * w0[j];
    y[i] = z + noise * r.normal() > 0 ? 1 : 0;
  }
  return { n, d, X, y, lam };
}

const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));
const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

export function logisticFg(P: Logistic): Fg {
  const { n, d, X, y, lam } = P;
  return (w) => {
    const g = new Array<number>(d).fill(0);
    let f = 0;
    for (let i = 0; i < n; i++) {
      let z = 0;
      const row = i * d;
      for (let j = 0; j < d; j++) z += X[row + j] * w[j];
      f += softplus(z) - y[i] * z;
      const r = sigmoid(z) - y[i];
      for (let j = 0; j < d; j++) g[j] += r * X[row + j];
    }
    let w2 = 0;
    for (let j = 0; j < d; j++) {
      g[j] = g[j] / n + lam * w[j];
      w2 += w[j] * w[j];
    }
    return [f / n + 0.5 * lam * w2, g];
  };
}

/** Producto hessiano-vector de la logística: (X^T S X / n + lam I) v, con S = diag(sigma(1 - sigma)). */
export function logisticHvp(P: Logistic, w: Vec): (v: Vec) => Vec {
  const { n, d, X, lam } = P;
  const s = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let z = 0;
    for (let j = 0; j < d; j++) z += X[i * d + j] * w[j];
    const q = sigmoid(z);
    s[i] = q * (1 - q);
  }
  return (v) => {
    const out = new Array<number>(d).fill(0);
    for (let i = 0; i < n; i++) {
      let z = 0;
      const row = i * d;
      for (let j = 0; j < d; j++) z += X[row + j] * v[j];
      const c = (s[i] * z) / n;
      for (let j = 0; j < d; j++) out[j] += c * X[row + j];
    }
    for (let j = 0; j < d; j++) out[j] += lam * v[j];
    return out;
  };
}

/** Recursión de dos bucles: H_k g con H_0 = gamma I (gamma del par más reciente, o `gamma` si se da). */
export function twoLoop(g: Vec, S: Vec[], Y: Vec[], gamma?: number): Vec {
  const m = S.length;
  if (m === 0) return g.slice();
  const q = g.slice();
  const al = new Array<number>(m);
  const rho = new Array<number>(m);
  for (let i = m - 1; i >= 0; i--) {
    rho[i] = 1 / dot(Y[i], S[i]);
    al[i] = rho[i] * dot(S[i], q);
    for (let j = 0; j < q.length; j++) q[j] -= al[i] * Y[i][j];
  }
  const gam = gamma ?? dot(S[m - 1], Y[m - 1]) / dot(Y[m - 1], Y[m - 1]);
  const r = q.map((v) => gam * v);
  for (let i = 0; i < m; i++) {
    const b = rho[i] * dot(Y[i], r);
    for (let j = 0; j < r.length; j++) r[j] += S[i][j] * (al[i] - b);
  }
  return r;
}

export interface LbfgsRun {
  /** norma del gradiente al empezar cada iteración (índice k) */
  gn: number[];
  f: number[];
  /** evaluaciones acumuladas de (f, gradiente) al empezar la iteración k */
  evals: number[];
  /** pares almacenados al empezar la iteración k */
  pairs: number[];
  iters: number;
  converged: boolean;
}

export function lbfgsRun(fg: Fg, x0: Vec, m: number, o: { tol: number; maxIter: number }): LbfgsRun {
  let x = x0.slice();
  let [f, g] = fg(x);
  const S: Vec[] = [];
  const Y: Vec[] = [];
  const out: LbfgsRun = { gn: [], f: [], evals: [], pairs: [], iters: 0, converged: false };
  let evals = 1;
  for (let k = 0; k <= o.maxIter; k++) {
    const gn = norm(g);
    out.gn.push(gn);
    out.f.push(f);
    out.evals.push(evals);
    out.pairs.push(S.length);
    if (gn <= o.tol) {
      out.converged = true;
      out.iters = k;
      return out;
    }
    if (k === o.maxIter) break;
    const d = scale(-1, twoLoop(g, S, Y));
    const r = wolfeSearch(fg, x, f, g, d, k === 0 ? Math.min(1, 1 / gn) : 1);
    evals += r.evals;
    if (r.a === 0) break;
    const s = scale(r.a, d);
    const y = r.g.map((v, i) => v - g[i]);
    if (dot(s, y) > 1e-10 * norm(s) * norm(y)) {
      S.push(s);
      Y.push(y);
      if (S.length > m) {
        S.shift();
        Y.shift();
      }
    }
    x = axpy(r.a, d, x);
    f = r.f;
    g = r.g;
  }
  out.iters = out.gn.length - 1;
  return out;
}

/** Coste modelado (en flops) hasta la iteración k: 4nd por evaluación y 8 m_k d por la recursión de dos bucles. */
export function lbfgsCost(run: LbfgsRun, k: number, n: number, d: number, gradFactor = 1): number {
  let c = run.evals[Math.min(k, run.evals.length - 1)] * 4 * n * d * gradFactor;
  for (let j = 0; j < k && j < run.pairs.length; j++) c += 8 * run.pairs[j] * d + 6 * d;
  return c;
}

/* ------------------------------------------------------------------ */
/* 4. Newton-CG                                                        */
/* ------------------------------------------------------------------ */

export interface NcgProblem {
  id: string;
  n: number;
  x0: Vec;
  f: (x: Vec) => number;
  grad: (x: Vec) => Vec;
  hvp: (x: Vec) => (v: Vec) => Vec;
}

const denseHvp = (H: Mat) => (v: Vec): Vec => H.map((row) => dot(row, v));

/** Rosenbrock encadenada de dimensión n. */
export function chainedRosenbrock(n: number): NcgProblem {
  const f = (x: Vec) => {
    let s = 0;
    for (let i = 0; i < n - 1; i++) s += 100 * (x[i + 1] - x[i] ** 2) ** 2 + (1 - x[i]) ** 2;
    return s;
  };
  const grad = (x: Vec) => {
    const g = new Array<number>(n).fill(0);
    for (let i = 0; i < n - 1; i++) {
      const r = x[i + 1] - x[i] ** 2;
      g[i] += -400 * x[i] * r - 2 * (1 - x[i]);
      g[i + 1] += 200 * r;
    }
    return g;
  };
  const hess = (x: Vec): Mat => {
    const H: Mat = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n - 1; i++) {
      H[i][i] += 1200 * x[i] ** 2 - 400 * x[i + 1] + 2;
      H[i + 1][i + 1] += 200;
      H[i][i + 1] += -400 * x[i];
      H[i + 1][i] += -400 * x[i];
    }
    return H;
  };
  return { id: 'rosen', n, x0: Array.from({ length: n }, (_, i) => (i % 2 === 0 ? -1.2 : 1)), f, grad, hvp: (x) => denseHvp(hess(x)) };
}

/** Pozos dobles acoplados: sum (x_i^2 - 1)^2 / 4 + c/2 sum (x_{i+1} - x_i)^2. Cerca de 0 el hessiano tiene curvatura negativa. */
export function doubleWell(n: number, c: number, seed: number): NcgProblem {
  const r = makeRng(seed);
  const x0 = Array.from({ length: n }, () => 0.25 * r.normal());
  const f = (x: Vec) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += 0.25 * (x[i] * x[i] - 1) ** 2;
    for (let i = 0; i < n - 1; i++) s += 0.5 * c * (x[i + 1] - x[i]) ** 2;
    return s;
  };
  const grad = (x: Vec) => {
    const g = x.map((v) => v * v * v - v);
    for (let i = 0; i < n - 1; i++) {
      const dd = c * (x[i + 1] - x[i]);
      g[i] -= dd;
      g[i + 1] += dd;
    }
    return g;
  };
  const hvp = (x: Vec) => (v: Vec) => {
    const out = x.map((xi, i) => (3 * xi * xi - 1) * v[i]);
    for (let i = 0; i < n - 1; i++) {
      const dd = c * (v[i + 1] - v[i]);
      out[i] -= dd;
      out[i + 1] += dd;
    }
    return out;
  };
  return { id: 'well', n, x0, f, grad, hvp };
}

export function logisticProblem(P: Logistic): NcgProblem {
  const fg = logisticFg(P);
  return { id: 'logreg', n: P.d, x0: new Array<number>(P.d).fill(0), f: (w) => fg(w)[0], grad: (w) => fg(w)[1], hvp: (w) => logisticHvp(P, w) };
}

export type ForcingRule = 'half' | 'tenth' | 'tight' | 'sqrt' | 'prop';
export const FORCING: Record<ForcingRule, { label: string; eta: (gn: number) => number }> = {
  half: { label: 'Fijo 0.5', eta: () => 0.5 },
  tenth: { label: 'Fijo 0.1', eta: () => 0.1 },
  tight: { label: 'Casi exacto', eta: () => 1e-10 },
  sqrt: { label: 'Raíz de la norma', eta: (gn) => Math.min(0.5, Math.sqrt(gn)) },
  prop: { label: 'Proporcional', eta: (gn) => Math.min(0.5, gn) },
};

export interface NcgIter {
  k: number;
  f: number;
  gn: number;
  eta: number;
  /** iteraciones de CG realizadas (productos hessiano-vector) */
  inner: number;
  reason: 'tol' | 'negcurv' | 'max' | 'done';
  /** ||r_j|| / ||g|| para j = 0..inner */
  rel: number[];
  /** curvatura p^T H p que cortó el bucle (si reason = negcurv) */
  curv: number | null;
  t: number;
  /** productos hessiano-vector acumulados al terminar la iteración */
  hvps: number;
  /** derivada direccional g^T d */
  slope: number;
}

export function cgTruncated(hvp: (v: Vec) => Vec, g: Vec, eta: number, maxInner: number) {
  const gn = norm(g);
  let z: Vec = new Array<number>(g.length).fill(0);
  let r = g.slice();
  let p = scale(-1, r);
  const rel = [1];
  let rr = dot(r, r);
  let reason: NcgIter['reason'] = 'max';
  let curvCut: number | null = null;
  let inner = 0;
  for (let j = 0; j < maxInner; j++) {
    const Hp = hvp(p);
    inner++;
    const curv = dot(p, Hp);
    if (curv <= 1e-12 * dot(p, p)) {
      reason = 'negcurv';
      curvCut = curv;
      if (j === 0) z = p.slice(); // primera iteración: dirección de máxima pendiente
      break;
    }
    const a = rr / curv;
    z = axpy(a, p, z);
    r = axpy(a, Hp, r);
    const rrNew = dot(r, r);
    rel.push(Math.sqrt(rrNew) / gn);
    if (Math.sqrt(rrNew) <= eta * gn) {
      reason = 'tol';
      break;
    }
    p = axpy(rrNew / rr, p, scale(-1, r));
    rr = rrNew;
  }
  return { d: z, rel, reason, inner, curv: curvCut };
}

export function ncgRun(P: NcgProblem, rule: ForcingRule, o: { tol?: number; maxOuter?: number } = {}): { iters: NcgIter[]; converged: boolean } {
  const tol = o.tol ?? 1e-8;
  const maxOuter = o.maxOuter ?? 80;
  const maxInner = Math.min(2 * P.n, 120);
  let x = P.x0.slice();
  let f = P.f(x);
  let g = P.grad(x);
  let hv = 0;
  const iters: NcgIter[] = [];
  for (let k = 0; k <= maxOuter; k++) {
    const gn = norm(g);
    if (gn <= tol) {
      iters.push({ k, f, gn, eta: 0, inner: 0, reason: 'done', rel: [1], curv: null, t: 0, hvps: hv, slope: 0 });
      return { iters, converged: true };
    }
    if (k === maxOuter) break;
    const eta = FORCING[rule].eta(gn);
    const cg = cgTruncated(P.hvp(x), g, eta, maxInner);
    hv += cg.inner;
    const slope = dot(g, cg.d);
    let t = 1;
    let xn = axpy(t, cg.d, x);
    let fn = P.f(xn);
    let guard = 0;
    while (fn > f + 1e-4 * t * slope && guard < 50) {
      t *= 0.5;
      xn = axpy(t, cg.d, x);
      fn = P.f(xn);
      guard++;
    }
    iters.push({ k, f, gn, eta, inner: cg.inner, reason: cg.reason, rel: cg.rel, curv: cg.curv, t, hvps: hv, slope });
    x = xn;
    f = fn;
    g = P.grad(x);
  }
  return { iters, converged: false };
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número compacto con signo menos tipográfico (notación científica si es muy grande o pequeño). */
export function fnum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  let s: string;
  if (a === 0) s = '0';
  else if (a >= 1e4 || a < 1e-3) s = x.toExponential(Math.max(0, digits - 1)).replace('e+', 'e');
  else s = String(Number(x.toPrecision(digits)));
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Formato exponencial compacto para ejes logarítmicos: 1e-3, 3.45e-4. */
export function expFmt(v: number): string {
  if (!(v > 0)) return '0';
  return v.toExponential(2).replace(/\.?0+e/, 'e').replace('e+', 'e');
}
