/*
  Utilidades numéricas de los interactivos de m09-l11 (cuadratura). Todo se calcula en vivo con los mismos
  algoritmos que las celdas de la lección: trapecio y Simpson compuestos, Gauss-Legendre (Newton sobre P_n con
  la fórmula de los pesos w = 2 / ((1 − x²) P_n'(x)²)), Clenshaw-Curtis (fórmula explícita de los pesos de
  Trefethen, Spectral Methods in MATLAB, clencurt.m), Simpson adaptativo global y el modelo de la regla
  producto en dimensión d. Ningún dato está fijado a mano.
*/

export type Fn = (x: number) => number;

/* ------------------------------------------------------------ reglas básicas */

/** Trapecio compuesto con n subintervalos (n + 1 evaluaciones). */
export function trapezoid(f: Fn, a: number, b: number, n: number): number {
  const h = (b - a) / n;
  let s = 0.5 * (f(a) + f(b));
  for (let j = 1; j < n; j++) s += f(a + j * h);
  return h * s;
}

/** Simpson compuesto con n subintervalos, n par (n + 1 evaluaciones). */
export function simpson(f: Fn, a: number, b: number, n: number): number {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let j = 1; j < n; j++) s += (j % 2 === 1 ? 4 : 2) * f(a + j * h);
  return (h / 3) * s;
}

/** Legendre P_n(x) y su derivada por la recurrencia de tres términos. */
export function legendre(n: number, x: number): [number, number] {
  let p0 = 1;
  let p1 = x;
  if (n === 0) return [1, 0];
  for (let k = 2; k <= n; k++) {
    const p2 = ((2 * k - 1) * x * p1 - (k - 1) * p0) / k;
    p0 = p1;
    p1 = p2;
  }
  // P_n'(x) = n (x P_n − P_{n−1}) / (x² − 1)
  const dp = (n * (x * p1 - p0)) / (x * x - 1);
  return [p1, dp];
}

const glCache = new Map<number, { x: number[]; w: number[] }>();

/** Nodos y pesos de Gauss-Legendre en [−1, 1] (orden creciente). Newton sobre P_n desde una aproximación asintótica. */
export function gaussLegendre(n: number): { x: number[]; w: number[] } {
  const hit = glCache.get(n);
  if (hit) return hit;
  const x: number[] = new Array(n);
  const w: number[] = new Array(n);
  for (let i = 0; i < Math.ceil(n / 2); i++) {
    let t = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let dp = 1;
    for (let it = 0; it < 100; it++) {
      const [p, d] = legendre(n, t);
      dp = d;
      const dt = p / d;
      t -= dt;
      if (Math.abs(dt) < 1e-16) break;
    }
    dp = legendre(n, t)[1];
    const wi = 2 / ((1 - t * t) * dp * dp);
    x[n - 1 - i] = t;
    x[i] = -t;
    w[i] = wi;
    w[n - 1 - i] = wi;
  }
  if (n % 2 === 1) x[(n - 1) / 2] = 0;
  const out = { x, w };
  glCache.set(n, out);
  return out;
}

const ccCache = new Map<number, { x: number[]; w: number[] }>();

/** Clenshaw-Curtis con n + 1 puntos x_k = cos(kπ/n) en [−1, 1] (pesos de clencurt.m de Trefethen). */
export function clenshawCurtis(n: number): { x: number[]; w: number[] } {
  const hit = ccCache.get(n);
  if (hit) return hit;
  if (n === 0) return { x: [0], w: [2] };
  const theta = Array.from({ length: n + 1 }, (_, k) => (Math.PI * k) / n);
  const x = theta.map((t) => Math.cos(t));
  const w = new Array(n + 1).fill(0);
  const v = new Array(n - 1).fill(1);
  if (n % 2 === 0) {
    w[0] = 1 / (n * n - 1);
    w[n] = w[0];
    for (let k = 1; k < n / 2; k++) for (let i = 1; i < n; i++) v[i - 1] -= (2 * Math.cos(2 * k * theta[i])) / (4 * k * k - 1);
    for (let i = 1; i < n; i++) v[i - 1] -= Math.cos(n * theta[i]) / (n * n - 1);
  } else {
    w[0] = 1 / (n * n);
    w[n] = w[0];
    for (let k = 1; k <= (n - 1) / 2; k++) for (let i = 1; i < n; i++) v[i - 1] -= (2 * Math.cos(2 * k * theta[i])) / (4 * k * k - 1);
  }
  for (let i = 1; i < n; i++) w[i] = (2 * v[i - 1]) / n;
  const out = { x: x.reverse(), w: w.reverse() };
  ccCache.set(n, out);
  return out;
}

/** Aplica una regla de [−1, 1] a [a, b]. */
export function applyRule(rule: { x: number[]; w: number[] }, f: Fn, a: number, b: number): number {
  const c = (a + b) / 2;
  const r = (b - a) / 2;
  let s = 0;
  for (let i = 0; i < rule.x.length; i++) s += rule.w[i] * f(c + r * rule.x[i]);
  return r * s;
}

/* --------------------------------------------------- la escalera del error */

export type LadderKey = 'smooth' | 'runge' | 'kink' | 'periodic' | 'sqrt';
export const X_KINK = Math.sqrt(5) - 2; // 0.236…, irracional: ningún nodo cae justo en la esquina

export const LADDER: Record<LadderKey, { label: string; tex: string; f: Fn; a: number; b: number; exact: number; note: string }> = {
  smooth: {
    label: 'Suave: eˣ',
    tex: String.raw`\int_{-1}^{1} e^{x}\,\dd x = e - e^{-1}`,
    f: Math.exp,
    a: -1,
    b: 1,
    exact: Math.E - 1 / Math.E,
    note: 'Entera: el trapecio cae con pendiente −2 y Simpson con −4; Gauss y Clenshaw-Curtis llegan a la precisión de la máquina con menos de 15 puntos.',
  },
  runge: {
    label: 'Pico: 1/(1 + 25x²)',
    tex: String.raw`\int_{-1}^{1} \frac{\dd x}{1 + 25x^2} = \tfrac{2}{5}\arctan 5`,
    f: (x) => 1 / (1 + 25 * x * x),
    a: -1,
    b: 1,
    exact: 0.4 * Math.atan(5),
    note: 'Analítica, pero con polos en ±i/5, muy cerca del intervalo: Gauss y Clenshaw-Curtis convergen geométricamente, más despacio, y a la misma velocidad.',
  },
  kink: {
    label: 'Esquina: |x − x₀|',
    tex: String.raw`\begin{gathered}\int_{-1}^{1} \abs{x - x_0}\,\dd x = 1 + x_0^2\\ x_0 = \sqrt5 - 2\end{gathered}`,
    f: (x) => Math.abs(x - X_KINK),
    a: -1,
    b: 1,
    exact: 1 + X_KINK * X_KINK,
    note: 'Con una esquina dentro, todas las reglas caen al mismo orden 2, con oscilaciones según dónde caiga la esquina entre dos nodos: el orden alto no sirve de nada.',
  },
  periodic: {
    label: 'Periódica: 1/(2 + cos θ)',
    tex: String.raw`\int_{0}^{2\pi} \frac{\dd\theta}{2 + \cos\theta} = \frac{2\pi}{\sqrt 3}`,
    f: (t) => 1 / (2 + Math.cos(t)),
    a: 0,
    b: 2 * Math.PI,
    exact: (2 * Math.PI) / Math.sqrt(3),
    note: 'Periódica y analítica en una banda: el trapecio converge exponencialmente, como (2 − √3)ᴺ, y gana a todos.',
  },
  sqrt: {
    label: 'Raíz en un extremo: √(1 + x)',
    tex: String.raw`\int_{-1}^{1} \sqrt{1 + x}\,\dd x = \tfrac{4\sqrt 2}{3}`,
    f: (x) => Math.sqrt(Math.max(0, 1 + x)),
    a: -1,
    b: 1,
    exact: (4 * Math.SQRT2) / 3,
    note: 'La derivada explota en x = −1: trapecio y Simpson caen con el mismo orden 1.5; Gauss y Clenshaw-Curtis, que agolpan nodos en los extremos, con orden 3.',
  },
};

export type MethodKey = 'trap' | 'simp' | 'gauss' | 'cc';

/** Valor de la regla `m` con el presupuesto de evaluaciones más cercano a N (y las evaluaciones usadas). */
export function ruleWithEvals(m: MethodKey, N: number): { evals: number; nodes: (a: number, b: number) => { x: number[]; w: number[] } } {
  if (m === 'trap') {
    const n = Math.max(1, N - 1);
    return {
      evals: n + 1,
      nodes: (a, b) => {
        const h = (b - a) / n;
        return { x: Array.from({ length: n + 1 }, (_, j) => a + j * h), w: Array.from({ length: n + 1 }, (_, j) => (j === 0 || j === n ? h / 2 : h)) };
      },
    };
  }
  if (m === 'simp') {
    let n = Math.max(2, N - 1);
    if (n % 2 === 1) n -= 1;
    return {
      evals: n + 1,
      nodes: (a, b) => {
        const h = (b - a) / n;
        return { x: Array.from({ length: n + 1 }, (_, j) => a + j * h), w: Array.from({ length: n + 1 }, (_, j) => ((j === 0 || j === n ? 1 : j % 2 === 1 ? 4 : 2) * h) / 3) };
      },
    };
  }
  const ref = m === 'gauss' ? gaussLegendre(Math.max(1, N)) : clenshawCurtis(Math.max(1, N - 1));
  return {
    evals: ref.x.length,
    nodes: (a, b) => {
      const c = (a + b) / 2;
      const r = (b - a) / 2;
      return { x: ref.x.map((t) => c + r * t), w: ref.w.map((t) => r * t) };
    },
  };
}

export function evalRule(m: MethodKey, N: number, f: Fn, a: number, b: number): { evals: number; value: number } {
  const r = ruleWithEvals(m, N);
  const { x, w } = r.nodes(a, b);
  let s = 0;
  for (let i = 0; i < x.length; i++) s += w[i] * f(x[i]);
  return { evals: r.evals, value: s };
}

/** Presupuestos de evaluaciones de la escalera: 2…20 todos y luego geométricos hasta 1025. */
export const LADDER_N: number[] = (() => {
  const out: number[] = [];
  for (let n = 2; n <= 20; n++) out.push(n);
  let v = 20;
  while (v < 1025) {
    v = Math.min(1025, Math.round(v * 1.18));
    out.push(v);
  }
  return out;
})();

/* --------------------------------------------- nodos libres y grado de exactitud */

/** Pesos interpolatorios de unos nodos arbitrarios en [−1, 1]: Σ w_j P_k(x_j) = ∫ P_k para k < n. */
export function interpWeights(x: number[]): number[] | null {
  const n = x.length;
  const A = Array.from({ length: n }, (_, k) => x.map((t) => legendre(k, t)[0]));
  const rhs = Array.from({ length: n }, (_, k) => (k === 0 ? 2 : 0));
  // eliminación gaussiana con pivoteo parcial
  const M = A.map((row, i) => [...row, rhs[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-13) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const w = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * w[k];
    w[r] = s / M[r][r];
  }
  return w;
}

/** Residuos r_k = Σ w_j P_k(x_j) − ∫ P_k para k = 0…kmax. */
export function residuals(x: number[], w: number[], kmax: number): number[] {
  return Array.from({ length: kmax + 1 }, (_, k) => {
    let s = 0;
    for (let j = 0; j < x.length; j++) s += w[j] * legendre(k, x[j])[0];
    return s - (k === 0 ? 2 : 0);
  });
}

/** Grado de exactitud: mayor D con |r_k| ≤ tol para todo k ≤ D. */
export function exactnessDegree(x: number[], w: number[], tol = 1e-10): number {
  const r = residuals(x, w, 2 * x.length + 1);
  let D = -1;
  for (let k = 0; k < r.length; k++) {
    if (Math.abs(r[k]) <= tol) D = k;
    else break;
  }
  return D;
}

/** Cosenos ⟨ω, P_k⟩ / (‖ω‖ ‖P_k‖) del polinomio nodal con P_0…P_{n−1} (integrales exactas con Gauss de n + 1 puntos). */
export function nodalCosines(x: number[]): number[] {
  const n = x.length;
  const g = gaussLegendre(n + 1);
  const om = (t: number) => x.reduce((p, xi) => p * (t - xi), 1);
  let nn = 0;
  for (let i = 0; i < g.x.length; i++) nn += g.w[i] * om(g.x[i]) ** 2;
  return Array.from({ length: n }, (_, k) => {
    let s = 0;
    for (let i = 0; i < g.x.length; i++) s += g.w[i] * om(g.x[i]) * legendre(k, g.x[i])[0];
    return s / Math.sqrt(nn * (2 / (2 * k + 1)));
  });
}

/**
 * Un paso de Newton amortiguado sobre las n ecuaciones F_k(x) = ∫ ω(t) P_k(t) dt = 0, k < n, con
 * ∂F_k/∂x_j = −∫ ω(t)/(t − x_j) P_k(t) dt. Su única solución con nodos distintos son los ceros de P_n.
 */
export function newtonNodesStep(x: number[]): number[] {
  const n = x.length;
  const g = gaussLegendre(n + 1);
  const F = new Array(n).fill(0);
  const J = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < g.x.length; i++) {
    const t = g.x[i];
    const P = Array.from({ length: n }, (_, k) => legendre(k, t)[0]);
    const om = x.reduce((p, xi) => p * (t - xi), 1);
    for (let k = 0; k < n; k++) {
      F[k] += g.w[i] * om * P[k];
      for (let j = 0; j < n; j++) {
        // ω / (t − x_j) sin dividir: producto de los demás factores
        let q = 1;
        for (let l = 0; l < n; l++) if (l !== j) q *= t - x[l];
        J[k][j] -= g.w[i] * q * P[k];
      }
    }
  }
  const M = J.map((row, i) => [...row, -F[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return x;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const dx = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * dx[k];
    dx[r] = s / M[r][r];
  }
  // amortiguación: el paso no puede sacar nodos de (−1, 1) ni cruzarlos
  let lam = 1;
  for (let tries = 0; tries < 30; tries++) {
    const y = x.map((xi, i) => xi + lam * dx[i]);
    const ok = y.every((v) => v > -0.995 && v < 0.995) && y.every((v, i) => i === 0 || v - y[i - 1] > 0.004);
    if (ok) return y;
    lam /= 2;
  }
  return x;
}

/* --------------------------------------------------- Simpson adaptativo global */

export interface Panel {
  a: number;
  b: number;
  depth: number;
  fa: number;
  fm: number;
  fb: number;
  flm: number;
  frm: number;
  est: number; // |S₂ − S₁| / 15
  val: number; // S₂ + (S₂ − S₁)/15
}

export interface AdaptiveStep {
  panels: Panel[]; // hojas actuales
  split: Panel | null; // panel que se divide en este paso (null en el estado inicial o al terminar)
  evals: number;
  estimate: number;
  value: number;
}

function makePanel(f: Fn, a: number, b: number, fa: number, fm: number, fb: number, depth: number): Panel {
  const m = (a + b) / 2;
  const flm = f((a + m) / 2);
  const frm = f((m + b) / 2);
  const S1 = ((b - a) / 6) * (fa + 4 * fm + fb);
  const S2 = ((m - a) / 6) * (fa + 4 * flm + fm) + ((b - m) / 6) * (fm + 4 * frm + fb);
  return { a, b, depth, fa, fm, fb, flm, frm, est: Math.abs(S2 - S1) / 15, val: S2 + (S2 - S1) / 15 };
}

/**
 * Simpson adaptativo global: en cada paso divide el panel con mayor error estimado, hasta que la suma de
 * estimaciones baja de tol (o se agotan maxEvals). Devuelve la historia completa para animarla.
 */
export function adaptiveSimpson(f: Fn, a: number, b: number, tol: number, maxEvals = 6000): AdaptiveStep[] {
  let evals = 0;
  const F: Fn = (x) => {
    evals++;
    return f(x);
  };
  const fa = F(a);
  const fm = F((a + b) / 2);
  const fb = F(b);
  let panels: Panel[] = [makePanel(F, a, b, fa, fm, fb, 0)];
  const hist: AdaptiveStep[] = [];
  const total = (ps: Panel[]) => ps.reduce((s, p) => s + p.est, 0);
  const value = (ps: Panel[]) => ps.reduce((s, p) => s + p.val, 0);
  hist.push({ panels, split: null, evals, estimate: total(panels), value: value(panels) });
  while (total(panels) > tol && evals < maxEvals) {
    let iw = 0;
    for (let i = 1; i < panels.length; i++) if (panels[i].est > panels[iw].est) iw = i;
    const p = panels[iw];
    if (p.b - p.a < 1e-15) break;
    const m = (p.a + p.b) / 2;
    const L = makePanel(F, p.a, m, p.fa, p.flm, p.fm, p.depth + 1);
    const R = makePanel(F, m, p.b, p.fm, p.frm, p.fb, p.depth + 1);
    panels = [...panels.slice(0, iw), L, R, ...panels.slice(iw + 1)];
    hist.push({ panels, split: p, evals, estimate: total(panels), value: value(panels) });
  }
  return hist;
}

/* --------------------------------------------------- la maldición de la dimensión */

export type DimKey = 'exp' | 'kink';

/** Integrandos 1D normalizados a integral 1 en [0, 1]; el de dimensión d es el producto g(x₁)…g(x_d). */
export const DIM_G: Record<DimKey, { label: string; g: Fn; Eg2: number }> = {
  exp: { label: 'Analítica: eˣ/(e − 1)', g: (x) => Math.exp(x) / (Math.E - 1), Eg2: (Math.E + 1) / (2 * (Math.E - 1)) },
  kink: {
    label: 'Con esquina: 1 + |x − x₀|',
    g: (x) => (1 + Math.abs(x - X_KINK)) / (1 + (X_KINK * X_KINK + (1 - X_KINK) ** 2) / 2),
    // E[g²] exacto: ∫(1 + |x − x₀|)² = 1 + (x₀² + (1 − x₀)²) + (x₀³ + (1 − x₀)³)/3
    Eg2: (1 + (X_KINK ** 2 + (1 - X_KINK) ** 2) + (X_KINK ** 3 + (1 - X_KINK) ** 3) / 3) / (1 + (X_KINK ** 2 + (1 - X_KINK) ** 2) / 2) ** 2,
  },
};

/** Valores 1D Q_n de trapecio (n puntos) y Gauss (n puntos) sobre [0, 1]; la regla producto da Q_n^d. */
export function oneDimValues(key: DimKey, nMaxTrap = 3000, nMaxGauss = 400) {
  const g = DIM_G[key].g;
  const trap: number[] = [NaN, NaN];
  for (let n = 2; n <= nMaxTrap; n++) trap[n] = trapezoid(g, 0, 1, n - 1);
  const gauss: number[] = [NaN];
  for (let n = 1; n <= nMaxGauss; n++) gauss[n] = applyRule(gaussLegendre(n), g, 0, 1);
  return { trap, gauss };
}

/** Error relativo de la regla producto con valor 1D q en dimensión d (la integral exacta es 1). */
export const productError = (q: number, d: number) => Math.abs(Math.expm1(d * Math.log(q)));

/** Menor N = n^d con error de la regla producto ≤ eps (null si no se alcanza con los n tabulados). */
export function productNeeded(vals: number[], d: number, eps: number, nMin: number): number | null {
  for (let n = nMin; n < vals.length; n++) if (productError(vals[n], d) <= eps) return n ** d;
  return null;
}

/** Desviación típica de g(X₁)…g(X_d) con X uniforme: √(E[g²]^d − 1). Monte Carlo necesita σ²/ε² muestras. */
export const mcSigma = (key: DimKey, d: number) => Math.sqrt(Math.expm1(d * Math.log(DIM_G[key].Eg2)));
