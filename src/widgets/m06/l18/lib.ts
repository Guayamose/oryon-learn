/*
  Utilidades compartidas por los interactivos de m06-l18 (optimización estocástica y SGD).
  Módulo sin dependencias de React ni del kit, para poder probarlo con Node.
  Contiene: generador pseudoaleatorio, regresión logística regularizada (datos, pérdida, gradientes, Newton),
  la simulación de la nube de partículas con ruido aditivo (bola de ruido), SGD con promediado
  sobre una cuadrática 2D y el muestreo de gradientes de minibatch.
*/

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Notación científica compacta con exponente en superíndice (valores moderados con decimales). */
export function sci(v: number): string {
  if (!Number.isFinite(v)) return 'n/d';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return String(Number(v.toPrecision(3))).replace('-', '−');
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${String(Number(m.toPrecision(3))).replace('-', '−')}·10${e < 0 ? '⁻' : ''}${sup}`;
}

/** Entero con separador de miles (espacio fino) para contadores de gradientes. */
export function big(v: number): string {
  if (!Number.isFinite(v)) return 'n/d';
  return Math.round(v)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Colores por método, los mismos en todas las figuras y en el texto. */
export const COL = {
  gd: 'var(--viz-2)', // descenso por gradiente completo: naranja
  sgd: 'var(--viz-1)', // SGD de un ejemplo: azul
  mini: 'var(--viz-3)', // minibatch: aguamarina
  avg: 'var(--viz-5)', // promedio de Polyak-Ruppert: magenta
  tail: 'var(--viz-7)', // promedio de la cola: violeta
  truth: 'var(--ink-2)', // teoría y cotas
};

/* ------------------------------------------------------------------ */
/* Generador pseudoaleatorio con semilla (mulberry32)                  */
/* ------------------------------------------------------------------ */

export function makeRng(seed = 1) {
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
  const int = (n: number) => Math.floor(next() * n);
  return { next, normal, int };
}

export type Rng = ReturnType<typeof makeRng>;

/* ------------------------------------------------------------------ */
/* Regresión logística regularizada                                    */
/* ------------------------------------------------------------------ */

export interface Logistic {
  n: number;
  d: number;
  /** matriz de diseño n×d por filas */
  X: Float64Array;
  /** etiquetas en {−1, +1} */
  y: Float64Array;
  /** máx. de ‖x_i‖² */
  maxNorm2: number;
}

export type DataKind = 'balanced' | 'imbalanced' | 'heavy';

/**
 * Datos sintéticos de clasificación binaria. La última característica es un sesgo constante.
 * 'balanced': gaussianas con escalas decrecientes y clases al 50 %.
 * 'imbalanced': el sesgo verdadero deja un 4 % de positivos.
 * 'heavy': características con colas pesadas (t de Student con 3 grados de libertad, reescalada).
 */
export function makeLogistic(n: number, d: number, seed = 7, kind: DataKind = 'balanced'): Logistic {
  const r = makeRng(seed);
  const X = new Float64Array(n * d);
  const y = new Float64Array(n);
  const wTrue = new Float64Array(d);
  for (let j = 0; j < d; j++) wTrue[j] = r.normal();
  const bias = kind === 'imbalanced' ? -3.6 : 0;
  let maxNorm2 = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    let z = bias;
    for (let j = 0; j < d - 1; j++) {
      const scale = Math.pow(0.85, j);
      let v = r.normal();
      if (kind === 'heavy') {
        // t de Student con 3 g.l.: normal / sqrt(chi2_3 / 3); se recorta a ±40 para evitar un único dato dominante
        const c = r.normal() ** 2 + r.normal() ** 2 + r.normal() ** 2;
        v = clamp(v / Math.sqrt(c / 3), -40, 40) * 0.8;
      }
      v *= scale;
      X[i * d + j] = v;
      z += wTrue[j] * v;
      s += v * v;
    }
    X[i * d + d - 1] = 1;
    s += 1;
    z += wTrue[d - 1] * 0.5;
    const p = 1 / (1 + Math.exp(-z));
    y[i] = r.next() < p ? 1 : -1;
    maxNorm2 = Math.max(maxNorm2, s);
  }
  return { n, d, X, y, maxNorm2 };
}

const sigm = (t: number) => (t >= 0 ? 1 / (1 + Math.exp(-t)) : Math.exp(t) / (1 + Math.exp(t)));
const softplus = (t: number) => (t > 0 ? t + Math.log1p(Math.exp(-t)) : Math.log1p(Math.exp(t)));

/** f(w) = (1/n) Σ ln(1 + exp(−y_i x_iᵀ w)) + (λ/2)‖w‖². */
export function lossFull(D: Logistic, w: Float64Array | number[], lam: number): number {
  const { n, d, X, y } = D;
  let s = 0;
  for (let i = 0; i < n; i++) {
    let z = 0;
    for (let j = 0; j < d; j++) z += X[i * d + j] * w[j];
    s += softplus(-y[i] * z);
  }
  let r = 0;
  for (let j = 0; j < d; j++) r += w[j] * w[j];
  return s / n + 0.5 * lam * r;
}

/** Gradiente completo (coste: n gradientes individuales). */
export function gradFull(D: Logistic, w: Float64Array | number[], lam: number, out?: Float64Array): Float64Array {
  const { n, d, X, y } = D;
  const g = out ?? new Float64Array(d);
  g.fill(0);
  for (let i = 0; i < n; i++) {
    let z = 0;
    for (let j = 0; j < d; j++) z += X[i * d + j] * w[j];
    const c = -y[i] * sigm(-y[i] * z);
    for (let j = 0; j < d; j++) g[j] += c * X[i * d + j];
  }
  for (let j = 0; j < d; j++) g[j] = g[j] / n + lam * w[j];
  return g;
}

/** Coeficiente escalar del gradiente del ejemplo i sin regularizar: ∇ℓ_i(w) = c · x_i. */
export function coefI(D: Logistic, i: number, w: Float64Array | number[]): number {
  const { d, X, y } = D;
  let z = 0;
  for (let j = 0; j < d; j++) z += X[i * d + j] * w[j];
  return -y[i] * sigm(-y[i] * z);
}

/** Mínimo exacto por Newton (d pequeña). */
export function newton(D: Logistic, lam: number, iters = 25): { w: Float64Array; fStar: number; L: number } {
  const { n, d, X, y } = D;
  const w = new Float64Array(d);
  const H = new Float64Array(d * d);
  let Lmax = 0;
  for (let it = 0; it < iters; it++) {
    const g = gradFull(D, w, lam);
    H.fill(0);
    for (let i = 0; i < n; i++) {
      let z = 0;
      for (let j = 0; j < d; j++) z += X[i * d + j] * w[j];
      const p = sigm(y[i] * z);
      const c = (p * (1 - p)) / n;
      for (let a = 0; a < d; a++) {
        const xa = X[i * d + a] * c;
        for (let b = 0; b <= a; b++) H[a * d + b] += xa * X[i * d + b];
      }
    }
    for (let a = 0; a < d; a++) {
      H[a * d + a] += lam;
      for (let b = a + 1; b < d; b++) H[a * d + b] = H[b * d + a];
    }
    const step = solveSym(H, g, d);
    let sn = 0;
    for (let j = 0; j < d; j++) {
      w[j] -= step[j];
      sn += step[j] * step[j];
    }
    if (sn < 1e-24) break;
  }
  // L de la función completa: λ_max(XᵀX)/(4n) + λ, por iteración de potencias
  let v = new Float64Array(d).fill(1 / Math.sqrt(d));
  let lamMax = 0;
  for (let it = 0; it < 60; it++) {
    const u = new Float64Array(d);
    for (let i = 0; i < n; i++) {
      let z = 0;
      for (let j = 0; j < d; j++) z += X[i * d + j] * v[j];
      for (let j = 0; j < d; j++) u[j] += X[i * d + j] * z;
    }
    let nu = 0;
    for (let j = 0; j < d; j++) nu += u[j] * u[j];
    nu = Math.sqrt(nu);
    lamMax = nu / n;
    v = u.map((t) => t / (nu || 1)) as Float64Array;
  }
  Lmax = lamMax / 4 + lam;
  return { w, fStar: lossFull(D, w, lam), L: Lmax };
}

/** Resuelve H x = b con H simétrica definida positiva (Cholesky). */
function solveSym(H: Float64Array, b: Float64Array, d: number): Float64Array {
  const Lc = new Float64Array(d * d);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j <= i; j++) {
      let s = H[i * d + j];
      for (let k = 0; k < j; k++) s -= Lc[i * d + k] * Lc[j * d + k];
      Lc[i * d + j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / Lc[j * d + j];
    }
  }
  const z = new Float64Array(d);
  for (let i = 0; i < d; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= Lc[i * d + k] * z[k];
    z[i] = s / Lc[i * d + i];
  }
  const x = new Float64Array(d);
  for (let i = d - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < d; k++) s -= Lc[k * d + i] * x[k];
    x[i] = s / Lc[i * d + i];
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Presupuesto de gradientes: GD, SGD y SGD con minibatch              */
/* ------------------------------------------------------------------ */

export interface BudgetRun {
  /** gradientes individuales evaluados */
  evals: number[];
  /** iteraciones (pasos del método) */
  steps: number[];
  /** f(w) − f* */
  gap: number[];
}

export interface Problem {
  D: Logistic;
  lam: number;
  fStar: number;
  L: number;
  mu: number;
  Lmax: number;
  kappa: number;
  /** presupuesto total de gradientes individuales */
  total: number;
}

/** Datos, mínimo exacto y constantes del problema. */
export function makeProblem(n: number, lam: number, d = 10, seed = 7): Problem {
  const D = makeLogistic(n, d, seed);
  const { fStar, L } = newton(D, lam);
  const epochs = clamp(Math.floor(1.5e6 / n), 30, 300);
  return { D, lam, fStar, L, mu: lam, Lmax: D.maxNorm2 / 4 + lam, kappa: L / lam, total: epochs * n };
}

/** Puntos de medida espaciados de modo logarítmico en [1, total]. */
function checkpoints(total: number, count: number): number[] {
  const out = new Set<number>();
  for (let i = 0; i <= count; i++) out.add(Math.max(1, Math.round(Math.pow(total, i / count))));
  return [...out].sort((a, b) => a - b);
}

/** GD con paso 1/L; cada iteración cuesta n gradientes individuales. */
export function runGD(P: Problem): BudgetRun {
  const { D, lam, fStar, L, total } = P;
  const { n, d } = D;
  const run: BudgetRun = { evals: [0], steps: [0], gap: [] };
  const w = new Float64Array(d);
  const g = new Float64Array(d);
  run.gap.push(lossFull(D, w, lam) - fStar);
  for (let it = 1; it * n <= total; it++) {
    gradFull(D, w, lam, g);
    for (let j = 0; j < d; j++) w[j] -= g[j] / L;
    run.evals.push(it * n);
    run.steps.push(it);
    run.gap.push(Math.max(lossFull(D, w, lam) - fStar, 1e-16));
  }
  return run;
}

/**
 * SGD con lote de tamaño `batch` (con reemplazo) y calendario η_k = η₀ / (1 + η₀ μ k),
 * que empieza en η₀ y acaba en 1/(μ k). Paso inicial η₀ = min(batch · a / L_max, 1/L).
 */
export function runSGD(P: Problem, batch: number, aScale: number, seed = 3): BudgetRun {
  const { D, lam, fStar, L, mu, Lmax, total } = P;
  const { n, d, X, y } = D;
  const r = makeRng(seed + batch);
  const run: BudgetRun = { evals: [0], steps: [0], gap: [] };
  const w = new Float64Array(d);
  run.gap.push(lossFull(D, w, lam) - fStar);
  const eta0 = Math.min((batch * aScale) / Lmax, 1 / L);
  const g = new Float64Array(d);
  const marks = checkpoints(Math.floor(total / batch), 70);
  let mi = 0;
  const steps = Math.floor(total / batch);
  for (let k = 0; k < steps; k++) {
    const eta = eta0 / (1 + eta0 * mu * k);
    g.fill(0);
    for (let b = 0; b < batch; b++) {
      const i = r.int(n);
      let z = 0;
      for (let j = 0; j < d; j++) z += X[i * d + j] * w[j];
      const c = -y[i] * sigm(-y[i] * z);
      for (let j = 0; j < d; j++) g[j] += c * X[i * d + j];
    }
    for (let j = 0; j < d; j++) w[j] -= eta * (g[j] / batch + lam * w[j]);
    while (mi < marks.length && marks[mi] <= k + 1) {
      run.evals.push((k + 1) * batch);
      run.steps.push(k + 1);
      run.gap.push(Math.max(lossFull(D, w, lam) - fStar, 1e-16));
      mi++;
    }
  }
  return run;
}

/** Primera medida con gap ≤ eps (por gradientes o por pasos), o NaN si no se alcanza. */
export function firstBelow(run: BudgetRun, eps: number, by: 'evals' | 'steps' = 'evals'): number {
  for (let i = 0; i < run.gap.length; i++) if (run.gap[i] <= eps) return by === 'evals' ? run.evals[i] : run.steps[i];
  return NaN;
}

/* ------------------------------------------------------------------ */
/* Bola de ruido: nube de partículas con ruido aditivo                 */
/* ------------------------------------------------------------------ */

export interface CloudParams {
  /** paso base η (en el calendario 1/k es el paso inicial) */
  eta: number;
  /** tamaño de lote: el ruido de cada gradiente tiene varianza σ²/B por coordenada */
  B: number;
  /** número de condición κ de la cuadrática (autovalores 1 y 1/κ) */
  kappa: number;
  /** desviación típica por coordenada del ruido de un solo ejemplo */
  sigma: number;
  schedule: 'const' | 'inv';
  T: number;
  N: number;
  seed: number;
}

export interface Cloud {
  N: number;
  T: number;
  /** posiciones: índice ((k·N) + i)·2 */
  pos: Float32Array;
  /** error cuadrático medio E‖x_k‖² en cada paso */
  msd: number[];
}

export const CLOUD_ANGLE = 0.55;
export const CLOUD_X0: [number, number] = [2.4, 1.5];
/**
 * Paso del calendario: constante, o η/(1 + η μ k), que empieza en η y acaba en 1/(μ k) (el mismo que la figura del
 * presupuesto). La constante importa: con η_k ≈ c/k el error decae como 1/k solo si 2cμ > 1; con c = 1/μ, 2cμ = 2.
 * Un calendario c/k que no dependa de μ decae como k^(−2cμ) en la dirección plana cuando 2cμ < 1.
 */
export const stepAt = (schedule: 'const' | 'inv', eta: number, k: number, mu: number) => (schedule === 'const' ? eta : eta / (1 + eta * mu * k));

/** Matriz A = R diag(1, 1/κ) Rᵀ de la cuadrática F(x) = ½ xᵀAx, con mínimo en el origen: [a11, a12, a22]. */
export function cloudMatrix(kappa: number): [number, number, number] {
  const c = Math.cos(CLOUD_ANGLE);
  const s = Math.sin(CLOUD_ANGLE);
  const l2 = 1 / kappa;
  return [c * c + l2 * s * s, (1 - l2) * c * s, s * s + l2 * c * c];
}

export function simulateCloud(p: CloudParams): Cloud {
  const { eta, B, kappa, sigma, schedule, T, N, seed } = p;
  const r = makeRng(seed);
  const [a11, a12, a22] = cloudMatrix(kappa);
  const pos = new Float32Array((T + 1) * N * 2);
  const msd: number[] = [];
  const x = new Float64Array(N * 2);
  for (let i = 0; i < N; i++) {
    x[2 * i] = CLOUD_X0[0];
    x[2 * i + 1] = CLOUD_X0[1];
  }
  const amp = sigma / Math.sqrt(B);
  for (let k = 0; k <= T; k++) {
    let m = 0;
    for (let i = 0; i < N; i++) {
      pos[(k * N + i) * 2] = x[2 * i];
      pos[(k * N + i) * 2 + 1] = x[2 * i + 1];
      m += x[2 * i] ** 2 + x[2 * i + 1] ** 2;
    }
    msd.push(m / N);
    if (k === T) break;
    const etaK = stepAt(schedule, eta, k, 1 / kappa);
    for (let i = 0; i < N; i++) {
      const u = x[2 * i];
      const v = x[2 * i + 1];
      x[2 * i] = u - etaK * (a11 * u + a12 * v + amp * r.normal());
      x[2 * i + 1] = v - etaK * (a12 * u + a22 * v + amp * r.normal());
    }
  }
  return { N, T, pos, msd };
}

/** Covarianza estacionaria exacta del paso constante: autovalores v_i = η s /(λ_i (2 − η λ_i)), s = σ²/B. */
export function stationary(eta: number, B: number, kappa: number, sigma: number) {
  const s = (sigma * sigma) / B;
  const lams = [1, 1 / kappa];
  const v = lams.map((l) => (eta * s) / (l * (2 - eta * l)));
  return { v, total: v[0] + v[1], lams };
}

/* ------------------------------------------------------------------ */
/* Promediado de Polyak-Ruppert y de la cola                           */
/* ------------------------------------------------------------------ */

export interface AvgParams {
  eta: number;
  sigma: number;
  /** inicio del promedio de cola */
  k0: number;
  T: number;
  /** réplicas para el error cuadrático medio */
  R: number;
  seed: number;
}

export interface AvgResult {
  T: number;
  /** réplica 0: iterados, promedio PR y promedio de cola (x, y por paso) */
  path: Float64Array;
  pr: Float64Array;
  tail: Float64Array;
  /** MSE de cada estimador en cada k (índice k = 0..T−1 con k + 1 iterados promediados) */
  msdLast: number[];
  msdPR: number[];
  msdTail: number[];
}

export const AVG_LAMS: [number, number] = [1, 0.1];
export const AVG_X0: [number, number] = [2, 2];

export function simulateAveraging(p: AvgParams): AvgResult {
  const { eta, sigma, k0, T, R, seed } = p;
  const r = makeRng(seed);
  const [l1, l2] = AVG_LAMS;
  const msdLast = new Array<number>(T).fill(0);
  const msdPR = new Array<number>(T).fill(0);
  const msdTail = new Array<number>(T).fill(NaN);
  const path = new Float64Array(T * 2);
  const pr = new Float64Array(T * 2);
  const tail = new Float64Array(T * 2).fill(NaN);
  for (let run = 0; run < R; run++) {
    let x = AVG_X0[0];
    let y = AVG_X0[1];
    let sx = 0;
    let sy = 0;
    let tx = 0;
    let ty = 0;
    for (let k = 0; k < T; k++) {
      sx += x;
      sy += y;
      msdLast[k] += x * x + y * y;
      const ax = sx / (k + 1);
      const ay = sy / (k + 1);
      msdPR[k] += ax * ax + ay * ay;
      if (k >= k0) {
        tx += x;
        ty += y;
        const cnt = k - k0 + 1;
        const bx = tx / cnt;
        const by = ty / cnt;
        msdTail[k] = (Number.isNaN(msdTail[k]) ? 0 : msdTail[k]) + bx * bx + by * by;
        if (run === 0) {
          tail[2 * k] = bx;
          tail[2 * k + 1] = by;
        }
      }
      if (run === 0) {
        path[2 * k] = x;
        path[2 * k + 1] = y;
        pr[2 * k] = ax;
        pr[2 * k + 1] = ay;
      }
      x -= eta * (l1 * x + sigma * r.normal());
      y -= eta * (l2 * y + sigma * r.normal());
    }
  }
  for (let k = 0; k < T; k++) {
    msdLast[k] /= R;
    msdPR[k] /= R;
    if (!Number.isNaN(msdTail[k])) msdTail[k] /= R;
  }
  return { T, path, pr, tail, msdLast, msdPR, msdTail };
}

/** Suelo de ruido del promedio, tr(A⁻² Σ)/k, con Σ = σ² I. */
export const avgNoiseFloor = (sigma: number) => sigma * sigma * (1 / (AVG_LAMS[0] * AVG_LAMS[0]) + 1 / (AVG_LAMS[1] * AVG_LAMS[1]));

/** Nivel estacionario del último iterado: Σ_i η σ² /(λ_i (2 − η λ_i)). */
export const avgStationary = (eta: number, sigma: number) => AVG_LAMS.reduce((s, l) => s + (eta * sigma * sigma) / (l * (2 - eta * l)), 0);

/* ------------------------------------------------------------------ */
/* Anatomía del gradiente de minibatch                                 */
/* ------------------------------------------------------------------ */

export interface GradStats {
  n: number;
  d: number;
  /** componente j del gradiente del ejemplo i: G[i·d + j] */
  G: Float64Array;
  /** gradiente completo */
  mean: Float64Array;
  /** varianza por componente de los gradientes individuales (poblacional) */
  varJ: Float64Array;
  trSigma: number;
  gradNorm2: number;
}

/** Gradientes individuales en w = s · w*, con s en [0, 1] (s = 0 es el origen y s = 1 el mínimo). */
export function gradStatsAt(D: Logistic, lam: number, wStar: Float64Array, s: number): GradStats {
  const { n, d, X } = D;
  const w = new Float64Array(d);
  for (let j = 0; j < d; j++) w[j] = s * wStar[j];
  const G = new Float64Array(n * d);
  const mean = new Float64Array(d);
  for (let i = 0; i < n; i++) {
    const c = coefI(D, i, w);
    for (let j = 0; j < d; j++) {
      const v = c * X[i * d + j] + lam * w[j];
      G[i * d + j] = v;
      mean[j] += v / n;
    }
  }
  const varJ = new Float64Array(d);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) varJ[j] += (G[i * d + j] - mean[j]) ** 2 / n;
  let tr = 0;
  let gn = 0;
  for (let j = 0; j < d; j++) {
    tr += varJ[j];
    gn += mean[j] ** 2;
  }
  return { n, d, G, mean, varJ, trSigma: tr, gradNorm2: gn };
}

/** Medias de `draws` lotes de tamaño B (con reemplazo) de la componente j. */
export function sampleBatchMeans(S: GradStats, j: number, B: number, draws: number, seed: number): number[] {
  const r = makeRng(seed);
  const { n, d, G } = S;
  const out = new Array<number>(draws);
  for (let t = 0; t < draws; t++) {
    let s = 0;
    for (let b = 0; b < B; b++) s += G[r.int(n) * d + j];
    out[t] = s / B;
  }
  return out;
}

export function moments(v: number[]) {
  const n = v.length;
  const m = v.reduce((a, b) => a + b, 0) / n;
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (const t of v) {
    const e = t - m;
    m2 += e * e;
    m3 += e * e * e;
    m4 += e * e * e * e;
  }
  m2 /= n;
  m3 /= n;
  m4 /= n;
  return { mean: m, variance: m2, skew: m3 / Math.pow(m2, 1.5), kurt: m4 / (m2 * m2) - 3 };
}
