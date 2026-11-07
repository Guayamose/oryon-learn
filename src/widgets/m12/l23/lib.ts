/*
  Utilidades de los interactivos de m12-l23 (métodos sin negativos y colapso de representaciones).
  - Álgebra de matrices pequeñas (filas de Float64Array) y autovalores simétricos por Jacobi.
  - Modelo siamés lineal de Tian, Chen y Ganguli (2021) con gradientes esperados en forma cerrada: es el mismo
    modelo, con la misma inicialización determinista, que la celda «Dinámica de colapso en el modelo lineal».
  - Datos de juguete con contenido compartido entre vistas y estilo propio de cada vista, y entrenamiento de un
    codificador lineal con Barlow Twins o VICReg (gradientes a mano, Adam).
  - Sinkhorn-Knopp paso a paso.
  - Rango efectivo (Roy y Vetterli, 2007) y piezas de presentación.
*/
import { createElement as h, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp, r2, rng } from '@/widgets/kit';

export const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Matrices pequeñas                                                   */
/* ------------------------------------------------------------------ */

export type M = number[][];

export const zeros = (r: number, c: number): M => Array.from({ length: r }, () => new Array(c).fill(0));
export const eye = (n: number): M => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const T = (A: M): M => A[0].map((_, j) => A.map((row) => row[j]));
export function mul(A: M, B: M): M {
  const r = A.length;
  const k = B.length;
  const c = B[0].length;
  const out = zeros(r, c);
  for (let i = 0; i < r; i++) {
    const oi = out[i];
    const ai = A[i];
    for (let l = 0; l < k; l++) {
      const a = ai[l];
      if (a === 0) continue;
      const bl = B[l];
      for (let j = 0; j < c; j++) oi[j] += a * bl[j];
    }
  }
  return out;
}
export const add = (A: M, B: M, s = 1): M => A.map((row, i) => row.map((v, j) => v + s * B[i][j]));
export const scale = (A: M, s: number): M => A.map((row) => row.map((v) => v * s));
export const trace = (A: M) => A.reduce((s, row, i) => s + row[i], 0);
export const copy = (A: M): M => A.map((row) => row.slice());

/** Autovalores (descendentes) y autovectores (columnas de V) de una matriz simétrica, por rotaciones de Jacobi. */
export function eigSym(S: M): { values: number[]; vectors: M } {
  const n = S.length;
  const A = copy(S);
  const V = eye(n);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const idx = A.map((_, i) => i).sort((a, b) => A[b][b] - A[a][a]);
  return { values: idx.map((i) => A[i][i]), vectors: V.map((row) => idx.map((i) => row[i])) };
}

/** Rango efectivo exp(H(p)) con p_k = σ_k / Σ σ_j (Roy y Vetterli, 2007). */
export function effRank(sv: number[]): number {
  const s = sv.map((v) => Math.max(0, v));
  const tot = s.reduce((a, b) => a + b, 0);
  if (tot <= 0) return 0;
  let H = 0;
  for (const v of s) {
    const p = v / tot;
    if (p > 0) H -= p * Math.log(p);
  }
  return Math.exp(H);
}

/* ------------------------------------------------------------------ */
/* Modelo siamés lineal (Tian, Chen y Ganguli, 2021)                   */
/* ------------------------------------------------------------------ */

/** Varianzas de los datos en su base propia: X = diag(SIAM_X). Aumento: ruido isótropo X' = σ² I. */
export const SIAM_X = [2.0, 1.5, 1.0, 0.7, 0.45, 0.3];
export const SIAM_STEPS = 4000;
export const SIAM_EVERY = 40;
export const SIAM_LR = 0.05;
export const SIAM_M = 0.99;

/** Inicialización determinista pseudoaleatoria, idéntica a la de la celda de Python: 0.25 · (frac(sin(·)·43758.5453) − 0.5). */
export function hashInit(r: number, c: number, off: number, amp = 0.25): M {
  const out = zeros(r, c);
  for (let i = 0; i < r; i++)
    for (let j = 0; j < c; j++) {
      const v = Math.sin(12.9898 * (i + 1) + 78.233 * (j + 1) + off) * 43758.5453;
      out[i][j] = amp * (v - Math.floor(v) - 0.5);
    }
  return out;
}

export interface SiamCfg {
  pred: boolean;
  sg: boolean;
  ema: boolean;
  eta: number;
  ap: number;
  s2: number;
}
export interface SiamSnap {
  t: number;
  sv: number[];
  loss: number;
  p: number[];
}

/**
 * Descenso por gradiente (paso SIAM_LR) del modelo lineal: online W (d×n), predictor W_p (d×d), objetivo W_a.
 * Pérdida J = ½ E‖W_p W x₁ − W_a x₂‖², con x₁ = x + e₁, x₂ = x + e₂, E[xxᵀ] = X, E[eeᵀ] = σ² I.
 * Gradientes esperados: ∂J/∂W_p = (W_p W (X+X') − W_a X) Wᵀ, ∂J/∂W = W_pᵀ (W_p W (X+X') − W_a X).
 * Sin stop-gradient (y sin media móvil, W_a = W) se suma la derivada por la rama objetivo: −(W_p W X − W (X+X')).
 * Con media móvil, W_a ← m W_a + (1 − m) W tras cada paso. Weight decay η sobre W y W_p.
 * Registra, cada SIAM_EVERY pasos, la raíz de los autovalores de W X Wᵀ (desviaciones típicas de la representación
 * en sus direcciones principales), la pérdida y los autovalores de la parte simétrica de W_p.
 */
export function runSiamese(cfg: SiamCfg): SiamSnap[] {
  const n = SIAM_X.length;
  const d = n;
  const X: M = SIAM_X.map((v, i) => SIAM_X.map((_, j) => (i === j ? v : 0)));
  const XX: M = SIAM_X.map((v, i) => SIAM_X.map((_, j) => (i === j ? v + cfg.s2 : 0)));
  let W = hashInit(d, n, 0);
  let Wp = cfg.pred ? hashInit(d, d, 3.7) : eye(d);
  let Wa = copy(W);
  const out: SiamSnap[] = [];
  for (let t = 0; t <= SIAM_STEPS; t++) {
    const tgt = cfg.ema ? Wa : W;
    const WpW = mul(Wp, W);
    const R = add(mul(WpW, XX), mul(tgt, X), -1); // W_p W (X+X') − W_a X
    if (t % SIAM_EVERY === 0) {
      const F = mul(mul(W, X), T(W));
      const ev = eigSym(F).values.map((v) => Math.sqrt(Math.max(0, v)));
      // ½ tr(W_p W (X+X') Wᵀ W_pᵀ − 2 W_a X Wᵀ W_pᵀ + W_a (X+X') W_aᵀ)
      const a = trace(mul(mul(WpW, XX), T(WpW)));
      const b = trace(mul(mul(tgt, X), T(WpW)));
      const c = trace(mul(mul(tgt, XX), T(tgt)));
      const Ps = add(Wp, T(Wp));
      const pv = eigSym(scale(Ps, 0.5)).values;
      out.push({ t, sv: ev, loss: 0.5 * (a - 2 * b + c), p: pv });
    }
    if (t === SIAM_STEPS) break;
    let gW = mul(T(Wp), R);
    if (!cfg.sg && !cfg.ema) gW = add(gW, add(mul(WpW, X), mul(W, XX), -1), -1);
    const gWp = mul(R, T(W));
    W = add(W, add(gW, W, cfg.eta), -SIAM_LR);
    if (cfg.pred) Wp = add(Wp, add(scale(gWp, cfg.ap), Wp, cfg.eta), -SIAM_LR);
    if (cfg.ema) Wa = add(scale(Wa, SIAM_M), W, 1 - SIAM_M);
  }
  return out;
}

/** Diagnóstico a partir de las desviaciones típicas finales. */
export function diagnose(sv: number[], tol = 1e-2): { alive: number; kind: 'completo' | 'dimensional' | 'sano' } {
  const alive = sv.filter((v) => v > tol).length;
  return { alive, kind: alive === 0 ? 'completo' : alive < sv.length ? 'dimensional' : 'sano' };
}

/* ------------------------------------------------------------------ */
/* Datos de juguete: contenido compartido, estilo propio de cada vista */
/* ------------------------------------------------------------------ */

export const TOY = { n: 10, k: 4, q: 4, K: 5, B: 256 };

export interface Toy {
  X1: M;
  X2: M;
  labels: number[];
}

/**
 * x_v = A c + B u_v + 0.15 ε_v en R^10: c ∈ R^4 es el contenido (5 grupos a radio 1.8 más ruido 0.4), común a las dos
 * vistas; u_v ∈ R^4 es el «estilo» (desviación 1), independiente en cada vista, y ε_v ruido isótropo. A y B son
 * columnas ortonormales distintas de una base aleatoria de R^10, así que hay exactamente 4 direcciones invariantes.
 */
export function makeToy(seed = 7): Toy {
  const g = rng(seed);
  const { n, k, q, K, B } = TOY;
  // base ortonormal por Gram-Schmidt
  const basis: number[][] = [];
  while (basis.length < n) {
    let v = Array.from({ length: n }, () => g.normal());
    for (const b of basis) {
      const dp = v.reduce((s, x, i) => s + x * b[i], 0);
      v = v.map((x, i) => x - dp * b[i]);
    }
    const nr = Math.hypot(...v);
    if (nr > 1e-6) basis.push(v.map((x) => x / nr));
  }
  const cent = Array.from({ length: K }, () => {
    const v = Array.from({ length: k }, () => g.normal());
    const nr = Math.hypot(...v);
    return v.map((x) => (1.8 * x) / nr);
  });
  const labels = Array.from({ length: B }, (_, i) => i % K);
  const C = labels.map((l) => cent[l].map((x) => x + 0.4 * g.normal()));
  const view = () =>
    C.map((c) => {
      const u = Array.from({ length: q }, () => g.normal());
      const x = new Array(n).fill(0);
      for (let a = 0; a < k; a++) for (let i = 0; i < n; i++) x[i] += c[a] * basis[a][i];
      for (let a = 0; a < q; a++) for (let i = 0; i < n; i++) x[i] += u[a] * basis[k + a][i];
      for (let i = 0; i < n; i++) x[i] += 0.15 * g.normal();
      return x;
    });
  return { X1: view(), X2: view(), labels };
}

/** Adam sobre una matriz. */
function adamStep(W: M, G: M, m: M, v: M, t: number, lr: number) {
  const b1 = 0.9;
  const b2 = 0.999;
  for (let i = 0; i < W.length; i++)
    for (let j = 0; j < W[0].length; j++) {
      const g = G[i][j];
      m[i][j] = b1 * m[i][j] + (1 - b1) * g;
      v[i][j] = b2 * v[i][j] + (1 - b2) * g * g;
      const mh = m[i][j] / (1 - b1 ** t);
      const vh = v[i][j] / (1 - b2 ** t);
      W[i][j] -= (lr * mh) / (Math.sqrt(vh) + 1e-8);
    }
}

const colMeans = (Z: M) => Z[0].map((_, j) => Z.reduce((s, r) => s + r[j], 0) / Z.length);
const center = (Z: M) => {
  const m = colMeans(Z);
  return Z.map((r) => r.map((v, j) => v - m[j]));
};

/** Covarianza (B − 1) y espectro de Z. */
export function covSpectrum(Z: M): { cov: M; values: number[]; vectors: M } {
  const Zc = center(Z);
  const cov = scale(mul(T(Zc), Zc), 1 / (Z.length - 1));
  const { values, vectors } = eigSym(cov);
  return { cov, values: values.map((v) => Math.max(0, v)), vectors };
}

/** Exactitud del centroide más cercano (las etiquetas solo se usan para evaluar). */
export function centroidAcc(Z: M, labels: number[], K: number): number {
  const d = Z[0].length;
  const cen = zeros(K, d);
  const cnt = new Array(K).fill(0);
  Z.forEach((z, i) => {
    cnt[labels[i]]++;
    z.forEach((v, j) => (cen[labels[i]][j] += v));
  });
  cen.forEach((c, l) => c.forEach((_, j) => (c[j] /= Math.max(1, cnt[l]))));
  let ok = 0;
  Z.forEach((z, i) => {
    let best = 0;
    let bd = Infinity;
    for (let l = 0; l < K; l++) {
      let s = 0;
      for (let j = 0; j < d; j++) s += (z[j] - cen[l][j]) ** 2;
      if (s < bd) {
        bd = s;
        best = l;
      }
    }
    if (best === labels[i]) ok++;
  });
  return ok / Z.length;
}

/* ---------------------------- VICReg ------------------------------ */

export interface VicCfg {
  lam: number;
  mu: number;
  nu: number;
  d?: number;
  steps?: number;
  lr?: number;
}
export interface VicResult {
  Z1: M;
  Z2: M;
  hist: { t: number; s: number; v: number; c: number }[];
}

/**
 * Codificador lineal z = W x entrenado con VICReg (Bardes, Ponce y LeCun, 2022):
 * ℓ = λ s(Z, Z') + μ [v(Z) + v(Z')] + ν [c(Z) + c(Z')], con s = (1/B) Σ‖z_i − z'_i‖²,
 * v = (1/d) Σ_j max(0, 1 − √(Var z^j + 10⁻⁴)) (varianza por dimensión, a lo largo del lote) y
 * c = (1/d) Σ_{i≠j} C_ij² (C, covarianza con B − 1).
 */
export function trainVicreg(toy: Toy, cfg: VicCfg): VicResult {
  const d = cfg.d ?? 4;
  const steps = cfg.steps ?? 600;
  const lr = cfg.lr ?? 0.05;
  const { X1, X2 } = toy;
  const B = X1.length;
  const g = rng(11);
  const W: M = Array.from({ length: d }, () => Array.from({ length: X1[0].length }, () => 0.1 * g.normal()));
  const m = zeros(d, W[0].length);
  const v = zeros(d, W[0].length);
  const hist: VicResult['hist'] = [];
  const terms = (Z: M, dZ: M) => {
    const Zc = center(Z);
    const C = scale(mul(T(Zc), Zc), 1 / (B - 1));
    let vv = 0;
    let cc = 0;
    for (let j = 0; j < d; j++) {
      const sd = Math.sqrt(C[j][j] + 1e-4);
      if (sd < 1) {
        vv += (1 - sd) / d;
        for (let i = 0; i < B; i++) dZ[i][j] += cfg.mu * (-(1 / d) * Zc[i][j]) / ((B - 1) * sd);
      }
    }
    const Co = C.map((row, i) => row.map((x, j) => (i === j ? 0 : x)));
    for (const row of Co) for (const x of row) cc += (x * x) / d;
    if (cfg.nu !== 0) {
      const G = mul(Zc, Co);
      const f = (cfg.nu * 4) / (d * (B - 1));
      for (let i = 0; i < B; i++) for (let j = 0; j < d; j++) dZ[i][j] += f * G[i][j];
    }
    return { vv, cc };
  };
  let Z1: M = [];
  let Z2: M = [];
  for (let t = 1; t <= steps + 1; t++) {
    Z1 = mul(X1, T(W));
    Z2 = mul(X2, T(W));
    let s = 0;
    const dZ1 = zeros(B, d);
    const dZ2 = zeros(B, d);
    for (let i = 0; i < B; i++)
      for (let j = 0; j < d; j++) {
        const diff = Z1[i][j] - Z2[i][j];
        s += (diff * diff) / B;
        dZ1[i][j] = (cfg.lam * 2 * diff) / B;
        dZ2[i][j] = -dZ1[i][j];
      }
    const a = terms(Z1, dZ1);
    const b = terms(Z2, dZ2);
    if ((t - 1) % 10 === 0) hist.push({ t: t - 1, s, v: a.vv + b.vv, c: a.cc + b.cc });
    if (t === steps + 1) break;
    const G = add(mul(T(dZ1), X1), mul(T(dZ2), X2));
    adamStep(W, G, m, v, t, lr);
  }
  return { Z1, Z2, hist };
}

/* -------------------------- Barlow Twins -------------------------- */

export interface BtSnap {
  t: number;
  C: M;
  inv: number;
  red: number;
  /** autovalores de la matriz de correlación de la vista A (suman d) */
  spec: number[];
}

function standardize(Z: M): { H: M; s: number[] } {
  const B = Z.length;
  const Zc = center(Z);
  const s = Zc[0].map((_, j) => Math.sqrt(Zc.reduce((a, r) => a + r[j] * r[j], 0) / B + 1e-5));
  return { H: Zc.map((r) => r.map((v, j) => v / s[j])), s };
}
/** Retropropagación por la estandarización por columnas (como una BatchNorm sin parámetros). */
function backStd(H: M, s: number[], dH: M): M {
  const B = H.length;
  const d = s.length;
  const mdh = new Array(d).fill(0);
  const mdhh = new Array(d).fill(0);
  for (let i = 0; i < B; i++)
    for (let j = 0; j < d; j++) {
      mdh[j] += dH[i][j] / B;
      mdhh[j] += (dH[i][j] * H[i][j]) / B;
    }
  return dH.map((r, i) => r.map((v, j) => (v - mdh[j] - H[i][j] * mdhh[j]) / s[j]));
}

/**
 * Codificador lineal entrenado con Barlow Twins (Zbontar et al., 2021): C = Ẑ_Aᵀ Ẑ_B / B con Ẑ estandarizada a lo
 * largo del lote, L = Σ_i (1 − C_ii)² + λ Σ_{i≠j} C_ij². Guarda C cada `every` pasos.
 */
export function trainBarlow(toy: Toy, lam: number, d = 4, steps = 400, lr = 0.03, every = 10): BtSnap[] {
  const { X1, X2 } = toy;
  const B = X1.length;
  const g = rng(11);
  const W: M = Array.from({ length: d }, () => Array.from({ length: X1[0].length }, () => 0.1 * g.normal()));
  const m = zeros(d, W[0].length);
  const v = zeros(d, W[0].length);
  const out: BtSnap[] = [];
  for (let t = 1; t <= steps + 1; t++) {
    const A = standardize(mul(X1, T(W)));
    const Bv = standardize(mul(X2, T(W)));
    const C = scale(mul(T(A.H), Bv.H), 1 / B);
    let inv = 0;
    let red = 0;
    const G = zeros(d, d);
    for (let i = 0; i < d; i++)
      for (let j = 0; j < d; j++) {
        if (i === j) {
          inv += (1 - C[i][i]) ** 2;
          G[i][j] = -2 * (1 - C[i][i]);
        } else {
          red += C[i][j] ** 2;
          G[i][j] = 2 * lam * C[i][j];
        }
      }
    if ((t - 1) % every === 0) {
      const spec = eigSym(scale(mul(T(A.H), A.H), 1 / B)).values.map((x) => Math.max(0, x));
      out.push({ t: t - 1, C, inv, red, spec });
    }
    if (t === steps + 1) break;
    const dHA = scale(mul(Bv.H, T(G)), 1 / B);
    const dHB = scale(mul(A.H, G), 1 / B);
    const dZA = backStd(A.H, A.s, dHA);
    const dZB = backStd(Bv.H, Bv.s, dHB);
    const GW = add(mul(T(dZA), X1), mul(T(dZB), X2));
    adamStep(W, GW, m, v, t, lr);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Sinkhorn-Knopp                                                      */
/* ------------------------------------------------------------------ */

/**
 * Secuencia de matrices Q (K×B). Paso 0: softmax de cada muestra con temperatura ε (sin equipartición), escalada a
 * masa total 1. Pasos impares: filas a 1/K (cada prototipo recibe la misma masa). Pasos pares: columnas a 1/B.
 */
export function sinkhornSeq(S: M, eps: number, halfSteps: number): M[] {
  const K = S.length;
  const B = S[0].length;
  let Q = zeros(K, B);
  for (let b = 0; b < B; b++) {
    let mx = -Infinity;
    for (let k = 0; k < K; k++) mx = Math.max(mx, S[k][b] / eps);
    let tot = 0;
    for (let k = 0; k < K; k++) {
      Q[k][b] = Math.exp(S[k][b] / eps - mx);
      tot += Q[k][b];
    }
    for (let k = 0; k < K; k++) Q[k][b] /= tot * B;
  }
  const seq = [Q];
  for (let s = 1; s <= halfSteps; s++) {
    Q = copy(Q);
    if (s % 2 === 1) {
      for (let k = 0; k < K; k++) {
        const r = Q[k].reduce((a, b) => a + b, 0);
        for (let b = 0; b < B; b++) Q[k][b] = r > 0 ? Q[k][b] / (r * K) : 1 / (K * B);
      }
    } else {
      for (let b = 0; b < B; b++) {
        let c = 0;
        for (let k = 0; k < K; k++) c += Q[k][b];
        for (let k = 0; k < K; k++) Q[k][b] = c > 0 ? Q[k][b] / (c * B) : 1 / (K * B);
      }
    }
    seq.push(Q);
  }
  return seq;
}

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

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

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

/** Color divergente para un valor en [−1, 1]: azul positivo, rojo negativo, fondo en 0. */
export function divColor(v: number): string {
  const a = Math.round(Math.min(1, Math.abs(v)) * 100);
  return `color-mix(in srgb, ${v >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} ${a}%, var(--viz-surface))`;
}
/** Color secuencial para un valor en [0, 1]. */
export function seqColor(v: number, token = 'var(--viz-1)'): string {
  const a = Math.round(Math.max(0, Math.min(1, v)) * 100);
  return `color-mix(in srgb, ${token} ${a}%, var(--viz-surface))`;
}

/** Colores de los grupos de los datos de juguete. */
export const GROUP_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)'];
/** Colores de las seis direcciones del modelo lineal (de la más fuerte a la más débil). */
export const DIR_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)', 'var(--viz-7)', 'var(--viz-8)'];

/** Signo menos tipográfico. */
export const minus = (s: string) => s.replace(/^-/, '−');
