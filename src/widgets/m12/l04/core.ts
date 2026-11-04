/*
  Cálculo puro de m12-l04 (sin React ni imports): densidad de referencia, estimadores (histograma, KDE, k vecinos), sesgo y
  varianza exactos de la KDE gaussiana para una mezcla gaussiana, selectores de ancho de banda y mean shift en 2D.
  Todo es comprobable: las fórmulas exactas de la mezcla son las de Wand y Jones (1995, cap. 2) y se contrastan con scipy
  en el laboratorio de la lección.
*/

export const SQRT2PI = Math.sqrt(2 * Math.PI);
export const SQRTPI = Math.sqrt(Math.PI);

/** Densidad N(0, s^2) en x. */
export const phi = (x: number, s: number) => Math.exp(-0.5 * (x / s) * (x / s)) / (s * SQRT2PI);

/* ------------------------------------------------------------------ */
/* Mezclas gaussianas en 1D: la «verdad» de los interactivos           */
/* ------------------------------------------------------------------ */

export interface Mix {
  w: number[];
  m: number[];
  s: number[];
}

/** Mezcla bimodal de modas próximas: la usan los interactivos 1 y 2 y la lección. */
export const TRUTH: Mix = { w: [0.45, 0.55], m: [-0.9, 0.7], s: [0.55, 0.5] };

/** Densidad de f * K_h con núcleo gaussiano (h = 0 da f). */
export function mixPdf(mix: Mix, x: number, h = 0): number {
  let t = 0;
  for (let i = 0; i < mix.w.length; i++) t += mix.w[i] * phi(x - mix.m[i], Math.sqrt(mix.s[i] * mix.s[i] + h * h));
  return t;
}

export function mixMoments(mix: Mix): { mean: number; sd: number } {
  let mu = 0;
  let m2 = 0;
  for (let i = 0; i < mix.w.length; i++) {
    mu += mix.w[i] * mix.m[i];
    m2 += mix.w[i] * (mix.s[i] * mix.s[i] + mix.m[i] * mix.m[i]);
  }
  return { mean: mu, sd: Math.sqrt(m2 - mu * mu) };
}

export function mixSample(mix: Mix, n: number, uniform: () => number, normal: () => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = uniform();
    let c = 0;
    let acc = mix.w[0];
    while (u > acc && c < mix.w.length - 1) acc += mix.w[++c];
    out.push(mix.m[c] + mix.s[c] * normal());
  }
  return out;
}

/** ∫ (K_a * f)(x) (K_b * f)(x) dx para núcleos gaussianos de anchos a y b (a, b ≥ 0). */
export function mixConvInt(mix: Mix, a: number, b: number): number {
  let t = 0;
  for (let i = 0; i < mix.w.length; i++)
    for (let j = 0; j < mix.w.length; j++) t += mix.w[i] * mix.w[j] * phi(mix.m[i] - mix.m[j], Math.sqrt(mix.s[i] ** 2 + mix.s[j] ** 2 + a * a + b * b));
  return t;
}

/** R(f'') = ∫ f''(x)^2 dx de la mezcla. */
export function mixRf2(mix: Mix): number {
  let t = 0;
  for (let i = 0; i < mix.w.length; i++)
    for (let j = 0; j < mix.w.length; j++) {
      const s = Math.sqrt(mix.s[i] ** 2 + mix.s[j] ** 2);
      const d = mix.m[i] - mix.m[j];
      t += mix.w[i] * mix.w[j] * phi(d, s) * (d ** 4 / s ** 8 - (6 * d * d) / s ** 6 + 3 / s ** 4);
    }
  return t;
}

/** Sesgo cuadrático integrado, varianza integrada y MISE exactos de la KDE gaussiana de ancho h con n datos. */
export function exactMise(mix: Mix, h: number, n: number): { isb: number; iv: number; mise: number } {
  const isb = mixConvInt(mix, h, h) - 2 * mixConvInt(mix, h, 0) + mixConvInt(mix, 0, 0);
  const iv = (1 / (2 * SQRTPI * h) - mixConvInt(mix, h, h)) / n;
  return { isb, iv, mise: isb + iv };
}

/** AMISE de la KDE gaussiana: h^4 R(f'')/4 + R(K)/(n h), con R(K) = 1/(2 sqrt(pi)) y mu2 = 1. */
export function amise(mix: Mix, h: number, n: number): number {
  return (h ** 4 * mixRf2(mix)) / 4 + 1 / (2 * SQRTPI * n * h);
}

/** Mínimo de una función unimodal en [lo, hi] por búsqueda de sección áurea sobre log h. */
export function minimizeLog(fn: (h: number) => number, lo: number, hi: number, iters = 60): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let a = Math.log(lo);
  let b = Math.log(hi);
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = fn(Math.exp(c));
  let fd = fn(Math.exp(d));
  for (let i = 0; i < iters; i++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = fn(Math.exp(c));
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = fn(Math.exp(d));
    }
  }
  return Math.exp((a + b) / 2);
}

export const hOptExact = (mix: Mix, n: number) => minimizeLog((h) => exactMise(mix, h, n).mise, 0.01, 3);

/** Sesgo y varianza exactos de f̂_h(x) para la mezcla (n datos). */
export function pointBiasVar(mix: Mix, x: number, h: number, n: number): { bias: number; variance: number } {
  const ef = mixPdf(mix, x, h);
  let k2 = 0;
  for (let i = 0; i < mix.w.length; i++) k2 += mix.w[i] * phi(x - mix.m[i], Math.sqrt(mix.s[i] ** 2 + (h * h) / 2));
  k2 /= 2 * SQRTPI * h;
  return { bias: ef - mixPdf(mix, x), variance: Math.max(0, (k2 - ef * ef) / n) };
}

/* ------------------------------------------------------------------ */
/* Estimadores sobre una muestra 1D                                    */
/* ------------------------------------------------------------------ */

export const linGrid = (a: number, b: number, m: number) => Array.from({ length: m }, (_, i) => a + ((b - a) * i) / (m - 1));
export const logGrid = (a: number, b: number, m: number) => Array.from({ length: m }, (_, i) => Math.exp(Math.log(a) + ((Math.log(b) - Math.log(a)) * i) / (m - 1)));

export function sdOf(x: number[]): number {
  const n = x.length;
  const mu = x.reduce((a, b) => a + b, 0) / n;
  return Math.sqrt(x.reduce((a, b) => a + (b - mu) ** 2, 0) / (n - 1));
}

function quantileSorted(s: number[], q: number): number {
  const p = (s.length - 1) * q;
  const i = Math.floor(p);
  return i + 1 < s.length ? s[i] + (p - i) * (s[i + 1] - s[i]) : s[i];
}

export function iqrOf(sorted: number[]): number {
  return quantileSorted(sorted, 0.75) - quantileSorted(sorted, 0.25);
}

/** KDE gaussiana exacta evaluada en la rejilla. */
export function kdeAt(data: number[], grid: number[], h: number): number[] {
  const n = data.length;
  const c = 1 / (n * h * SQRT2PI);
  return grid.map((x) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const u = (x - data[i]) / h;
      if (u > -9 && u < 9) s += Math.exp(-0.5 * u * u);
    }
    return c * s;
  });
}

/** Contribución de cada dato a la KDE en la rejilla: (1/n) K_h(x - x_i). Para dibujar los núcleos individuales. */
export function kernelCurve(xi: number, grid: number[], h: number, n: number): number[] {
  return grid.map((x) => phi(x - xi, h) / n);
}

/** Histograma con anchura b y origen o (borde izquierdo de un bin), evaluado en la rejilla. */
export function histAt(data: number[], grid: number[], b: number, origin: number): number[] {
  const n = data.length;
  const cnt = new Map<number, number>();
  for (const x of data) {
    const j = Math.floor((x - origin) / b);
    cnt.set(j, (cnt.get(j) ?? 0) + 1);
  }
  return grid.map((x) => (cnt.get(Math.floor((x - origin) / b)) ?? 0) / (n * b));
}

/** Perfil de los bordes de un histograma sobre [lo, hi] para dibujarlo como escalones. */
export function histSteps(data: number[], lo: number, hi: number, b: number, origin: number): [number, number][] {
  const n = data.length;
  const cnt = new Map<number, number>();
  for (const x of data) {
    const j = Math.floor((x - origin) / b);
    cnt.set(j, (cnt.get(j) ?? 0) + 1);
  }
  const j0 = Math.floor((lo - origin) / b);
  const j1 = Math.floor((hi - origin) / b);
  const pts: [number, number][] = [];
  for (let j = j0; j <= j1; j++) {
    const y = (cnt.get(j) ?? 0) / (n * b);
    pts.push([Math.max(lo, origin + j * b), y], [Math.min(hi, origin + (j + 1) * b), y]);
  }
  return pts;
}

/** Estimador por k vecinos en 1D: k / (2 n R_k(x)), con R_k la distancia al k-ésimo vecino. `sorted` va ordenado. */
export function knnAt(sorted: number[], grid: number[], k: number): number[] {
  const n = sorted.length;
  const kk = Math.min(Math.max(1, Math.round(k)), n);
  return grid.map((x) => {
    // índice de inserción por búsqueda binaria
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    let l = lo - 1;
    let r = lo;
    let d = 0;
    for (let t = 0; t < kk; t++) {
      const dl = l >= 0 ? x - sorted[l] : Infinity;
      const dr = r < n ? sorted[r] - x : Infinity;
      if (dl <= dr) {
        d = dl;
        l--;
      } else {
        d = dr;
        r++;
      }
    }
    return kk / (2 * n * Math.max(d, 1e-9));
  });
}

/** Error cuadrático integrado aproximado en la rejilla (suma de Riemann). */
export function iseOf(est: number[], truth: number[], dx: number): number {
  let s = 0;
  for (let i = 0; i < est.length; i++) s += (est[i] - truth[i]) ** 2;
  return s * dx;
}

export function massOf(est: number[], dx: number): number {
  let s = 0;
  for (const v of est) s += v;
  return s * dx;
}

/** Número de máximos locales estrictos (los empates de meseta cuentan una vez). */
export function countModes(y: number[]): number {
  let c = 0;
  let i = 1;
  while (i < y.length - 1) {
    if (y[i] > y[i - 1]) {
      let j = i;
      while (j + 1 < y.length && y[j + 1] === y[i]) j++;
      if (j + 1 < y.length && y[j + 1] < y[i]) c++;
      i = j + 1;
    } else i++;
  }
  return c;
}

/** log-verosimilitud leave-one-out de la KDE gaussiana (media por dato), con log-sum-exp. */
export function looLogLik(data: number[], h: number): number {
  const n = data.length;
  const logc = -Math.log((n - 1) * h * SQRT2PI);
  let tot = 0;
  for (let i = 0; i < n; i++) {
    let mx = -Infinity;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const u = (data[i] - data[j]) / h;
      const e = -0.5 * u * u;
      if (e > mx) mx = e;
    }
    let s = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const u = (data[i] - data[j]) / h;
      s += Math.exp(-0.5 * u * u - mx);
    }
    tot += logc + mx + Math.log(s);
  }
  return tot / n;
}

/** Validación cruzada por mínimos cuadrados del histograma (Rudemo, Bowman): J(b) = 2/((n-1)b) - (n+1)/((n-1)b) sum p_j^2. */
export function lscvHist(data: number[], b: number, origin: number): number {
  const n = data.length;
  const cnt = new Map<number, number>();
  for (const x of data) {
    const j = Math.floor((x - origin) / b);
    cnt.set(j, (cnt.get(j) ?? 0) + 1);
  }
  let s = 0;
  cnt.forEach((c) => {
    s += (c / n) ** 2;
  });
  return 2 / ((n - 1) * b) - ((n + 1) / ((n - 1) * b)) * s;
}

/** Reglas de referencia. */
export const hNormalRef = (sd: number, n: number) => Math.pow(4 / 3, 0.2) * sd * Math.pow(n, -0.2);
export const hSilverman = (sd: number, iqr: number, n: number) => 0.9 * Math.min(sd, iqr / 1.34) * Math.pow(n, -0.2);
export const bScott = (sd: number, n: number) => 3.49 * sd * Math.pow(n, -1 / 3);

/* ------------------------------------------------------------------ */
/* KDE binada: 50 muestras repetidas sin recalcular exponenciales      */
/* ------------------------------------------------------------------ */

/** Cuenta los datos en bins de ancho `delta` cuyos centros son lo + i·delta (los datos fuera se cuentan en los bordes). */
export function binCounts(data: number[], lo: number, delta: number, m: number): Float64Array {
  const c = new Float64Array(m);
  for (const x of data) c[Math.min(m - 1, Math.max(0, Math.round((x - lo) / delta)))]++;
  return c;
}

/** Pesos del núcleo gaussiano por desfase entero (hasta 5h), normalizados como densidad. */
export function kernelTable(h: number, delta: number, m: number): Float64Array {
  const maxOff = Math.min(m - 1, Math.ceil((5 * h) / delta));
  const w = new Float64Array(maxOff + 1);
  for (let d = 0; d <= maxOff; d++) w[d] = phi(d * delta, h);
  return w;
}

/** KDE binada: los puntos de evaluación son los centros de los bins en [i0, i1]. Devuelve los valores f̂ en esos centros. */
export function binnedKde(counts: Float64Array, n: number, w: Float64Array, i0: number, i1: number): number[] {
  const m = counts.length;
  const maxOff = w.length - 1;
  const out: number[] = [];
  for (let i = i0; i <= i1; i++) {
    let s = 0;
    const a = Math.max(0, i - maxOff);
    const b = Math.min(m - 1, i + maxOff);
    for (let j = a; j <= b; j++) {
      const c = counts[j];
      if (c !== 0) s += c * w[j > i ? j - i : i - j];
    }
    out.push(s / n);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Maldición de la dimensión: error relativo exacto de la KDE gaussiana */
/* ------------------------------------------------------------------ */

/** Error cuadrático medio relativo en el origen de la KDE gaussiana (núcleo producto, ancho h) de n datos N(0, I_d). */
export function relMseOrigin(d: number, n: number, h: number): number {
  const f0 = Math.pow(2 * Math.PI, -d / 2);
  const ef = Math.pow(2 * Math.PI * (1 + h * h), -d / 2);
  const ek2 = Math.pow(2 * Math.PI * h * h, -d) * Math.pow(2 * Math.PI, -d / 2) * Math.pow(Math.PI / (1 / (h * h) + 0.5), d / 2);
  const variance = (ek2 - ef * ef) / n;
  return ((ef - f0) ** 2 + variance) / (f0 * f0);
}

/** Menor error relativo alcanzable con n datos (ancho h óptimo) y ese ancho. */
export function bestRelMse(d: number, n: number): { err: number; h: number } {
  const h = minimizeLog((hh) => relMseOrigin(d, n, hh), 0.02, 6, 80);
  return { err: relMseOrigin(d, n, h), h };
}

/** Menor n (entero) con error relativo ≤ target. */
export function requiredN(d: number, target: number): number {
  let lo = 1;
  let hi = 1e13;
  if (bestRelMse(d, 1).err <= target) return 1;
  while (hi - lo > 1) {
    const mid = Math.floor(Math.sqrt(lo * hi));
    const m = mid <= lo ? lo + 1 : mid;
    if (bestRelMse(d, m).err <= target) hi = m;
    else lo = m;
  }
  return hi;
}

/* ------------------------------------------------------------------ */
/* Mean shift 2D                                                       */
/* ------------------------------------------------------------------ */

export type P2 = [number, number];
export type Kern = 'gauss' | 'flat';

/** KDE 2D: gaussiana, o de Epanechnikov (el núcleo cuyo mean shift es la media en una ventana plana). */
export function kde2(pts: P2[], x: number, y: number, h: number, kern: Kern): number {
  const n = pts.length;
  let s = 0;
  const h2 = h * h;
  for (let i = 0; i < n; i++) {
    const dx = x - pts[i][0];
    const dy = y - pts[i][1];
    const u = (dx * dx + dy * dy) / h2;
    if (kern === 'gauss') s += u < 60 ? Math.exp(-0.5 * u) : 0;
    else if (u < 1) s += 1 - u;
  }
  return kern === 'gauss' ? s / (n * 2 * Math.PI * h2) : (s * 2) / (n * Math.PI * h2);
}

/** Densidad de ventana plana f̂_G (la del denominador del paso de mean shift plano). */
export function flatDensity2(pts: P2[], x: number, y: number, h: number): number {
  let c = 0;
  for (const p of pts) if ((x - p[0]) ** 2 + (y - p[1]) ** 2 <= h * h) c++;
  return c / (pts.length * Math.PI * h * h);
}

/** Un paso de mean shift: media ponderada de los datos con los pesos del perfil g = -k'. */
export function shiftStep(pts: P2[], x: number, y: number, h: number, kern: Kern): P2 {
  let sw = 0;
  let sx = 0;
  let sy = 0;
  const h2 = h * h;
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i][0];
    const dy = y - pts[i][1];
    const u = (dx * dx + dy * dy) / h2;
    const w = kern === 'gauss' ? (u < 60 ? Math.exp(-0.5 * u) : 0) : u <= 1 ? 1 : 0;
    sw += w;
    sx += w * pts[i][0];
    sy += w * pts[i][1];
  }
  return sw > 0 ? [sx / sw, sy / sw] : [x, y];
}

/** Gradiente numérico (diferencias centrales) de la KDE 2D. */
export function gradKde2(pts: P2[], x: number, y: number, h: number, kern: Kern): P2 {
  const e = 1e-4;
  return [(kde2(pts, x + e, y, h, kern) - kde2(pts, x - e, y, h, kern)) / (2 * e), (kde2(pts, x, y + e, h, kern) - kde2(pts, x, y - e, h, kern)) / (2 * e)];
}

/** Trayectoria de mean shift desde (x, y): posiciones en los pasos 0..T. */
export function shiftPath(pts: P2[], x: number, y: number, h: number, kern: Kern, T: number): P2[] {
  const out: P2[] = [[x, y]];
  let cur: P2 = [x, y];
  for (let t = 0; t < T; t++) {
    cur = shiftStep(pts, cur[0], cur[1], h, kern);
    out.push(cur);
  }
  return out;
}

/**
  Mean shift hasta converger: itera hasta que el paso es menor que tol (o maxIter pasos). Guarda las keep + 1 primeras
  posiciones para animarlas (rellenando con la final si converge antes) y devuelve la posición final y los pasos dados.
*/
export function climb(pts: P2[], x: number, y: number, h: number, kern: Kern, keep: number, maxIter: number, tol: number): { path: P2[]; final: P2; iters: number } {
  const path: P2[] = [[x, y]];
  let cur: P2 = [x, y];
  let it = 0;
  while (it < maxIter) {
    const nx = shiftStep(pts, cur[0], cur[1], h, kern);
    const st = Math.hypot(nx[0] - cur[0], nx[1] - cur[1]);
    cur = nx;
    it++;
    if (path.length <= keep) path.push(cur);
    if (st < tol) break;
  }
  while (path.length <= keep) path.push(cur);
  return { path, final: cur, iters: it };
}

/** Fusiona posiciones finales: dos puntos pertenecen al mismo cluster si sus modas distan menos de tol. */
export function mergeModes(finals: P2[], tol: number): { labels: number[]; modes: P2[]; sizes: number[] } {
  const modes: P2[] = [];
  const sizes: number[] = [];
  const labels = finals.map((p) => {
    for (let k = 0; k < modes.length; k++) if (Math.hypot(p[0] - modes[k][0], p[1] - modes[k][1]) < tol) {
      sizes[k]++;
      return k;
    }
    modes.push([p[0], p[1]]);
    sizes.push(1);
    return modes.length - 1;
  });
  return { labels, modes, sizes };
}

/** Datos 2D de los interactivos de mean shift: cinco grupos gaussianos isótropos, dos de ellos próximos. */
export const BLOBS: { c: P2; s: number; n: number }[] = [
  { c: [-2.1, 0.9], s: 0.4, n: 50 },
  { c: [-0.7, 1.2], s: 0.35, n: 40 },
  { c: [1.9, 1.4], s: 0.5, n: 55 },
  { c: [0.9, -1.7], s: 0.45, n: 45 },
  { c: [-2.0, -1.7], s: 0.35, n: 30 },
];

export function makeBlobs(normal: () => number): { pts: P2[]; group: number[] } {
  const pts: P2[] = [];
  const group: number[] = [];
  BLOBS.forEach((b, g) => {
    for (let i = 0; i < b.n; i++) {
      pts.push([b.c[0] + b.s * normal(), b.c[1] + b.s * normal()]);
      group.push(g);
    }
  });
  return { pts, group };
}

/** Número de máximos locales de la KDE 2D en una rejilla (vecindad de 8; las mesetas exactas no cuentan). */
export function gridModes2(pts: P2[], h: number, kern: Kern, x0: number, x1: number, y0: number, y1: number, nx: number, ny: number): number {
  const v = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = kde2(pts, x0 + ((x1 - x0) * i) / (nx - 1), y0 + ((y1 - y0) * j) / (ny - 1), h, kern);
  let c = 0;
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const a = v[j * nx + i];
      if (a <= 0) continue;
      let ok = true;
      for (let dj = -1; dj <= 1 && ok; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && v[(j + dj) * nx + i + di] >= a) { ok = false; break; }
      if (ok) c++;
    }
  return c;
}
