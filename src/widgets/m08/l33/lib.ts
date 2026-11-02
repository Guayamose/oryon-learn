// Utilidades de m08-l33: símplex sobre el cubo de Klee-Minty, alquiler de esquís con predicciones,
// índice aprendido de dos niveles y evaluador de redes de ordenación por el principio 0-1.
import { rng } from '@/widgets/kit';

// ---------------------------------------------------------------------------------------------------------------
// 1. Símplex con la regla de Dantzig sobre el cubo de Klee-Minty
// ---------------------------------------------------------------------------------------------------------------

export interface LP {
  c: number[];
  A: number[][];
  b: number[];
}

/**
 * Cubo de Klee-Minty (versión de 1972 con base 5):
 *   max  Σ_j 2^(n−j) x_j
 *   s.a. 2 Σ_{j<i} 2^(i−j) x_j + x_i ≤ 5^i,  i = 1..n,   x ≥ 0.
 * Con la regla de Dantzig y partiendo del origen, el símplex hace 2^n − 1 pivotes.
 */
export function kleeMinty(n: number): LP {
  const c = Array.from({ length: n }, (_, j) => 2 ** (n - 1 - j));
  const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j < i ? 2 * 2 ** (i - j) : j === i ? 1 : 0)));
  const b = Array.from({ length: n }, (_, i) => 5 ** (i + 1));
  return { c, A, b };
}

/**
 * Perturbación gaussiana relativa a la escala de cada fila: a_ij += σ·max_j|a_ij|·g (también en los ceros)
 * y b_i ← b_i (1 + σ g). La función objetivo no se toca. Es el mismo modelo que la celda de Python de la lección.
 */
export function perturb(lp: LP, sigma: number, seed: number): LP {
  if (sigma === 0) return lp;
  const R = rng(seed);
  const A = lp.A.map((row) => {
    const s = Math.max(...row.map(Math.abs));
    return row.map((a) => a + sigma * s * R.normal());
  });
  const b = lp.b.map((v) => v * (1 + sigma * R.normal()));
  return { c: lp.c.slice(), A, b };
}

export interface SimplexRun {
  pivots: number;
  status: 'optimo' | 'no acotado' | 'origen infactible';
  /** vértices visitados (valores de x), empezando en el origen */
  path: number[][];
}

/** Símplex de tableau con la regla de Dantzig (mayor coste reducido) desde la base de holguras. */
export function dantzig(lp: LP, maxPivots = 20000, recordPath = false): SimplexRun {
  const { c, A, b } = lp;
  const m = A.length;
  const n = c.length;
  if (b.some((v) => v <= 0)) return { pivots: 0, status: 'origen infactible', path: [] };
  const W = n + m + 1;
  const T = new Float64Array((m + 1) * W);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) T[i * W + j] = A[i][j];
    T[i * W + n + i] = 1;
    T[i * W + W - 1] = b[i];
  }
  for (let j = 0; j < n; j++) T[m * W + j] = -c[j];
  const basis = Array.from({ length: m }, (_, i) => n + i);
  const xOf = () => {
    const x = new Array(n).fill(0);
    basis.forEach((v, i) => {
      if (v < n) x[v] = T[i * W + W - 1];
    });
    return x;
  };
  const path: number[][] = recordPath ? [xOf()] : [];
  let piv = 0;
  const cmax = Math.max(...c.map(Math.abs), 1);
  while (piv < maxPivots) {
    let j = -1;
    let best = -1e-9 * cmax;
    for (let q = 0; q < W - 1; q++) {
      if (T[m * W + q] < best) {
        best = T[m * W + q];
        j = q;
      }
    }
    if (j < 0) return { pivots: piv, status: 'optimo', path };
    let i = -1;
    let ratio = Infinity;
    for (let r = 0; r < m; r++) {
      const a = T[r * W + j];
      if (a > 1e-12) {
        const t = T[r * W + W - 1] / a;
        if (t < ratio) {
          ratio = t;
          i = r;
        }
      }
    }
    if (i < 0) return { pivots: piv, status: 'no acotado', path };
    const p = T[i * W + j];
    for (let q = 0; q < W; q++) T[i * W + q] /= p;
    for (let r = 0; r <= m; r++) {
      if (r === i) continue;
      const f = T[r * W + j];
      if (f !== 0) for (let q = 0; q < W; q++) T[r * W + q] -= f * T[i * W + q];
    }
    basis[i] = j;
    piv++;
    if (recordPath) path.push(xOf());
  }
  return { pivots: piv, status: 'optimo', path };
}

/** Media, mínimo y máximo de pivotes en `reps` sorteos (se descartan los que dejan el origen infactible). */
export function pivotStats(n: number, sigma: number, reps: number, seed0 = 1) {
  const base = kleeMinty(n);
  if (sigma === 0) {
    const p = dantzig(base).pivots;
    return { mean: p, min: p, max: p, count: 1 };
  }
  let s = 0;
  let lo = Infinity;
  let hi = -Infinity;
  let cnt = 0;
  for (let r = 0; r < reps; r++) {
    const run = dantzig(perturb(base, sigma, seed0 * 7919 + r * 104729 + n * 31));
    if (run.status !== 'optimo') continue;
    s += run.pivots;
    lo = Math.min(lo, run.pivots);
    hi = Math.max(hi, run.pivots);
    cnt++;
  }
  return { mean: cnt ? s / cnt : NaN, min: lo, max: hi, count: cnt };
}

/** Resuelve un sistema 3×3 por Cramer (para los vértices del cubo n = 3). */
function solve3(M: number[][], v: number[]): number[] | null {
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(M);
  if (Math.abs(d) < 1e-12) return null;
  return [0, 1, 2].map((k) => det(M.map((row, i) => row.map((x, j) => (j === k ? v[i] : x)))) / d);
}

/**
 * Vértices del poliedro de n = 3: para cada máscara de 3 bits, el bit i dice si la restricción i está activa
 * (si no, x_i = 0). Devuelve las coordenadas, o null si el punto no es factible.
 */
export function cubeVertices3(lp: LP): (number[] | null)[] {
  const out: (number[] | null)[] = [];
  for (let mask = 0; mask < 8; mask++) {
    const M: number[][] = [];
    const v: number[] = [];
    for (let i = 0; i < 3; i++) {
      if (mask & (1 << i)) {
        M.push(lp.A[i].slice());
        v.push(lp.b[i]);
      } else {
        M.push([0, 1, 2].map((j) => (j === i ? 1 : 0)));
        v.push(0);
      }
    }
    const x = solve3(M, v);
    const ok = x && x.every((t) => t >= -1e-7) && lp.A.every((row, i) => row[0] * x[0] + row[1] * x[1] + row[2] * x[2] <= lp.b[i] * (1 + 1e-9) + 1e-7);
    out.push(ok ? x : null);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Alquiler de esquís con predicciones (Purohit, Svitkina y Kumar, 2018), versión discreta:
//    alquilar cuesta 1 por día, comprar cuesta B; la estrategia «k» compra al empezar el día k.
// ---------------------------------------------------------------------------------------------------------------

export const skiCost = (k: number, D: number, B: number) => (D < k ? D : k - 1 + B);
export const skiOpt = (D: number, B: number) => Math.min(D, B);

/** Día de compra del algoritmo con predicción y de la duración y confianza λ ∈ (0, 1]. */
export const predBuyDay = (y: number, B: number, lam: number) => (y >= B ? Math.ceil(lam * B) : Math.ceil(B / lam));

/**
 * Peor cociente ALG/OPT cuando la predicción tiene error |y − D| ≤ η: el adversario elige D y una predicción
 * dentro de la banda. Solo importa a qué lado de B cae la predicción.
 * `blind` = seguir la predicción a ciegas (comprar el día 1 si y ≥ B, no comprar nunca si no).
 */
export function worstRatioWithError(eta: number, lam: number, B: number, blind = false): number {
  const kHi = blind ? 1 : Math.ceil(lam * B);
  const kLo = blind ? Infinity : Math.ceil(B / lam);
  const Dmax = blind ? 4 * B + Math.ceil(eta) + 2 : kLo + 2;
  let worst = 1;
  for (let D = 1; D <= Dmax; D++) {
    const opt = skiOpt(D, B);
    if (D + eta >= B) worst = Math.max(worst, skiCost(kHi, D, B) / opt); // puede predecir y ≥ B
    if (D - eta < B) worst = Math.max(worst, skiCost(kLo, D, B) / opt); // puede predecir y < B
  }
  return worst;
}

/** Cota de Purohit, Svitkina y Kumar: min{(1 + λ)/λ, (1 + λ) + η/((1 − λ)·OPT)}. */
export const pskBound = (eta: number, lam: number, opt: number) => Math.min((1 + lam) / lam, lam < 1 ? 1 + lam + eta / ((1 - lam) * opt) : Infinity);

// ---------------------------------------------------------------------------------------------------------------
// 3. Índice aprendido de dos niveles (RMI): raíz lineal que reparte entre S hojas lineales con cota de error.
// ---------------------------------------------------------------------------------------------------------------

export type KeyDist = 'uniforme' | 'lognormal' | 'grupos';

/** n claves enteras distintas y ordenadas, escaladas a [0, 1e6]. */
export function makeKeys(dist: KeyDist, n: number, seed = 3): number[] {
  const R = rng(seed);
  const raw: number[] = [];
  if (dist === 'uniforme') for (let i = 0; i < n; i++) raw.push(R.uniform());
  else if (dist === 'lognormal') for (let i = 0; i < n; i++) raw.push(Math.exp(1.2 * R.normal()));
  else {
    const centers = Array.from({ length: 7 }, () => R.uniform());
    const widths = Array.from({ length: 7 }, () => 0.004 + 0.03 * R.uniform());
    for (let i = 0; i < n; i++) {
      const g = Math.floor(R.uniform() * 7);
      raw.push(centers[g] + widths[g] * R.normal());
    }
  }
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  const keys = Array.from(new Set(raw.map((v) => Math.round(((v - lo) / (hi - lo)) * 1e6)))).sort((a, b) => a - b);
  return keys;
}

function fitLine(xs: number[], ys: number[]): [number, number] {
  const m = xs.length;
  if (m === 1) return [0, ys[0]];
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < m; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / m;
  const my = sy / m;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < m; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  const a = sxx > 0 ? sxy / sxx : 0;
  return [a, my - a * mx];
}

export interface Leaf {
  a: number;
  b: number;
  errLo: number;
  errHi: number;
  count: number;
  kmin: number;
  kmax: number;
}
export interface RMI {
  root: [number, number];
  leaves: Leaf[];
  n: number;
}

export function buildRMI(keys: number[], S: number): RMI {
  const n = keys.length;
  const pos = keys.map((_, i) => i);
  const root = fitLine(keys, pos);
  const groups: number[][] = Array.from({ length: S }, () => []);
  keys.forEach((k, i) => groups[leafOf(root, k, S, n)].push(i));
  const leaves = groups.map((idx) => {
    if (!idx.length) return { a: 0, b: 0, errLo: 0, errHi: 0, count: 0, kmin: NaN, kmax: NaN };
    const [a, b] = fitLine(
      idx.map((i) => keys[i]),
      idx,
    );
    let lo = 0;
    let hi = 0;
    for (const i of idx) {
      const e = i - Math.round(a * keys[i] + b);
      lo = Math.max(lo, -e);
      hi = Math.max(hi, e);
    }
    return { a, b, errLo: lo, errHi: hi, count: idx.length, kmin: keys[idx[0]], kmax: keys[idx[idx.length - 1]] };
  });
  return { root, leaves, n };
}

export const leafOf = (root: [number, number], k: number, S: number, n: number) => Math.min(S - 1, Math.max(0, Math.floor(((root[0] * k + root[1]) * S) / n)));

export interface Lookup {
  leaf: number;
  pred: number;
  lo: number;
  hi: number;
  probes: number[];
  found: number;
}

/** Búsqueda binaria de la primera posición con clave ≥ k en [lo, hi); devuelve las posiciones sondeadas. */
export function lowerBound(keys: number[], k: number, lo: number, hi: number) {
  const probes: number[] = [];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    probes.push(mid);
    if (keys[mid] < k) lo = mid + 1;
    else hi = mid;
  }
  return { pos: lo, probes };
}

export function rmiLookup(rmi: RMI, keys: number[], k: number): Lookup {
  const S = rmi.leaves.length;
  const j = leafOf(rmi.root, k, S, rmi.n);
  const L = rmi.leaves[j];
  const pred = Math.round(L.a * k + L.b);
  const lo = Math.max(0, pred - L.errLo);
  const hi = Math.min(rmi.n, pred + L.errHi + 1);
  const r = lowerBound(keys, k, lo, hi);
  return { leaf: j, pred, lo, hi, probes: r.probes, found: r.pos };
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Redes de ordenación y principio 0-1: cada cable es un vector de bits sobre las 2^n entradas 0-1
//    (palabras de 32 bits). Un comparador (i, j), i < j, deja el mínimo en i: w_i ← w_i AND w_j, w_j ← w_i OR w_j.
// ---------------------------------------------------------------------------------------------------------------

export type Comparator = [number, number];

function initialWires(n: number): Uint32Array[] {
  const N = 1 << n;
  const words = Math.max(1, N >> 5);
  return Array.from({ length: n }, (_, i) => {
    const w = new Uint32Array(words);
    for (let x = 0; x < N; x++) if ((x >> i) & 1) w[x >> 5] |= 1 << (x & 31);
    return w;
  });
}

export interface NetEval {
  /** entradas 0-1 (como enteros x, bit i = valor del cable i) que la red no ordena */
  failing: number[];
  /** para cada comparador, si actúa en alguna entrada 0-1 (si no, sobra) */
  useful: boolean[];
}

export function evalNetwork(net: Comparator[], n: number): NetEval {
  const w = initialWires(n);
  const words = w[0].length;
  const useful: boolean[] = [];
  for (const [i, j] of net) {
    let acts = false;
    for (let q = 0; q < words; q++) {
      const a = w[i][q];
      const b = w[j][q];
      if ((a & ~b) >>> 0) acts = true;
      w[i][q] = (a & b) >>> 0;
      w[j][q] = (a | b) >>> 0;
    }
    useful.push(acts);
  }
  const failing: number[] = [];
  const N = 1 << n;
  for (let x = 0; x < N; x++) {
    const q = x >> 5;
    const bit = 1 << (x & 31);
    for (let i = 0; i < n - 1; i++) {
      if ((w[i][q] & bit) && !(w[i + 1][q] & bit)) {
        failing.push(x);
        break;
      }
    }
  }
  return { failing, useful };
}

/** Quita los comparadores que no actúan nunca, hasta que no quede ninguno. */
export function prune(net: Comparator[], n: number): Comparator[] {
  let cur = net;
  for (;;) {
    const { useful } = evalNetwork(cur, n);
    if (useful.every(Boolean)) return cur;
    cur = cur.filter((_, k) => useful[k]);
  }
}

/** Valores 0-1 de cada cable tras cada comparador para una entrada concreta x. */
export function traceInput(net: Comparator[], n: number, x: number): number[][] {
  const v = Array.from({ length: n }, (_, i) => (x >> i) & 1);
  const out = [v.slice()];
  for (const [i, j] of net) {
    const a = v[i];
    const b = v[j];
    v[i] = Math.min(a, b);
    v[j] = Math.max(a, b);
    out.push(v.slice());
  }
  return out;
}

export const OPTIMAL_SIZE: Record<number, number> = { 3: 3, 4: 5, 5: 9, 6: 12 };

export const OPTIMAL_NET: Record<number, Comparator[]> = {
  3: [[0, 1], [1, 2], [0, 1]],
  4: [[0, 1], [2, 3], [0, 2], [1, 3], [1, 2]],
  5: [[0, 1], [3, 4], [2, 4], [2, 3], [1, 4], [0, 3], [0, 2], [1, 3], [1, 2]],
  6: [[1, 2], [4, 5], [0, 2], [3, 5], [0, 1], [3, 4], [2, 5], [0, 3], [1, 4], [2, 4], [1, 3], [2, 3]],
};

export const bubbleNet = (n: number): Comparator[] => {
  const net: Comparator[] = [];
  for (let end = n - 1; end > 0; end--) for (let i = 0; i < end; i++) net.push([i, i + 1]);
  return net;
};

/**
 * Búsqueda evolutiva (élite + mutación) con el evaluador 0-1. Aptitud: 100·(entradas que fallan) + tamaño.
 * Devuelve el mejor de cada generación (para la curva) y la mejor red.
 */
export function evolve(start: Comparator[], n: number, gens: number, seed: number) {
  const R = rng(seed);
  const pop = 48;
  const randPair = (): Comparator => {
    const i = Math.floor(R.uniform() * n);
    let j = Math.floor(R.uniform() * (n - 1));
    if (j >= i) j++;
    return i < j ? [i, j] : [j, i];
  };
  const score = (net: Comparator[]) => evalNetwork(net, n).failing.length * 100 + net.length;
  const mutate = (net: Comparator[]) => {
    const c = net.slice();
    const r = R.uniform();
    if (r < 0.35 || !c.length) c.splice(Math.floor(R.uniform() * (c.length + 1)), 0, randPair());
    else if (r < 0.55) c.splice(Math.floor(R.uniform() * c.length), 1);
    else if (r < 0.85) c[Math.floor(R.uniform() * c.length)] = randPair();
    else if (c.length > 1) {
      const a = Math.floor(R.uniform() * c.length);
      const b = Math.floor(R.uniform() * c.length);
      [c[a], c[b]] = [c[b], c[a]];
    }
    return c;
  };
  let P: { net: Comparator[]; s: number }[] = Array.from({ length: pop }, (_, k) => {
    const net = k === 0 ? start.slice() : Array.from({ length: n * n }, randPair);
    return { net, s: score(net) };
  });
  const history: number[] = [];
  for (let g = 0; g < gens; g++) {
    P.sort((a, b) => a.s - b.s);
    history.push(P[0].s);
    const elite = P.slice(0, pop / 4);
    const kids = Array.from({ length: pop - elite.length }, () => {
      let c = elite[Math.floor(R.uniform() * elite.length)].net;
      const times = 1 + Math.floor(R.uniform() * 3);
      for (let t = 0; t < times; t++) c = mutate(c);
      if (evalNetwork(c, n).failing.length === 0) c = prune(c, n);
      return { net: c, s: score(c) };
    });
    P = [...elite, ...kids];
  }
  P.sort((a, b) => a.s - b.s);
  history.push(P[0].s);
  return { best: P[0].net, history };
}

/** Coloca los comparadores en columnas: cada uno en la primera columna libre tras los que tocan sus cables. */
export function layoutColumns(net: Comparator[], n: number): number[] {
  const lastCol = new Array(n).fill(-1);
  const occupied: [number, number][][] = [];
  return net.map(([i, j]) => {
    let col = Math.max(...Array.from({ length: j - i + 1 }, (_, t) => lastCol[i + t])) + 1;
    // el segmento vertical ocupa [i, j]: evita solapes con otros de la misma columna
    while (occupied[col]?.some(([a, b]) => !(b < i || a > j))) col++;
    (occupied[col] ??= []).push([i, j]);
    for (let t = i; t <= j; t++) lastCol[t] = Math.max(lastCol[t], col);
    return col;
  });
}
