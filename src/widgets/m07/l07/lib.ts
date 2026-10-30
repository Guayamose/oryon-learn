/*
  Utilidades compartidas por los interactivos de m07-l07 (codificación aritmética y compresión universal).
  Todo en bits (logaritmo en base 2). La aritmética del zoom es exacta (fracciones con BigInt): así el intervalo
  de un mensaje de 10 símbolos no pierde precisión y los bits que se muestran son los verdaderos.
*/
import { r2 } from '@/widgets/kit';

export const px = r2;
export const log2 = (x: number) => Math.log(x) / Math.LN2;

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

export function signed(x: number, digits = 2): string {
  const s = num(x, digits);
  return Number.isFinite(x) && Number(x.toFixed(digits)) > 0 ? '+' + s : s;
}

/** Entropía binaria en bits. */
export function h2(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * log2(p) - (1 - p) * log2(1 - p);
}

/* ------------------------------------------------------------------ */
/* Fracciones exactas                                                  */
/* ------------------------------------------------------------------ */

export type Frac = { n: bigint; d: bigint };

const gcd = (a: bigint, b: bigint): bigint => {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
};

export function frac(n: bigint | number, d: bigint | number = 1n): Frac {
  let N = BigInt(n);
  let D = BigInt(d);
  if (D < 0n) {
    N = -N;
    D = -D;
  }
  const g = gcd(N, D) || 1n;
  return { n: N / g, d: D / g };
}
export const fadd = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const fsub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const fmul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);
export const fcmp = (a: Frac, b: Frac) => {
  const x = a.n * b.d;
  const y = b.n * a.d;
  return x < y ? -1 : x > y ? 1 : 0;
};
/** a / b como número en coma flotante (error absoluto del orden de 1e-15). */
export function fratio(a: Frac, b: Frac): number {
  const S = 10n ** 15n;
  return Number((a.n * b.d * S) / (a.d * b.n)) / 1e15;
}
export const fnum = (a: Frac) => fratio(a, frac(1));
export const flog2 = (a: Frac) => Math.log2(Number(a.n)) - Math.log2(Number(a.d));

/** floor(a · 2^k) y ceil(a · 2^k) */
const floorK = (a: Frac, k: number) => (a.n << BigInt(k)) / a.d;
const ceilK = (a: Frac, k: number) => {
  const num = a.n << BigInt(k);
  return (num + a.d - 1n) / a.d;
};

/** Texto de la fracción diádica m / 2^k simplificada. */
export function dyadicLabel(m: bigint, k: number): string {
  let mm = m;
  let kk = k;
  while (kk > 0 && mm % 2n === 0n) {
    mm /= 2n;
    kk -= 1;
  }
  if (kk === 0) return mm.toString();
  return `${mm}/${2n ** BigInt(kk)}`;
}

/* ------------------------------------------------------------------ */
/* Torre de zooms de la codificación aritmética                        */
/* ------------------------------------------------------------------ */

export type ModelKind = 'fijo' | 'kt' | 'laplace';
export const ALPHA = ['a', 'b', 'c'] as const;
export const SYM_COLOR = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)'];

/** Probabilidades exactas de los tres símbolos dado el historial. */
export function modelProbs(kind: ModelKind, fixed: number[], hist: number[]): Frac[] {
  if (kind === 'fijo') return fixed.map((v) => frac(v, 100));
  const counts = [0, 0, 0];
  for (const s of hist) counts[s] += 1;
  const t = hist.length;
  if (kind === 'kt') return counts.map((c) => frac(2 * c + 1, 2 * t + 3));
  return counts.map((c) => frac(c + 1, t + 3));
}

export interface TowerRow {
  low: Frac; // extremo inferior del intervalo (absoluto)
  width: Frac;
  probs: Frac[]; // probabilidades del siguiente símbolo (exactas)
  cum: number[]; // acumuladas locales en [0, 1], longitud 4
  chosen: number; // símbolo elegido en esta fila (−1 en la fila final)
  marks: { pos: number; label: string }[]; // puntos diádicos más gruesos dentro del intervalo
  prefix: string; // bits ya fijados (prefijo común de los extremos)
  bitsSoFar: number; // −log2 q acumulado
}

/** Puntos diádicos más gruesos estrictamente dentro de (low, low + width). */
function coarsestMarks(low: Frac, width: Frac): { pos: number; label: string }[] {
  const high = fadd(low, width);
  for (let k = 1; k <= 70; k++) {
    let m = floorK(low, k) + 1n;
    const out: { pos: number; label: string }[] = [];
    while (fcmp(frac(m, 2n ** BigInt(k)), high) < 0 && out.length < 3) {
      out.push({ pos: fratio(fsub(frac(m, 2n ** BigInt(k)), low), width), label: dyadicLabel(m, k) });
      m += 1n;
    }
    if (out.length) return out;
  }
  return [];
}

/** Bits fijados: el mayor k tal que [low, high) cabe en una celda diádica de anchura 2^−k. */
function commonPrefix(low: Frac, width: Frac): string {
  const high = fadd(low, width);
  let best = 0;
  for (let k = 1; k <= 80; k++) {
    if (floorK(low, k) === ceilK(high, k) - 1n) best = k;
    else break;
  }
  if (best === 0) return '';
  return floorK(low, best).toString(2).padStart(best, '0');
}

/** Código más corto cuya celda diádica cabe entera en [low, high). */
export function shortestCode(low: Frac, width: Frac): string {
  const high = fadd(low, width);
  for (let k = 0; k <= 90; k++) {
    const m = ceilK(low, k);
    if (fcmp(frac(m + 1n, 2n ** BigInt(k)), high) <= 0) return k === 0 ? '' : m.toString(2).padStart(k, '0');
  }
  return '';
}

export function buildTower(msg: number[], kind: ModelKind, fixed: number[]): TowerRow[] {
  const rows: TowerRow[] = [];
  let low = frac(0);
  let width = frac(1);
  let bits = 0;
  for (let t = 0; t <= msg.length; t++) {
    const probs = modelProbs(kind, fixed, msg.slice(0, t));
    const cum = [0];
    for (const p of probs) cum.push(cum[cum.length - 1] + fnum(p));
    const chosen = t < msg.length ? msg[t] : -1;
    rows.push({ low, width, probs, cum, chosen, marks: coarsestMarks(low, width), prefix: commonPrefix(low, width), bitsSoFar: bits });
    if (chosen >= 0) {
      let acc = frac(0);
      for (let i = 0; i < chosen; i++) acc = fadd(acc, probs[i]);
      low = fadd(low, fmul(width, acc));
      width = fmul(width, probs[chosen]);
      bits = -flog2(width);
    }
  }
  return rows;
}

/** Longitudes de Huffman para 3 símbolos: el más probable recibe 1 bit y los otros dos, 2. */
export function huffman3(p: number[]): number[] {
  const order = [0, 1, 2].sort((i, j) => p[j] - p[i]);
  const len = [2, 2, 2];
  len[order[0]] = 1;
  return len;
}

/* ------------------------------------------------------------------ */
/* Estimadores de Laplace y de Krichevsky-Trofimov                     */
/* ------------------------------------------------------------------ */

export interface LogTables {
  lf: Float64Array; // ln(i!)
  lh: Float64Array; // ln[(1/2)(3/2)...(k - 1/2)] = ln Γ(k + 1/2) − ln Γ(1/2)
}
export function makeTables(N: number): LogTables {
  const lf = new Float64Array(N + 2);
  const lh = new Float64Array(N + 2);
  for (let i = 1; i <= N + 1; i++) {
    lf[i] = lf[i - 1] + Math.log(i);
    lh[i] = lh[i - 1] + Math.log(i - 0.5);
  }
  return { lf, lh };
}
/** Longitud de código (bits) de cualquier secuencia binaria de longitud n con k unos. */
export const ktBits = (T: LogTables, n: number, k: number) => -(T.lh[k] + T.lh[n - k] - T.lf[n]) / Math.LN2;
export const lapBits = (T: LogTables, n: number, k: number) => -(T.lf[k] + T.lf[n - k] - T.lf[n + 1]) / Math.LN2;
/** n·h(k/n): longitud con el mejor θ en retrospectiva. */
export const mlBits = (n: number, k: number) => (n === 0 ? 0 : n * h2(k / n));

/** Regret esperado (bits) en el horizonte n cuando los datos son iid Bern(θ). */
export function expectedRegret(T: LogTables, n: number, theta: number, kind: 'kt' | 'lap'): number {
  const f = (k: number) => (kind === 'kt' ? ktBits(T, n, k) : lapBits(T, n, k)) - mlBits(n, k);
  if (theta <= 0) return f(0);
  if (theta >= 1) return f(n);
  const lt = Math.log(theta);
  const l1 = Math.log(1 - theta);
  let s = 0;
  for (let k = 0; k <= n; k++) {
    const lp = T.lf[n] - T.lf[k] - T.lf[n - k] + k * lt + (n - k) * l1;
    const p = Math.exp(lp);
    if (p > 1e-300) s += p * f(k);
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* LZ78                                                                */
/* ------------------------------------------------------------------ */

export interface LZ {
  c: number; // número de frases completas
  end: Int32Array; // posición (exclusiva) donde termina cada frase, indexada desde 1
  parent: Int32Array; // frase 1..c: índice de la frase prefijo (0 = vacía)
  sym: Uint8Array; // símbolo final de la frase
  child: [Int32Array, Int32Array]; // trie binario: hijos de cada nodo
  tail: number; // símbolos sobrantes sin completar una frase
}

export function lz78Parse(x: ArrayLike<number>): LZ {
  const n = x.length;
  const cap = n + 2;
  const child: [Int32Array, Int32Array] = [new Int32Array(cap), new Int32Array(cap)];
  const parent = new Int32Array(cap);
  const sym = new Uint8Array(cap);
  const end = new Int32Array(cap);
  let c = 0;
  let cur = 0;
  let start = 0;
  for (let t = 0; t < n; t++) {
    const s = x[t];
    const nx = child[s][cur];
    if (nx !== 0) cur = nx;
    else {
      c += 1;
      child[s][cur] = c;
      parent[c] = cur;
      sym[c] = s;
      end[c] = t + 1;
      cur = 0;
      start = t + 1;
    }
  }
  return { c, end, parent, sym, child, tail: n - start };
}

/** Bits del código LZ78 formal tras i frases: la frase j gasta ceil(log2 j) bits de puntero más 1 bit de símbolo. */
export function lzBitsAfter(i: number): number {
  let b = 0;
  for (let j = 1; j <= i; j++) b += (j > 1 ? Math.ceil(log2(j)) : 0) + 1;
  return b;
}

/** Cadena de Markov simétrica de dos estados: se queda con probabilidad a. Tasa de entropía h2(a). */
export function markovSeq(n: number, a: number, uniforms: ArrayLike<number>): Uint8Array {
  const x = new Uint8Array(n);
  x[0] = uniforms[0] < 0.5 ? 0 : 1;
  for (let t = 1; t < n; t++) x[t] = uniforms[t] < a ? x[t - 1] : 1 - x[t - 1];
  return x;
}

/** Texto binario como 'A' y 'B'. */
export const AB = ['A', 'B'];
