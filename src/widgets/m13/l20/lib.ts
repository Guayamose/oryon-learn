/*
  Utilidades de los interactivos de m13-l20 (generalización fuera de distribución).

  1. Modelo de la correlación espuria (SpuriousSandbox). Etiqueta y = ±1 equiprobable; atributo espurio a = y con
     probabilidad p_e en el entorno e y a = −y si no. Rasgos x_c = y + σ_c ε₁ (causal) y x_s = a + σ_s ε₂ (espurio),
     con σ_c = 1 y σ_s = 0.4. Clasificador lineal sin intercepto f(x) = w_c x_c + w_s x_s y pérdida logística.
     Por simetría, el margen y f es gaussiano N(w_c + w_s, s²) en los grupos mayoritarios (a = y) y
     N(w_c − w_s, s²) en los minoritarios (a = −y), con s² = w_c² σ_c² + w_s² σ_s². Todos los riesgos poblacionales
     se reducen así a integrales gaussianas unidimensionales, que se calculan con cuadratura de Gauss-Hermite: los
     modelos se entrenan sobre la distribución exacta, sin ruido de muestreo.
  2. Bola χ² y CVaR sobre una muestra de pérdidas (DroBall): el peor caso exacto.
  3. Ejemplo 1 de Arjovsky et al. (2019) para el paisaje de IRMv1 (IrmPenaltyLandscape): X₁ ~ N(0, σ²),
     Y = X₁ + N(0, σ²), X₂ = Y + N(0, 1); todo en forma cerrada con mínimos cuadrados.
*/
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ cuadratura */

/** Nodos y pesos de Gauss-Hermite «probabilista» (peso e^{−z²/2}/√(2π)), por el método de Golub-Welsch simplificado. */
function hermiteE(n: number): { z: number[]; w: number[] } {
  // raíces del polinomio de Hermite He_n por Newton desde aproximaciones, y pesos n!/(n He_{n−1}(z))² normalizados
  const z: number[] = [];
  const w: number[] = [];
  const He = (k: number, x: number) => {
    let p0 = 1;
    let p1 = x;
    if (k === 0) return [p0, 0];
    for (let j = 1; j < k; j++) {
      const p2 = x * p1 - j * p0;
      p0 = p1;
      p1 = p2;
    }
    return [p1, p0]; // He_k, He_{k−1}
  };
  for (let i = 0; i < n; i++) {
    // aproximación inicial de las raíces (Szegő) en la escala física, pasada a la probabilista por √2
    let x = Math.sqrt(2) * Math.sqrt(2 * n + 1) * Math.cos((Math.PI * (4 * (i + 1) - 1)) / (4 * n + 2));
    for (let it = 0; it < 100; it++) {
      const [p, q] = He(n, x);
      const dx = p / (n * q);
      x -= dx;
      if (Math.abs(dx) < 1e-13) break;
    }
    z.push(x);
    const q = He(n - 1, x)[0];
    w.push(1 / (n * q * q));
  }
  const s = w.reduce((a, b) => a + b, 0);
  return { z, w: w.map((v) => v / s) };
}

const GH = hermiteE(32);

const softplus = (t: number) => (t > 30 ? 0 : t < -30 ? -t : Math.log1p(Math.exp(-t)));
const sigm = (t: number) => 1 / (1 + Math.exp(-t));

/** E[log(1 + e^{−m})] con m ~ N(μ, s²). */
export function lossGauss(mu: number, s: number) {
  let acc = 0;
  for (let i = 0; i < GH.z.length; i++) acc += GH.w[i] * softplus(mu + s * GH.z[i]);
  return acc;
}

/** E[ℓ'(m) m] = E[−σ(−m) m] con m ~ N(μ, s²): derivada del riesgo respecto a la escala, la cantidad que IRMv1 anula. */
export function scaleDeriv(mu: number, s: number) {
  let acc = 0;
  for (let i = 0; i < GH.z.length; i++) {
    const m = mu + s * GH.z[i];
    acc += GH.w[i] * -sigm(-m) * m;
  }
  return acc;
}

/* ------------------------------------------------------------------ 1. correlación espuria */

export const SC = 1;
export const SS = 0.4;
export type W2 = [number, number];

const marg = (w: W2) => ({ mj: w[0] + w[1], mn: w[0] - w[1], s: Math.hypot(w[0] * SC, w[1] * SS) + 1e-12 });

/** Riesgo logístico en un entorno con P(a = y) = p. */
export function riskEnv(w: W2, p: number) {
  const { mj, mn, s } = marg(w);
  return p * lossGauss(mj, s) + (1 - p) * lossGauss(mn, s);
}

/** Penalización de IRMv1 de un entorno: (d/dt R^e(t·f) en t = 1)². */
export function irmPenEnv(w: W2, p: number) {
  const { mj, mn, s } = marg(w);
  const g = p * scaleDeriv(mj, s) + (1 - p) * scaleDeriv(mn, s);
  return g * g;
}

/** Pérdida de los dos tipos de grupo (mayoritario a = y, minoritario a = −y). */
export function groupLosses(w: W2): [number, number] {
  const { mj, mn, s } = marg(w);
  return [lossGauss(mj, s), lossGauss(mn, s)];
}

const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
export function erf(x: number) {
  // Abramowitz y Stegun 7.1.26 (error < 1.5e-7)
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
export { Phi };

/** Φ⁻¹(p), la transformación probit (algoritmo racional de Acklam, error relativo < 1.2e-9). */
export function probit(p: number) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const q0 = Math.min(1 - 1e-12, Math.max(1e-12, p));
  if (q0 < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(q0));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (q0 > 1 - 0.02425) {
    const q = Math.sqrt(-2 * Math.log(1 - q0));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = q0 - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Exactitud exacta en los grupos mayoritario y minoritario: Φ(μ/s). */
export function groupAcc(w: W2): [number, number] {
  const { mj, mn, s } = marg(w);
  return [Phi(mj / s), Phi(mn / s)];
}

/** Exactitud en un entorno con P(a = y) = p. */
export function envAcc(w: W2, p: number) {
  const [a, b] = groupAcc(w);
  return p * a + (1 - p) * b;
}

function numGrad(f: (w: W2) => number, w: W2): W2 {
  const e = 1e-5;
  return [(f([w[0] + e, w[1]]) - f([w[0] - e, w[1]])) / (2 * e), (f([w[0], w[1] + e]) - f([w[0], w[1] - e])) / (2 * e)];
}

export interface SandboxFit {
  erm: W2;
  dro: W2;
  irm: W2;
  irmPen: number;
  q: [number, number];
}

/**
  Entrena los tres métodos por descenso por gradiente sobre la distribución exacta de los dos entornos de
  entrenamiento (p₁ y p₂, misma cantidad de datos en cada uno).
  - ERM: media de los dos riesgos.
  - Group DRO: gradiente exponenciado sobre los pesos de los dos tipos de grupo (Sagawa et al., algoritmo 1).
  - IRMv1: ERM + λ Σ_e (∂_t R^e(t f)|_{t=1})², con λ = 1 los primeros 300 pasos y después el λ elegido, dividiendo el
    objetivo por λ cuando λ > 1, como en el código de Arjovsky et al. para Colored MNIST.
*/
export function fitSandbox(p1: number, p2: number, lam: number, steps = 3000): SandboxFit {
  const lr = 0.5;
  const erm: W2 = [0.001, 0.001];
  const ermObj = (w: W2) => 0.5 * (riskEnv(w, p1) + riskEnv(w, p2));
  for (let t = 0; t < steps; t++) {
    const g = numGrad(ermObj, erm);
    erm[0] -= lr * g[0];
    erm[1] -= lr * g[1];
  }
  // group DRO: grupos mayoritario y minoritario (los cuatro grupos (y, a) se reducen a dos por simetría)
  const dro: W2 = [0.001, 0.001];
  let q: [number, number] = [0.5, 0.5];
  for (let t = 0; t < steps; t++) {
    const L = groupLosses(dro);
    const e0 = q[0] * Math.exp(0.05 * L[0]);
    const e1 = q[1] * Math.exp(0.05 * L[1]);
    q = [e0 / (e0 + e1), e1 / (e0 + e1)];
    const qq = q;
    const g = numGrad((w) => {
      const [a, b] = groupLosses(w);
      return qq[0] * a + qq[1] * b;
    }, dro);
    dro[0] -= lr * g[0];
    dro[1] -= lr * g[1];
  }
  const irm: W2 = [0.001, 0.001];
  for (let t = 0; t < steps; t++) {
    const l = t < 300 ? 1 : lam;
    const obj = (w: W2) => (ermObj(w) + l * (irmPenEnv(w, p1) + irmPenEnv(w, p2))) / Math.max(1, l);
    const g = numGrad(obj, irm);
    irm[0] -= lr * g[0];
    irm[1] -= lr * g[1];
  }
  return { erm, dro, irm, irmPen: irmPenEnv(irm, p1) + irmPenEnv(irm, p2), q };
}

/** Óptimo del predictor invariante (solo x_c): escala w_c que minimiza E log(1 + e^{−w_c (1 + ε)}). */
export function invariantScale() {
  let lo = 0.1;
  let hi = 10;
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (lo + hi);
    if (scaleDeriv(m, m * SC) < 0) lo = m;
    else hi = m;
  }
  return 0.5 * (lo + hi);
}

export interface Pt {
  xc: number;
  xs: number;
  y: number;
  env: number;
}

/** Muestras de los entornos para dibujar (no se usan para entrenar). */
export function sampleEnvs(ps: number[], nPer: number, seed = 3): Pt[] {
  const r = rng(seed);
  const out: Pt[] = [];
  ps.forEach((p, env) => {
    for (let i = 0; i < nPer; i++) {
      const y = i % 2 === 0 ? 1 : -1;
      const a = r.uniform() < p ? y : -y;
      out.push({ xc: y + SC * r.normal(), xs: a + SS * r.normal(), y, env });
    }
  });
  return out;
}

/* ------------------------------------------------------------------ 2. bola χ² y CVaR */

/** Las n = 20 pérdidas logísticas log(1 + e^{−m_i}) de márgenes m_i ~ N(1.5, 1.5²), ordenadas de menor a mayor. */
export function sampleLosses(seed: number, n = 20): number[] {
  const r = rng(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(softplus(r.normal(1.5, 1.5)));
  return out.sort((a, b) => a - b);
}

export const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export const sdPop = (v: number[]) => {
  const m = mean(v);
  return Math.sqrt(mean(v.map((x) => (x - m) ** 2)));
};

/**
  Peor caso exacto sobre la bola χ²: max (1/n) Σ w_i ℓ_i con w_i ≥ 0, media de w igual a 1 y
  (1/n) Σ ½ (w_i − 1)² ≤ r. Las condiciones KKT dan w_i = (ℓ_i − η)₊ / media((ℓ − η)₊); η se ajusta por bisección.
*/
export function chi2Worst(l: number[], r: number): { w: number[]; value: number; clipped: number } {
  const n = l.length;
  const m = mean(l);
  const s = sdPop(l);
  const lmin = Math.min(...l);
  const lmax = Math.max(...l);
  if (r <= 0 || s === 0) return { w: l.map(() => 1), value: m, clipped: 0 };
  // caso sin recorte: w_i = 1 + √(2r) (ℓ_i − ℓ̄)/s, válido si todos son ≥ 0
  if (m - s / Math.sqrt(2 * r) <= lmin) {
    const w = l.map((x) => 1 + (Math.sqrt(2 * r) * (x - m)) / s);
    return { w, value: m + Math.sqrt(2 * r) * s, clipped: 0 };
  }
  const k = l.filter((x) => x >= lmax - 1e-12).length;
  if (r >= 0.5 * (n / k - 1)) {
    const w = l.map((x) => (x >= lmax - 1e-12 ? n / k : 0));
    return { w, value: lmax, clipped: n - k };
  }
  const weights = (eta: number) => {
    const u = l.map((x) => Math.max(0, x - eta));
    const c = mean(u);
    return u.map((x) => x / c);
  };
  const div = (w: number[]) => mean(w.map((x) => 0.5 * (x - 1) ** 2));
  let lo = lmin;
  let hi = lmax;
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (lo + hi);
    if (div(weights(mid)) < r) lo = mid;
    else hi = mid;
  }
  const w = weights(0.5 * (lo + hi));
  return { w, value: mean(w.map((x, i) => x * l[i])), clipped: w.filter((x) => x <= 1e-12).length };
}

/** CVaR_α de la muestra (pérdidas ordenadas de menor a mayor) y los pesos dQ/dP del adversario (≤ 1/α). */
export function cvar(l: number[], alpha: number): { w: number[]; value: number; varQ: number } {
  const n = l.length;
  const w = l.map(() => 0);
  let mass = alpha * n; // masa (en unidades de 1/n) que reparte el adversario con densidad 1/α
  for (let i = n - 1; i >= 0 && mass > 1e-12; i--) {
    const take = Math.min(1, mass);
    w[i] = take / alpha;
    mass -= take;
  }
  const value = mean(w.map((x, i) => x * l[i]));
  const iVar = w.findIndex((x) => x > 0);
  return { w, value, varQ: l[Math.max(0, iVar)] };
}

/* ------------------------------------------------------------------ colores para canvas */

function toRgb(h: string): [number, number, number] {
  const s = h.trim();
  if (s.startsWith('rgb')) {
    const m = s.match(/[\d.]+/g) ?? ['0', '0', '0'];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  let x = s.replace('#', '');
  if (x.length === 3) x = x.split('').map((ch) => ch + ch).join('');
  const n = parseInt(x.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Color de una rampa de varios tramos (hex o rgb) en t ∈ [0, 1]. */
export function ramp(colors: string[], t: number): string {
  const u = Math.min(1, Math.max(0, t)) * (colors.length - 1);
  const k = Math.min(colors.length - 2, Math.floor(u));
  const a = toRgb(colors[k]);
  const b = toRgb(colors[k + 1]);
  const v = u - k;
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * v)},${Math.round(a[1] + (b[1] - a[1]) * v)},${Math.round(a[2] + (b[2] - a[2]) * v)})`;
}

/* ------------------------------------------------------------------ 3. Ejemplo 1 de Arjovsky et al. */

/** Momentos del entorno con varianza σ²: Σ = E[XXᵀ] y c = E[XY]. */
export function arjMoments(s2: number) {
  return { S: [s2, s2, 2 * s2 + 1] as [number, number, number], c: [s2, 2 * s2] as [number, number], vy: 2 * s2 };
}

/** R^e(α) = E(Y − αᵀX)². */
export function arjRisk(a: W2, s2: number) {
  const { S, c, vy } = arjMoments(s2);
  const q = S[0] * a[0] * a[0] + 2 * S[1] * a[0] * a[1] + S[2] * a[1] * a[1];
  return vy - 2 * (c[0] * a[0] + c[1] * a[1]) + q;
}

/** d/dw R^e(w α) en w = 1, igual a 2(αᵀΣα − αᵀc); IRMv1 penaliza su cuadrado. */
export function arjScaleGrad(a: W2, s2: number) {
  const { S, c } = arjMoments(s2);
  const q = S[0] * a[0] * a[0] + 2 * S[1] * a[0] * a[1] + S[2] * a[1] * a[1];
  return 2 * (q - (c[0] * a[0] + c[1] * a[1]));
}

export function arjPenalty(a: W2, s2s: number[]) {
  return s2s.reduce((acc, s2) => acc + arjScaleGrad(a, s2) ** 2, 0);
}

export function arjObjective(a: W2, s2s: number[], lam: number) {
  return s2s.reduce((acc, s2) => acc + arjRisk(a, s2), 0) + lam * arjPenalty(a, s2s);
}

/** Gradiente exacto del objetivo de IRMv1: Σ_e [2(Σ_e α − c_e) + 2λ G_e · 2(2Σ_e α − c_e)], con G_e = arjScaleGrad. */
export function arjGrad(a: W2, s2s: number[], lam: number): W2 {
  let g0 = 0;
  let g1 = 0;
  for (const s2 of s2s) {
    const { S, c } = arjMoments(s2);
    const Sa0 = S[0] * a[0] + S[1] * a[1];
    const Sa1 = S[1] * a[0] + S[2] * a[1];
    const G = arjScaleGrad(a, s2);
    g0 += 2 * (Sa0 - c[0]) + 2 * lam * G * 2 * (2 * Sa0 - c[0]);
    g1 += 2 * (Sa1 - c[1]) + 2 * lam * G * 2 * (2 * Sa1 - c[1]);
  }
  return [g0, g1];
}

/** Descenso por gradiente con búsqueda lineal de Armijo desde a0; devuelve la trayectoria. */
export function arjDescent(a0: W2, s2s: number[], lam: number, iters = 400): W2[] {
  const f = (a: W2) => arjObjective(a, s2s, lam);
  let a: W2 = [a0[0], a0[1]];
  const path: W2[] = [a];
  let t = 1;
  for (let k = 0; k < iters; k++) {
    const g = arjGrad(a, s2s, lam);
    const gg = g[0] * g[0] + g[1] * g[1];
    if (gg < 1e-20) break;
    const fa = f(a);
    t = Math.min(1, t * 4);
    while (t > 1e-14 && f([a[0] - t * g[0], a[1] - t * g[1]]) > fa - 0.3 * t * gg) t *= 0.5;
    a = [a[0] - t * g[0], a[1] - t * g[1]];
    path.push(a);
  }
  return path;
}

/** Mínimos cuadrados con los entornos agregados (ERM): resuelve (Σ Σ_e) α = Σ c_e. */
export function arjErm(s2s: number[]): W2 {
  let a = 0;
  let b = 0;
  let d = 0;
  let c0 = 0;
  let c1 = 0;
  for (const s2 of s2s) {
    const { S, c } = arjMoments(s2);
    a += S[0];
    b += S[1];
    d += S[2];
    c0 += c[0];
    c1 += c[1];
  }
  const det = a * d - b * b;
  return [(d * c0 - b * c1) / det, (a * c1 - b * c0) / det];
}

/** Mínimo global de la función objetivo de IRMv1 en una caja: rejilla gruesa y refinamiento por Newton amortiguado. */
export function arjIrmMin(s2s: number[], lam: number, box: [number, number, number, number]): W2 {
  const f = (a: W2) => arjObjective(a, s2s, lam);
  let best: W2 = [0, 0];
  let fb = Infinity;
  const N = 90;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const a: W2 = [box[0] + ((box[1] - box[0]) * i) / N, box[2] + ((box[3] - box[2]) * j) / N];
      const v = f(a);
      if (v < fb) {
        fb = v;
        best = a;
      }
    }
  let a = best;
  const h = 1e-5;
  for (let it = 0; it < 60; it++) {
    const g: W2 = [(f([a[0] + h, a[1]]) - f([a[0] - h, a[1]])) / (2 * h), (f([a[0], a[1] + h]) - f([a[0], a[1] - h])) / (2 * h)];
    const H11 = (f([a[0] + h, a[1]]) - 2 * f(a) + f([a[0] - h, a[1]])) / (h * h);
    const H22 = (f([a[0], a[1] + h]) - 2 * f(a) + f([a[0], a[1] - h])) / (h * h);
    const H12 = (f([a[0] + h, a[1] + h]) - f([a[0] + h, a[1] - h]) - f([a[0] - h, a[1] + h]) + f([a[0] - h, a[1] - h])) / (4 * h * h);
    const det = H11 * H22 - H12 * H12;
    let step: W2;
    if (det > 0 && H11 > 0) step = [(H22 * g[0] - H12 * g[1]) / det, (H11 * g[1] - H12 * g[0]) / det];
    else step = [g[0] * 1e-3, g[1] * 1e-3];
    let t = 1;
    while (t > 1e-6 && f([a[0] - t * step[0], a[1] - t * step[1]]) > f(a)) t *= 0.5;
    a = [a[0] - t * step[0], a[1] - t * step[1]];
    if (Math.hypot(step[0], step[1]) * t < 1e-12) break;
  }
  return a;
}
