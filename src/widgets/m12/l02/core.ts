/*
  Núcleo numérico de los interactivos de m12-l02: k-means (Lloyd), siembras, índice de Rand ajustado y generadores de datos.
  Es código puro y determinista: la aleatoriedad llega siempre desde fuera como un generador con semilla (rng del kit).
  Los puntos se guardan planos: X[i * d + j] es la coordenada j del punto i; C[c * d + j], la del centroide c.
*/

export interface Rng {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
  int: (lo: number, hi: number) => number;
}

/** Distancia al cuadrado entre el punto i de X y el centroide c de C. */
export function sqd(X: ArrayLike<number>, i: number, C: ArrayLike<number>, c: number, d: number): number {
  let s = 0;
  for (let j = 0; j < d; j++) {
    const t = X[i * d + j] - C[c * d + j];
    s += t * t;
  }
  return s;
}

/**
 * Paso de asignación: cada punto va a la celda de Voronoi de su centroide más cercano.
 * Si se pasa la asignación anterior, un punto solo cambia de grupo cuando el nuevo centroide es estrictamente más cercano
 * (la regla que hace estricta la bajada de la inercia). Devuelve la inercia J(z, C).
 */
export function assign(X: ArrayLike<number>, n: number, d: number, C: ArrayLike<number>, k: number, z: Int32Array, prev?: Int32Array): number {
  let J = 0;
  for (let i = 0; i < n; i++) {
    let best = prev ? prev[i] : 0;
    let bd = sqd(X, i, C, best, d);
    for (let c = 0; c < k; c++) {
      if (c === best) continue;
      const dc = sqd(X, i, C, c, d);
      if (dc < bd) {
        bd = dc;
        best = c;
      }
    }
    z[i] = best;
    J += bd;
  }
  return J;
}

/** Inercia de una asignación z con centroides C. */
export function inertiaOf(X: ArrayLike<number>, n: number, d: number, C: ArrayLike<number>, z: Int32Array): number {
  let J = 0;
  for (let i = 0; i < n; i++) J += sqd(X, i, C, z[i], d);
  return J;
}

/** Paso de actualización: cada centroide pasa a la media de su grupo. Un grupo vacío conserva su centroide anterior. */
export function update(X: ArrayLike<number>, n: number, d: number, z: Int32Array, k: number, C: Float64Array): Int32Array {
  const cnt = new Int32Array(k);
  const S = new Float64Array(k * d);
  for (let i = 0; i < n; i++) {
    const c = z[i];
    cnt[c]++;
    for (let j = 0; j < d; j++) S[c * d + j] += X[i * d + j];
  }
  for (let c = 0; c < k; c++) if (cnt[c] > 0) for (let j = 0; j < d; j++) C[c * d + j] = S[c * d + j] / cnt[c];
  return cnt;
}

export interface Frame {
  phase: 'init' | 'assign' | 'update';
  C: Float64Array;
  z: Int32Array | null;
  /** inercia tras este paso (null en el estado inicial, que aún no tiene asignación) */
  J: number | null;
  /** último medio paso: la asignación ya no cambia */
  final?: boolean;
}

/** Lloyd registrando cada medio paso. Termina cuando la asignación no cambia o se agotan las iteraciones. */
export function lloydTrace(X: ArrayLike<number>, n: number, d: number, C0: ArrayLike<number>, k: number, maxIter = 60): Frame[] {
  const C = Float64Array.from(C0 as ArrayLike<number>);
  const frames: Frame[] = [{ phase: 'init', C: C.slice(), z: null, J: null }];
  let z = new Int32Array(n);
  let prev: Int32Array | undefined;
  for (let t = 0; t < maxIter; t++) {
    const zn = new Int32Array(n);
    const J = assign(X, n, d, C, k, zn, prev);
    const same = !!prev && zn.every((v, i) => v === prev![i]);
    frames.push({ phase: 'assign', C: C.slice(), z: zn.slice(), J, final: same || undefined });
    if (same) break;
    update(X, n, d, zn, k, C);
    frames.push({ phase: 'update', C: C.slice(), z: zn.slice(), J: inertiaOf(X, n, d, C, zn) });
    prev = zn;
    z = zn;
  }
  void z;
  return frames;
}

export interface KMeansResult {
  C: Float64Array;
  z: Int32Array;
  J: number;
  iters: number;
}

/** Lloyd rápido (sin historial) desde los centroides C0. */
export function lloyd(X: ArrayLike<number>, n: number, d: number, C0: ArrayLike<number>, k: number, maxIter = 100): KMeansResult {
  const C = Float64Array.from(C0 as ArrayLike<number>);
  let z = new Int32Array(n);
  let prev: Int32Array | undefined;
  let J = 0;
  let iters = 0;
  for (let t = 0; t < maxIter; t++) {
    const zn = new Int32Array(n);
    J = assign(X, n, d, C, k, zn, prev);
    iters = t + 1;
    z = zn;
    if (prev && zn.every((v, i) => v === prev![i])) break;
    update(X, n, d, zn, k, C);
    prev = zn;
  }
  return { C, z, J: inertiaOf(X, n, d, C, z), iters };
}

/** k puntos distintos elegidos al azar entre los datos (inicialización «de Forgy»). */
export function randomInit(X: ArrayLike<number>, n: number, d: number, k: number, rng: Rng): Float64Array {
  const idx = Array.from({ length: n }, (_, i) => i);
  const C = new Float64Array(k * d);
  for (let c = 0; c < k; c++) {
    const r = c + Math.floor(rng.uniform() * (n - c));
    [idx[c], idx[r]] = [idx[r], idx[c]];
    for (let j = 0; j < d; j++) C[c * d + j] = X[idx[c] * d + j];
  }
  return C;
}

/** Siembra k-means++: el primer centro uniforme y cada uno de los siguientes con probabilidad proporcional a D(x)^2. */
export function kmeansppInit(X: ArrayLike<number>, n: number, d: number, k: number, rng: Rng): Float64Array {
  const C = new Float64Array(k * d);
  const D2 = new Float64Array(n).fill(Infinity);
  let pick = Math.min(n - 1, Math.floor(rng.uniform() * n));
  for (let c = 0; c < k; c++) {
    for (let j = 0; j < d; j++) C[c * d + j] = X[pick * d + j];
    let tot = 0;
    for (let i = 0; i < n; i++) {
      const v = sqd(X, i, C, c, d);
      if (v < D2[i]) D2[i] = v;
      tot += D2[i];
    }
    if (c === k - 1) break;
    let u = rng.uniform() * tot;
    pick = n - 1;
    for (let i = 0; i < n; i++) {
      u -= D2[i];
      if (u <= 0) {
        pick = i;
        break;
      }
    }
  }
  return C;
}

/** Índice de Rand ajustado entre dos etiquetados (1 si coinciden salvo permutación, cerca de 0 si son independientes). */
export function ari(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = a.length;
  const ma = new Map<number, number>();
  const mb = new Map<number, number>();
  const tab = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    ma.set(a[i], (ma.get(a[i]) ?? 0) + 1);
    mb.set(b[i], (mb.get(b[i]) ?? 0) + 1);
    const key = `${a[i]},${b[i]}`;
    tab.set(key, (tab.get(key) ?? 0) + 1);
  }
  const c2 = (m: number) => (m * (m - 1)) / 2;
  let sij = 0;
  tab.forEach((v) => (sij += c2(v)));
  let sa = 0;
  ma.forEach((v) => (sa += c2(v)));
  let sb = 0;
  mb.forEach((v) => (sb += c2(v)));
  const exp = (sa * sb) / c2(n);
  const max = 0.5 * (sa + sb);
  return max === exp ? 1 : (sij - exp) / (max - exp);
}

/** k-means con varias siembras: devuelve la solución de menor inercia. */
export function bestOf(X: ArrayLike<number>, n: number, d: number, k: number, rng: Rng, runs: number, plusplus = true, maxIter = 100): KMeansResult {
  let best: KMeansResult | null = null;
  for (let r = 0; r < runs; r++) {
    const C0 = plusplus ? kmeansppInit(X, n, d, k, rng) : randomInit(X, n, d, k, rng);
    const res = lloyd(X, n, d, C0, k, maxIter);
    if (!best || res.J < best.J) best = res;
  }
  return best as KMeansResult;
}

/* ------------------------------------------------------------------ */
/* Generadores de datos                                                */
/* ------------------------------------------------------------------ */

export interface Dataset {
  X: Float64Array;
  y: Int32Array;
  n: number;
  d: number;
  k: number;
}

function pack(pts: number[][], y: number[], k: number): Dataset {
  const n = pts.length;
  const d = pts[0].length;
  const X = new Float64Array(n * d);
  pts.forEach((p, i) => p.forEach((v, j) => (X[i * d + j] = v)));
  return { X, y: Int32Array.from(y), n, d, k };
}

/** Mezcla de gaussianas 2D: cada grupo con centro, desviación (o par de desviaciones) y tamaño. */
export function blobs(rng: Rng, spec: { c: [number, number]; s: number | [number, number]; n: number }[]): Dataset {
  const pts: number[][] = [];
  const y: number[] = [];
  spec.forEach((g, label) => {
    const [sx, sy] = typeof g.s === 'number' ? [g.s, g.s] : g.s;
    for (let i = 0; i < g.n; i++) {
      pts.push([g.c[0] + sx * rng.normal(), g.c[1] + sy * rng.normal()]);
      y.push(label);
    }
  });
  return pack(pts, y, spec.length);
}

export function rings(rng: Rng, n: number, radii: [number, number], noise: number): Dataset {
  const pts: number[][] = [];
  const y: number[] = [];
  radii.forEach((r, label) => {
    for (let i = 0; i < n; i++) {
      const t = 2 * Math.PI * rng.uniform();
      pts.push([r * Math.cos(t) + noise * rng.normal(), r * Math.sin(t) + noise * rng.normal()]);
      y.push(label);
    }
  });
  return pack(pts, y, 2);
}

export function moons(rng: Rng, n: number, noise: number): Dataset {
  const pts: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.PI * rng.uniform();
    pts.push([Math.cos(t) + noise * rng.normal(), Math.sin(t) + noise * rng.normal()]);
    y.push(0);
  }
  for (let i = 0; i < n; i++) {
    const t = Math.PI * rng.uniform();
    pts.push([1 - Math.cos(t) + noise * rng.normal(), 0.5 - Math.sin(t) + noise * rng.normal()]);
    y.push(1);
  }
  return pack(pts, y, 2);
}

/* ------------------------------------------------------------------ */
/* Preprocesado                                                        */
/* ------------------------------------------------------------------ */

export type Prep = 'none' | 'standardize' | 'whiten' | 'radius';

/** Aplica el preprocesado y devuelve nuevos datos (misma etiqueta verdadera). 'radius' añade la característica ||x||^2. */
export function preprocess(ds: Dataset, prep: Prep): Dataset {
  const { X, n, d } = ds;
  if (prep === 'none') return ds;
  const mean = new Float64Array(d);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) mean[j] += X[i * d + j] / n;
  if (prep === 'radius') {
    const out = new Float64Array(n * (d + 1));
    for (let i = 0; i < n; i++) {
      let r2 = 0;
      for (let j = 0; j < d; j++) {
        out[i * (d + 1) + j] = X[i * d + j];
        r2 += X[i * d + j] ** 2;
      }
      out[i * (d + 1) + d] = r2;
    }
    return { ...ds, X: out, d: d + 1 };
  }
  const cov = new Float64Array(d * d);
  for (let i = 0; i < n; i++) for (let a = 0; a < d; a++) for (let b = 0; b < d; b++) cov[a * d + b] += ((X[i * d + a] - mean[a]) * (X[i * d + b] - mean[b])) / n;
  const out = new Float64Array(n * d);
  if (prep === 'standardize') {
    for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) out[i * d + j] = (X[i * d + j] - mean[j]) / Math.sqrt(cov[j * d + j] || 1);
    return { ...ds, X: out };
  }
  // blanqueado ZCA en 2D: Sigma^{-1/2} por la fórmula cerrada de autovalores de una 2x2 simétrica
  const [a, b, c] = [cov[0], cov[1], cov[3]];
  const tr = a + c;
  const det = a * c - b * b;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(1e-12, tr / 2 - disc);
  let v1: [number, number] = Math.abs(b) > 1e-12 ? [l1 - c, b] : a >= c ? [1, 0] : [0, 1];
  const nv = Math.hypot(v1[0], v1[1]);
  v1 = [v1[0] / nv, v1[1] / nv];
  const v2: [number, number] = [-v1[1], v1[0]];
  const s1 = 1 / Math.sqrt(l1);
  const s2 = 1 / Math.sqrt(l2);
  const W = [
    [s1 * v1[0] * v1[0] + s2 * v2[0] * v2[0], s1 * v1[0] * v1[1] + s2 * v2[0] * v2[1]],
    [s1 * v1[0] * v1[1] + s2 * v2[0] * v2[1], s1 * v1[1] * v1[1] + s2 * v2[1] * v2[1]],
  ];
  for (let i = 0; i < n; i++) {
    const x = X[i * 2] - mean[0];
    const y = X[i * 2 + 1] - mean[1];
    out[i * 2] = W[0][0] * x + W[0][1] * y;
    out[i * 2 + 1] = W[1][0] * x + W[1][1] * y;
  }
  return { ...ds, X: out };
}

/* ------------------------------------------------------------------ */
/* Celdas de Voronoi 2D                                                */
/* ------------------------------------------------------------------ */

type P2 = [number, number];

/** Recorta un polígono convexo con el semiplano a·x + b·y <= c (Sutherland-Hodgman). */
function clipHalfPlane(poly: P2[], a: number, b: number, c: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] - c;
    const fq = a * q[0] + b * q[1] - c;
    if (fp <= 0) out.push(p);
    if (fp <= 0 !== fq <= 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

/** Celda de Voronoi de cada centro, recortada al rectángulo [x0, x1] x [y0, y1]. */
export function voronoiCells(centers: P2[], box: [number, number, number, number]): P2[][] {
  const [x0, x1, y0, y1] = box;
  return centers.map((ci, i) => {
    let poly: P2[] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    centers.forEach((cj, j) => {
      if (j === i || (cj[0] === ci[0] && cj[1] === ci[1])) return;
      // |x - ci|^2 <= |x - cj|^2  <=>  (cj - ci) . x <= (|cj|^2 - |ci|^2) / 2
      poly = clipHalfPlane(poly, cj[0] - ci[0], cj[1] - ci[1], (cj[0] ** 2 + cj[1] ** 2 - ci[0] ** 2 - ci[1] ** 2) / 2);
    });
    return poly;
  });
}
