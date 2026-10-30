// Utilidades compartidas por los interactivos de m05-l23 (teoría de la decisión y contracción).

/* ------------------------------------------------------------------ */
/* Binomial: riesgo cuadrático exacto de las reglas lineales           */
/* ------------------------------------------------------------------ */

/**
 * Riesgo cuadrático exacto de δ(X) = (X + a)/(n + a + b) con X ~ Bin(n, p):
 * R(p) = [n p (1 − p) + (a − (a + b) p)²] / (n + a + b)².
 * Con a = b = 0 es el EMV X/n; con prior Beta(a, b) es la media posterior.
 */
export function riskBetaRule(p: number, n: number, a: number, b: number): number {
  const s = n + a + b;
  const bias = a - (a + b) * p;
  return (n * p * (1 - p) + bias * bias) / (s * s);
}

/** Riesgo de Bayes de la regla anterior bajo el prior uniforme: ∫₀¹ R(p) dp. */
export function bayesRiskUniform(n: number, a: number, b: number): number {
  const s = n + a + b;
  const t = a + b;
  return (n / 6 + a * a - a * t + (t * t) / 3) / (s * s);
}

/** Máximo de R(p) en [0, 1]: es una parábola en p, así que basta mirar el vértice y los extremos. */
export function maxRiskBetaRule(n: number, a: number, b: number): number {
  const t = a + b;
  const c2 = t * t - n; // coeficiente de p² en el numerador
  const c1 = n - 2 * a * t; // coeficiente de p
  let m = Math.max(riskBetaRule(0, n, a, b), riskBetaRule(1, n, a, b));
  if (c2 < 0) {
    const pv = -c1 / (2 * c2);
    if (pv > 0 && pv < 1) m = Math.max(m, riskBetaRule(pv, n, a, b));
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* James-Stein                                                         */
/* ------------------------------------------------------------------ */

/**
 * Riesgo exacto de James-Stein con σ = 1 en dimensión p ≥ 3 cuando ‖μ − ν‖² = λ:
 * R = p − (p − 2)² E[1/(p − 2 + 2K)], K ~ Poisson(λ/2).
 */
export function jsRiskExact(p: number, lambda: number): number {
  if (p < 3) return p;
  const m = lambda / 2;
  // pmf de Poisson por recurrencia, desde el modo hacia los dos lados para no perder precisión
  const kmax = Math.ceil(m + 12 * Math.sqrt(m + 1) + 30);
  let w = Math.exp(-m);
  let acc = 0;
  let tot = 0;
  if (m < 600) {
    for (let k = 0; k <= kmax; k++) {
      if (k > 0) w *= m / k;
      acc += w / (p - 2 + 2 * k);
      tot += w;
    }
  } else {
    acc = 1 / (p - 2 + 2 * m);
    tot = 1;
  }
  return p - ((p - 2) * (p - 2) * acc) / tot;
}

/* ------------------------------------------------------------------ */
/* Los bateadores de Efron y Morris (1975, 1977)                       */
/* ------------------------------------------------------------------ */

export interface Batter {
  name: string;
  hits: number; // aciertos en los primeros 45 turnos
  rest: number; // promedio en el resto de la temporada de 1970
}

export const AT_BATS = 45;

export const BATTERS: Batter[] = [
  { name: 'Clemente', hits: 18, rest: 0.346 },
  { name: 'F. Robinson', hits: 17, rest: 0.298 },
  { name: 'F. Howard', hits: 16, rest: 0.276 },
  { name: 'Johnstone', hits: 15, rest: 0.222 },
  { name: 'Berry', hits: 14, rest: 0.273 },
  { name: 'Spencer', hits: 14, rest: 0.27 },
  { name: 'Kessinger', hits: 13, rest: 0.263 },
  { name: 'L. Alvarado', hits: 12, rest: 0.21 },
  { name: 'Santo', hits: 11, rest: 0.269 },
  { name: 'Swoboda', hits: 11, rest: 0.23 },
  { name: 'Unser', hits: 10, rest: 0.264 },
  { name: 'Williams', hits: 10, rest: 0.256 },
  { name: 'Scott', hits: 10, rest: 0.303 },
  { name: 'Petrocelli', hits: 10, rest: 0.264 },
  { name: 'E. Rodriguez', hits: 10, rest: 0.226 },
  { name: 'Campaneris', hits: 9, rest: 0.285 },
  { name: 'Munson', hits: 8, rest: 0.316 },
  { name: 'Alvis', hits: 7, rest: 0.2 },
];

/** Resumen del ejemplo: media global, varianza binomial común y factor de James-Stein c = 1 − (k − 3)σ²/S. */
export function batterStats() {
  const k = BATTERS.length;
  const y = BATTERS.map((b) => b.hits / AT_BATS);
  const ybar = y.reduce((s, v) => s + v, 0) / k;
  const s2 = (ybar * (1 - ybar)) / AT_BATS;
  const S = y.reduce((s, v) => s + (v - ybar) ** 2, 0);
  const cJS = Math.max(0, 1 - ((k - 3) * s2) / S);
  // c que minimiza el error real sobre el resto de la temporada (solo se conoce a posteriori)
  let num = 0;
  let den = 0;
  BATTERS.forEach((b, i) => {
    num += (y[i] - ybar) * (b.rest - ybar);
    den += (y[i] - ybar) ** 2;
  });
  return { k, y, ybar, s2, S, cJS, cStar: num / den };
}

/** Error cuadrático total de las predicciones ȳ + c (yᵢ − ȳ) frente al resto de la temporada. */
export function batterSSE(c: number, y: number[], ybar: number): number {
  let s = 0;
  BATTERS.forEach((b, i) => {
    const e = ybar + c * (y[i] - ybar) - b.rest;
    s += e * e;
  });
  return s;
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Tres decimales al estilo de los promedios de bateo: .346 */
export const avg = (v: number) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(3).replace(/^0/, '');
