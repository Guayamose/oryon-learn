/*
  Motor de t-SNE de los interactivos de m12-l17, sin dependencias (corre en el navegador y en Node).
  Es el mismo algoritmo que el laboratorio de la lección:
    1. P condicional gaussiana con el ancho de cada punto calibrado por bisección hasta una perplejidad objetivo.
    2. Simetrización p_ij = (p_{j|i} + p_{i|j}) / (2n).
    3. Núcleo de colas pesadas con ν grados de libertad: w_ij = (1 + d²/ν)^(-(ν+1)/2), q_ij = w_ij / Z.
       ν = 1 es t-SNE; ν → ∞ es SNE simétrico con núcleo gaussiano exp(-d²/2).
    4. Gradiente ∂C/∂y_i = (2ν+2)/ν Σ_j (e p_ij − q_ij)(1 + d_ij²/ν)^(-1)(y_i − y_j) con exageración e,
       separado en el término de atracción (con p) y el de repulsión (con q).
    5. Pasos con momento y ganancias adaptativas (delta-bar-delta), como en van der Maaten y Hinton (2008).
*/

export type Pts = ArrayLike<number>[];

/** Matriz n × n de distancias euclídeas al cuadrado. */
export function sqDists(X: Pts): Float64Array {
  const n = X.length;
  const d = X[0].length;
  const D = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let c = 0; c < d; c++) {
        const t = X[i][c] - X[j][c];
        s += t * t;
      }
      D[i * n + j] = s;
      D[j * n + i] = s;
    }
  }
  return D;
}

export interface RowCalib {
  /** precisión β = 1 / (2σ²) */
  beta: number;
  /** probabilidades condicionales p_{j|i} (con p_{i|i} = 0) */
  p: Float64Array;
  /** perplejidad alcanzada, exp(H) */
  perp: number;
  /** pasos de bisección usados */
  steps: number;
}

/** Perplejidad y probabilidades de una fila para una precisión β dada (log natural internamente). */
export function rowAt(D2: Float64Array, n: number, i: number, beta: number, p: Float64Array): number {
  let dmin = Infinity;
  for (let j = 0; j < n; j++) if (j !== i && D2[i * n + j] < dmin) dmin = D2[i * n + j];
  let s = 0;
  let sd = 0;
  for (let j = 0; j < n; j++) {
    if (j === i) {
      p[j] = 0;
      continue;
    }
    const e = Math.exp(-beta * (D2[i * n + j] - dmin));
    p[j] = e;
    s += e;
    sd += e * beta * (D2[i * n + j] - dmin);
  }
  for (let j = 0; j < n; j++) p[j] /= s;
  // H = ln Z' + β E[d² − dmin]
  const H = Math.log(s) + sd / s;
  return Math.exp(H);
}

/** Búsqueda binaria de β hasta que la perplejidad de la fila i valga `perp` (tolerancia relativa tol). */
export function calibrateRow(D2: Float64Array, n: number, i: number, perp: number, tol = 1e-5, maxSteps = 100, trace?: { beta: number; perp: number }[]): RowCalib {
  const p = new Float64Array(n);
  let lo = 0;
  let hi = Infinity;
  let beta = 1;
  // escala inicial razonable: inverso de la distancia al cuadrado mediana
  let sum = 0;
  let cnt = 0;
  for (let j = 0; j < n; j++) if (j !== i) {
    sum += D2[i * n + j];
    cnt++;
  }
  if (sum > 0) beta = cnt / sum;
  let cur = rowAt(D2, n, i, beta, p);
  trace?.push({ beta, perp: cur });
  let steps = 0;
  while (Math.abs(cur - perp) > tol * perp && steps < maxSteps) {
    // más β = menos entropía = menos perplejidad
    if (cur > perp) {
      lo = beta;
      beta = hi === Infinity ? beta * 2 : (beta + hi) / 2;
    } else {
      hi = beta;
      beta = (beta + lo) / 2;
    }
    cur = rowAt(D2, n, i, beta, p);
    trace?.push({ beta, perp: cur });
    steps++;
  }
  return { beta, p, perp: cur, steps };
}

export interface Affinities {
  n: number;
  /** P simétrica, suma 1, diagonal 0 */
  P: Float64Array;
  beta: Float64Array;
  /** σ_i = sqrt(1 / (2β_i)) */
  sigma: Float64Array;
}

export function affinities(D2: Float64Array, n: number, perp: number): Affinities {
  const cond = new Float64Array(n * n);
  const beta = new Float64Array(n);
  const sigma = new Float64Array(n);
  const target = Math.min(perp, (n - 1) * 0.95);
  for (let i = 0; i < n; i++) {
    const r = calibrateRow(D2, n, i, target);
    cond.set(r.p, i * n);
    beta[i] = r.beta;
    sigma[i] = Math.sqrt(1 / (2 * r.beta));
  }
  const P = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P[i * n + j] = (cond[i * n + j] + cond[j * n + i]) / (2 * n);
  return { n, P, beta, sigma };
}

export interface TsneParams {
  nu: number;
  eta: number;
  /** factor de exageración temprana */
  exag: number;
  /** iteraciones con exageración */
  exagIters: number;
}

export const DEFAULTS: TsneParams = { nu: 1, eta: 200, exag: 12, exagIters: 250 };

export interface Forces {
  /** fuerza de atracción sobre cada punto (−gA), longitud 2n */
  attr: Float64Array;
  /** fuerza de repulsión sobre cada punto (+gR), longitud 2n */
  rep: Float64Array;
}

export class Tsne {
  n: number;
  P: Float64Array;
  Y: Float64Array;
  V: Float64Array;
  G: Float64Array;
  iter = 0;
  params: TsneParams;
  private W: Float64Array;
  private U: Float64Array;
  Z = 0;
  private gA: Float64Array;
  private gR: Float64Array;

  constructor(P: Float64Array, n: number, Y0: Float64Array, params: Partial<TsneParams> = {}) {
    this.n = n;
    this.P = P;
    this.Y = Float64Array.from(Y0);
    this.V = new Float64Array(2 * n);
    this.G = new Float64Array(2 * n).fill(1);
    this.params = { ...DEFAULTS, ...params };
    this.W = new Float64Array(n * n);
    this.U = new Float64Array(n * n);
    this.gA = new Float64Array(2 * n);
    this.gR = new Float64Array(2 * n);
  }

  /** Calcula W, U, Z, y los gradientes de atracción y repulsión con exageración `e`. */
  private compute(e: number): void {
    const { n, Y, W, U, P, gA, gR } = this;
    const nu = this.params.nu;
    const c = (2 * nu + 2) / nu;
    const pw = (nu + 1) / 2;
    let Z = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = Y[2 * i] - Y[2 * j];
        const dy = Y[2 * i + 1] - Y[2 * j + 1];
        const u = 1 / (1 + (dx * dx + dy * dy) / nu);
        const w = nu === 1 ? u : Math.pow(u, pw);
        W[i * n + j] = W[j * n + i] = w;
        U[i * n + j] = U[j * n + i] = u;
        Z += 2 * w;
      }
    }
    this.Z = Z;
    gA.fill(0);
    gR.fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const u = U[i * n + j];
        const q = W[i * n + j] / Z;
        const a = c * e * P[i * n + j] * u;
        const r = c * q * u;
        const dx = Y[2 * i] - Y[2 * j];
        const dy = Y[2 * i + 1] - Y[2 * j + 1];
        gA[2 * i] += a * dx;
        gA[2 * i + 1] += a * dy;
        gA[2 * j] -= a * dx;
        gA[2 * j + 1] -= a * dy;
        gR[2 * i] += r * dx;
        gR[2 * i + 1] += r * dy;
        gR[2 * j] -= r * dx;
        gR[2 * j + 1] -= r * dy;
      }
    }
  }

  /** Fuerzas actuales (atracción y repulsión) con exageración `e`. Devuelve copias. */
  forces(e = 1): Forces {
    this.compute(e);
    const attr = new Float64Array(2 * this.n);
    const rep = new Float64Array(2 * this.n);
    for (let k = 0; k < 2 * this.n; k++) {
      attr[k] = -this.gA[k];
      rep[k] = this.gR[k];
    }
    return { attr, rep };
  }

  /** KL(P ‖ Q) con la geometría actual (sin exageración). */
  kl(): number {
    this.compute(1);
    const { n, P, W, Z } = this;
    let s = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const p = P[i * n + j];
        if (p > 0 && i !== j) s += p * Math.log((p * Z) / W[i * n + j]);
      }
    return s;
  }

  /** Un paso de descenso con momento y ganancias. Devuelve la norma media del gradiente. */
  step(opts: { exag?: boolean; momentum?: number; gains?: boolean } = {}): number {
    const { n, Y, V, G, gA, gR } = this;
    const useExag = opts.exag ?? this.iter < this.params.exagIters;
    const mom = opts.momentum ?? (this.iter < this.params.exagIters ? 0.5 : 0.8);
    this.compute(useExag ? this.params.exag : 1);
    const eta = this.params.eta;
    let gn = 0;
    for (let k = 0; k < 2 * n; k++) {
      const g = gA[k] - gR[k];
      gn += g * g;
      if (opts.gains !== false) {
        G[k] = Math.sign(g) !== Math.sign(V[k]) ? G[k] + 0.2 : G[k] * 0.8;
        if (G[k] < 0.01) G[k] = 0.01;
      }
      V[k] = mom * V[k] - eta * G[k] * g;
      Y[k] += V[k];
    }
    // centrar
    let mx = 0;
    let my = 0;
    for (let i = 0; i < n; i++) {
      mx += Y[2 * i] / n;
      my += Y[2 * i + 1] / n;
    }
    for (let i = 0; i < n; i++) {
      Y[2 * i] -= mx;
      Y[2 * i + 1] -= my;
    }
    this.iter++;
    return Math.sqrt(gn / n);
  }

  run(iters: number): void {
    for (let t = 0; t < iters; t++) this.step();
  }
}

/** Inicialización aleatoria N(0, scale²) con un generador dado. */
export function randomInit(n: number, normal: () => number, scale = 1e-4): Float64Array {
  const Y = new Float64Array(2 * n);
  for (let k = 0; k < 2 * n; k++) Y[k] = scale * normal();
  return Y;
}

/** Inicialización por PCA: dos primeras componentes, escaladas a desviación típica `scale` en la primera. */
export function pcaInit(X: Pts, scale = 1e-4): Float64Array {
  const n = X.length;
  const d = X[0].length;
  const mean = new Float64Array(d);
  for (const x of X) for (let c = 0; c < d; c++) mean[c] += x[c] / n;
  const Xc = X.map((x) => Float64Array.from({ length: d }, (_, c) => x[c] - mean[c]));
  const comps: Float64Array[] = [];
  for (let k = 0; k < 2; k++) {
    let v = Float64Array.from({ length: d }, (_, c) => Math.sin(1.3 * c + 0.7 + k));
    for (let it = 0; it < 200; it++) {
      const w = new Float64Array(d);
      for (const x of Xc) {
        let s = 0;
        for (let c = 0; c < d; c++) s += x[c] * v[c];
        for (let c = 0; c < d; c++) w[c] += s * x[c];
      }
      for (const u of comps) {
        let s = 0;
        for (let c = 0; c < d; c++) s += w[c] * u[c];
        for (let c = 0; c < d; c++) w[c] -= s * u[c];
      }
      let nn = 0;
      for (let c = 0; c < d; c++) nn += w[c] * w[c];
      nn = Math.sqrt(nn) || 1;
      for (let c = 0; c < d; c++) w[c] /= nn;
      v = w;
    }
    comps.push(v);
  }
  const Y = new Float64Array(2 * n);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 2; k++) {
      let s = 0;
      for (let c = 0; c < d; c++) s += Xc[i][c] * comps[k][c];
      Y[2 * i + k] = s;
    }
  let m = 0;
  for (let i = 0; i < n; i++) m += Y[2 * i] ** 2 / n;
  const f = scale / (Math.sqrt(m) || 1);
  for (let k = 0; k < 2 * n; k++) Y[k] *= f;
  return Y;
}

/** Estadísticos de grupo de una nube 2D con etiquetas: centro y radio RMS de cada grupo. */
export function groupStats(Y: ArrayLike<number>, lab: ArrayLike<number>, k: number): { cx: number[]; cy: number[]; rad: number[] } {
  const n = lab.length;
  const cx = new Array(k).fill(0);
  const cy = new Array(k).fill(0);
  const m = new Array(k).fill(0);
  for (let i = 0; i < n; i++) {
    cx[lab[i]] += Y[2 * i];
    cy[lab[i]] += Y[2 * i + 1];
    m[lab[i]]++;
  }
  for (let g = 0; g < k; g++) {
    cx[g] /= m[g] || 1;
    cy[g] /= m[g] || 1;
  }
  const rad = new Array(k).fill(0);
  for (let i = 0; i < n; i++) rad[lab[i]] += (Y[2 * i] - cx[lab[i]]) ** 2 + (Y[2 * i + 1] - cy[lab[i]]) ** 2;
  for (let g = 0; g < k; g++) rad[g] = Math.sqrt(rad[g] / (m[g] || 1));
  return { cx, cy, rad };
}

/** Los k vecinos más cercanos de cada punto en un conjunto de distancias al cuadrado. */
export function knnIdx(D2: Float64Array, n: number, k: number): Int32Array[] {
  const out: Int32Array[] = [];
  for (let i = 0; i < n; i++) {
    const idx = Array.from({ length: n }, (_, j) => j).filter((j) => j !== i);
    idx.sort((a, b) => D2[i * n + a] - D2[i * n + b]);
    out.push(Int32Array.from(idx.slice(0, k)));
  }
  return out;
}

/** Fracción media de los k vecinos de los datos que siguen siendo k vecinos en la incrustación. */
export function neighborPreservation(DX: Float64Array, DY: Float64Array, n: number, k: number): number {
  const a = knnIdx(DX, n, k);
  const b = knnIdx(DY, n, k);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const set = new Set(b[i]);
    let c = 0;
    for (const j of a[i]) if (set.has(j)) c++;
    s += c / k;
  }
  return s / n;
}
