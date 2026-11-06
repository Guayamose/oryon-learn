/*
  Utilidades de los interactivos de m12-l21 (estimación contrastiva: de NCE a InfoNCE).
  - NCE en 1D: modelo exponencial de grado 4, muestreo exacto por la inversa de la función de distribución en una
    rejilla, ajuste por regresión logística (Newton con búsqueda lineal).
  - InfoNCE con el crítico óptimo sobre gaussianas correlacionadas, y NWJ con su crítico óptimo.
  - Incrustaciones de vecinos como estimación contrastiva (Damrich et al., 2023): t-SNE exacto, NCE con Z aprendida,
    muestreo negativo con normalización fija Z̄ y la versión de UMAP (q = 1/d²), todas con el gradiente esperado exacto.
  - Piezas de presentación (escalas, texto SVG con halo, marcas de eje).
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;
export { p2 };

/* ------------------------------------------------------------------ */
/* Presentación                                                        */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, q0: number, q1: number): Scale =>
  (v) =>
    p2(q0 + ((v - d0) / (d1 - d0 || 1)) * (q1 - q0));

/** Escalas con la misma unidad en x e y que encajan los puntos en w x hgt. */
export function fitScales(pts: ArrayLike<number>[], w: number, hgt: number, pad = 12): { sx: Scale; sy: Scale; k: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  const rx = x1 - x0 > 0 ? x1 - x0 : 1;
  const ry = y1 - y0 > 0 ? y1 - y0 : 1;
  const k = Math.min((w - 2 * pad) / rx, (hgt - 2 * pad) / ry);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { sx: (v) => p2(w / 2 + (v - cx) * k), sy: (v) => p2(hgt / 2 - (v - cy) * k), k };
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/^-/, '−');

/** Marcas «bonitas» para un eje lineal. */
export function linearTicks(lo: number, hi: number, target = 5): { v: number; label: string }[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  const out: { v: number; label: string }[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: minus(String(Math.abs(vv) < 1e-12 ? 0 : Number(vv.toPrecision(6)))) });
  }
  return out;
}

/** log(1 + e^g) estable. */
export const softplus = (g: number) => (g > 0 ? g + Math.log1p(Math.exp(-g)) : Math.log1p(Math.exp(g)));
export const sigmoid = (g: number) => (g >= 0 ? 1 / (1 + Math.exp(-g)) : Math.exp(g) / (1 + Math.exp(g)));

/** Resuelve A x = b (n pequeño) por eliminación con pivoteo parcial. Devuelve null si es singular. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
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
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* NCE en una dimensión                                                */
/* ------------------------------------------------------------------ */

/**
 * Densidad de los datos: log p̃(x) = 0.6 x + 4 x² − 2 x⁴ (bimodal, asimétrica). El modelo es la familia exponencial
 * log p_m(x) = θ₁x + θ₂x² + θ₃x³ + θ₄x⁴ + c, que la contiene con θ* = (0.6, 4, 0, −2) y c* = −log Z.
 */
export const TRUE_TH = [0.6, 4, 0, -2];
export const polyLog = (x: number, th: number[]) => th[0] * x + th[1] * x * x + th[2] * x ** 3 + th[3] * x ** 4;

const GX0 = -4;
const GX1 = 4;
const GN = 8001;
const GDX = (GX1 - GX0) / (GN - 1);
let gridCache: { xs: Float64Array; cdf: Float64Array; logZ: number } | null = null;
/** Rejilla fina con la función de distribución de los datos y log Z (regla del trapecio). */
export function dataGrid() {
  if (gridCache) return gridCache;
  const xs = new Float64Array(GN);
  const pd = new Float64Array(GN);
  for (let i = 0; i < GN; i++) {
    xs[i] = GX0 + i * GDX;
    pd[i] = Math.exp(polyLog(xs[i], TRUE_TH));
  }
  const cdf = new Float64Array(GN);
  for (let i = 1; i < GN; i++) cdf[i] = cdf[i - 1] + 0.5 * (pd[i] + pd[i - 1]) * GDX;
  const Z = cdf[GN - 1];
  for (let i = 0; i < GN; i++) cdf[i] /= Z;
  gridCache = { xs, cdf, logZ: Math.log(Z) };
  return gridCache;
}

/** Muestras exactas (salvo la rejilla) por la inversa de la función de distribución. */
export function sampleData(seed: number, n: number): Float64Array {
  const { xs, cdf } = dataGrid();
  const r = rng(seed);
  const out = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    const u = r.uniform();
    let lo = 0;
    let hi = GN - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid;
      else hi = mid;
    }
    const f = (u - cdf[lo]) / (cdf[hi] - cdf[lo] || 1);
    out[t] = xs[lo] + f * GDX;
  }
  return out;
}

export function sampleNoise(seed: number, n: number, mu: number, sig: number): Float64Array {
  const r = rng(seed);
  const out = new Float64Array(n);
  for (let t = 0; t < n; t++) out[t] = r.normal(mu, sig);
  return out;
}

export const logGauss = (x: number, mu: number, sig: number) => -((x - mu) ** 2) / (2 * sig * sig) - Math.log(Math.sqrt(2 * Math.PI) * sig);

export interface NceFit {
  /** (θ₁, θ₂, θ₃, θ₄, c) */
  th: number[];
  /** convergió y el modelo es normalizable (θ₄ < 0) */
  ok: boolean;
  iters: number;
  /** fracción de muestras bien clasificadas */
  acc: number;
}

const FS = 2; // escala de las características: u = x / FS, para que u⁴ no domine el hessiano

/**
 * NCE: regresión logística de datos (clase 1) frente a ruido N(mu, sig²) (clase 0) con logit
 * G(x) = log p_m(x) − log(ν p_n(x)). Newton con búsqueda lineal hacia atrás sobre la log-verosimilitud.
 */
export function fitNce(xd: Float64Array, xn: Float64Array, mu: number, sig: number, nu: number, maxIter = 60): NceFit {
  const nd = xd.length;
  const nt = nd + xn.length;
  const F = new Float64Array(nt * 5);
  const off = new Float64Array(nt);
  const y = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    const x = t < nd ? xd[t] : xn[t - nd];
    const u = x / FS;
    F[t * 5] = u;
    F[t * 5 + 1] = u * u;
    F[t * 5 + 2] = u * u * u;
    F[t * 5 + 3] = u * u * u * u;
    F[t * 5 + 4] = 1;
    off[t] = -logGauss(x, mu, sig) - Math.log(nu);
    y[t] = t < nd ? 1 : 0;
  }
  const lin = (w: number[], t: number) => F[t * 5] * w[0] + F[t * 5 + 1] * w[1] + F[t * 5 + 2] * w[2] + F[t * 5 + 3] * w[3] + F[t * 5 + 4] * w[4] + off[t];
  const J = (w: number[]) => {
    let s = 0;
    for (let t = 0; t < nt; t++) {
      const G = lin(w, t);
      s += (y[t] ? G : 0) - softplus(G);
    }
    return s;
  };
  let w = [0, 0, 0, 0, 0];
  let j = J(w);
  let it = 0;
  let ok = true;
  for (it = 0; it < maxIter; it++) {
    const g = [0, 0, 0, 0, 0];
    const H = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]);
    for (let t = 0; t < nt; t++) {
      const hh = sigmoid(lin(w, t));
      const r = y[t] - hh;
      const v = hh * (1 - hh);
      for (let a = 0; a < 5; a++) {
        const fa = F[t * 5 + a];
        g[a] += r * fa;
        for (let b = a; b < 5; b++) H[a][b] += v * fa * F[t * 5 + b];
      }
    }
    for (let a = 0; a < 5; a++) {
      H[a][a] += 1e-9;
      for (let b = 0; b < a; b++) H[a][b] = H[b][a];
    }
    const step = solve(H, g);
    if (!step || step.some((v) => !Number.isFinite(v))) {
      ok = false;
      break;
    }
    let a = 1;
    let wn = w.map((v, k) => v + a * step[k]);
    let jn = J(wn);
    while (!(jn >= j) && a > 1e-6) {
      a /= 2;
      wn = w.map((v, k) => v + a * step[k]);
      jn = J(wn);
    }
    if (!(jn >= j)) break;
    w = wn;
    const gain = jn - j;
    j = jn;
    if (gain < 1e-9) break;
  }
  const th = [w[0] / FS, w[1] / FS ** 2, w[2] / FS ** 3, w[3] / FS ** 4, w[4]];
  let hits = 0;
  for (let t = 0; t < nt; t++) if ((lin(w, t) > 0 ? 1 : 0) === y[t]) hits++;
  if (!(th[3] < 0) || th.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e4)) ok = false;
  return { th, ok, iters: it, acc: hits / nt };
}

/** ∫ exp(log p_m) en la rejilla [−4, 4] y KL(p_d ‖ p_m) generalizada: ∫ p_d log(p_d/p_m) − 1 + ∫ p_m. */
export function modelStats(th: number[]) {
  const { logZ } = dataGrid();
  let mass = 0;
  let kl = 0;
  const n = 1601;
  const dx = 8 / (n - 1);
  for (let i = 0; i < n; i++) {
    const x = -4 + i * dx;
    const lm = polyLog(x, th) + th[4];
    const ld = polyLog(x, TRUE_TH) - logZ;
    const wgt = i === 0 || i === n - 1 ? 0.5 : 1;
    mass += wgt * Math.exp(Math.min(lm, 700)) * dx;
    kl += wgt * Math.exp(ld) * (ld - lm) * dx;
  }
  return { mass, kl: kl - 1 + mass };
}

/* ------------------------------------------------------------------ */
/* InfoNCE y NWJ con el crítico óptimo (gaussianas, una coordenada)    */
/* ------------------------------------------------------------------ */

/** ρ tal que −½ log(1 − ρ²) = I. */
export const rhoOf = (I: number) => Math.sqrt(-Math.expm1(-2 * I));

export interface BoundStats {
  nceMean: number;
  nceSd: number;
  nwjMean: number;
  nwjSd: number;
}

/**
 * Estimaciones en lotes de N pares (x_i, y_i) con Y = ρX + √(1−ρ²) ε y crítico óptimo
 * log r(x, y) = −½log(1−ρ²) − (y − ρx)²/(2(1−ρ²)) + y²/2.
 * InfoNCE: media de log( r_ii / ((1/N) Σ_j r_ij) ). NWJ (crítico 1 + log r): 1 + media log r_ii − media_{i≠j} r_ij.
 */
export function optimalBounds(I: number, N: number, batches: number, seed: number): BoundStats {
  const rho = rhoOf(I);
  const s2 = Math.exp(-2 * I); // 1 − ρ²
  const s = Math.sqrt(s2);
  const half = 0.5 * Math.log(s2);
  const r = rng(seed);
  const x = new Float64Array(N);
  const yv = new Float64Array(N);
  const nce: number[] = [];
  const nwj: number[] = [];
  const row = new Float64Array(N);
  for (let b = 0; b < batches; b++) {
    for (let i = 0; i < N; i++) {
      x[i] = r.normal();
      yv[i] = rho * x[i] + s * r.normal();
    }
    let accN = 0;
    let pos = 0;
    let negSum = 0;
    for (let i = 0; i < N; i++) {
      let mx = -Infinity;
      for (let j = 0; j < N; j++) {
        const d = yv[j] - rho * x[i];
        const lr = -half - (d * d) / (2 * s2) + (yv[j] * yv[j]) / 2;
        row[j] = lr;
        if (lr > mx) mx = lr;
      }
      let se = 0;
      for (let j = 0; j < N; j++) {
        const e = Math.exp(row[j] - mx);
        se += e;
        if (j !== i) negSum += Math.exp(Math.min(row[j], 700));
      }
      const lse = mx + Math.log(se);
      accN += row[i] - (lse - Math.log(N));
      pos += row[i];
    }
    nce.push(accN / N);
    nwj.push(1 + pos / N - negSum / (N * (N - 1)));
  }
  const ms = (a: number[]) => {
    const m = a.reduce((p, q) => p + q, 0) / a.length;
    const v = a.length > 1 ? a.reduce((p, q) => p + (q - m) ** 2, 0) / (a.length - 1) : 0;
    return [m, Math.sqrt(v)];
  };
  const [nm, nsd] = ms(nce);
  const [wm, wsd] = ms(nwj);
  return { nceMean: nm, nceSd: nsd, nwjMean: wm, nwjSd: wsd };
}

/* ------------------------------------------------------------------ */
/* Incrustaciones de vecinos como estimación contrastiva               */
/* ------------------------------------------------------------------ */

export interface NeData {
  n: number;
  X: Float64Array[];
  /** supergrupo (0, 1, 2) o 3 para el puente */
  sup: Uint8Array;
  /** subgrupo dentro del supergrupo (0, 1, 2) */
  sub: Uint8Array;
  /** adyacencia simétrica del grafo de k vecinos (n·n) */
  adj: Uint8Array;
  edges: number;
  nn: Int32Array[];
  init: Float64Array;
  /** distancias originales de los pares i < j, para la correlación global */
  dOrig: Float64Array;
}

export const NE_K = 15;
export const NE_M = 5;

/**
 * Datos sintéticos en R^20: 3 supergrupos × 3 subgrupos × 40 puntos (subgrupos que se tocan) y un puente de 50 puntos
 * que une los supergrupos 0 y 1. Grafo simétrico de 15 vecinos; p uniforme sobre sus aristas (no ordenadas), como en Damrich et al. (2023).
 */
export function makeNeData(seed = 7): NeData {
  const D = 20;
  const r = rng(seed);
  const vec = (sd: number) => Array.from({ length: D }, () => r.normal(0, sd));
  const C = [vec(6), vec(6), vec(6)];
  const X: Float64Array[] = [];
  const sup: number[] = [];
  const sub: number[] = [];
  for (let s = 0; s < 3; s++)
    for (let t = 0; t < 3; t++) {
      const off = vec(0.8);
      for (let k = 0; k < 40; k++) {
        X.push(Float64Array.from({ length: D }, (_, d) => C[s][d] + off[d] + r.normal(0, 0.7)));
        sup.push(s);
        sub.push(t);
      }
    }
  for (let k = 0; k < 50; k++) {
    const u = k / 49;
    X.push(Float64Array.from({ length: D }, (_, d) => C[0][d] + u * (C[1][d] - C[0][d]) + r.normal(0, 0.5)));
    sup.push(3);
    sub.push(0);
  }
  const n = X.length;
  const D2 = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let s = 0;
      for (let d = 0; d < D; d++) s += (X[i][d] - X[j][d]) ** 2;
      D2[i * n + j] = s;
      D2[j * n + i] = s;
    }
  const nn: Int32Array[] = [];
  const adj = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) {
    const idx = Array.from({ length: n }, (_, j) => j).filter((j) => j !== i);
    idx.sort((a, b) => D2[i * n + a] - D2[i * n + b]);
    nn.push(Int32Array.from(idx.slice(0, NE_K)));
    for (const j of idx.slice(0, NE_K)) {
      adj[i * n + j] = 1;
      adj[j * n + i] = 1;
    }
  }
  let edges = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges += adj[i * n + j];
  // PCA a 2D por iteración de la potencia sobre la covarianza (20 × 20), escalada a desviación 1 en la 1.ª coordenada
  const mean = new Float64Array(D);
  for (const x of X) for (let d = 0; d < D; d++) mean[d] += x[d] / n;
  const Cv = Array.from({ length: D }, () => new Float64Array(D));
  for (const x of X) for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) Cv[a][b] += ((x[a] - mean[a]) * (x[b] - mean[b])) / n;
  const pcs: Float64Array[] = [];
  for (let c = 0; c < 2; c++) {
    let v = Float64Array.from({ length: D }, (_, d) => Math.cos(1 + d * (c + 1)));
    for (let it = 0; it < 300; it++) {
      const w = new Float64Array(D);
      for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) w[a] += Cv[a][b] * v[b];
      for (const p of pcs) {
        let dot = 0;
        for (let d = 0; d < D; d++) dot += w[d] * p[d];
        for (let d = 0; d < D; d++) w[d] -= dot * p[d];
      }
      const nr = Math.hypot(...w);
      v = w.map((q) => q / nr);
    }
    pcs.push(v);
  }
  const init = new Float64Array(2 * n);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 2; c++) {
      let s = 0;
      for (let d = 0; d < D; d++) s += (X[i][d] - mean[d]) * pcs[c][d];
      init[2 * i + c] = s;
    }
  let sd = 0;
  for (let i = 0; i < n; i++) sd += init[2 * i] ** 2 / n;
  sd = Math.sqrt(sd);
  for (let k = 0; k < 2 * n; k++) init[k] /= sd;
  const dOrig = new Float64Array((n * (n - 1)) / 2);
  let q = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) dOrig[q++] = Math.sqrt(D2[i * n + j]);
  return { n, X, sup: Uint8Array.from(sup), sub: Uint8Array.from(sub), adj, edges, nn, init, dOrig };
}

export type NeMode = 'tsne' | 'nce' | 'neg' | 'umap';

/**
 * Descenso por gradiente con momento sobre la pérdida esperada (sumas exactas sobre todos los pares, sin muestreo).
 * Pares no ordenados X = {i < j}, |X| = n(n − 1)/2; p uniforme sobre las aristas; ξ uniforme sobre X; φ = 1/(1 + d²).
 *  - tsne: KL de t-SNE, coeficiente 2(p φ − φ²/Z) con Z = Σ φ.
 *  - neg:  q = φ/Z̄ con Z̄ fijo, h = q/(q + mξ); coeficiente 2 w (p φ − φ²/Z̄), w = c/(φ + c), c = Z̄ m/|X|.
 *  - nce:  igual con Z̄ aprendida: tras cada paso, Z̄ ← Σ w φ / Σ w p (punto fijo de ∂L/∂log Z̄ = 0).
 *  - umap: NEG con q = 1/d², h = φ; coeficiente 2(p φ − mξ φ²/(1 − φ)), con 1 − φ ≥ 10⁻³.
 * 200 iteraciones con la atracción multiplicada por 12 (exageración temprana) y momento 0.5; después, momento 0.8.
 */
export class NeRun {
  Y: Float64Array;
  vel: Float64Array;
  it = 0;
  Zbar: number;
  sumPhi = 0;
  readonly total = 600;
  private n: number;
  private nX: number;
  private p: number;
  constructor(
    private data: NeData,
    private mode: NeMode,
    Zbar: number,
  ) {
    this.n = data.n;
    this.Y = Float64Array.from(data.init);
    this.vel = new Float64Array(2 * data.n);
    this.nX = (data.n * (data.n - 1)) / 2;
    this.p = 1 / data.edges;
    this.Zbar = Zbar;
  }
  get done() {
    return this.it >= this.total;
  }
  step(k: number) {
    const { n, nX, mode } = this;
    const adj = this.data.adj;
    const Y = this.Y;
    const g = new Float64Array(2 * n);
    for (let s = 0; s < k && this.it < this.total; s++, this.it++) {
      const ee = this.it < 200 ? 12 : 1;
      const mom = this.it < 200 ? 0.5 : 0.8;
      const lr = n;
      g.fill(0);
      let Z = this.Zbar;
      if (mode === 'tsne') {
        Z = 0;
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < n; j++) {
            const dx = Y[2 * i] - Y[2 * j];
            const dy = Y[2 * i + 1] - Y[2 * j + 1];
            Z += 1 / (1 + dx * dx + dy * dy);
          }
      }
      const c = (this.Zbar * NE_M) / nX;
      const mxi = NE_M / nX;
      let sumPhi = 0;
      let swp = 0;
      let sw = 0;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const dx = Y[2 * i] - Y[2 * j];
          const dy = Y[2 * i + 1] - Y[2 * j + 1];
          const d2 = dx * dx + dy * dy;
          const phi = 1 / (1 + d2);
          sumPhi += phi;
          const pe = adj[i * n + j] ? this.p : 0;
          let coef: number;
          if (mode === 'tsne') coef = 2 * (ee * pe * phi - (phi * phi) / Z);
          else if (mode === 'umap') coef = 2 * (ee * pe * phi - (mxi * phi * phi) / Math.max(1 - phi, 1e-3));
          else {
            const w = c / (phi + c);
            coef = 2 * w * (ee * pe * phi - (phi * phi) / this.Zbar);
            if (mode === 'nce') {
              swp += w * phi;
              sw += w * pe;
            }
          }
          g[2 * i] += coef * dx;
          g[2 * i + 1] += coef * dy;
          g[2 * j] -= coef * dx;
          g[2 * j + 1] -= coef * dy;
        }
      let mx = 0;
      let my = 0;
      for (let i = 0; i < n; i++) {
        let gx = lr * g[2 * i];
        let gy = lr * g[2 * i + 1];
        if (mode === 'umap') {
          // como umap-learn, que recorta cada actualización a 4: la repulsión 1/(1 − φ) es singular en d = 0
          const gn = Math.hypot(gx, gy);
          if (gn > 4) {
            gx *= 4 / gn;
            gy *= 4 / gn;
          }
        }
        this.vel[2 * i] = mom * this.vel[2 * i] - gx;
        this.vel[2 * i + 1] = mom * this.vel[2 * i + 1] - gy;
        Y[2 * i] += this.vel[2 * i];
        Y[2 * i + 1] += this.vel[2 * i + 1];
        mx += Y[2 * i] / n;
        my += Y[2 * i + 1] / n;
      }
      for (let i = 0; i < n; i++) {
        Y[2 * i] -= mx;
        Y[2 * i + 1] -= my;
      }
      this.sumPhi = sumPhi;
      if (mode === 'nce' && sw > 0) this.Zbar = swp / sw;
      if (mode === 'tsne') this.Zbar = Z;
    }
  }
  points(): [number, number][] {
    return Array.from({ length: this.n }, (_, i) => [this.Y[2 * i], this.Y[2 * i + 1]] as [number, number]);
  }
}

/** Fracción de los k vecinos originales que siguen siendo vecinos en la incrustación. */
export function knnRecall(data: NeData, Y: Float64Array): number {
  const n = data.n;
  let acc = 0;
  const d = new Float64Array(n);
  const idx = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) d[j] = j === i ? Infinity : (Y[2 * i] - Y[2 * j]) ** 2 + (Y[2 * i + 1] - Y[2 * j + 1]) ** 2;
    const s = idx.slice().sort((a, b) => d[a] - d[b]).slice(0, NE_K);
    const set = new Set(data.nn[i]);
    let c = 0;
    for (const j of s) if (set.has(j)) c++;
    acc += c / NE_K;
  }
  return acc / n;
}

/** Correlación de Pearson entre las distancias por pares originales y las de la incrustación. */
export function distCorr(data: NeData, Y: Float64Array): number {
  const n = data.n;
  const a = data.dOrig;
  let q = 0;
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const b = Math.hypot(Y[2 * i] - Y[2 * j], Y[2 * i + 1] - Y[2 * j + 1]);
      const x = a[q++];
      sa += x;
      sb += b;
      saa += x * x;
      sbb += b * b;
      sab += x * b;
    }
  const m = q;
  const cov = sab / m - (sa / m) * (sb / m);
  return cov / Math.sqrt((saa / m - (sa / m) ** 2) * (sbb / m - (sb / m) ** 2));
}
