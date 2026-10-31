// Utilidades compartidas por los interactivos de m08-l24 (streaming y sketches).
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Hashing                                                             */
/* ------------------------------------------------------------------ */

/** Finalizador de MurmurHash3 (fmix32): biyección de 32 bits con buena avalancha. */
export function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash de 32 bits de un entero x con semilla: una función distinta (y casi independiente) por semilla. */
export function hash32(x: number, seed: number): number {
  return fmix32((Math.imul(x, 0x9e3779b1) ^ fmix32(seed + 0x7f4a7c15)) >>> 0);
}

/** Entero en [0, m) a partir de un hash de 32 bits (multiplicar y desplazar, sin sesgo de módulo apreciable). */
export const bucket = (h: number, m: number) => Math.floor((h / 4294967296) * m);

/* ------------------------------------------------------------------ */
/* Filtro de Bloom                                                     */
/* ------------------------------------------------------------------ */

export type BloomMode = 'indep' | 'double' | 'run';

/** Las k posiciones de la clave x en un filtro de m bits. */
export function bloomPositions(x: number, k: number, m: number, mode: BloomMode, seed: number): number[] {
  const out: number[] = [];
  if (mode === 'indep') {
    for (let i = 0; i < k; i++) out.push(bucket(hash32(x, seed * 131 + i + 1), m));
  } else if (mode === 'double') {
    // Kirsch y Mitzenmacher: g_i = h1 + i h2 mod m, con h2 en [1, m-1]
    const h1 = bucket(hash32(x, seed * 131 + 1), m);
    const h2 = 1 + bucket(hash32(x, seed * 131 + 2), m - 1);
    for (let i = 0; i < k; i++) out.push((h1 + i * h2) % m);
  } else {
    // correlacionadas: k posiciones consecutivas a partir de un único hash
    const h = bucket(hash32(x, seed * 131 + 1), m);
    for (let i = 0; i < k; i++) out.push((h + i) % m);
  }
  return out;
}

/** Construye el filtro con las claves 0..n-1 (miembros) y devuelve los bits y cuántas claves marcaron cada bit. */
export function buildBloom(n: number, k: number, m: number, mode: BloomMode, seed: number) {
  const bits = new Uint8Array(m);
  const owners = new Uint16Array(m);
  for (let x = 0; x < n; x++) {
    for (const p of bloomPositions(x, k, m, mode, seed)) {
      bits[p] = 1;
      owners[p]++;
    }
  }
  return { bits, owners };
}

/** Tasa de falsos positivos medida: consultas de claves ausentes (≥ 10^6) sobre `reps` filtros independientes. */
export function measureFpr(n: number, k: number, m: number, mode: BloomMode, reps: number, queries: number): number {
  let fp = 0;
  for (let r = 0; r < reps; r++) {
    const seed = 1000 + r;
    const { bits } = buildBloom(n, k, m, mode, seed);
    for (let q = 0; q < queries; q++) {
      const pos = bloomPositions(1_000_000 + q, k, m, mode, seed);
      let all = true;
      for (const p of pos) if (!bits[p]) {
        all = false;
        break;
      }
      if (all) fp++;
    }
  }
  return fp / (reps * queries);
}

export const bloomTheory = (n: number, k: number, m: number) => (1 - Math.exp((-k * n) / m)) ** k;

/* ------------------------------------------------------------------ */
/* HyperLogLog (hash de 32 bits, como en el artículo de 2007)          */
/* ------------------------------------------------------------------ */

export function hllAlpha(m: number): number {
  if (m === 16) return 0.673;
  if (m === 32) return 0.697;
  if (m === 64) return 0.709;
  return 0.7213 / (1 + 1.079 / m);
}

/** Registro (p bits altos) y ρ (posición del primer 1 en los 32 − p bits restantes, desde 1). */
export function hllSplit(h: number, p: number): { j: number; rho: number } {
  const j = p === 0 ? 0 : h >>> (32 - p);
  const w = (h << p) >>> 0;
  const rho = w === 0 ? 32 - p + 1 : Math.clz32(w) + 1;
  return { j, rho };
}

export interface HllEstimate {
  raw: number;
  zeros: number;
  linear: number | null;
  value: number;
  usedLinear: boolean;
}

export function hllEstimate(reg: Uint8Array, corrected: boolean): HllEstimate {
  const m = reg.length;
  let s = 0;
  let zeros = 0;
  for (let j = 0; j < m; j++) {
    s += 2 ** -reg[j];
    if (reg[j] === 0) zeros++;
  }
  const raw = (hllAlpha(m) * m * m) / s;
  const linear = zeros > 0 ? m * Math.log(m / zeros) : null;
  const usedLinear = corrected && raw <= 2.5 * m && linear !== null;
  return { raw, zeros, linear, value: usedLinear ? (linear as number) : raw, usedLinear };
}

/** Error relativo de HLL con m registros sobre `runs` conjuntos independientes de `card` elementos distintos. */
export function hllErrors(p: number, card: number, runs: number): number[] {
  const m = 1 << p;
  const errs: number[] = [];
  const reg = new Uint8Array(m);
  for (let r = 0; r < runs; r++) {
    reg.fill(0);
    const seed = 7919 * (r + 1);
    for (let x = 0; x < card; x++) {
      const { j, rho } = hllSplit(hash32(x, seed), p);
      if (rho > reg[j]) reg[j] = rho;
    }
    errs.push(hllEstimate(reg, true).value / card - 1);
  }
  return errs;
}

/* ------------------------------------------------------------------ */
/* Zipf y sketches de frecuencias                                      */
/* ------------------------------------------------------------------ */

/** Frecuencias enteras de U elementos con ley de Zipf de exponente s y N apariciones en total (suma exacta N). */
export function zipfCounts(U: number, s: number, N: number): number[] {
  const w = Array.from({ length: U }, (_, i) => 1 / (i + 1) ** s);
  const Z = w.reduce((a, b) => a + b, 0);
  const f = w.map((v) => Math.floor((N * v) / Z));
  let rest = N - f.reduce((a, b) => a + b, 0);
  // repartir el resto por orden de la parte fraccionaria (determinista)
  const frac = w.map((v, i) => [(N * v) / Z - f[i], i] as [number, number]).sort((a, b) => b[0] - a[0]);
  for (let t = 0; rest > 0; t = (t + 1) % U, rest--) f[frac[t][1]]++;
  return f;
}

/** Orden aleatorio (fijo por semilla) de un stream con esas frecuencias. */
export function streamFromCounts(f: number[], seed: number): Int32Array {
  const N = f.reduce((a, b) => a + b, 0);
  const out = new Int32Array(N);
  let t = 0;
  f.forEach((c, i) => {
    for (let r = 0; r < c; r++) out[t++] = i;
  });
  const R = rng(seed);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(R.uniform() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export type FreqMode = 'cm' | 'cu' | 'cs';

/** Estimaciones de frecuencia de cada elemento con count-min, count-min conservador o Count Sketch. */
export function sketchEstimates(f: number[], stream: Int32Array, w: number, d: number, mode: FreqMode, seed: number): number[] {
  const U = f.length;
  const idx: Int32Array[] = [];
  const sgn: Int8Array[] = [];
  for (let r = 0; r < d; r++) {
    const a = new Int32Array(U);
    const s = new Int8Array(U);
    for (let x = 0; x < U; x++) {
      a[x] = bucket(hash32(x, seed * 97 + 2 * r + 1), w);
      s[x] = hash32(x, seed * 97 + 2 * r + 2) & 1 ? 1 : -1;
    }
    idx.push(a);
    sgn.push(s);
  }
  const C = Array.from({ length: d }, () => new Float64Array(w));
  if (mode === 'cu') {
    // actualización conservadora: solo suben los contadores que están en el mínimo
    for (let t = 0; t < stream.length; t++) {
      const x = stream[t];
      let mn = Infinity;
      for (let r = 0; r < d; r++) mn = Math.min(mn, C[r][idx[r][x]]);
      for (let r = 0; r < d; r++) if (C[r][idx[r][x]] < mn + 1) C[r][idx[r][x]] = mn + 1;
    }
  } else {
    // count-min y Count Sketch son lineales: basta sumar las frecuencias
    for (let x = 0; x < U; x++) for (let r = 0; r < d; r++) C[r][idx[r][x]] += mode === 'cs' ? sgn[r][x] * f[x] : f[x];
  }
  const est: number[] = new Array(U);
  const tmp: number[] = new Array(d);
  for (let x = 0; x < U; x++) {
    if (mode === 'cs') {
      for (let r = 0; r < d; r++) tmp[r] = sgn[r][x] * C[r][idx[r][x]];
      const s = tmp.slice(0, d).sort((a, b) => a - b);
      est[x] = d % 2 ? s[(d - 1) / 2] : (s[d / 2 - 1] + s[d / 2]) / 2;
    } else {
      let mn = Infinity;
      for (let r = 0; r < d; r++) mn = Math.min(mn, C[r][idx[r][x]]);
      est[x] = mn;
    }
  }
  return est;
}

/* ------------------------------------------------------------------ */
/* Misra-Gries y Space-Saving                                          */
/* ------------------------------------------------------------------ */

export type HHMode = 'mg' | 'ss';
export interface HHCounter {
  item: string;
  count: number;
  /** solo Space-Saving: cota del exceso heredado */
  err: number;
}
export interface HHStep {
  counters: HHCounter[];
  /** qué pasó al procesar el elemento */
  event: 'inc' | 'new' | 'dec' | 'replace' | 'start';
  item: string;
  /** decrementos globales acumulados (Misra-Gries) */
  dec: number;
  /** elemento expulsado (Space-Saving) o que se cayó a cero (Misra-Gries) */
  dropped: string[];
}

/** Ejecuta Misra-Gries o Space-Saving con k contadores y devuelve el estado tras cada elemento (paso 0: vacío). */
export function runHeavyHitters(stream: string[], k: number, mode: HHMode): HHStep[] {
  let counters: HHCounter[] = [];
  let dec = 0;
  const steps: HHStep[] = [{ counters: [], event: 'start', item: '', dec: 0, dropped: [] }];
  for (const x of stream) {
    const c = counters.find((q) => q.item === x);
    let event: HHStep['event'];
    let dropped: string[] = [];
    if (c) {
      counters = counters.map((q) => (q.item === x ? { ...q, count: q.count + 1 } : q));
      event = 'inc';
    } else if (counters.length < k) {
      counters = [...counters, { item: x, count: 1, err: 0 }];
      event = 'new';
    } else if (mode === 'mg') {
      dec++;
      const next = counters.map((q) => ({ ...q, count: q.count - 1 }));
      dropped = next.filter((q) => q.count === 0).map((q) => q.item);
      counters = next.filter((q) => q.count > 0);
      event = 'dec';
    } else {
      // Space-Saving: el recién llegado sustituye al mínimo y hereda su cuenta + 1
      let jmin = 0;
      counters.forEach((q, j) => {
        if (q.count < counters[jmin].count) jmin = j;
      });
      const old = counters[jmin];
      dropped = [old.item];
      counters = counters.map((q, j) => (j === jmin ? { item: x, count: old.count + 1, err: old.count } : q));
      event = 'replace';
    }
    steps.push({ counters, event, item: x, dec, dropped });
  }
  return steps;
}

/** Stream de letras sesgado y reproducible para el interactivo de elementos frecuentes. */
export function letterStream(len: number, seed: number): string[] {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const wts = [0.3, 0.18, 0.12, 0.08, 0.07, 0.07, 0.06, 0.05, 0.04, 0.03];
  const R = rng(seed);
  const out: string[] = [];
  for (let t = 0; t < len; t++) {
    let u = R.uniform();
    let i = 0;
    while (i < wts.length - 1 && u >= wts[i]) {
      u -= wts[i];
      i++;
    }
    out.push(letters[i]);
  }
  return out;
}
