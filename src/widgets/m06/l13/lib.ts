/*
  Utilidades compartidas por los interactivos de m06-l13 (Newton, regiones de confianza y Gauss-Newton).
  Módulo de matemáticas puras, sin dependencias del kit ni de React: se puede ejecutar con Node para comprobarlo.

  Contiene: álgebra lineal mínima (Cholesky, resolución, autovalores 2x2), problemas de prueba con gradiente y
  hessiano analíticos, los bucles de Newton puro, Newton amortiguado (retroceso + corrección del hessiano por
  Cholesky con desplazamiento), región de confianza (subproblema exacto, punto de Cauchy y dogleg) y descenso por
  gradiente con Armijo, y los ajustes de curvas con Gauss-Newton y Levenberg-Marquardt.
*/

export type Vec = number[];
export type Mat = number[][];
export type V2 = [number, number];

/* ------------------------------------------------------------------ */
/* Álgebra lineal mínima                                               */
/* ------------------------------------------------------------------ */

export const dot = (a: Vec, b: Vec): number => a.reduce((s, v, i) => s + v * b[i], 0);
export const norm = (a: Vec): number => Math.sqrt(dot(a, a));
export const add = (a: Vec, b: Vec): Vec => a.map((v, i) => v + b[i]);
export const sub = (a: Vec, b: Vec): Vec => a.map((v, i) => v - b[i]);
export const scale = (a: Vec, s: number): Vec => a.map((v) => v * s);
export const matVec = (A: Mat, x: Vec): Vec => A.map((row) => dot(row, x));
export const matMul = (A: Mat, B: Mat): Mat => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((row) => row[j]));
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const addDiag = (A: Mat, tau: number): Mat => A.map((row, i) => row.map((v, j) => (i === j ? v + tau : v)));

/** Factor de Cholesky inferior L (A = L L^T), o null si A no es definida positiva. */
export function chol(A: Mat): Mat | null {
  const n = A.length;
  const L: Mat = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let j = 0; j < n; j++) {
    let s = A[j][j];
    for (let k = 0; k < j; k++) s -= L[j][k] * L[j][k];
    if (!(s > 0)) return null;
    L[j][j] = Math.sqrt(s);
    for (let i = j + 1; i < n; i++) {
      let t = A[i][j];
      for (let k = 0; k < j; k++) t -= L[i][k] * L[j][k];
      L[i][j] = t / L[j][j];
    }
  }
  return L;
}

/** Resuelve (L L^T) x = b con dos sustituciones. */
export function cholSolve(L: Mat, b: Vec): Vec {
  const n = L.length;
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

/** Resuelve A x = b por eliminación con pivote parcial; null si A es (casi) singular. */
export function solveGeneral(A: Mat, b: Vec): Vec | null {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
    x[i] = s / M[i][i];
  }
  return x.every(Number.isFinite) ? x : null;
}

export function inv2(A: Mat): Mat | null {
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  if (Math.abs(det) < 1e-300) return null;
  return [
    [A[1][1] / det, -A[0][1] / det],
    [-A[1][0] / det, A[0][0] / det],
  ];
}

export interface Eig2 {
  vals: V2; // ascendentes
  vecs: [V2, V2]; // unitarios
}

/** Autovalores (ascendentes) y autovectores unitarios de una simétrica 2x2. */
export function eigSym2(H: Mat): Eig2 {
  const a = H[0][0];
  const b = (H[0][1] + H[1][0]) / 2;
  const d = H[1][1];
  const m = (a + d) / 2;
  const r = Math.sqrt(((a - d) / 2) ** 2 + b * b);
  const l1 = m - r;
  const l2 = m + r;
  if (r < 1e-300) return { vals: [l1, l2], vecs: [[1, 0], [0, 1]] };
  // autovector de l2: (b, l2 - a) o (l2 - d, b)
  let v2: V2 = Math.abs(b) > 1e-14 * r ? [l2 - d, b] : a >= d ? [1, 0] : [0, 1];
  const n2 = Math.hypot(v2[0], v2[1]);
  v2 = [v2[0] / n2, v2[1] / n2];
  return { vals: [l1, l2], vecs: [[-v2[1], v2[0]], v2] };
}

/** Menor autovalor de una simétrica 1x1 o 2x2. */
export function minEig(H: Mat): number {
  if (H.length === 1) return H[0][0];
  return eigSym2(H).vals[0];
}

/** Radio espectral de una 2x2 cualquiera (autovalores reales o complejos). */
export function spectralRadius2(A: Mat): number {
  const tr = A[0][0] + A[1][1];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const disc = tr * tr - 4 * det;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return Math.max(Math.abs((tr + s) / 2), Math.abs((tr - s) / 2));
  }
  return Math.sqrt(Math.max(det, 0));
}

/* ------------------------------------------------------------------ */
/* Problemas de prueba                                                 */
/* ------------------------------------------------------------------ */

export interface Problem {
  key: string;
  label: string;
  n: number;
  f: (x: Vec) => number;
  grad: (x: Vec) => Vec;
  hess: (x: Vec) => Mat;
  start: Vec;
  /** mínimos conocidos (para pintarlos y medir errores) */
  minima: Vec[];
  /** ventana de dibujo en 2D */
  win?: { x: V2; y: V2 };
  /** niveles de las curvas de nivel de f en 2D */
  levels?: number[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(next: () => number): number {
  const u = Math.max(next(), 1e-12);
  const v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));
const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** Log-sum-exp de tres términos (ejemplo de Boyd y Vandenberghe, 9.20): convexa y suave, mínimo en (−ln2/2, 0). */
const LSE_A: Vec[] = [
  [1, 3],
  [1, -3],
  [-1, 0],
];
const lseTerms = (x: Vec): { z: number[]; m: number; p: number[]; lse: number } => {
  const z = LSE_A.map((a) => a[0] * x[0] + a[1] * x[1] - 0.1);
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return { z, m, p: e.map((v) => v / s), lse: m + Math.log(s) };
};
export const lse: Problem = {
  key: 'lse',
  label: 'Log-sum-exp (convexa)',
  n: 2,
  f: (x) => lseTerms(x).lse,
  grad: (x) => {
    const { p } = lseTerms(x);
    return [0, 1].map((j) => p.reduce((s, pi, i) => s + pi * LSE_A[i][j], 0));
  },
  hess: (x) => {
    const { p } = lseTerms(x);
    const g = [0, 1].map((j) => p.reduce((s, pi, i) => s + pi * LSE_A[i][j], 0));
    return [0, 1].map((j) => [0, 1].map((k) => p.reduce((s, pi, i) => s + pi * LSE_A[i][j] * LSE_A[i][k], 0) - g[j] * g[k]));
  },
  start: [-1.4, 1.1],
  minima: [[-Math.log(2) / 2, 0]],
  win: { x: [-2.6, 1.6], y: [-1.5, 1.5] },
  levels: [0.95, 1.0, 1.1, 1.3, 1.6, 2.0, 2.6, 3.4, 4.4, 5.6],
};

export const rosenbrock: Problem = {
  key: 'rosen',
  label: 'Rosenbrock (valle curvo)',
  n: 2,
  f: (x) => (1 - x[0]) ** 2 + 100 * (x[1] - x[0] * x[0]) ** 2,
  grad: (x) => [-2 * (1 - x[0]) - 400 * x[0] * (x[1] - x[0] * x[0]), 200 * (x[1] - x[0] * x[0])],
  hess: (x) => [
    [2 - 400 * x[1] + 1200 * x[0] * x[0], -400 * x[0]],
    [-400 * x[0], 200],
  ],
  start: [-1.2, 1],
  minima: [[1, 1]],
  win: { x: [-2, 2], y: [-0.8, 3] },
  levels: [0.5, 2, 5, 12, 30, 70, 150, 300, 600, 1200, 2400],
};

export const himmelblau: Problem = {
  key: 'himmel',
  label: 'Himmelblau (cuatro mínimos y sillas)',
  n: 2,
  f: (x) => (x[0] * x[0] + x[1] - 11) ** 2 + (x[0] + x[1] * x[1] - 7) ** 2,
  grad: (x) => {
    const a = x[0] * x[0] + x[1] - 11;
    const b = x[0] + x[1] * x[1] - 7;
    return [4 * x[0] * a + 2 * b, 2 * a + 4 * x[1] * b];
  },
  hess: (x) => {
    const a = x[0] * x[0] + x[1] - 11;
    const b = x[0] + x[1] * x[1] - 7;
    // ∂²f/∂x² = 4a + 8x² + 2 = 12x² + 4y − 42 y ∂²f/∂y² = 4b + 8y² + 2 = 12y² + 4x − 26
    return [
      [8 * x[0] * x[0] + 4 * a + 2, 4 * x[0] + 4 * x[1]],
      [4 * x[0] + 4 * x[1], 8 * x[1] * x[1] + 4 * b + 2],
    ];
  },
  start: [0.4, 0.2],
  minima: [
    [3, 2],
    [-2.805118, 3.131312],
    [-3.77931, -3.283186],
    [3.584428, -1.848126],
  ],
  win: { x: [-5, 5], y: [-5, 5] },
  levels: [2, 8, 20, 40, 70, 110, 160, 230, 320, 450],
};

/** Regresión logística regularizada con 24 ejemplos fijos en R^2 (Newton es aquí IRLS). */
function makeLogistic(): Problem {
  const next = mulberry32(11);
  const m = 24;
  const X: Vec[] = [];
  const y: number[] = [];
  const wTrue = [2.2, -1.4];
  for (let i = 0; i < m; i++) {
    const xi = [gauss(next), gauss(next)];
    const z = xi[0] * wTrue[0] + xi[1] * wTrue[1] + 0.6 * gauss(next);
    X.push(xi);
    y.push(z > 0 ? 1 : 0);
  }
  const lam = 0.02;
  const f = (w: Vec) => {
    let s = 0;
    for (let i = 0; i < m; i++) {
      const z = X[i][0] * w[0] + X[i][1] * w[1];
      s += softplus(z) - y[i] * z;
    }
    return s / m + 0.5 * lam * (w[0] * w[0] + w[1] * w[1]);
  };
  const grad = (w: Vec) => {
    const g = [lam * w[0], lam * w[1]];
    for (let i = 0; i < m; i++) {
      const z = X[i][0] * w[0] + X[i][1] * w[1];
      const r = sigmoid(z) - y[i];
      g[0] += (r * X[i][0]) / m;
      g[1] += (r * X[i][1]) / m;
    }
    return g;
  };
  const hess = (w: Vec) => {
    const H = [
      [lam, 0],
      [0, lam],
    ];
    for (let i = 0; i < m; i++) {
      const z = X[i][0] * w[0] + X[i][1] * w[1];
      const s = sigmoid(z);
      const q = (s * (1 - s)) / m;
      H[0][0] += q * X[i][0] * X[i][0];
      H[0][1] += q * X[i][0] * X[i][1];
      H[1][0] += q * X[i][1] * X[i][0];
      H[1][1] += q * X[i][1] * X[i][1];
    }
    return H;
  };
  return {
    key: 'logit',
    label: 'Regresión logística (IRLS)',
    n: 2,
    f,
    grad,
    hess,
    start: [0, 0],
    minima: [],
    win: { x: [-2, 8], y: [-6, 4] },
    levels: [],
  };
}
export const logistic: Problem = makeLogistic();

/** f(x) = sqrt(1 + x^2) en una variable: Newton puro converge si |x0| < 1 y diverge si |x0| > 1. */
export const sqrt1: Problem = {
  key: 'sqrt1',
  label: 'Una variable: √(1+x²)',
  n: 1,
  f: (x) => Math.sqrt(1 + x[0] * x[0]),
  grad: (x) => [x[0] / Math.sqrt(1 + x[0] * x[0])],
  hess: (x) => [[(1 + x[0] * x[0]) ** -1.5]],
  start: [0.8],
  minima: [[0]],
};

export const PROBLEMS: Problem[] = [lse, rosenbrock, himmelblau, logistic, sqrt1];

/** Problema reparametrizado g(y) = f(A y). Sus hessianos son A^T H(Ay) A. */
export function affineProblem(p: Problem, A: Mat): Problem {
  const At = transpose(A);
  return {
    ...p,
    key: `${p.key}-affine`,
    f: (y) => p.f(matVec(A, y)),
    grad: (y) => matVec(At, p.grad(matVec(A, y))),
    hess: (y) => matMul(matMul(At, p.hess(matVec(A, y))), A),
    start: [],
    minima: [],
  };
}

/* ------------------------------------------------------------------ */
/* Direcciones de Newton                                               */
/* ------------------------------------------------------------------ */

/**
 * Newton con corrección del hessiano (algoritmo 3.3 de Nocedal y Wright): intenta Cholesky de H + tau I,
 * duplicando tau hasta que lo consigue. Devuelve la dirección d = -(H + tau I)^{-1} g y el tau usado.
 */
export function modifiedNewton(H: Mat, g: Vec): { d: Vec; tau: number; lam2: number } {
  const n = H.length;
  const beta = 1e-3;
  const minDiag = Math.min(...H.map((row, i) => row[i]));
  let tau = minDiag > 0 ? 0 : -minDiag + beta;
  let L = chol(addDiag(H, tau));
  let guard = 0;
  while (!L && guard++ < 80) {
    tau = Math.max(2 * tau, beta);
    L = chol(addDiag(H, tau));
  }
  if (!L) return { d: scale(g, -1), tau: Infinity, lam2: dot(g, g) };
  const d = cholSolve(L, scale(g, -1));
  void n;
  return { d, tau, lam2: -dot(g, d) };
}

/* ------------------------------------------------------------------ */
/* Región de confianza                                                 */
/* ------------------------------------------------------------------ */

const m2 = (g: Vec, B: Mat, p: Vec) => dot(g, p) + 0.5 * dot(p, matVec(B, p));

/** Valor del modelo cuadrático (sin término constante) en p. */
export const modelValue = m2;

export interface TrSolution {
  p: V2;
  /** multiplicador de la restricción */
  lambda: number;
  /** true si el minimizador sin restricción cabe en la región */
  interior: boolean;
  hard: boolean;
}

/** Solución exacta de min g·p + ½ p·B·p  s.a. ‖p‖ ≤ Δ en 2D (condiciones de Moré y Sorensen, con caso difícil). */
export function trExact(g: V2, B: Mat, delta: number): TrSolution {
  const { vals, vecs } = eigSym2(B);
  const gi: V2 = [dot(g, vecs[0]), dot(g, vecs[1])];
  const build = (lam: number): V2 => {
    const out: V2 = [0, 0];
    for (let i = 0; i < 2; i++) {
      const den = vals[i] + lam;
      if (Math.abs(gi[i]) < 1e-15 * (1 + Math.abs(g[0]) + Math.abs(g[1])) && Math.abs(den) < 1e-12) continue;
      const c = -gi[i] / den;
      out[0] += c * vecs[i][0];
      out[1] += c * vecs[i][1];
    }
    return out;
  };
  const lamLo = Math.max(0, -vals[0]);
  // interior
  if (vals[0] > 0) {
    const p0 = build(0);
    if (Math.hypot(p0[0], p0[1]) <= delta) return { p: p0, lambda: 0, interior: true, hard: false };
  }
  // caso difícil: g ortogonal al autovector del menor autovalor (negativo) y la parte restante cabe en la región
  const gNorm = Math.hypot(g[0], g[1]);
  if (vals[0] <= 0 && Math.abs(gi[0]) <= 1e-12 * (gNorm + 1e-300)) {
    const rest = -gi[1] / (vals[1] - vals[0]);
    if (vals[1] - vals[0] > 1e-14 && Math.abs(rest) < delta) {
      const tau = Math.sqrt(delta * delta - rest * rest);
      const p: V2 = [rest * vecs[1][0] + tau * vecs[0][0], rest * vecs[1][1] + tau * vecs[0][1]];
      return { p, lambda: -vals[0], interior: false, hard: true };
    }
  }
  // secular: ‖p(λ)‖ = Δ, con ‖p(λ)‖ decreciente en (lamLo, ∞)
  let lo = lamLo + 1e-14 * (1 + Math.abs(vals[0]));
  let hi = Math.max(lo * 2, gNorm / delta - vals[0] + 1e-12);
  const nrm = (lam: number) => {
    const p = build(lam);
    return Math.hypot(p[0], p[1]);
  };
  let guard = 0;
  while (nrm(hi) > delta && guard++ < 200) hi *= 2;
  for (let it = 0; it < 200; it++) {
    const mid = 0.5 * (lo + hi);
    if (nrm(mid) > delta) lo = mid;
    else hi = mid;
    if (hi - lo <= 1e-15 * Math.max(1, hi)) break;
  }
  const lam = 0.5 * (lo + hi);
  return { p: build(lam), lambda: lam, interior: false, hard: false };
}

/** Punto de Cauchy: minimizador del modelo sobre el segmento -t g con ‖t g‖ ≤ Δ. */
export function cauchyPoint(g: V2, B: Mat, delta: number): V2 {
  const gn = Math.hypot(g[0], g[1]);
  if (gn < 1e-300) return [0, 0];
  const gBg = dot(g, matVec(B, g));
  const tau = gBg <= 0 ? 1 : Math.min((gn * gn * gn) / (delta * gBg), 1);
  const s = (-tau * delta) / gn;
  return [s * g[0], s * g[1]];
}

export interface Dogleg {
  p: V2;
  /** punto de Cauchy sin acotar (mínimo del modelo a lo largo de -g) */
  pU: V2;
  /** paso de Newton completo */
  pB: V2;
  /** 'newton': ‖pB‖ ≤ Δ; 'cauchy': la región corta antes de pU; 'dogleg': tramo recto entre pU y pB */
  regime: 'newton' | 'cauchy' | 'dogleg';
}

/** Dogleg para B definida positiva (null si no lo es). */
export function dogleg(g: V2, B: Mat, delta: number): Dogleg | null {
  if (!(B[0][0] > 0 && B[0][0] * B[1][1] - B[0][1] * B[1][0] > 0)) return null;
  const Bi = inv2(B);
  if (!Bi) return null;
  const gBg = dot(g, matVec(B, g));
  const gg = dot(g, g);
  const pB = scale(matVec(Bi, g), -1) as V2;
  const pU = scale(g, -gg / gBg) as V2;
  const nB = Math.hypot(pB[0], pB[1]);
  const nU = Math.hypot(pU[0], pU[1]);
  if (nB <= delta) return { p: pB, pU, pB, regime: 'newton' };
  if (nU >= delta) {
    const s = -delta / Math.hypot(g[0], g[1]);
    return { p: [s * g[0], s * g[1]], pU, pB, regime: 'cauchy' };
  }
  // ‖pU + s (pB - pU)‖ = Δ con s en [0, 1]
  const d: V2 = [pB[0] - pU[0], pB[1] - pU[1]];
  const a = dot(d, d);
  const b = 2 * dot(pU, d);
  const c = dot(pU, pU) - delta * delta;
  const s = (-b + Math.sqrt(Math.max(b * b - 4 * a * c, 0))) / (2 * a);
  return { p: [pU[0] + s * d[0], pU[1] + s * d[1]], pU, pB, regime: 'dogleg' };
}

export type TrSolver = 'exact' | 'dogleg' | 'cauchy';

export interface TrTrial {
  p: V2;
  pred: number;
  actual: number;
  rho: number;
  regime: string;
  lambda?: number;
}

/** Calcula el paso propuesto por el subproblema, la reducción predicha y la real, y su cociente ρ. */
export function trTrial(prob: Problem, x: V2, delta: number, solver: TrSolver): TrTrial {
  const g = prob.grad(x) as V2;
  const B = prob.hess(x);
  let p: V2;
  let regime: string;
  let lambda: number | undefined;
  if (solver === 'exact') {
    const s = trExact(g, B, delta);
    p = s.p;
    lambda = s.lambda;
    regime = s.interior ? 'interior (paso de Newton)' : s.hard ? 'frontera, caso difícil' : 'frontera';
  } else if (solver === 'dogleg') {
    const dl = dogleg(g, B, delta);
    if (dl) {
      p = dl.p;
      regime = dl.regime === 'newton' ? 'paso de Newton' : dl.regime === 'cauchy' ? 'sobre -g (corta antes de pU)' : 'tramo pU → pB';
    } else {
      p = cauchyPoint(g, B, delta);
      regime = 'Cauchy (B no es definida positiva)';
    }
  } else {
    p = cauchyPoint(g, B, delta);
    regime = 'Cauchy';
  }
  const pred = -m2(g, B, p);
  const f0 = prob.f(x);
  const actual = f0 - prob.f([x[0] + p[0], x[1] + p[1]]);
  // si la reducción prometida está por debajo de la precisión de la resta f(x) − f(x + p), ρ solo sería ruido
  // (rechazaría pasos perfectos y encogería el radio sin motivo): se toma ρ = 1, como en Levenberg-Marquardt
  const rho = pred > 1e-300 ? (pred < 1e-12 * Math.max(1, Math.abs(f0)) ? 1 : actual / pred) : actual >= 0 ? 1 : -1;
  return { p, pred, actual, rho, regime, lambda };
}

/* ------------------------------------------------------------------ */
/* Bucles de optimización                                              */
/* ------------------------------------------------------------------ */

export type Method = 'pure' | 'damped' | 'trust' | 'gd';

export interface Step {
  x: Vec;
  f: number;
  g: Vec;
  gnorm: number;
  /** autovalor mínimo del hessiano en x */
  minEig: number;
  /** decremento de Newton al cuadrado g^T (H + tau I)^{-1} g (negativo si H es indefinida y el paso es de Newton puro) */
  lam2: number;
  /** corrección tau del hessiano (0 si no hizo falta) */
  tau: number;
  /** longitud de paso aceptada (retroceso); 1 en Newton puro */
  t: number;
  /** desplazamiento aplicado de x_k a x_{k+1} (cero en el último iterado o si se rechaza el paso) */
  p: Vec;
  /** región de confianza: radio usado, cociente ρ y si se aceptó */
  delta?: number;
  rho?: number;
  accepted?: boolean;
  regime?: string;
  /** evaluaciones de f acumuladas */
  nf: number;
}

export interface Run {
  steps: Step[];
  status: 'converged' | 'maxiter' | 'diverged' | 'stalled';
}

export interface RunOpts {
  maxIter: number;
  tol?: number;
  /** Armijo */
  alpha?: number;
  beta?: number;
  /** región de confianza */
  delta0?: number;
  deltaMax?: number;
  eta?: number;
  solver?: TrSolver;
}

export function runMethod(prob: Problem, method: Method, x0: Vec, o: RunOpts): Run {
  const tol = o.tol ?? 1e-10;
  const alpha = o.alpha ?? 1e-4;
  const beta = o.beta ?? 0.5;
  const eta = o.eta ?? 0.1;
  const deltaMax = o.deltaMax ?? 10;
  let delta = o.delta0 ?? 1;
  let x = [...x0];
  const steps: Step[] = [];
  let nf = 0;
  const zero = new Array(x.length).fill(0);
  for (let k = 0; k <= o.maxIter; k++) {
    const f = prob.f(x);
    nf++;
    const g = prob.grad(x);
    const H = prob.hess(x);
    const gn = norm(g);
    const base: Step = { x: [...x], f, g, gnorm: gn, minEig: minEig(H), lam2: 0, tau: 0, t: 1, p: zero, nf };
    if (!Number.isFinite(f) || !g.every(Number.isFinite) || norm(x) > 1e6) {
      steps.push(base);
      return { steps, status: 'diverged' };
    }
    if (gn < tol) {
      const nd = modifiedNewton(H, g);
      base.lam2 = nd.lam2;
      steps.push(base);
      return { steps, status: 'converged' };
    }
    if (k === o.maxIter) {
      steps.push(base);
      return { steps, status: 'maxiter' };
    }
    if (method === 'pure') {
      const d = solveGeneral(H, scale(g, -1));
      if (!d) {
        steps.push(base);
        return { steps, status: 'stalled' };
      }
      base.lam2 = -dot(g, d);
      base.p = d;
      steps.push(base);
      x = add(x, d);
    } else if (method === 'damped') {
      const { d, tau, lam2 } = modifiedNewton(H, g);
      base.lam2 = lam2;
      base.tau = tau;
      const slope = dot(g, d);
      let t = 1;
      let ok = false;
      for (let i = 0; i < 60; i++) {
        const xn = add(x, scale(d, t));
        const fn = prob.f(xn);
        nf++;
        if (fn <= f + alpha * t * slope + 1e-15 * Math.max(1, Math.abs(f))) {
          ok = true;
          break;
        }
        t *= beta;
      }
      if (!ok) {
        steps.push(base);
        return { steps, status: 'stalled' };
      }
      base.t = t;
      base.p = scale(d, t);
      base.nf = nf;
      steps.push(base);
      x = add(x, base.p);
    } else if (method === 'gd') {
      const d = scale(g, -1);
      const slope = dot(g, d);
      let t = 1;
      let ok = false;
      for (let i = 0; i < 60; i++) {
        const xn = add(x, scale(d, t));
        const fn = prob.f(xn);
        nf++;
        if (fn <= f + alpha * t * slope + 1e-15 * Math.max(1, Math.abs(f))) {
          ok = true;
          break;
        }
        t *= beta;
      }
      if (!ok) {
        steps.push(base);
        return { steps, status: 'stalled' };
      }
      base.t = t;
      base.p = scale(d, t);
      base.nf = nf;
      steps.push(base);
      x = add(x, base.p);
    } else {
      // región de confianza (solo 2D)
      const nd = modifiedNewton(H, g);
      base.lam2 = nd.lam2;
      const tr = trTrial(prob, x as V2, delta, o.solver ?? 'exact');
      nf++;
      base.delta = delta;
      base.rho = tr.rho;
      base.regime = tr.regime;
      const pn = Math.hypot(tr.p[0], tr.p[1]);
      const accepted = tr.rho > eta;
      base.accepted = accepted;
      base.p = accepted ? [...tr.p] : zero;
      base.nf = nf;
      steps.push(base);
      if (tr.rho < 0.25) delta = delta / 4;
      else if (tr.rho > 0.75 && pn >= delta * (1 - 1e-9)) delta = Math.min(2 * delta, deltaMax);
      if (accepted) x = add(x, tr.p);
      if (delta < 1e-14) {
        const f2 = prob.f(x);
        steps.push({ ...base, x: [...x], f: f2, p: zero, delta, rho: undefined, accepted: undefined });
        return { steps, status: 'stalled' };
      }
    }
  }
  return { steps, status: 'maxiter' };
}

/** Mínimo de referencia por Newton amortiguado, en doble precisión. */
export function refMinimum(prob: Problem, x0?: Vec): Vec {
  if (prob.minima.length === 1) return prob.minima[0];
  const run = runMethod(prob, 'damped', x0 ?? prob.start, { maxIter: 200, tol: 1e-14, alpha: 1e-4 });
  return run.steps[run.steps.length - 1].x;
}

/** Cifras decimales correctas de x respecto de xStar: -log10 ‖x − x*‖, acotadas a 16. */
export function digits(x: Vec, xStar: Vec): number {
  const e = norm(sub(x, xStar));
  if (!(e > 1e-14)) return 16;
  return Math.max(0, Math.min(16, -Math.log10(e)));
}

/* ------------------------------------------------------------------ */
/* Mínimos cuadrados no lineales: Gauss-Newton y Levenberg-Marquardt   */
/* ------------------------------------------------------------------ */

export interface FitModel {
  key: 'exp' | 'mm';
  label: string;
  names: [string, string];
  /** texto TeX del modelo */
  tex: string;
  value: (t: number, x: V2) => number;
  d1: (t: number, x: V2) => V2;
  /** derivadas segundas [∂aa, ∂ab, ∂bb] */
  d2: (t: number, x: V2) => [number, number, number];
  xTrue: V2;
  t: number[];
  win: { x: V2; y: V2 };
  starts: V2[];
}

const T_GRID = Array.from({ length: 12 }, (_, i) => 0.3 + (i * (4.5 - 0.3)) / 11);

export const FIT_MODELS: Record<'exp' | 'mm', FitModel> = {
  exp: {
    key: 'exp',
    label: 'Exponencial',
    names: ['a', 'b'],
    tex: 'y = a\\,e^{-b t}',
    value: (t, x) => x[0] * Math.exp(-x[1] * t),
    d1: (t, x) => {
      const e = Math.exp(-x[1] * t);
      return [e, -x[0] * t * e];
    },
    d2: (t, x) => {
      const e = Math.exp(-x[1] * t);
      return [0, -t * e, x[0] * t * t * e];
    },
    xTrue: [2, 0.6],
    t: T_GRID,
    win: { x: [0, 4], y: [-0.5, 3.5] },
    starts: [
      [1, 2],
      [3, 0.1],
    ],
  },
  mm: {
    key: 'mm',
    label: 'Michaelis-Menten',
    names: ['V', 'K'],
    tex: 'y = \\dfrac{V t}{K + t}',
    value: (t, x) => (x[0] * t) / (x[1] + t),
    d1: (t, x) => [t / (x[1] + t), (-x[0] * t) / (x[1] + t) ** 2],
    d2: (t, x) => [0, -t / (x[1] + t) ** 2, (2 * x[0] * t) / (x[1] + t) ** 3],
    xTrue: [1, 1],
    t: T_GRID,
    win: { x: [0, 3.5], y: [0, 6] },
    starts: [
      [0.5, 3],
      [2, 0.2],
    ],
  },
};

export interface Fit {
  model: FitModel;
  sigma: number;
  y: number[];
  r: (x: V2) => Vec;
  J: (x: V2) => Mat;
  cost: (x: V2) => number;
  grad: (x: V2) => V2;
  /** S(x) = Σ r_i ∇² r_i: el término que Gauss-Newton ignora */
  S: (x: V2) => Mat;
}

export function makeFit(key: 'exp' | 'mm', sigma: number): Fit {
  const model = FIT_MODELS[key];
  const next = mulberry32(key === 'exp' ? 101 : 202);
  const z = model.t.map(() => gauss(next));
  const y = model.t.map((t, i) => model.value(t, model.xTrue) + sigma * z[i]);
  const r = (x: V2) => model.t.map((t, i) => model.value(t, x) - y[i]);
  const J = (x: V2): Mat => model.t.map((t) => [...model.d1(t, x)]);
  const cost = (x: V2) => {
    const rr = r(x);
    return 0.5 * dot(rr, rr);
  };
  const grad = (x: V2): V2 => {
    const rr = r(x);
    const Jx = J(x);
    return [0, 1].map((j) => Jx.reduce((s, row, i) => s + row[j] * rr[i], 0)) as V2;
  };
  const S = (x: V2): Mat => {
    const rr = r(x);
    const out = [
      [0, 0],
      [0, 0],
    ];
    model.t.forEach((t, i) => {
      const [aa, ab, bb] = model.d2(t, x);
      out[0][0] += rr[i] * aa;
      out[0][1] += rr[i] * ab;
      out[1][0] += rr[i] * ab;
      out[1][1] += rr[i] * bb;
    });
    return out;
  };
  return { model, sigma, y, r, J, cost, grad, S };
}

export interface FitStep {
  x: V2;
  cost: number;
  gnorm: number;
  /** parámetro de amortiguamiento μ (solo LM) */
  mu: number;
  /** cociente de ganancia ρ del paso aceptado (solo LM) */
  rho: number;
  /** intentos rechazados antes de aceptar este paso (solo LM) */
  rejected: number;
}

export interface FitRun {
  steps: FitStep[];
  status: 'converged' | 'maxiter' | 'diverged' | 'singular';
}

const JtJ = (Jx: Mat): Mat => matMul(transpose(Jx), Jx);

/** Gauss-Newton puro: p = −(JᵀJ)⁻¹ Jᵀ r, sin búsqueda lineal ni amortiguamiento. */
export function runGaussNewton(fit: Fit, x0: V2, maxIter: number): FitRun {
  let x: V2 = [...x0];
  const steps: FitStep[] = [];
  for (let k = 0; k <= maxIter; k++) {
    const c = fit.cost(x);
    const g = fit.grad(x);
    const gn = Math.hypot(g[0], g[1]);
    steps.push({ x: [...x], cost: c, gnorm: gn, mu: 0, rho: NaN, rejected: 0 });
    if (!Number.isFinite(c) || Math.abs(x[0]) > 1e6 || Math.abs(x[1]) > 1e6) return { steps, status: 'diverged' };
    if (gn < 1e-11) return { steps, status: 'converged' };
    if (k === maxIter) break;
    const p = solveGeneral(JtJ(fit.J(x)), [-g[0], -g[1]]);
    if (!p) return { steps, status: 'singular' };
    x = [x[0] + p[0], x[1] + p[1]];
  }
  return { steps, status: 'maxiter' };
}

export interface LmOpts {
  mu0Factor: number;
  /** 'identity': Levenberg (D = I); 'diag': Marquardt (D = diag(JᵀJ)) */
  damping: 'identity' | 'diag';
}

/** Levenberg-Marquardt con la actualización de μ de Nielsen (1999). */
export function runLM(fit: Fit, x0: V2, maxIter: number, o: LmOpts): FitRun {
  let x: V2 = [...x0];
  const steps: FitStep[] = [];
  let mu = -1;
  let nu = 2;
  for (let k = 0; k <= maxIter; k++) {
    const rr = fit.r(x);
    const c = 0.5 * dot(rr, rr);
    const Jx = fit.J(x);
    const A = JtJ(Jx);
    const g = fit.grad(x);
    const gn = Math.hypot(g[0], g[1]);
    if (mu < 0) mu = o.mu0Factor * Math.max(A[0][0], A[1][1]);
    const last = steps.length > 0 ? steps[steps.length - 1] : null;
    steps.push({ x: [...x], cost: c, gnorm: gn, mu, rho: last ? last.rho : NaN, rejected: last ? last.rejected : 0 });
    if (!Number.isFinite(c)) return { steps, status: 'diverged' };
    if (gn < 1e-11) return { steps, status: 'converged' };
    if (k === maxIter) break;
    let accepted = false;
    let rejected = 0;
    for (let tries = 0; tries < 40; tries++) {
      const D = o.damping === 'diag' ? [Math.max(A[0][0], 1e-12), Math.max(A[1][1], 1e-12)] : [1, 1];
      const M: Mat = [
        [A[0][0] + mu * D[0], A[0][1]],
        [A[1][0], A[1][1] + mu * D[1]],
      ];
      const p = solveGeneral(M, [-g[0], -g[1]]);
      if (!p) break;
      const xn: V2 = [x[0] + p[0], x[1] + p[1]];
      const cn = fit.cost(xn);
      const pred = 0.5 * (mu * (D[0] * p[0] * p[0] + D[1] * p[1] * p[1]) - (g[0] * p[0] + g[1] * p[1]));
      if (pred < 1e-300 || Math.hypot(p[0], p[1]) < 1e-15 * (1 + Math.hypot(x[0], x[1]))) {
        return { steps, status: 'converged' };
      }
      // si la reducción prometida está por debajo de la precisión de la resta, ρ solo sería ruido: se toma ρ = 1
      const rho = pred < 1e-12 * c ? 1 : (c - cn) / pred;
      if (rho > 0 && Number.isFinite(cn)) {
        x = xn;
        mu *= Math.max(1 / 3, 1 - (2 * rho - 1) ** 3);
        nu = 2;
        accepted = true;
        // el siguiente paso de la lista recibe ρ y los rechazos de este
        steps[steps.length - 1].rho = rho;
        steps[steps.length - 1].rejected = rejected;
        break;
      }
      mu *= nu;
      nu *= 2;
      rejected++;
    }
    if (!accepted) return { steps, status: 'singular' };
  }
  return { steps, status: 'maxiter' };
}

/** Minimizador local de referencia (LM muy ajustado desde xTrue). */
export function fitReference(fit: Fit): V2 {
  const run = runLM(fit, fit.model.xTrue, 400, { mu0Factor: 1e-3, damping: 'identity' });
  let x: V2 = run.steps[run.steps.length - 1].x;
  // pulido con Newton completo (JᵀJ + S): lleva el error a precisión de máquina
  for (let i = 0; i < 6; i++) {
    const g = fit.grad(x);
    const S = fit.S(x);
    const A = JtJ(fit.J(x));
    const H: Mat = [
      [A[0][0] + S[0][0], A[0][1] + S[0][1]],
      [A[1][0] + S[1][0], A[1][1] + S[1][1]],
    ];
    const d = solveGeneral(H, [-g[0], -g[1]]);
    if (!d) break;
    const xn: V2 = [x[0] + d[0], x[1] + d[1]];
    const gn = fit.grad(xn);
    if (Math.hypot(gn[0], gn[1]) >= Math.hypot(g[0], g[1])) break;
    x = xn;
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Modelo cuadrático local y formato                                   */
/* ------------------------------------------------------------------ */

export interface QuadModel {
  f: number;
  g: V2;
  H: Mat;
  vals: V2;
  kind: 'min' | 'saddle' | 'max';
  /** punto estacionario del modelo x − H⁻¹ g (null si H es singular) */
  stationary: V2 | null;
  /** valor del modelo en el punto estacionario */
  ms: number;
}

/** Modelo de Taylor de segundo orden de prob en x (2D). */
export function quadModel(prob: Problem, x: V2): QuadModel {
  const g = prob.grad(x) as V2;
  const H = prob.hess(x);
  const f = prob.f(x);
  const { vals } = eigSym2(H);
  const kind = vals[0] > 1e-12 ? 'min' : vals[1] < -1e-12 ? 'max' : 'saddle';
  const d = solveGeneral(H, [-g[0], -g[1]]);
  const stationary: V2 | null = d && Math.abs(vals[0]) > 1e-12 && Math.abs(vals[1]) > 1e-12 ? [x[0] + d[0], x[1] + d[1]] : null;
  const ms = d && stationary ? f + 0.5 * dot(g, d) : f;
  return { f, g, H, vals, kind, stationary, ms };
}

/** Número compacto con signo menos tipográfico: notación científica fuera de [1e-3, 1e4). */
export function fnum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '+∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  let s: string;
  if (a === 0) s = '0';
  else if (a >= 1e4 || a < 1e-3) s = x.toExponential(Math.max(0, digits - 1)).replace('e+', 'e');
  else s = String(Number(x.toPrecision(digits)));
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Radio espectral de (JᵀJ)⁻¹ S en x: la tasa lineal asintótica de Gauss-Newton. */
export function gnRate(fit: Fit, x: V2): number {
  const A = JtJ(fit.J(x));
  const Ai = inv2(A);
  if (!Ai) return Infinity;
  return spectralRadius2(matMul(Ai, fit.S(x)));
}
