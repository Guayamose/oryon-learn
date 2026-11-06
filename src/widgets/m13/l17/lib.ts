import { rng } from '@/widgets/kit';

/* Utilidades de m13-l17: red pequeña entrenada en el navegador, espectros de covarianza «señal + cola» con su
   simulación exacta por bloques de Wishart, e interpoladores unidimensionales para la taxonomía. */

export type Rng = ReturnType<typeof rng>;

/* ------------------------------------------------------------------ */
/* 1. Datos 2D y MLP 2-H-H-1 con ReLU, Adam y pérdida logística        */
/* ------------------------------------------------------------------ */

/** Frontera verdadera: clase 1 si x2 > 0.5 sen(pi x1), en el cuadrado [-1, 1]². */
export const trueBoundary = (x1: number) => 0.5 * Math.sin(Math.PI * x1);
export const trueLabel = (x1: number, x2: number) => (x2 > trueBoundary(x1) ? 1 : 0);

export interface Dataset2D {
  X: Float64Array; // n x 2, por filas
  y: Float64Array; // etiquetas limpias (0/1)
  n: number;
}

export function makeData(n: number, seed: number): Dataset2D {
  const r = rng(seed);
  const X = new Float64Array(2 * n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = 2 * r.uniform() - 1;
    const b = 2 * r.uniform() - 1;
    X[2 * i] = a;
    X[2 * i + 1] = b;
    y[i] = trueLabel(a, b);
  }
  return { X, y, n };
}

/** Corrupción de Zhang et al.: con probabilidad p, la etiqueta se sustituye por una uniforme en {0, 1}. */
export function corruptLabels(y: Float64Array, p: number, seed: number): { y: Float64Array; replaced: Uint8Array } {
  const r = rng(seed);
  const out = new Float64Array(y.length);
  const replaced = new Uint8Array(y.length);
  for (let i = 0; i < y.length; i++) {
    const u = r.uniform();
    const v = r.uniform();
    if (u < p) {
      out[i] = v < 0.5 ? 0 : 1;
      replaced[i] = 1;
    } else out[i] = y[i];
  }
  return { y: out, replaced };
}

export class MLP {
  H: number;
  // parámetros en un solo vector: W1 (2H), b1 (H), W2 (H²), b2 (H), w3 (H), b3 (1)
  p: Float64Array;
  m: Float64Array;
  v: Float64Array;
  g: Float64Array;
  t = 0;
  o: { W1: number; b1: number; W2: number; b2: number; w3: number; b3: number; size: number };
  // memoria de trabajo para el lote completo
  private h1: Float64Array;
  private h2: Float64Array;
  private z: Float64Array;
  private d2: Float64Array;
  private d1: Float64Array;

  constructor(H: number, seed: number, nMax: number) {
    this.H = H;
    const W1 = 0;
    const b1 = W1 + 2 * H;
    const W2 = b1 + H;
    const b2 = W2 + H * H;
    const w3 = b2 + H;
    const b3 = w3 + H;
    this.o = { W1, b1, W2, b2, w3, b3, size: b3 + 1 };
    this.p = new Float64Array(this.o.size);
    this.m = new Float64Array(this.o.size);
    this.v = new Float64Array(this.o.size);
    this.g = new Float64Array(this.o.size);
    const r = rng(seed);
    for (let i = 0; i < 2 * H; i++) this.p[W1 + i] = r.normal(0, 1); // He: varianza 2/fan_in = 1
    for (let i = 0; i < H * H; i++) this.p[W2 + i] = r.normal(0, Math.sqrt(2 / H));
    for (let i = 0; i < H; i++) this.p[w3 + i] = r.normal(0, Math.sqrt(1 / H));
    this.h1 = new Float64Array(nMax * H);
    this.h2 = new Float64Array(nMax * H);
    this.z = new Float64Array(nMax);
    this.d2 = new Float64Array(nMax * H);
    this.d1 = new Float64Array(nMax * H);
  }

  /** Logit de un punto (sin memoria de trabajo compartida). */
  logit(a: number, b: number, buf1: Float64Array, buf2: Float64Array): number {
    const { H, p, o } = this;
    for (let j = 0; j < H; j++) {
      const s = a * p[o.W1 + j] + b * p[o.W1 + H + j] + p[o.b1 + j];
      buf1[j] = s > 0 ? s : 0;
    }
    let z = p[o.b3];
    for (let k = 0; k < H; k++) {
      let s = p[o.b2 + k];
      for (let j = 0; j < H; j++) s += buf1[j] * p[o.W2 + j * H + k];
      buf2[k] = s > 0 ? s : 0;
      z += buf2[k] * p[o.w3 + k];
    }
    return z;
  }

  /** Un paso de Adam sobre el lote completo; devuelve el error de entrenamiento (antes del paso). */
  step(X: Float64Array, y: Float64Array, n: number, lr = 0.01): number {
    const { H, p, o, g, h1, h2, z, d1, d2 } = this;
    g.fill(0);
    let wrong = 0;
    for (let i = 0; i < n; i++) {
      const a = X[2 * i];
      const b = X[2 * i + 1];
      const r1 = i * H;
      for (let j = 0; j < H; j++) {
        const s = a * p[o.W1 + j] + b * p[o.W1 + H + j] + p[o.b1 + j];
        h1[r1 + j] = s > 0 ? s : 0;
      }
      let zi = p[o.b3];
      for (let k = 0; k < H; k++) {
        let s = p[o.b2 + k];
        for (let j = 0; j < H; j++) s += h1[r1 + j] * p[o.W2 + j * H + k];
        h2[r1 + k] = s > 0 ? s : 0;
        zi += h2[r1 + k] * p[o.w3 + k];
      }
      z[i] = zi;
      if (zi > 0 !== y[i] > 0.5) wrong++;
    }
    for (let i = 0; i < n; i++) {
      const gi = (1 / (1 + Math.exp(-z[i])) - y[i]) / n; // derivada de la pérdida logística media
      const r1 = i * H;
      g[o.b3] += gi;
      for (let k = 0; k < H; k++) {
        g[o.w3 + k] += gi * h2[r1 + k];
        d2[r1 + k] = h2[r1 + k] > 0 ? gi * p[o.w3 + k] : 0;
      }
      for (let j = 0; j < H; j++) {
        let s = 0;
        const hj = h1[r1 + j];
        for (let k = 0; k < H; k++) {
          const dk = d2[r1 + k];
          if (dk !== 0) {
            g[o.W2 + j * H + k] += hj * dk;
            s += p[o.W2 + j * H + k] * dk;
          }
        }
        d1[r1 + j] = hj > 0 ? s : 0;
      }
      for (let k = 0; k < H; k++) g[o.b2 + k] += d2[r1 + k];
      for (let j = 0; j < H; j++) {
        const dj = d1[r1 + j];
        g[o.W1 + j] += X[2 * i] * dj;
        g[o.W1 + H + j] += X[2 * i + 1] * dj;
        g[o.b1 + j] += dj;
      }
    }
    this.t++;
    const b1c = 1 - 0.9 ** this.t;
    const b2c = 1 - 0.999 ** this.t;
    for (let q = 0; q < o.size; q++) {
      this.m[q] = 0.9 * this.m[q] + 0.1 * g[q];
      this.v[q] = 0.999 * this.v[q] + 0.001 * g[q] * g[q];
      p[q] -= (lr * this.m[q]) / b1c / (Math.sqrt(this.v[q] / b2c) + 1e-8);
    }
    return wrong / n;
  }

  error(X: Float64Array, y: Float64Array, n: number): number {
    const b1 = new Float64Array(this.H);
    const b2 = new Float64Array(this.H);
    let wrong = 0;
    for (let i = 0; i < n; i++) if (this.logit(X[2 * i], X[2 * i + 1], b1, b2) > 0 !== y[i] > 0.5) wrong++;
    return wrong / n;
  }
}

/* ------------------------------------------------------------------ */
/* 2. Espectros «señal + cola» y riesgo exacto del interpolador        */
/* ------------------------------------------------------------------ */

export interface Spectrum {
  k: number; // autovalores de señal, todos iguales a 1
  m: number[]; // tamaños de los bloques de la cola
  lev: number[]; // valor del autovalor en cada bloque (constante dentro del bloque)
}

/** Cola de p_t autovalores con perfil i^(-alpha) y suma `mass`, en B bloques de índices logarítmicos. */
export function makeSpectrum(k: number, pTail: number, mass: number, alpha: number, B = 14): Spectrum {
  const edges: number[] = [];
  for (let b = 0; b <= B; b++) edges.push(Math.round(Math.exp((Math.log(pTail + 1) * b) / B)));
  const uniq = Array.from(new Set(edges)).sort((a, c) => a - c);
  const m: number[] = [];
  const lev: number[] = [];
  for (let b = 0; b + 1 < uniq.length; b++) {
    const lo = uniq[b];
    const hi = uniq[b + 1] - 1; // índices lo..hi de la cola
    m.push(hi - lo + 1);
    lev.push(Math.sqrt(lo * hi) ** -alpha);
  }
  const tot = m.reduce((s, mj, j) => s + mj * lev[j], 0);
  return { k, m, lev: lev.map((l) => (l * mass) / tot) };
}

/** Lista (valor, multiplicidad) en orden decreciente: señal y bloques de la cola. */
export function eigenList(S: Spectrum): [number, number][] {
  const L: [number, number][] = [];
  if (S.k > 0) L.push([1, S.k]);
  for (let j = 0; j < S.m.length; j++) L.push([S.lev[j], S.m[j]]);
  return L.sort((a, b) => b[0] - a[0]);
}

export interface Ranks {
  r0: number;
  kStar: number | null;
  rK: number | null;
  RK: number | null;
  total: number;
}

/** r_0, k* = min{k : r_k >= b n}, r_{k*} y R_{k*} para un espectro escalonado (b = 1 por defecto). */
export function effectiveRanks(S: Spectrum, n: number, b = 1): Ranks {
  const L = eigenList(S);
  const total = L.reduce((s, [l, c]) => s + l * c, 0);
  let tail1 = total;
  let tail2 = L.reduce((s, [l, c]) => s + l * l * c, 0);
  const r0 = total / L[0][0];
  let k = 0;
  for (const [l, c] of L) {
    // dentro de un bloque constante, r_{k+j} = (tail1 - j l) / l decrece con j: basta mirar j = 0
    const rK = tail1 / l;
    if (rK >= b * n) return { r0, kStar: k, rK, RK: (tail1 * tail1) / tail2, total };
    tail1 -= l * c;
    tail2 -= l * l * c;
    k += c;
  }
  return { r0, kStar: null, rK: null, RK: null, total };
}

function gammaSample(shape: number, r: Rng): number {
  // Marsaglia y Tsang (2000); para shape < 1 se usa el truco de potencia
  if (shape < 1) return gammaSample(shape + 1, r) * r.uniform() ** (1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = r.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = r.uniform();
    if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Matriz n x n con distribución W_n(I, m): suma de m productos exteriores de vectores N(0, I_n). */
function wishart(n: number, m: number, r: Rng): Float64Array {
  const W = new Float64Array(n * n);
  if (m < n) {
    const z = new Float64Array(n);
    for (let c = 0; c < m; c++) {
      for (let i = 0; i < n; i++) z[i] = r.normal();
      for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) W[i * n + j] += z[i] * z[j];
    }
  } else {
    // descomposición de Bartlett: W = L L^T con L_ii^2 ~ chi^2_{m-i}, L_ij ~ N(0, 1) bajo la diagonal
    const L = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      L[i * n + i] = Math.sqrt(2 * gammaSample((m - i) / 2, r));
      for (let j = 0; j < i; j++) L[i * n + j] = r.normal();
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = 0;
        for (let q = 0; q <= j; q++) s += L[i * n + q] * L[j * n + q];
        W[i * n + j] = s;
      }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) W[j * n + i] = W[i * n + j];
  return W;
}

/** Inversa de una matriz simétrica definida positiva (Cholesky). */
function spdInverse(A: Float64Array, n: number): Float64Array {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let q = 0; q < j; q++) s -= L[i * n + q] * L[j * n + q];
      L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j * n + j];
    }
  // inversa de L (triangular inferior)
  const Li = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    Li[i * n + i] = 1 / L[i * n + i];
    for (let j = 0; j < i; j++) {
      let s = 0;
      for (let q = j; q < i; q++) s += L[i * n + q] * Li[q * n + j];
      Li[i * n + j] = -s / L[i * n + i];
    }
  }
  // A^{-1} = L^{-T} L^{-1}
  const Ai = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let q = i; q < n; q++) s += Li[q * n + i] * Li[q * n + j];
      Ai[i * n + j] = s;
      Ai[j * n + i] = s;
    }
  return Ai;
}

export interface RiskSim {
  bias: number;
  variance: number; // tr(C), sin el factor sigma^2
  varSd: number;
}

/**
 * Riesgo en exceso del interpolador de mínima norma con x = Sigma^{1/2} z gaussiano, theta* repartido por igual
 * entre los k autovalores de señal (norma 1). Exacto en distribución: la parte de la cola entra solo a través de
 * las matrices de Gram de cada bloque, Z_b Z_b^T ~ W_n(I, m_b), que se muestrean directamente.
 * Devuelve las medias sobre `reps` muestras de sesgo = theta*^T B theta* y de tr(C).
 */
export function simulateRisk(S: Spectrum, n: number, reps: number, seed: number): RiskSim {
  const r = rng(seed);
  let bSum = 0;
  const vs: number[] = [];
  const k = S.k;
  for (let rep = 0; rep < reps; rep++) {
    const G = new Float64Array(n * n);
    const M = new Float64Array(n * n);
    const Ws: Float64Array[] = [];
    for (let j = 0; j < S.m.length; j++) {
      const W = wishart(n, S.m[j], r);
      Ws.push(W);
      const e = S.lev[j];
      for (let q = 0; q < n * n; q++) {
        G[q] += e * W[q];
        M[q] += e * e * W[q];
      }
    }
    const Zs = new Float64Array(n * k);
    for (let q = 0; q < n * k; q++) Zs[q] = r.normal();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        let s = 0;
        for (let c = 0; c < k; c++) s += Zs[i * k + c] * Zs[j * k + c];
        G[i * n + j] += s;
        M[i * n + j] += s;
      }
    const Gi = spdInverse(G, n);
    // varianza: tr(G^{-1} M G^{-1}) = sum_ij (G^{-1} M)_ij (G^{-1})_ji
    const A = new Float64Array(n * n);
    for (let i = 0; i < n; i++)
      for (let q = 0; q < n; q++) {
        const a = Gi[i * n + q];
        if (a === 0) continue;
        for (let j = 0; j < n; j++) A[i * n + j] += a * M[q * n + j];
      }
    let tr = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) tr += A[i * n + j] * Gi[j * n + i];
    vs.push(tr);
    // sesgo: v = X theta* = Z_S theta*_S, w = G^{-1} v
    const th = 1 / Math.sqrt(Math.max(k, 1));
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let c = 0; c < k; c++) s += Zs[i * k + c] * th;
      v[i] = s;
    }
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += Gi[i * n + j] * v[j];
      w[i] = s;
    }
    let bias = 0;
    for (let c = 0; c < k; c++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += Zs[i * k + c] * w[i];
      bias += (th - s) ** 2; // autovalor de señal = 1
    }
    for (let j = 0; j < Ws.length; j++) {
      const W = Ws[j];
      let q2 = 0;
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let q = 0; q < n; q++) s += W[i * n + q] * w[q];
        q2 += w[i] * s;
      }
      bias += S.lev[j] * S.lev[j] * q2;
    }
    bSum += bias;
  }
  const mean = vs.reduce((a, b) => a + b, 0) / reps;
  const sd = Math.sqrt(vs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, reps - 1));
  return { bias: bSum / reps, variance: mean, varSd: sd };
}

/* ------------------------------------------------------------------ */
/* 3. Interpoladores unidimensionales para la taxonomía                */
/* ------------------------------------------------------------------ */

export const fStar = (x: number) => Math.sin(2 * Math.PI * x);

/** Datos ordenados: x ~ U[0, 1], y = f*(x) + sigma * ruido. */
export function data1D(n: number, sigma: number, seed: number): { x: Float64Array; y: Float64Array } {
  const r = rng(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const x = r.uniform();
    pts.push([x, fStar(x) + sigma * r.normal()]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  return { x: Float64Array.from(pts.map((p) => p[0])), y: Float64Array.from(pts.map((p) => p[1])) };
}

/** Índice del primer x_i >= t en un array ordenado. */
function lowerBound(x: Float64Array, t: number): number {
  let lo = 0;
  let hi = x.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function nn1(x: Float64Array, y: Float64Array, t: number): number {
  const j = lowerBound(x, t);
  if (j === 0) return y[0];
  if (j === x.length) return y[x.length - 1];
  return t - x[j - 1] <= x[j] - t ? y[j - 1] : y[j];
}

/** Interpolante de mínima norma del núcleo de Laplace e^{-|s-t|/l} en 1D: spline exponencial (forma cerrada). */
export function laplaceInterp(x: Float64Array, y: Float64Array, t: number, l: number): number {
  const n = x.length;
  const j = lowerBound(x, t);
  if (j === 0) return y[0] * Math.exp(-(x[0] - t) / l);
  if (j === n) return y[n - 1] * Math.exp(-(t - x[n - 1]) / l);
  const a = x[j - 1];
  const b = x[j];
  if (b - a < 1e-12) return y[j];
  // sinh((b-t)/l)/sinh((b-a)/l) escrito con exponenciales estables
  const w1 = Math.exp(-(t - a) / l) * (1 - Math.exp((-2 * (b - t)) / l)) / (1 - Math.exp((-2 * (b - a)) / l));
  const w2 = Math.exp(-(b - t) / l) * (1 - Math.exp((-2 * (t - a)) / l)) / (1 - Math.exp((-2 * (b - a)) / l));
  return y[j - 1] * w1 + y[j] * w2;
}

/** Nadaraya-Watson con núcleo singular K(u) = |u|^{-a} 1{|u| <= 1} y ventana h (Belkin, Rakhlin y Tsybakov). */
export function nwSingular(x: Float64Array, y: Float64Array, t: number, a: number, h: number): number {
  let lo = lowerBound(x, t - h);
  let num = 0;
  let den = 0;
  for (; lo < x.length && x[lo] <= t + h; lo++) {
    const d = Math.abs(t - x[lo]) / h;
    if (d === 0) return y[lo];
    const w = d ** -a;
    num += w * y[lo];
    den += w;
  }
  return den > 0 ? num / den : 0;
}

/** Interpolante gaussiano sin regularizar: coeficientes por Cholesky. Devuelve null si la matriz no es numéricamente definida positiva. */
export function gaussCoefs(x: Float64Array, y: Float64Array, l: number): { alpha: Float64Array; cond: number } | null {
  const n = x.length;
  const L = new Float64Array(n * n);
  let minPiv = Infinity;
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = Math.exp(-((x[i] - x[j]) ** 2) / (2 * l * l));
      for (let q = 0; q < j; q++) s -= L[i * n + q] * L[j * n + q];
      if (i === j) {
        if (s <= 0) return null;
        L[i * n + i] = Math.sqrt(s);
        minPiv = Math.min(minPiv, s);
      } else L[i * n + j] = s / L[j * n + j];
    }
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = y[i];
    for (let q = 0; q < i; q++) s -= L[i * n + q] * z[q];
    z[i] = s / L[i * n + i];
  }
  const alpha = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i];
    for (let q = i + 1; q < n; q++) s -= L[q * n + i] * alpha[q];
    alpha[i] = s / L[i * n + i];
  }
  if (!alpha.every(Number.isFinite)) return null;
  // n / min L_ii^2 es un indicador de mal condicionamiento (el mismo que usa la celda de la lección)
  return { alpha, cond: n / minPiv };
}

export function gaussEval(x: Float64Array, alpha: Float64Array, t: number, l: number): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += alpha[i] * Math.exp(-((t - x[i]) ** 2) / (2 * l * l));
  return s;
}
