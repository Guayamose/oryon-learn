// Utilidades numéricas de los interactivos de m07-l17 (estimación de entropía e información mutua).
import { rng } from '@/widgets/kit';

export const EULER_GAMMA = 0.5772156649015329;

/** Función digamma ψ(x) para x > 0: recurrencia hasta x ≥ 6 y serie asintótica. */
export function digamma(x: number): number {
  let r = 0;
  while (x < 6) {
    r -= 1 / x;
    x += 1;
  }
  const f = 1 / (x * x);
  return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f * (1 / 240 - f / 132))));
}

/** Tabla ψ(1), ..., ψ(m) para enteros (ψ(1) = −γ, ψ(n + 1) = ψ(n) + 1/n). Índice = argumento. */
export function digammaTable(m: number): Float64Array {
  const t = new Float64Array(m + 2);
  t[1] = -EULER_GAMMA;
  for (let i = 2; i <= m + 1; i++) t[i] = t[i - 1] + 1 / (i - 1);
  return t;
}

/** Información mutua de una gaussiana bivariante con correlación ρ, en nats. */
export const gaussMI = (rho: number) => -0.5 * Math.log(1 - rho * rho);

/** Pares (z1, z2) normales estándar independientes, reproducibles. */
export function normalPairs(n: number, seed: number): { z1: Float64Array; z2: Float64Array } {
  const g = rng(seed);
  const z1 = new Float64Array(n);
  const z2 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    z1[i] = g.normal();
    z2[i] = g.normal();
  }
  return { z1, z2 };
}

/** x = z1, y = ρ z1 + sqrt(1 − ρ²) z2: misma semilla, los puntos se mueven con continuidad al cambiar ρ. */
export function correlated(z: { z1: Float64Array; z2: Float64Array }, rho: number) {
  const s = Math.sqrt(1 - rho * rho);
  const x = Float64Array.from(z.z1);
  const y = z.z1.map((v, i) => rho * v + s * z.z2[i]);
  return { x, y };
}

export interface KsgPoint {
  eps: number; // distancia (norma del máximo) al k-ésimo vecino conjunto
  nx: number; // puntos j ≠ i con |x_j − x_i| < eps
  ny: number;
  kth: number; // índice del k-ésimo vecino
  contrib: number; // ψ(k) + ψ(n) − ψ(nx + 1) − ψ(ny + 1)
}

/** KSG (algoritmo 1) por fuerza bruta, O(n²). Devuelve la estimación y el detalle por punto si se pide. */
export function ksg(x: ArrayLike<number>, y: ArrayLike<number>, k: number, detail = false): { mi: number; points: KsgPoint[] } {
  const n = x.length;
  const psi = digammaTable(n + 1);
  const points: KsgPoint[] = [];
  const d = new Float64Array(n);
  const idx = new Int32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      d[j] = j === i ? Infinity : Math.max(Math.abs(x[j] - x[i]), Math.abs(y[j] - y[i]));
      idx[j] = j;
    }
    // k-ésimo menor: selección parcial
    const kth = quickselect(d, idx, k - 1);
    const eps = d[kth];
    const kIdx = idx[kth];
    let nx = 0;
    let ny = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      if (Math.abs(x[j] - x[i]) < eps) nx++;
      if (Math.abs(y[j] - y[i]) < eps) ny++;
    }
    const c = psi[k] + psi[n] - psi[nx + 1] - psi[ny + 1];
    sum += c;
    if (detail) points.push({ eps, nx, ny, kth: kIdx, contrib: c });
  }
  return { mi: sum / n, points };
}

/** Coloca en la posición q el q-ésimo menor de d (reordena d e idx en el sitio). Devuelve q. */
function quickselect(d: Float64Array, idx: Int32Array, q: number): number {
  let lo = 0;
  let hi = d.length - 1;
  while (lo < hi) {
    const pivot = d[(lo + hi) >> 1];
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (d[i] < pivot) i++;
      while (d[j] > pivot) j--;
      if (i <= j) {
        const t = d[i];
        d[i] = d[j];
        d[j] = t;
        const s = idx[i];
        idx[i] = idx[j];
        idx[j] = s;
        i++;
        j--;
      }
    }
    if (q <= j) hi = j;
    else if (q >= i) lo = i;
    else break;
  }
  return q;
}

/** Rangos 0..n−1 (sin empates en datos continuos). */
export function ranks(v: ArrayLike<number>): Float64Array {
  const n = v.length;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => v[a] - v[b]);
  const r = new Float64Array(n);
  order.forEach((i, pos) => (r[i] = pos));
  return r;
}

/** Información mutua plug-in de un histograma B × B de anchura constante sobre el rango de los datos (nats). */
export function histMI(x: ArrayLike<number>, y: ArrayLike<number>, B: number): number {
  const n = x.length;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, x[i]);
    x1 = Math.max(x1, x[i]);
    y0 = Math.min(y0, y[i]);
    y1 = Math.max(y1, y[i]);
  }
  const cell = (v: number, a: number, b: number) => Math.min(B - 1, Math.floor(((v - a) / (b - a || 1)) * B));
  const c = new Float64Array(B * B);
  const cx = new Float64Array(B);
  const cy = new Float64Array(B);
  for (let i = 0; i < n; i++) {
    const a = cell(x[i], x0, x1);
    const b = cell(y[i], y0, y1);
    c[a * B + b]++;
    cx[a]++;
    cy[b]++;
  }
  let mi = 0;
  for (let a = 0; a < B; a++)
    for (let b = 0; b < B; b++) {
      const v = c[a * B + b];
      if (v > 0) mi += (v / n) * Math.log((v * n) / (cx[a] * cy[b]));
    }
  return mi;
}

/** Entropía plug-in (nats) de un vector de recuentos y número de símbolos observados. */
export function pluginEntropy(counts: ArrayLike<number>, n: number): { h: number; seen: number } {
  let h = 0;
  let seen = 0;
  for (let i = 0; i < counts.length; i++) {
    const c = counts[i];
    if (c > 0) {
      const p = c / n;
      h -= p * Math.log(p);
      seen++;
    }
  }
  return { h, seen };
}

/** Distribución sobre K símbolos: uniforme o de Zipf (p_i ∝ 1/i). */
export function makeDist(K: number, kind: 'uniforme' | 'zipf'): Float64Array {
  const p = new Float64Array(K);
  let s = 0;
  for (let i = 0; i < K; i++) {
    p[i] = kind === 'uniforme' ? 1 : 1 / (i + 1);
    s += p[i];
  }
  for (let i = 0; i < K; i++) p[i] /= s;
  return p;
}

export const entropyOf = (p: ArrayLike<number>) => {
  let h = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log(p[i]);
  return h;
};

/** Muestreador categórico por búsqueda binaria en la acumulada. */
export function categoricalSampler(p: Float64Array) {
  const cdf = new Float64Array(p.length);
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    s += p[i];
    cdf[i] = s;
  }
  return (u: number) => {
    let lo = 0;
    let hi = p.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
}

/** Coordenada SVG redondeada a centésimas. */
export const px = (v: number) => Math.round(v * 100) / 100;

/** Media y desviación típica. */
export function meanSd(v: ArrayLike<number>): { mean: number; sd: number } {
  const n = v.length;
  if (!n) return { mean: NaN, sd: NaN };
  let m = 0;
  for (let i = 0; i < n; i++) m += v[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) s += (v[i] - m) ** 2;
  return { mean: m, sd: Math.sqrt(s / Math.max(1, n - 1)) };
}

/** Marcas «bonitas» de un eje lineal. */
export function niceTicks(a: number, b: number, count = 5): number[] {
  const span = b - a;
  if (!(span > 0)) return [a];
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 0.5) ?? 10 * mag;
  const out: number[] = [];
  for (let t = Math.ceil(a / step - 1e-9) * step; t <= b + 1e-9; t += step) out.push(Math.round(t / step) * step);
  return out;
}
