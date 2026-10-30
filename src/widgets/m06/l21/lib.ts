import { createElement, type CSSProperties } from 'react';
import { rng, usePlot, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades compartidas por los interactivos de m06-l21 (AdamW, weight decay y la teoría de Adam).
  Todo se calcula ejecutando los métodos paso a paso, nunca con fórmulas de resultado.
*/

/** Un color por método, el mismo en todas las figuras y en el texto. */
export const COL = {
  adam: 'var(--viz-2)',
  l2: 'var(--viz-8)',
  adamw: 'var(--viz-3)',
  ams: 'var(--viz-7)',
  sgd: 'var(--viz-1)',
  sign: 'var(--viz-5)',
  truth: 'var(--ink-2)',
} as const;

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Formato compacto: tres cifras significativas, notación científica fuera de [1e-3, 1e4). */
export function fmtSig(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : 'NaN';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e4) {
    const d = Math.max(0, digits - 1 - Math.floor(Math.log10(a)));
    return v.toFixed(Math.min(d, 6)).replace('-', '−');
  }
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  return `${m.toFixed(digits - 1).replace('-', '−')}e${e < 0 ? '−' : ''}${Math.abs(e)}`;
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/* ------------------------------------------------------------------------------------------------
   Interactivo 1: L2 frente a decaimiento desacoplado en un cuadrático 2D.
   f_c(θ) = ½ c (θ1 − a)² + ½ (θ2 − b)², gradiente estocástico g = s ⊙ (θ − t) + s ⊙ σ ξ con s = (c, 1).
   Multiplicar la pérdida de la coordenada 1 por c multiplica su gradiente entero (ruido incluido) por c.
------------------------------------------------------------------------------------------------- */

export type RegMode = 'adam' | 'l2' | 'adamw';

export interface Quad2Params {
  c: number;
  lam: number;
  sigma: number;
  eta: number;
  T: number;
  seed: number;
  target: Vec2;
  start: Vec2;
  beta1?: number;
  beta2?: number;
  eps?: number;
}

export interface Quad2Run {
  pts: Vec2[];
  /** tasa de decaimiento por paso que recibe cada coordenada, en cada iteración */
  rate: Vec2[];
  /** media de los últimos iterados (equilibrio estocástico) */
  tail: Vec2;
}

export function runQuad2(mode: RegMode, P: Quad2Params): Quad2Run {
  const { c, lam, sigma, eta, T, seed, target } = P;
  const b1 = P.beta1 ?? 0.9;
  const b2 = P.beta2 ?? 0.999;
  const eps = P.eps ?? 1e-8;
  const R = rng(seed);
  const s: Vec2 = [c, 1];
  let x: Vec2 = [P.start[0], P.start[1]];
  const m = [0, 0];
  const v = [0, 0];
  const pts: Vec2[] = [[x[0], x[1]]];
  const rate: Vec2[] = [[0, 0]];
  const tailN = Math.min(1000, Math.floor(T / 3));
  const acc = [0, 0];
  for (let t = 1; t <= T; t++) {
    const g = [0, 0];
    const r = [0, 0];
    for (let i = 0; i < 2; i++) {
      // el ruido se genera siempre, para que las tres variantes vean la misma secuencia
      const xi = R.normal();
      g[i] = s[i] * (x[i] - target[i]) + s[i] * sigma * xi;
      if (mode === 'l2') g[i] += lam * x[i];
    }
    const bc1 = 1 - Math.pow(b1, t);
    const bc2 = 1 - Math.pow(b2, t);
    const nx: Vec2 = [x[0], x[1]];
    for (let i = 0; i < 2; i++) {
      if (mode === 'adamw') nx[i] *= 1 - eta * lam;
      m[i] = b1 * m[i] + (1 - b1) * g[i];
      v[i] = b2 * v[i] + (1 - b2) * g[i] * g[i];
      const den = Math.sqrt(v[i] / bc2) + eps;
      nx[i] -= (eta * (m[i] / bc1)) / den;
      r[i] = mode === 'adamw' ? eta * lam : mode === 'l2' ? (eta * lam) / den : 0;
    }
    x = nx;
    pts.push([x[0], x[1]]);
    rate.push([r[0], r[1]]);
    if (t > T - tailN) {
      acc[0] += x[0];
      acc[1] += x[1];
    }
  }
  return { pts, rate, tail: [acc[0] / tailN, acc[1] / tailN] };
}

/* ------------------------------------------------------------------------------------------------
   Interactivo 2: el problema online de Reddi, Kale y Kumar (2018).
   F = [−1, 1], f_t(x) = C x si t ≡ 1 (mód 3) y −x en otro caso; el óptimo es x* = −1.
   Adam con β1 = 0, sin corrección de sesgo (como en el artículo), paso α/√t y proyección sobre F.
------------------------------------------------------------------------------------------------- */

export const reddiGrad = (C: number, t: number) => (t % 3 === 1 ? C : -1);

export interface ReddiRun {
  xs: number[];
  /** paso efectivo α_t / √v̂_t */
  eff: number[];
  /** arrepentimiento medio R_t / t */
  regret: number[];
  v: number[];
  /** desplazamiento propuesto en cada paso, −α_t m_t/√v̂_t, antes de proyectar */
  steps: number[];
}

export function runReddi(C: number, beta2: number, T: number, alpha: number, ams: boolean, beta1 = 0): ReddiRun {
  let x = 0;
  let m = 0;
  let v = 0;
  let vh = 0;
  let R = 0;
  const xs = [x];
  const eff = [NaN];
  const regret = [0];
  const vs = [0];
  const steps = [0];
  for (let t = 1; t <= T; t++) {
    const g = reddiGrad(C, t);
    // pérdida de este paso frente a la del óptimo x* = −1
    R += g * x - g * -1;
    m = beta1 * m + (1 - beta1) * g;
    v = beta2 * v + (1 - beta2) * g * g;
    vh = ams ? Math.max(vh, v) : v;
    const a = alpha / Math.sqrt(t);
    const d = -(a * m) / Math.sqrt(vh);
    steps.push(d);
    x = clamp(x + d, -1, 1);
    xs.push(x);
    eff.push(a / Math.sqrt(vh));
    regret.push(R / t);
    vs.push(vh);
  }
  return { xs, eff, regret, v: vs, steps };
}

/**
 * Deriva por periodo de Adam (β1 = 0) en el régimen periódico de v, con el paso constante dentro del periodo:
 * Δx ∝ −C/√v_a + 1/√v_b + 1/√v_c. Positiva: x sube hacia +1 (no converge). Negativa: baja hacia el óptimo −1.
 */
export function reddiDrift(C: number, b: number): number {
  const va = ((1 - b) * C * C + b * (1 - b) + b * b * (1 - b)) / (1 - b * b * b);
  const vb = b * va + (1 - b);
  const vc = b * vb + (1 - b);
  return -C / Math.sqrt(va) + 1 / Math.sqrt(vb) + 1 / Math.sqrt(vc);
}

/** β2 a partir del cual la deriva cambia de signo (bisección; la deriva decrece con β2). */
export function reddiThreshold(C: number): number {
  let lo = 1e-9;
  let hi = 1 - 1e-9;
  if (reddiDrift(C, hi) > 0) return 1;
  if (reddiDrift(C, lo) < 0) return 0;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (reddiDrift(C, mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------------------------------------
   Interactivo 3: Adam visto como signo, en un cuenco alargado f(θ) = ½ θᵀ H θ con H = Rᵀ diag(1, κ) R.
------------------------------------------------------------------------------------------------- */

export type SignMethod = 'sgd' | 'sign' | 'adam';

export interface BowlParams {
  kappa: number;
  rot: number; // grados
  sigma: number;
  beta1: number;
  beta2: number;
  etaAdam: number;
  etaSgd: number;
  T: number;
  seed: number;
  start: Vec2;
  eps?: number;
}

export function bowlH(kappa: number, rotDeg: number): [[number, number], [number, number]] {
  const a = (rotDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // H = R diag(1, κ) Rᵀ con R la rotación de ángulo a
  return [
    [c * c + kappa * s * s, (1 - kappa) * c * s],
    [(1 - kappa) * c * s, s * s + kappa * c * c],
  ];
}

export interface BowlRun {
  pts: Vec2[];
  /** actualización normalizada u_t = −Δθ/η de cada paso */
  u: Vec2[];
  /** coseno entre la actualización de Adam y sign(g_t) */
  cosSign: number[];
  f: number[];
}

export function runBowl(method: SignMethod, P: BowlParams): BowlRun {
  const H = bowlH(P.kappa, P.rot);
  const eps = P.eps ?? 1e-8;
  const R = rng(P.seed);
  let x: Vec2 = [P.start[0], P.start[1]];
  const m = [0, 0];
  const v = [0, 0];
  const f = (p: Vec2) => 0.5 * (p[0] * (H[0][0] * p[0] + H[0][1] * p[1]) + p[1] * (H[1][0] * p[0] + H[1][1] * p[1]));
  const pts: Vec2[] = [[x[0], x[1]]];
  const u: Vec2[] = [];
  const cosSign: number[] = [];
  const fs: number[] = [f(x)];
  const eta = method === 'sgd' ? P.etaSgd : P.etaAdam;
  for (let t = 1; t <= P.T; t++) {
    const g = [H[0][0] * x[0] + H[0][1] * x[1] + P.sigma * R.normal(), H[1][0] * x[0] + H[1][1] * x[1] + P.sigma * R.normal()];
    const step = [0, 0];
    if (method === 'sgd') {
      step[0] = g[0];
      step[1] = g[1];
    } else if (method === 'sign') {
      step[0] = Math.sign(g[0]);
      step[1] = Math.sign(g[1]);
    } else {
      const bc1 = 1 - Math.pow(P.beta1, t);
      const bc2 = 1 - Math.pow(P.beta2, t);
      for (let i = 0; i < 2; i++) {
        m[i] = P.beta1 * m[i] + (1 - P.beta1) * g[i];
        v[i] = P.beta2 * v[i] + (1 - P.beta2) * g[i] * g[i];
        step[i] = m[i] / bc1 / (Math.sqrt(v[i] / bc2) + eps);
      }
      const sg = [Math.sign(g[0]), Math.sign(g[1])];
      const ns = Math.hypot(step[0], step[1]);
      const nsg = Math.hypot(sg[0], sg[1]);
      cosSign.push(ns > 0 && nsg > 0 ? (step[0] * sg[0] + step[1] * sg[1]) / (ns * nsg) : 1);
    }
    u.push([step[0], step[1]]);
    x = [x[0] - eta * step[0], x[1] - eta * step[1]];
    pts.push([x[0], x[1]]);
    fs.push(f(x));
  }
  return { pts, u, cosSign, f: fs };
}

/* ------------------------------------------------------------------------------------------------
   Interactivo 4: clases con frecuencias de tipo Zipf y un modelo lineal softmax.
   K clases, un prototipo μ_k ∈ R^d por clase (normalizado), etiquetas suavizadas con ρ, pérdida ponderada por
   π_k ∝ k^(−s). Descenso por gradiente de lote completo frente a Adam con el mismo número de pasos.
------------------------------------------------------------------------------------------------- */

export interface ZipfData {
  K: number;
  D: number; // d + 1 (sesgo)
  X: Float64Array; // K × D, fila k = (μ_k / √d, 1)
  pi: Float64Array;
  rho: number;
}

export function makeZipf(K: number, d: number, s: number, rho: number, seed: number): ZipfData {
  const R = rng(seed);
  const D = d + 1;
  const X = new Float64Array(K * D);
  for (let k = 0; k < K; k++) {
    for (let j = 0; j < d; j++) X[k * D + j] = R.normal() / Math.sqrt(d);
    X[k * D + d] = 1;
  }
  const pi = new Float64Array(K);
  let z = 0;
  for (let k = 0; k < K; k++) {
    pi[k] = Math.pow(k + 1, -s);
    z += pi[k];
  }
  for (let k = 0; k < K; k++) pi[k] /= z;
  return { K, D, X, pi, rho };
}

/** Grupos de clases por frecuencia (índices desde 0, extremo superior excluido). */
export const ZIPF_GROUPS: [number, number][] = [
  [0, 3],
  [3, 10],
  [10, 30],
  [30, 100],
];

export interface ZipfRun {
  /** pérdida media de cada grupo en cada iteración: groups[g][t] */
  groups: number[][];
  /** pérdida total ponderada por π */
  total: number[];
  diverged: boolean;
}

export function trainZipf(data: ZipfData, opt: 'gd' | 'adam', eta: number, T: number, record = true): ZipfRun {
  const { K, D, X, pi, rho } = data;
  const W = new Float64Array(K * D);
  const G = new Float64Array(K * D);
  const M = new Float64Array(K * D);
  const V = new Float64Array(K * D);
  const z = new Float64Array(K);
  const lossK = new Float64Array(K);
  const b1 = 0.9;
  const b2 = 0.999;
  const eps = 1e-8;
  const groups: number[][] = ZIPF_GROUPS.map(() => []);
  const total: number[] = [];
  let diverged = false;
  const off = rho / K;
  const evalAndGrad = (withGrad: boolean) => {
    if (withGrad) G.fill(0);
    let tot = 0;
    for (let i = 0; i < K; i++) {
      // logits de la muestra i (prototipo de la clase i)
      let mx = -Infinity;
      for (let k = 0; k < K; k++) {
        let a = 0;
        for (let j = 0; j < D; j++) a += W[k * D + j] * X[i * D + j];
        z[k] = a;
        if (a > mx) mx = a;
      }
      let se = 0;
      for (let k = 0; k < K; k++) {
        z[k] = Math.exp(z[k] - mx);
        se += z[k];
      }
      const lse = Math.log(se) + mx;
      // pérdida con etiqueta suavizada: −Σ_k y_k log p_k
      let l = 0;
      for (let k = 0; k < K; k++) {
        const yk = off + (k === i ? 1 - rho : 0);
        const logp = Math.log(z[k] / se);
        l -= yk * logp;
        if (withGrad) {
          const coef = pi[i] * (z[k] / se - yk);
          if (coef !== 0) for (let j = 0; j < D; j++) G[k * D + j] += coef * X[i * D + j];
        }
      }
      if (!Number.isFinite(lse)) diverged = true;
      lossK[i] = l;
      tot += pi[i] * l;
    }
    return tot;
  };
  const push = (tot: number) => {
    if (!record) return;
    total.push(tot);
    ZIPF_GROUPS.forEach(([a, b], gi) => {
      let sum = 0;
      for (let k = a; k < b; k++) sum += lossK[k];
      groups[gi].push(sum / (b - a));
    });
  };
  for (let t = 1; t <= T; t++) {
    const tot = evalAndGrad(true);
    push(tot);
    if (!Number.isFinite(tot)) {
      diverged = true;
      break;
    }
    if (opt === 'gd') {
      for (let q = 0; q < K * D; q++) W[q] -= eta * G[q];
    } else {
      const bc1 = 1 - Math.pow(b1, t);
      const bc2 = 1 - Math.pow(b2, t);
      for (let q = 0; q < K * D; q++) {
        M[q] = b1 * M[q] + (1 - b1) * G[q];
        V[q] = b2 * V[q] + (1 - b2) * G[q] * G[q];
        W[q] -= (eta * (M[q] / bc1)) / (Math.sqrt(V[q] / bc2) + eps);
      }
    }
  }
  if (!diverged) {
    const tot = evalAndGrad(false);
    if (!record) total.push(tot);
    else push(tot);
    if (!Number.isFinite(tot)) diverged = true;
  } else if (!record) total.push(Infinity);
  return { groups, total, diverged };
}
