/*
  Utilidades de m09-l17: generadores (RANDU, PCG64 idéntico a NumPy), densidades, construcción del Ziggurat y del
  método de alias de Vose. Todo es un modelo explícito que el texto describe y las celdas de la lección comprueban.
*/

// ---------------------------------------------------------------- generadores

/** RANDU: x_{n+1} = 65539 x_n mod 2^31, u_n = x_n / 2^31. Aritmética exacta en doble (65539 · 2^31 < 2^53). */
export function randu(seed: number, n: number): number[] {
  const M = 2147483648;
  let x = seed;
  const out: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    x = (65539 * x) % M;
    out[i] = x / M;
  }
  return out;
}

/** Estado de np.random.default_rng(0) (PCG64): lo imprime la celda «PCG64 por dentro» de la lección. */
const PCG64_STATE0 = 0x1aa1b5345996452d09585eb7a69561e3n;
const PCG64_INC = 0x418ddadb3af71a82588133bc447873a9n;
const PCG64_MULT = 0x2360ed051fc65da44385df649fccf645n;
const M128 = (1n << 128n) - 1n;
const M64 = (1n << 64n) - 1n;

/** Los n primeros valores de np.random.default_rng(0).random(n): PCG64 (XSL RR) y (x >> 11) · 2^-53. */
export function pcg64Uniforms(n: number): number[] {
  let s = PCG64_STATE0;
  const out: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    s = (s * PCG64_MULT + PCG64_INC) & M128;
    const v = ((s >> 64n) ^ s) & M64;
    const rot = s >> 122n;
    const x = ((v >> rot) | (v << ((64n - rot) & 63n))) & M64;
    out[i] = Number(x >> 11n) * 2 ** -53;
  }
  return out;
}

// ---------------------------------------------------------------- funciones especiales

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export function betaPdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) {
    if (x === 0 && a === 1) return Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b));
    if (x === 1 && b === 1) return Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b));
    return 0;
  }
  return Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x));
}

/** Densidad Beta(a, b) con la constante calculada una sola vez (para bucles). */
export function betaDensity(a: number, b: number): (x: number) => number {
  const lc = lgamma(a + b) - lgamma(a) - lgamma(b);
  return (x: number) => (x <= 0 || x >= 1 ? 0 : Math.exp(lc + (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x)));
}

/** erfc con la aproximación de Numerical Recipes (error relativo < 1.2e-7). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}

export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

// ---------------------------------------------------------------- distribuciones como CDF lineal a trozos

/**
 * Una ley en [lo, hi] como CDF lineal a trozos con posibles saltos (dos nodos con la misma x).
 * Basta para densidades constantes a trozos (exacto) y, con rejilla fina, para densidades suaves.
 */
export interface PiecewiseLaw {
  xs: number[];
  Fs: number[];
  /** átomo opcional: posición y masa (para dibujarlo aparte) */
  atom?: { x: number; mass: number };
}

/** Construye la ley a partir de una densidad evaluada en una rejilla (regla del punto medio) y un átomo opcional. */
export function lawFromDensity(f: (x: number) => number, lo: number, hi: number, cells: number, atom?: { x: number; mass: number }): PiecewiseLaw {
  const h = (hi - lo) / cells;
  const w: number[] = [];
  let tot = 0;
  for (let i = 0; i < cells; i++) {
    const v = Math.max(0, f(lo + (i + 0.5) * h));
    w.push(v);
    tot += v;
  }
  const contMass = atom ? 1 - atom.mass : 1;
  const xs: number[] = [lo];
  const Fs: number[] = [0];
  let F = 0;
  for (let i = 0; i < cells; i++) {
    const a = lo + i * h;
    const b = a + h;
    if (atom && atom.x >= a && atom.x < b) {
      // parte el tramo en el átomo: sube con la densidad hasta atom.x, salta, y sigue
      const frac = (atom.x - a) / h;
      const m = tot > 0 ? (w[i] / tot) * contMass : 0;
      F += m * frac;
      xs.push(atom.x);
      Fs.push(F);
      F += atom.mass;
      xs.push(atom.x);
      Fs.push(F);
      F += m * (1 - frac);
      xs.push(b);
      Fs.push(F);
    } else {
      F += tot > 0 ? (w[i] / tot) * contMass : 0;
      xs.push(b);
      Fs.push(F);
    }
  }
  Fs[Fs.length - 1] = 1;
  return { xs, Fs, atom };
}

export function cdfAt(L: PiecewiseLaw, x: number): number {
  const { xs, Fs } = L;
  if (x < xs[0]) return 0;
  if (x >= xs[xs.length - 1]) return 1;
  // último nodo con xs[j] <= x
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  while (lo + 1 < xs.length && xs[lo + 1] <= x) lo++;
  const x0 = xs[lo];
  const x1 = xs[lo + 1];
  if (x1 === x0) return Fs[lo + 1];
  return Fs[lo] + ((Fs[lo + 1] - Fs[lo]) * (x - x0)) / (x1 - x0);
}

/** Inversa generalizada F^{-1}(u) = inf{x : F(x) >= u}, por búsqueda binaria e interpolación lineal. */
export function quantile(L: PiecewiseLaw, u: number): number {
  const { xs, Fs } = L;
  if (u <= 0) return xs[0];
  let lo = 0;
  let hi = Fs.length - 1;
  // primer j con Fs[j] >= u
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (Fs[mid] >= u) hi = mid;
    else lo = mid + 1;
  }
  const j = lo;
  if (j === 0) return xs[0];
  const F0 = Fs[j - 1];
  const F1 = Fs[j];
  if (F1 === F0 || xs[j] === xs[j - 1]) return xs[j];
  return xs[j - 1] + ((u - F0) / (F1 - F0)) * (xs[j] - xs[j - 1]);
}

// ---------------------------------------------------------------- Ziggurat

const zf = (x: number) => Math.exp(-0.5 * x * x);
const zfinv = (y: number) => Math.sqrt(-2 * Math.log(y));
const ztail = (r: number) => Math.sqrt(Math.PI / 2) * erfc(r / Math.SQRT2);

export interface Ziggurat {
  n: number;
  r: number;
  v: number;
  /** x[0] = v / f(r) (anchura de la capa base), x[1] = r, …, x[n-1], x[n] = 0 */
  x: number[];
  /** fracción de muestras que acepta la vía rápida (1/n) Σ x[i+1]/x[i] */
  fast: number;
}

/**
 * Capas de igual área v para f(x) = exp(-x²/2), x >= 0 (Marsaglia y Tsang, 2000). Se busca r por bisección para que
 * la recurrencia x_{i+1} = f^{-1}(v/x_i + f(x_i)) cierre exactamente en la cima: x_{n-1} (1 - f(x_{n-1})) = v.
 */
export function buildZiggurat(n: number): Ziggurat {
  const run = (r: number) => {
    const v = r * zf(r) + ztail(r);
    const xs = [r];
    for (let i = 0; i < n - 2; i++) {
      const y = v / xs[xs.length - 1] + zf(xs[xs.length - 1]);
      if (y >= 1) return { ok: false, res: -1, v, xs };
      xs.push(zfinv(y));
    }
    const last = xs[xs.length - 1];
    return { ok: true, res: last * (1 - zf(last)) - v, v, xs };
  };
  let lo = 0.3;
  let hi = 10;
  for (let it = 0; it < 120; it++) {
    const mid = (lo + hi) / 2;
    const o = run(mid);
    if (!o.ok || o.res < 0) lo = mid;
    else hi = mid;
  }
  const o = run(hi);
  const x = [o.v / zf(hi), ...o.xs, 0];
  let s = 0;
  for (let i = 0; i < n; i++) s += x[i + 1] / x[i];
  return { n, r: hi, v: o.v, x, fast: s / n };
}

export const zigF = zf;

export type ZigOutcome = 'fast' | 'wedge' | 'tail' | 'reject';
export interface ZigDraw {
  layer: number;
  x: number;
  /** altura para dibujar el punto dentro de su capa */
  y: number;
  outcome: ZigOutcome;
}

/** Un intento del Ziggurat: capa uniforme, x uniforme en la capa y la comparación correspondiente. */
export function zigAttempt(Z: Ziggurat, U: () => number): ZigDraw {
  const { n, x, r } = Z;
  const i = Math.min(n - 1, Math.floor(U() * n));
  const xi = U() * x[i];
  const yLo = i === 0 ? 0 : zf(x[i]);
  const yHi = i === 0 ? zf(r) : zf(x[i + 1]);
  const y = yLo + U() * (yHi - yLo);
  if (xi < x[i + 1]) return { layer: i, x: xi, y, outcome: 'fast' };
  if (i === 0) {
    // cola de Marsaglia (1964): x = -ln(U1)/r, y = -ln(U2) hasta 2y > x²; devuelve r + x
    for (;;) {
      const a = -Math.log(1 - U()) / r;
      const b = -Math.log(1 - U());
      if (2 * b > a * a) return { layer: 0, x: r + a, y: U() * zf(r + a), outcome: 'tail' };
    }
  }
  return { layer: i, x: xi, y, outcome: y < zf(xi) ? 'wedge' : 'reject' };
}

// ---------------------------------------------------------------- alias (Vose)

export interface AliasStep {
  small: number;
  large: number;
  /** probabilidades escaladas restantes tras el paso */
  q: number[];
  prob: number[];
  alias: number[];
  done: boolean[];
  smallList: number[];
  largeList: number[];
}

/** Construcción de Vose (1991) paso a paso: cada paso cierra una columna pequeña con el exceso de una grande. */
export function voseSteps(p: number[]): { steps: AliasStep[]; prob: number[]; alias: number[] } {
  const n = p.length;
  const q = p.map((v) => v * n);
  const prob = new Array(n).fill(1);
  const alias = Array.from({ length: n }, (_, i) => i);
  const done = new Array(n).fill(false);
  const small: number[] = [];
  const large: number[] = [];
  q.forEach((v, i) => (v < 1 ? small : large).push(i));
  const steps: AliasStep[] = [{ small: -1, large: -1, q: [...q], prob: [...prob], alias: [...alias], done: [...done], smallList: [...small], largeList: [...large] }];
  while (small.length && large.length) {
    const s = small.pop()!;
    const l = large.pop()!;
    prob[s] = q[s];
    alias[s] = l;
    done[s] = true;
    q[l] = q[l] + q[s] - 1;
    q[s] = 0;
    (q[l] < 1 ? small : large).push(l);
    steps.push({ small: s, large: l, q: [...q], prob: [...prob], alias: [...alias], done: [...done], smallList: [...small], largeList: [...large] });
  }
  // lo que queda vale 1 salvo redondeo: columna llena sin alias
  for (const i of [...small, ...large]) {
    prob[i] = 1;
    alias[i] = i;
    done[i] = true;
    q[i] = 0;
  }
  steps.push({ small: -1, large: -1, q: [...q], prob: [...prob], alias: [...alias], done: [...done], smallList: [], largeList: [] });
  return { steps, prob, alias };
}
