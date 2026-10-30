// Utilidades numéricas compartidas por los interactivos de p09-l06.

export const LOG2 = Math.log(2);
export const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);

/** log(1 − tanh²u) estable en doble precisión: 2(log 2 − |u| − log1p(e^{−2|u|})). */
export function logJacobian(u: number): number {
  const t = Math.abs(u);
  return 2 * (LOG2 - t - Math.log1p(Math.exp(-2 * t)));
}

/** La misma cantidad calculada de forma ingenua en float32, como haría `torch.log(1 - torch.tanh(u)**2)`. */
export function logJacobianNaiveF32(u: number): number {
  const t = Math.fround(Math.tanh(Math.fround(u)));
  const t2 = Math.fround(t * t);
  const one = Math.fround(1 - t2);
  return one <= 0 ? -Infinity : Math.fround(Math.log(one));
}

export const normalLogPdf = (u: number, mu: number, s: number) => -0.5 * ((u - mu) / s) ** 2 - Math.log(s) - LOG_SQRT_2PI;

/**
 * Cuadratura de Gauss en u ~ N(μ, σ²) con una rejilla uniforme de ±8σ (regla del trapecio):
 * para integrandos suaves es exacta a muchas cifras y no necesita nodos de Hermite.
 */
export function gaussExpect(mu: number, s: number, f: (u: number) => number, n = 241): number {
  let acc = 0;
  let wsum = 0;
  for (let i = 0; i < n; i++) {
    const z = -8 + (16 * i) / (n - 1);
    const w = Math.exp(-0.5 * z * z) * (i === 0 || i === n - 1 ? 0.5 : 1);
    acc += w * f(mu + s * z);
    wsum += w;
  }
  return acc / wsum;
}

/** Entropía diferencial (nats) de A = tanh(U) con U ~ N(μ, σ²): H(U) + E[log(1 − tanh²U)]. */
export function squashedEntropy(mu: number, s: number): number {
  return 0.5 * Math.log(2 * Math.PI * Math.E * s * s) + gaussExpect(mu, s, logJacobian);
}

/** log Σ exp(x_i) estable. */
export function logSumExp(xs: number[]): number {
  let m = -Infinity;
  for (const x of xs) if (x > m) m = x;
  let s = 0;
  for (const x of xs) s += Math.exp(x - m);
  return m + Math.log(s);
}

/** Muestras normales estándar con Box-Muller a partir de un generador uniforme. */
export function normals(next: () => number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 2) {
    const u1 = Math.max(next(), 1e-12);
    const u2 = next();
    const r = Math.sqrt(-2 * Math.log(u1));
    out[i] = r * Math.cos(2 * Math.PI * u2);
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return out;
}

/** Función de distribución normal estándar (Abramowitz y Stegun 7.1.26, error absoluto < 1.5e−7). */
export function normCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** log p_A(a) de A = tanh(U), U ~ N(μ, σ²), evaluada desde u. */
export const squashedLogPdf = (u: number, mu: number, s: number) => normalLogPdf(u, mu, s) - logJacobian(u);

/** Un paso de Adam sobre un vector de parámetros (estado mutable m, v, t). */
export interface AdamState {
  m: number[];
  v: number[];
  t: number;
}
export function adamStep(p: number[], g: number[], st: AdamState, lr: number, b1 = 0.9, b2 = 0.999, eps = 1e-8): number[] {
  st.t += 1;
  return p.map((x, i) => {
    st.m[i] = b1 * st.m[i] + (1 - b1) * g[i];
    st.v[i] = b2 * st.v[i] + (1 - b2) * g[i] * g[i];
    const mh = st.m[i] / (1 - b1 ** st.t);
    const vh = st.v[i] / (1 - b2 ** st.t);
    return x - (lr * mh) / (Math.sqrt(vh) + eps);
  });
}

/** Signo menos tipográfico y número fijo de decimales. */
export function fx(x: number, d = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '+∞' : '−∞';
  const s = x.toFixed(d);
  return s.startsWith('-') ? (Number(s) === 0 ? s.slice(1) : `−${s.slice(1)}`) : s;
}
