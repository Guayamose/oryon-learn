// Utilidades numéricas de los interactivos de m11-l05 (lasso, descenso por coordenadas y elastic net).
import { rng } from '@/widgets/kit';

/** Umbral suave S(z, t) = sign(z) (|z| − t)₊. */
export const soft = (z: number, t: number) => Math.sign(z) * Math.max(Math.abs(z) - t, 0);

/** Resuelve A x = b (A pequeña, simétrica definida positiva) por eliminación gaussiana con pivoteo parcial. */
export function solveSmall(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let k = 0; k < n; k++) {
    let piv = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[piv][k])) piv = i;
    [M[k], M[piv]] = [M[piv], M[k]];
    const d = M[k][k];
    for (let i = k + 1; i < n; i++) {
      const f = M[i][k] / d;
      for (let j = k; j <= n; j++) M[i][j] -= f * M[k][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

/**
 * Minimizador exacto de  ½ βᵀCβ − cᵀβ + λα‖β‖₁ + λ(1−α)/2 ‖β‖²  para p ≤ 3 (C definida positiva).
 * Con C = XᵀX/n y c = Xᵀy/n es la elastic net (lasso si α = 1) en la escala de glmnet.
 * Se enumeran los conjuntos activos y sus signos y se devuelve el único que cumple las condiciones de optimalidad
 * (la solución es única porque el objetivo es estrictamente convexo).
 */
export function enetSmall(C: number[][], c: number[], lam: number, alpha: number): number[] {
  const p = c.length;
  const l1 = lam * alpha;
  const l2 = lam * (1 - alpha);
  const tol = 1e-10 * Math.max(1, lam);
  let best: number[] | null = null;
  let bestViol = Infinity;
  for (let mask = 0; mask < 1 << p; mask++) {
    const act: number[] = [];
    for (let j = 0; j < p; j++) if (mask & (1 << j)) act.push(j);
    const nS = 1 << act.length;
    for (let sm = 0; sm < nS; sm++) {
      const s = act.map((_, k) => (sm & (1 << k) ? -1 : 1));
      const beta = new Array(p).fill(0);
      if (act.length) {
        const A = act.map((i) => act.map((j) => C[i][j] + (i === j ? l2 : 0)));
        const rhs = act.map((i, k) => c[i] - l1 * s[k]);
        const bA = solveSmall(A, rhs);
        if (bA.some((v, k) => v * s[k] <= 0)) continue;
        act.forEach((j, k) => (beta[j] = bA[k]));
      }
      // violación de las condiciones de las variables inactivas: |c_j − (Cβ)_j| ≤ λα
      let viol = 0;
      for (let j = 0; j < p; j++) {
        if (act.includes(j)) continue;
        let g = c[j];
        for (let k = 0; k < p; k++) g -= C[j][k] * beta[k];
        viol = Math.max(viol, Math.abs(g) - l1);
      }
      if (viol <= tol) return beta;
      if (viol < bestViol) {
        bestViol = viol;
        best = beta;
      }
    }
  }
  return best ?? new Array(p).fill(0);
}

/** Penalización de la elastic net en la escala de glmnet: α‖β‖₁ + (1−α)/2 ‖β‖². */
export const enetPenalty = (beta: number[], alpha: number) => {
  let l1 = 0;
  let l2 = 0;
  for (const b of beta) {
    l1 += Math.abs(b);
    l2 += b * b;
  }
  return alpha * l1 + ((1 - alpha) / 2) * l2;
};

/**
 * Forma restringida en 2D:  min ½(β − b)ᵀR(β − b)  sujeto a  P_α(β) ≤ P_α((t, 0)), es decir, la bola de la
 * penalización que corta los ejes en ±t. Se busca por bisección el λ de la forma penalizada que da P_α(β̂_λ) igual
 * al nivel (P_α(β̂_λ) es no creciente en λ). Devuelve también ese λ (0 si la restricción no actúa).
 */
export function constrained2(rho: number, b: [number, number], t: number, alpha: number) {
  const C = [
    [1, rho],
    [rho, 1],
  ];
  const c = [b[0] + rho * b[1], rho * b[0] + b[1]];
  const level = alpha * t + ((1 - alpha) / 2) * t * t;
  if (enetPenalty(b, alpha) <= level) return { beta: [b[0], b[1]] as [number, number], lam: 0 };
  let lo = -9;
  let hi = 3;
  for (let k = 0; k < 70; k++) {
    const mid = (lo + hi) / 2;
    const be = enetSmall(C, c, 10 ** mid, alpha);
    if (enetPenalty(be, alpha) > level) lo = mid;
    else hi = mid;
  }
  const lam = 10 ** hi;
  const be = enetSmall(C, c, lam, alpha);
  return { beta: [be[0], be[1]] as [number, number], lam };
}

/** Radio de la frontera de la bola P_α(β) ≤ P_α((t, 0)) en la dirección θ. */
export function ballRadius(theta: number, t: number, alpha: number) {
  const m = Math.abs(Math.cos(theta)) + Math.abs(Math.sin(theta));
  const level = alpha * t + ((1 - alpha) / 2) * t * t;
  if (alpha >= 1 - 1e-9) return level / m;
  const a = (1 - alpha) / 2;
  return (-alpha * m + Math.sqrt(alpha * alpha * m * m + 4 * a * level)) / (2 * a);
}

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** Φ(x) con la aproximación de erf de Abramowitz y Stegun 7.1.26 (error < 1.5e−7). */
export function Phi(x: number) {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/**
 * Riesgo cuadrático E[(δ(Z) − θ)²] con Z ~ N(θ, 1), en forma cerrada para las tres reglas del caso ortonormal.
 * hard: δ(z) = z·1{|z| > λ};  soft: δ(z) = S(z, λ);  ridge: δ(z) = z/(1 + λ).
 */
export function riskHard(theta: number, lam: number) {
  // E[(Z−θ)² 1{|Z|>λ}] + θ² P(|Z| ≤ λ), con W = Z − θ ~ N(0,1)
  const a = -lam - theta; // W < a  ⇔  Z < −λ
  const b = lam - theta; // W > b  ⇔  Z > λ
  // E[W² 1{W<a}] = Φ(a) − aφ(a);  E[W² 1{W>b}] = 1 − Φ(b) + bφ(b)
  const tail = Phi(a) - a * phi(a) + (1 - Phi(b)) + b * phi(b);
  const mid = Phi(b) - Phi(a);
  return tail + theta * theta * mid;
}

export function riskSoft(theta: number, lam: number) {
  // fórmula de Donoho y Johnstone (1994) para el umbral suave con ruido unitario
  return (
    1 +
    lam * lam +
    (theta * theta - lam * lam - 1) * (Phi(lam - theta) - Phi(-lam - theta)) -
    (lam - theta) * phi(lam + theta) -
    (lam + theta) * phi(lam - theta)
  );
}

export const riskRidge = (theta: number, lam: number) => (1 + lam * lam * theta * theta) / ((1 + lam) * (1 + lam));

/* ------------------------------------------------------------------ */
/* Datos sintéticos y caminos por descenso por coordenadas              */
/* ------------------------------------------------------------------ */

export interface Problem {
  X: Float64Array[]; // columnas estandarizadas (media 0, ‖x_j‖² = n)
  y: Float64Array; // centrada
  n: number;
  p: number;
}

/**
 * Modelo de la figura de caminos con un grupo correlacionado: n = 100, p = 8.
 * x₁, x₂, x₃ = √ρ·z + √(1−ρ)·e_j (correlación ρ entre ellas); x₄ … x₈ independientes N(0, 1).
 * y = x₁ + x₂ + x₃ + 1.5 x₄ − x₅ + 1.5 ε, con ε ~ N(0, 1). Columnas estandarizadas e y centrada.
 */
export const GROUP_BETA = [1, 1, 1, 1.5, -1, 0, 0, 0];
export function groupProblem(rho: number, seed: number, n = 100): Problem {
  const g = rng(1000 + seed);
  const p = 8;
  const X = Array.from({ length: p }, () => new Float64Array(n));
  const y = new Float64Array(n);
  const sr = Math.sqrt(rho);
  const se = Math.sqrt(1 - rho);
  for (let i = 0; i < n; i++) {
    const z = g.normal();
    for (let j = 0; j < p; j++) {
      const e = g.normal();
      X[j][i] = j < 3 ? sr * z + se * e : e;
    }
    let s = 1.5 * g.normal();
    for (let j = 0; j < p; j++) s += GROUP_BETA[j] * X[j][i];
    y[i] = s;
  }
  return standardize(X, y);
}

export function standardize(X: Float64Array[], y: Float64Array): Problem {
  const n = y.length;
  const p = X.length;
  for (const col of X) {
    let m = 0;
    for (let i = 0; i < n; i++) m += col[i];
    m /= n;
    let v = 0;
    for (let i = 0; i < n; i++) v += (col[i] - m) ** 2;
    const sd = Math.sqrt(v / n) || 1;
    for (let i = 0; i < n; i++) col[i] = (col[i] - m) / sd;
  }
  let my = 0;
  for (let i = 0; i < n; i++) my += y[i];
  my /= n;
  for (let i = 0; i < n; i++) y[i] -= my;
  return { X, y, n, p };
}

/** λ_max de la elastic net: max_j |x_jᵀy|/(nα). */
export function lambdaMax(P: Problem, alpha: number) {
  let m = 0;
  for (const col of P.X) {
    let s = 0;
    for (let i = 0; i < P.n; i++) s += col[i] * P.y[i];
    m = Math.max(m, Math.abs(s) / P.n);
  }
  return m / alpha;
}

/**
 * Camino de la elastic net por descenso por coordenadas cíclico con residuo incremental y arranque en caliente,
 * sobre la rejilla λ_k = λ_max(α)·10^(−3k/(K−1)). Con columnas estandarizadas, la actualización es
 * β_j ← S(c_j, λα)/(1 + λ(1−α)), con c_j = x_jᵀr/n + β_j la correlación parcial.
 */
export function enetPath(P: Problem, alpha: number, K = 60, decades = 3, tol = 1e-7) {
  const { X, y, n, p } = P;
  const lmax = lambdaMax(P, alpha);
  const lams = Array.from({ length: K }, (_, k) => lmax * 10 ** ((-decades * k) / (K - 1)));
  const beta = new Float64Array(p);
  const r = Float64Array.from(y);
  const coefs: number[][] = [];
  for (const lam of lams) {
    for (let pass = 0; pass < 2000; pass++) {
      let dmax = 0;
      for (let j = 0; j < p; j++) {
        const col = X[j];
        let s = 0;
        for (let i = 0; i < n; i++) s += col[i] * r[i];
        const cj = s / n + beta[j];
        const nb = soft(cj, lam * alpha) / (1 + lam * (1 - alpha));
        const d = nb - beta[j];
        if (d !== 0) {
          for (let i = 0; i < n; i++) r[i] -= d * col[i];
          beta[j] = nb;
          dmax = Math.max(dmax, Math.abs(d));
        }
      }
      if (dmax < tol) break;
    }
    coefs.push(Array.from(beta));
  }
  return { lams, lmax, coefs };
}

/* ------------------------------------------------------------------ */
/* Ejemplo de la condición de irrepresentabilidad                        */
/* ------------------------------------------------------------------ */

/** C = XᵀX/n poblacional del ejemplo: x₁ ⟂ x₂, corr(x₃, x₁) = corr(x₃, x₂) = ρ. */
export const irrepC = (rho: number) => [
  [1, 0, rho],
  [0, 1, rho],
  [rho, rho, 1],
];

/** Factor de Cholesky inferior de una 3×3 definida positiva. */
export function chol3(C: number[][]) {
  const L = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j <= i; j++) {
      let s = C[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
    }
  return L;
}
