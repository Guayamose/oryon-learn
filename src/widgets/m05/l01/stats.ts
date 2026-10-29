/*
  Estadística descriptiva sin dependencias para los interactivos de m05-l01.
  Todo es puro (sin React) para poder comprobarlo con Node: media, varianza, cuantiles, media recortada, MAD escalada,
  momentos de forma, rangos, Pearson, Spearman, Kendall, ECDF, histograma, muestreadores y deformación de nubes
  de puntos a estadísticos fijos (atracción hacia una forma más proyección afín sobre medias, desviaciones y
  correlación; en lugar del recocido simulado de Matejka y Fitzmaurice).
*/

/* ------------------------------------------------------------------ */
/* Resúmenes de una variable                                           */
/* ------------------------------------------------------------------ */

export const sum = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
};
export const mean = (a: ArrayLike<number>) => (a.length ? sum(a) / a.length : NaN);

/** Varianza muestral con divisor n − ddof (dos pasadas: estable). */
export function variance(a: ArrayLike<number>, ddof = 1) {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m);
  return a.length - ddof > 0 ? s / (a.length - ddof) : NaN;
}
export const sd = (a: ArrayLike<number>, ddof = 1) => Math.sqrt(variance(a, ddof));

export const sorted = (a: ArrayLike<number>) => Float64Array.from(a as ArrayLike<number>).sort();

/** Cuantil de una muestra ordenada, convención 7 (NumPy, R, pandas): interpolación lineal en (n − 1)p. */
export function quantile7(s: ArrayLike<number>, p: number) {
  const n = s.length;
  if (!n) return NaN;
  const h = (n - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

/** Cuantil por la inversa de la ECDF (convención 1): el menor x con F_n(x) ≥ p. */
export function quantile1(s: ArrayLike<number>, p: number) {
  const n = s.length;
  if (!n) return NaN;
  const k = Math.max(1, Math.ceil(n * p - 1e-12));
  return s[Math.min(n, k) - 1];
}

export const median = (a: ArrayLike<number>) => quantile7(sorted(a), 0.5);

/** Media recortada: se descartan ⌊αn⌋ valores por cada lado. */
export function trimmedMean(a: ArrayLike<number>, alpha: number) {
  const s = sorted(a);
  const g = Math.floor(alpha * s.length + 1e-9);
  let t = 0;
  for (let i = g; i < s.length - g; i++) t += s[i];
  return t / (s.length - 2 * g);
}

/** MAD escalada: 1.4826 · mediana(|x − mediana|), consistente con σ si los datos son gaussianos. */
export function madScaled(a: ArrayLike<number>) {
  const m = median(a);
  const d = Array.from(a as ArrayLike<number>, (v) => Math.abs(v - m));
  return 1.482602218505602 * median(d);
}

/** Asimetría g1 = m3 / m2^{3/2} (momentos centrales con divisor n). */
export function skewness(a: ArrayLike<number>) {
  const n = a.length;
  const m = mean(a);
  let m2 = 0;
  let m3 = 0;
  for (let i = 0; i < n; i++) {
    const d = a[i] - m;
    m2 += d * d;
    m3 += d * d * d;
  }
  m2 /= n;
  m3 /= n;
  return m2 > 0 ? m3 / Math.pow(m2, 1.5) : NaN;
}

/** Curtosis en exceso g2 = m4 / m2² − 3. */
export function excessKurtosis(a: ArrayLike<number>) {
  const n = a.length;
  const m = mean(a);
  let m2 = 0;
  let m4 = 0;
  for (let i = 0; i < n; i++) {
    const d = a[i] - m;
    const d2 = d * d;
    m2 += d2;
    m4 += d2 * d2;
  }
  m2 /= n;
  m4 /= n;
  return m2 > 0 ? m4 / (m2 * m2) - 3 : NaN;
}

/* ------------------------------------------------------------------ */
/* Asociación                                                          */
/* ------------------------------------------------------------------ */

/** Rangos con promedio en los empates (1..n). */
export function ranks(a: ArrayLike<number>) {
  const n = a.length;
  const idx = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Float64Array(n);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && a[idx[j + 1]] === a[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}

export function pearson(x: ArrayLike<number>, y: ArrayLike<number>) {
  const n = x.length;
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}

export const spearman = (x: ArrayLike<number>, y: ArrayLike<number>) => pearson(ranks(x), ranks(y));

/** τ_b de Kendall (corrige empates), O(n²). */
export function kendallTau(x: ArrayLike<number>, y: ArrayLike<number>) {
  const n = x.length;
  let c = 0;
  let d = 0;
  let tx = 0;
  let ty = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sx = Math.sign(x[i] - x[j]);
      const sy = Math.sign(y[i] - y[j]);
      const s = sx * sy;
      if (s > 0) c++;
      else if (s < 0) d++;
      else {
        if (sx !== 0) tx++;
        if (sy !== 0) ty++;
      }
    }
  }
  const den = Math.sqrt((c + d + tx) * (c + d + ty));
  return den > 0 ? (c - d) / den : NaN;
}

/** Recta de mínimos cuadrados y = a + b x. */
export function olsLine(x: ArrayLike<number>, y: ArrayLike<number>) {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) * (x[i] - mx);
  }
  const b = sxx > 0 ? sxy / sxx : 0;
  return { a: my - b * mx, b };
}

/* ------------------------------------------------------------------ */
/* ECDF, histograma                                                    */
/* ------------------------------------------------------------------ */

/** F_n(x) para una muestra ordenada. */
export function ecdfAt(s: ArrayLike<number>, x: number) {
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo / s.length;
}

/** Vértices de la escalera de la ECDF entre x0 y x1. */
export function ecdfSteps(s: ArrayLike<number>, x0: number, x1: number): [number, number][] {
  const n = s.length;
  const pts: [number, number][] = [[x0, 0]];
  for (let i = 0; i < n; i++) {
    pts.push([s[i], i / n]);
    pts.push([s[i], (i + 1) / n]);
  }
  pts.push([x1, 1]);
  return pts;
}

/** Distancia de Kolmogórov-Smirnov entre dos muestras ordenadas y el punto donde se alcanza. */
export function ksDistance(a: ArrayLike<number>, b: ArrayLike<number>) {
  let best = 0;
  let at = 0;
  const check = (x: number) => {
    const d = Math.abs(ecdfAt(a, x) - ecdfAt(b, x));
    if (d > best) {
      best = d;
      at = x;
    }
  };
  for (let i = 0; i < a.length; i++) check(a[i]);
  for (let i = 0; i < b.length; i++) check(b[i]);
  return { d: best, at };
}

/** Conteos de un histograma con clases [o + j h, o + (j+1) h) cubriendo [lo, hi]. */
export function histogram(a: ArrayLike<number>, h: number, origin: number, lo: number, hi: number) {
  const first = Math.floor((lo - origin) / h);
  const last = Math.floor((hi - origin) / h);
  const counts = new Array<number>(last - first + 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    const j = Math.floor((a[i] - origin) / h) - first;
    if (j >= 0 && j < counts.length) counts[j]++;
  }
  return { edges: counts.map((_, j) => origin + (first + j) * h), counts, h };
}

/** Número de máximos locales (con mesetas) de una secuencia de conteos. */
export function countPeaks(c: number[]) {
  const v: number[] = [];
  for (const x of c) if (!v.length || v[v.length - 1] !== x) v.push(x);
  let k = 0;
  for (let i = 0; i < v.length; i++) {
    const l = i > 0 ? v[i - 1] : -1;
    const r = i < v.length - 1 ? v[i + 1] : -1;
    if (v[i] > 0 && v[i] > l && v[i] > r) k++;
  }
  return k;
}

/* ------------------------------------------------------------------ */
/* Muestreadores (con el generador sembrado del kit)                   */
/* ------------------------------------------------------------------ */

export interface Rng {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

export const laplace = (r: Rng) => {
  const u = r.uniform() - 0.5;
  return -Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
};
/** t de Student con ν grados de libertad enteros. */
export const studentT = (r: Rng, nu: number) => {
  let c = 0;
  for (let i = 0; i < nu; i++) {
    const z = r.normal();
    c += z * z;
  }
  return r.normal() / Math.sqrt(c / nu);
};
export const logNormal = (r: Rng, s = 1) => Math.exp(s * r.normal());

/* ------------------------------------------------------------------ */
/* Datos de Anscombe (1973)                                            */
/* ------------------------------------------------------------------ */

const ax = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
export const ANSCOMBE: { x: number[]; y: number[] }[] = [
  { x: ax, y: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68] },
  { x: ax, y: [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74] },
  { x: ax, y: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73] },
  { x: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], y: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89] },
];

/* ------------------------------------------------------------------ */
/* Deformación de nubes de puntos a estadísticos fijos                 */
/* ------------------------------------------------------------------ */

export type Seg = [number, number, number, number];

export interface Summary5 {
  mx: number;
  my: number;
  sx: number;
  sy: number;
  r: number;
}

export function summary5(x: ArrayLike<number>, y: ArrayLike<number>): Summary5 {
  return { mx: mean(x), my: mean(y), sx: sd(x), sy: sd(y), r: pearson(x, y) };
}

const polyline = (pts: [number, number][], close = false): Seg[] => {
  const out: Seg[] = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  if (close) out.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]]);
  return out;
};
const circle = (cx: number, cy: number, r: number, m = 64): Seg[] =>
  polyline(
    Array.from({ length: m }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / m), cy + r * Math.sin((2 * Math.PI * i) / m)] as [number, number]),
    true,
  );

const pentagram = (): Seg[] => {
  const v = Array.from({ length: 5 }, (_, i) => {
    const a = Math.PI / 2 + (2 * Math.PI * i) / 5;
    return [50 + 42 * Math.cos(a), 50 + 42 * Math.sin(a)] as [number, number];
  });
  return polyline([v[0], v[2], v[4], v[1], v[3]], true);
};

export const SHAPES: Record<string, { label: string; segs: Seg[] }> = {
  circle: { label: 'Círculo', segs: circle(50, 50, 34) },
  cross: { label: 'Equis', segs: [[14, 14, 86, 86], [14, 86, 86, 14]] },
  hlines: { label: 'Líneas horizontales', segs: [18, 34, 50, 66, 82].map((y) => [8, y, 92, y] as Seg) },
  vlines: { label: 'Líneas verticales', segs: [18, 34, 50, 66, 82].map((x) => [x, 8, x, 92] as Seg) },
  star: { label: 'Estrella', segs: pentagram() },
  bullseye: { label: 'Diana', segs: [...circle(50, 50, 38), ...circle(50, 50, 15)] },
  dots: { label: 'Rejilla de puntos', segs: [18, 34, 50, 66, 82].flatMap((x) => [18, 34, 50, 66, 82].map((y) => [x, y, x, y] as Seg)) },
};

export function distToSegs(px: number, py: number, segs: Seg[]) {
  let best = Infinity;
  for (let i = 0; i < segs.length; i++) {
    const [ax1, ay1, bx, by] = segs[i];
    const dx = bx - ax1;
    const dy = by - ay1;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax1) * dx + (py - ay1) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax1 + t * dx - px;
    const ey = ay1 + t * dy - py;
    const d = ex * ex + ey * ey;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function meanDistance(x: ArrayLike<number>, y: ArrayLike<number>, segs: Seg[]) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += distToSegs(x[i], y[i], segs);
  return s / x.length;
}

/** Impone exactamente medias, desviaciones y correlación mediante una aplicación afín (centrar, desasociar, reescalar). */
export function projectStats(x: Float64Array, y: Float64Array, ref: Summary5) {
  const n = x.length;
  const mx = mean(x);
  const my = mean(y);
  for (let i = 0; i < n; i++) {
    x[i] -= mx;
    y[i] -= my;
  }
  const sx = sd(x);
  let cxy = 0;
  for (let i = 0; i < n; i++) cxy += x[i] * y[i];
  cxy /= n - 1;
  const b = sx > 0 ? cxy / (sx * sx) : 0;
  const res = new Float64Array(n);
  for (let i = 0; i < n; i++) res[i] = y[i] - b * x[i];
  const sr = sd(res);
  const k = Math.sqrt(Math.max(0, 1 - ref.r * ref.r));
  for (let i = 0; i < n; i++) {
    const zx = sx > 0 ? x[i] / sx : 0;
    const zr = sr > 0 ? res[i] / sr : 0;
    x[i] = ref.mx + ref.sx * zx;
    y[i] = ref.my + ref.sy * (ref.r * zx + k * zr);
  }
}

/** Nube inicial: n puntos gaussianos con exactamente los estadísticos pedidos. */
export function initialCloud(n: number, target: Summary5, rand: Rng) {
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = rand.normal();
    y[i] = rand.normal();
  }
  projectStats(x, y, target);
  return { x, y };
}

/** Punto de una poligonal más cercano a (px, py). */
export function nearestOnSegs(px: number, py: number, segs: Seg[]): [number, number] {
  let best = Infinity;
  let bx = px;
  let by = py;
  for (let i = 0; i < segs.length; i++) {
    const [ax1, ay1, cx, cy] = segs[i];
    const dx = cx - ax1;
    const dy = cy - ay1;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax1) * dx + (py - ay1) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax1 + t * dx;
    const qy = ay1 + t * dy;
    const d = (qx - px) * (qx - px) + (qy - py) * (qy - py);
    if (d < best) {
      best = d;
      bx = qx;
      by = qy;
    }
  }
  return [bx, by];
}

/**
 * Ajusta una forma (por una transformación de escala por ejes) para que sus puntos, repartidos con densidad
 * uniforme sobre la longitud, tengan las medias y desviaciones de referencia: una forma incompatible con los
 * estadísticos fijos no se podría alcanzar.
 */
export function fitShape(segs: Seg[], ref: Summary5): Seg[] {
  const lens = segs.map((s) => Math.hypot(s[2] - s[0], s[3] - s[1]));
  const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, segs.length);
  const w = lens.map((l) => (l > 1e-9 ? l : Math.max(avg, 1e-6)));
  const W = w.reduce((a, b) => a + b, 0);
  let mx = 0;
  let my = 0;
  let sxx = 0;
  let syy = 0;
  const M = 6;
  segs.forEach((s, i) => {
    for (let k = 0; k < M; k++) {
      const t = (k + 0.5) / M;
      const px = s[0] + t * (s[2] - s[0]);
      const py = s[1] + t * (s[3] - s[1]);
      const q = w[i] / W / M;
      mx += q * px;
      my += q * py;
      sxx += q * px * px;
      syy += q * py * py;
    }
  });
  const vx = Math.max(sxx - mx * mx, 1e-9);
  const vy = Math.max(syy - my * my, 1e-9);
  const kx = ref.sx / Math.sqrt(vx);
  const ky = ref.sy / Math.sqrt(vy);
  return segs.map((s) => [ref.mx + (s[0] - mx) * kx, ref.my + (s[1] - my) * ky, ref.mx + (s[2] - mx) * kx, ref.my + (s[3] - my) * ky] as Seg);
}

/**
 * Un paso del optimizador: cada punto avanza una fracción `pull` hacia el punto más cercano de la forma (más un
 * pequeño ruido) y, si `keep`, la nube se proyecta de nuevo sobre los estadísticos de referencia. Devuelve la
 * distancia media a la forma.
 */
export function morphStep(x: Float64Array, y: Float64Array, segs: Seg[], ref: Summary5, keep: boolean, pull: number, noise: number, rand: Rng) {
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const [qx, qy] = nearestOnSegs(x[i], y[i], segs);
    x[i] += pull * (qx - x[i]) + noise * rand.normal();
    y[i] += pull * (qy - y[i]) + noise * rand.normal();
  }
  if (keep) projectStats(x, y, ref);
  return meanDistance(x, y, segs);
}
