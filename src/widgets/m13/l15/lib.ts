/*
  Utilidades numéricas de m13-l15 (regularización implícita). Funciones puras, sin dependencias del kit,
  para poder comprobarlas fuera del navegador:
  - álgebra densa pequeña (Cholesky, mínima norma),
  - margen máximo homogéneo en 2D y descenso por gradiente sobre la logística,
  - redes lineales diagonales: GD sobre w = u⊙u − v⊙v, minimizador de Q_α (Woodworth et al., 2020) y
    persecución de bases (mínima norma ℓ1) por ADMM,
  - dos SGD acoplados sobre muestras que difieren en un ejemplo (Hardt, Recht y Singer, 2016).
*/

export type V2 = [number, number];

/* ------------------------------------------------------------------ */
/* Álgebra                                                             */
/* ------------------------------------------------------------------ */

/** Resuelve A x = b con A simétrica definida positiva (Cholesky). A se pasa por filas. */
export function cholSolve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const L: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) L[i][i] = Math.sqrt(Math.max(s, 1e-300));
      else L[i][j] = s / L[j][j];
    }
  }
  const z = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * z[k];
    z[i] = s / L[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
export const norm = (a: ArrayLike<number>) => Math.sqrt(dot(a, a));
export const norm1 = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i]);
  return s;
};
export const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
};

/** Ángulo en grados entre dos vectores de R². */
export function angleDeg(a: V2, b: V2): number {
  const c = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

/** Interpolador de mínima norma X⁺y = Xᵀ(XXᵀ)⁻¹y (X de n×d con rango n). */
export function minNormSolution(X: number[][], y: number[]): number[] {
  const n = X.length;
  const d = X[0].length;
  const G = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => dot(X[i], X[j])));
  const c = cholSolve(G, y);
  const w = new Array(d).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) w[j] += X[i][j] * c[i];
  return w;
}

/* ------------------------------------------------------------------ */
/* Logística sobre datos separables (2D, sin término independiente)    */
/* ------------------------------------------------------------------ */

/**
 * SVM de margen duro homogéneo en 2D: ŵ = argmin ‖w‖ s.a. zₙᵀw ≥ 1 (zₙ = yₙxₙ).
 * Busca la dirección u que maximiza minₙ zₙᵀu en una rejilla fina de ángulos, toma los dos ejemplos de menor
 * margen y resuelve exactamente zᵢᵀŵ = zⱼᵀŵ = 1 (en 2D, con datos genéricos, hay dos vectores soporte; si la
 * dirección óptima la fija un solo ejemplo, ŵ = z/‖z‖²).
 */
export function maxMargin2(Z: V2[]): { w: V2; S: number[]; gamma: number } {
  let best = -Infinity;
  let bu: V2 = [1, 0];
  const N = 7200;
  for (let k = 0; k < N; k++) {
    const th = (2 * Math.PI * k) / N;
    const u: V2 = [Math.cos(th), Math.sin(th)];
    let m = Infinity;
    for (const z of Z) m = Math.min(m, z[0] * u[0] + z[1] * u[1]);
    if (m > best) {
      best = m;
      bu = u;
    }
  }
  // refinamiento por sección dorada alrededor del mejor ángulo
  const f = (th: number) => {
    let m = Infinity;
    for (const z of Z) m = Math.min(m, z[0] * Math.cos(th) + z[1] * Math.sin(th));
    return m;
  };
  let a = Math.atan2(bu[1], bu[0]) - (2 * Math.PI) / N;
  let b = a + (4 * Math.PI) / N;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 80; it++) {
    const c = b - g * (b - a);
    const d = a + g * (b - a);
    if (f(c) > f(d)) b = d;
    else a = c;
  }
  const th = (a + b) / 2;
  const u: V2 = [Math.cos(th), Math.sin(th)];
  const gamma = f(th);
  const order = Z.map((z, i) => [z[0] * u[0] + z[1] * u[1], i] as [number, number]).sort((p, q) => p[0] - q[0]);
  const [i, j] = [order[0][1], order[1][1]];
  const zi = Z[i];
  const zj = Z[j];
  // ¿lo fija un solo ejemplo? (u paralelo a zᵢ)
  const single: V2 = [zi[0] / (zi[0] ** 2 + zi[1] ** 2), zi[1] / (zi[0] ** 2 + zi[1] ** 2)];
  let ok1 = true;
  for (const z of Z) if (z[0] * single[0] + z[1] * single[1] < 1 - 1e-9) ok1 = false;
  if (ok1) return { w: single, S: [i], gamma: 1 / Math.hypot(single[0], single[1]) };
  const det = zi[0] * zj[1] - zi[1] * zj[0];
  const w: V2 = [(zj[1] - zi[1]) / det, (zi[0] - zj[0]) / det];
  return { w, S: [i, j], gamma };
}

/** Pérdida logística total L(w) = Σ log(1 + e^{−zₙᵀw}) (estable). */
export function logisticLoss(Z: V2[], w: V2): number {
  let s = 0;
  for (const z of Z) {
    const m = z[0] * w[0] + z[1] * w[1];
    s += m > 0 ? Math.log1p(Math.exp(-m)) : -m + Math.log1p(Math.exp(m));
  }
  return s;
}

/**
 * GD sobre L(w) = Σ log(1 + e^{−zₙᵀw}) desde w = 0 con paso η. Devuelve w en cada instante de `snaps`
 * (ordenados, enteros ≥ 1). Si `extra` existe, ese ejemplo se añade al conjunto a partir de la iteración `tAdd`.
 */
export function logisticPath(Z: V2[], eta: number, snaps: number[], extra?: { z: V2; tAdd: number }): V2[] {
  const out: V2[] = [];
  let w0 = 0;
  let w1 = 0;
  let k = 0;
  const T = snaps[snaps.length - 1];
  const n = Z.length;
  const zx = Z.map((z) => z[0]);
  const zy = Z.map((z) => z[1]);
  for (let t = 1; t <= T; t++) {
    let g0 = 0;
    let g1 = 0;
    for (let i = 0; i < n; i++) {
      const s = 1 / (1 + Math.exp(zx[i] * w0 + zy[i] * w1));
      g0 += s * zx[i];
      g1 += s * zy[i];
    }
    if (extra && t > extra.tAdd) {
      const s = 1 / (1 + Math.exp(extra.z[0] * w0 + extra.z[1] * w1));
      g0 += s * extra.z[0];
      g1 += s * extra.z[1];
    }
    w0 += eta * g0;
    w1 += eta * g1;
    while (k < snaps.length && snaps[k] === t) {
      out.push([w0, w1]);
      k++;
    }
  }
  return out;
}

/**
 * Límite del residuo de Soudry et al. (Teorema 4): w(t) − ŵ log t → w̃ con η·exp(−zₙᵀw̃) = αₙ en los vectores
 * soporte, donde ŵ = Σ αₙ zₙ. En 2D con dos vectores soporte el sistema es 2×2. Devuelve null si no aplica.
 */
export function soudryResidual(Z: V2[], w: V2, S: number[], eta: number): { wt: V2; alpha: number[] } | null {
  if (S.length !== 2) return null;
  const [a, b] = [Z[S[0]], Z[S[1]]];
  const det = a[0] * b[1] - b[0] * a[1];
  if (Math.abs(det) < 1e-12) return null;
  // ŵ = α₁a + α₂b
  const al = [(w[0] * b[1] - b[0] * w[1]) / det, (a[0] * w[1] - w[0] * a[1]) / det];
  if (al[0] <= 0 || al[1] <= 0) return null;
  const r = [-Math.log(al[0] / eta), -Math.log(al[1] / eta)];
  // aᵀw̃ = r₀, bᵀw̃ = r₁
  const wt: V2 = [(r[0] * b[1] - a[1] * r[1]) / det, (a[0] * r[1] - b[0] * r[0]) / det];
  return { wt, alpha: al };
}

/* ------------------------------------------------------------------ */
/* Redes lineales diagonales                                           */
/* ------------------------------------------------------------------ */

export interface SparseProblem {
  X: number[][]; // n × d
  y: number[];
  wStar: number[];
  support: number[];
}

/** Regresión dispersa sin ruido: X con entradas N(0, 1/n), w* con k entradas ±U[1, 2], y = Xw*. */
export function sparseProblem(n: number, d: number, k: number, normal: () => number, uniform: () => number): SparseProblem {
  const X = Array.from({ length: n }, () => Array.from({ length: d }, () => normal() / Math.sqrt(n)));
  const idx: number[] = [];
  while (idx.length < k) {
    const j = Math.floor(uniform() * d);
    if (!idx.includes(j)) idx.push(j);
  }
  const wStar = new Array(d).fill(0);
  for (const j of idx) wStar[j] = (uniform() < 0.5 ? -1 : 1) * (1 + uniform());
  const y = X.map((row) => dot(row, wStar));
  return { X, y, wStar, support: idx.sort((a, b) => a - b) };
}

/**
 * Minimizador de Q_α(w) = α² Σ q(wᵢ/α²), q(z) = 2 − √(4 + z²) + z·arcsinh(z/2), sujeto a Xw = y.
 * Por las condiciones KKT, w = 2α² sinh(Xᵀν) con ν que anula el gradiente del dual
 * φ(ν) = Σ 2α² cosh((Xᵀν)ᵢ) − yᵀν (convexo). Newton amortiguado sobre φ.
 */
export function qAlphaMin(X: number[][], y: number[], alpha: number): number[] {
  const n = X.length;
  const d = X[0].length;
  const a2 = alpha * alpha;
  let nu = new Array(n).fill(0);
  const z = new Array(d).fill(0);
  const phi = (v: number[]) => {
    let s = 0;
    for (let j = 0; j < d; j++) {
      let zj = 0;
      for (let i = 0; i < n; i++) zj += X[i][j] * v[i];
      s += 2 * a2 * Math.cosh(zj);
    }
    return s - dot(y, v);
  };
  for (let it = 0; it < 200; it++) {
    for (let j = 0; j < d; j++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += X[i][j] * nu[i];
      z[j] = s;
    }
    const w = z.map((zj) => 2 * a2 * Math.sinh(zj));
    const h = z.map((zj) => 2 * a2 * Math.cosh(zj));
    const grad = X.map((row, i) => dot(row, w) - y[i]);
    if (norm(grad) < 1e-11 * (1 + norm(y))) break;
    const H = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, k) => {
      let s = 0;
      for (let j = 0; j < d; j++) s += X[i][j] * h[j] * X[k][j];
      return s;
    }));
    for (let i = 0; i < n; i++) H[i][i] += 1e-14 * (1 + H[i][i]);
    const step = cholSolve(H, grad.map((g) => -g));
    const f0 = phi(nu);
    const slope = dot(grad, step);
    let s = 1;
    let cand = nu.map((v, i) => v + s * step[i]);
    while (s > 1e-10 && !(phi(cand) <= f0 + 0.25 * s * slope)) {
      s /= 2;
      cand = nu.map((v, i) => v + s * step[i]);
    }
    nu = cand;
  }
  for (let j = 0; j < d; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j] * nu[i];
    z[j] = s;
  }
  return z.map((zj) => 2 * a2 * Math.sinh(zj));
}

/**
 * GD sobre R(u, v) = ½‖X(u⊙u − v⊙v) − y‖² desde u = v = α·1 (w₀ = 0), paso η = c/(‖X‖²·max(1, α²)).
 * Para cuando el residuo baja de tol o tras maxIter pasos.
 */
export function gdDiagonal(X: number[][], y: number[], alpha: number, opNorm2: number, maxIter = 60000, tol = 1e-6): { w: number[]; iters: number; res: number } {
  const n = X.length;
  const d = X[0].length;
  const eta = 0.2 / (opNorm2 * Math.max(1, alpha * alpha));
  const u = new Float64Array(d).fill(alpha);
  const v = new Float64Array(d).fill(alpha);
  const w = new Float64Array(d);
  const r = new Float64Array(n);
  const Xf = new Float64Array(n * d);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) Xf[i * d + j] = X[i][j];
  let it = 0;
  let res = Infinity;
  for (; it < maxIter; it++) {
    for (let j = 0; j < d; j++) w[j] = u[j] * u[j] - v[j] * v[j];
    let rr = 0;
    for (let i = 0; i < n; i++) {
      let s = -y[i];
      const o = i * d;
      for (let j = 0; j < d; j++) s += Xf[o + j] * w[j];
      r[i] = s;
      rr += s * s;
    }
    res = Math.sqrt(rr);
    if (res < tol) break;
    for (let j = 0; j < d; j++) {
      let g = 0;
      for (let i = 0; i < n; i++) g += Xf[i * d + j] * r[i];
      u[j] *= 1 - 2 * eta * g;
      v[j] *= 1 + 2 * eta * g;
    }
  }
  for (let j = 0; j < d; j++) w[j] = u[j] * u[j] - v[j] * v[j];
  return { w: Array.from(w), iters: it, res };
}

/** ‖X‖₂² (norma espectral al cuadrado) por iteración de la potencia sobre XᵀX. */
export function opNormSq(X: number[][]): number {
  const d = X[0].length;
  let v = new Array(d).fill(1 / Math.sqrt(d));
  let lam = 0;
  for (let it = 0; it < 200; it++) {
    const Xv = X.map((row) => dot(row, v));
    const g = new Array(d).fill(0);
    for (let i = 0; i < X.length; i++) for (let j = 0; j < d; j++) g[j] += X[i][j] * Xv[i];
    const nv = norm(g);
    lam = nv;
    v = g.map((x) => x / nv);
  }
  return lam;
}

/**
 * Persecución de bases: argmin ‖w‖₁ s.a. Xw = y (el límite del lasso cuando λ → 0⁺), por ADMM:
 * x ← Π(z − u) (proyección sobre {Xw = y}), z ← S_{1/ρ}(x + u), u ← u + x − z.
 */
export function basisPursuit(X: number[][], y: number[], iters = 6000, rho = 1): number[] {
  const n = X.length;
  const d = X[0].length;
  const G = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => dot(X[i], X[j])));
  const proj = (p: number[]) => {
    const r = X.map((row, i) => dot(row, p) - y[i]);
    const c = cholSolve(G, r);
    const out = p.slice();
    for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) out[j] -= X[i][j] * c[i];
    return out;
  };
  let x = new Array(d).fill(0);
  let z = new Array(d).fill(0);
  let u = new Array(d).fill(0);
  for (let it = 0; it < iters; it++) {
    x = proj(z.map((zj, j) => zj - u[j]));
    z = x.map((xj, j) => {
      const a = xj + u[j];
      return Math.sign(a) * Math.max(0, Math.abs(a) - 1 / rho);
    });
    u = u.map((uj, j) => uj + x[j] - z[j]);
  }
  return proj(z); // factible exactamente
}

/* ------------------------------------------------------------------ */
/* Estabilidad de SGD: dos ejecuciones acopladas                       */
/* ------------------------------------------------------------------ */

export interface TwinResult {
  mean: number[]; // E[δ_t] estimada, t = 0..T
  sample: number[]; // una trayectoria δ_t
  hits: number[]; // pasos de la trayectoria de muestra en que se eligió el ejemplo distinto
  expansiveFrac: number; // fracción de pasos con el mismo ejemplo en que δ creció
}

/**
 * SGD con reemplazo sobre la logística f(w; (x, y)) = log(1 + e^{−y xᵀw}), ‖x‖ ≤ 1 (L = 1, β = 1/4), con paso
 * constante α, sobre S y S' (iguales salvo el ejemplo 0) y la MISMA sucesión de índices. Promedia δ_t = ‖w_t − w'_t‖
 * sobre R sucesiones de índices.
 */
export function twinSgd(X: number[][], y: number[], xAlt: number[], yAlt: number, alpha: number, T: number, R: number, uniform: () => number): TwinResult {
  const n = X.length;
  const d = X[0].length;
  const mean = new Array(T + 1).fill(0);
  let sample: number[] = [];
  const hits: number[] = [];
  let grow = 0;
  let same = 0;
  const w = new Float64Array(d);
  const v = new Float64Array(d);
  for (let r = 0; r < R; r++) {
    w.fill(0);
    v.fill(0);
    const path = r === 0 ? [0] : null;
    let prev = 0;
    for (let t = 0; t < T; t++) {
      const i = Math.floor(uniform() * n);
      const xa = X[i];
      const ya = y[i];
      const xb = i === 0 ? xAlt : X[i];
      const yb = i === 0 ? yAlt : y[i];
      let ma = 0;
      let mb = 0;
      for (let j = 0; j < d; j++) {
        ma += xa[j] * w[j];
        mb += xb[j] * v[j];
      }
      const sa = (alpha * ya) / (1 + Math.exp(ya * ma));
      const sb = (alpha * yb) / (1 + Math.exp(yb * mb));
      let dd = 0;
      for (let j = 0; j < d; j++) {
        w[j] += sa * xa[j];
        v[j] += sb * xb[j];
        dd += (w[j] - v[j]) ** 2;
      }
      const delta = Math.sqrt(dd);
      if (i !== 0) {
        same++;
        if (delta > prev * (1 + 1e-9) + 1e-12) grow++;
      } else if (r === 0) hits.push(t + 1);
      prev = delta;
      mean[t + 1] += delta / R;
      if (path) path.push(delta);
    }
    if (path) sample = path;
  }
  return { mean, sample, hits, expansiveFrac: same ? grow / same : 0 };
}
