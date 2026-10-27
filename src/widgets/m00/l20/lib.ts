/*
  Utilidades compartidas por los interactivos de m00-l20 (reproducibilidad).
  Todo lo numérico es puro (sin React) para poder comprobarlo con Node contra NumPy:
  - SeedSequence y PCG64 exactamente como NumPy (BigInt), y MINSTD, el congruencial de libro;
  - suma en float32 en orden arbitrario (atómicas) o en árbol fijo (modo determinista);
  - un MLP diminuto entrenado por descenso de gradiente con la suma de gradientes en float32;
  - la lotería de semillas: experimentos con k semillas y cuatro formas de reportar.
*/
import { useEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Formato y ganchos                                                   */
/* ------------------------------------------------------------------ */

/** redondeo a centésimas para coordenadas SVG (evita discrepancias de hidratación) */
export const r2 = (x: number) => Math.round(x * 100) / 100;

/** número con signo menos tipográfico y sin «−0» */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/** notación científica compacta: 3.2·10⁻⁷ */
export function sci(x: number, digits = 1): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return num(x);
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / 10 ** e;
  const sup = String(e)
    .split('')
    .map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? (c === '-' ? '⁻' : c))
    .join('');
  return `${num(m, digits)}·10${sup}`;
}

export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

/** ancho real del contenedor, para dibujar el SVG a tamaño real (los textos no encogen en móvil) */
export function useWidth<T extends HTMLElement>(initial = 640): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 0) setW(Math.max(240, Math.round(width)));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [el]);
  return [setEl, w];
}

/* ------------------------------------------------------------------ */
/* SeedSequence de NumPy (algoritmo de numpy/random/bit_generator.pyx)  */
/* ------------------------------------------------------------------ */

const INIT_A = 0x43b0d7e5;
const MULT_A = 0x931e8875;
const INIT_B = 0x8b51f9dd;
const MULT_B = 0x58f38ded;
const MIX_MULT_L = 0xca01f9dd;
const MIX_MULT_R = 0x4973f715;
const POOL = 4;

const u32 = (x: number) => x >>> 0;
const mul32 = (a: number, b: number) => Math.imul(a, b) >>> 0;

/** entero no negativo en palabras de 32 bits, de menos a más significativa (0 → [0]) */
function words32(x: number): number[] {
  if (x === 0) return [0];
  const out: number[] = [];
  let v = BigInt(x);
  while (v > 0n) {
    out.push(Number(v & 0xffffffffn));
    v >>= 32n;
  }
  return out;
}

/** generate_state(nWords, uint32) de SeedSequence(entropy, spawn_key) */
export function seedSequenceState32(entropy: number, spawnKey: number[] = [], nWords = 4): number[] {
  let run = words32(entropy);
  const spawn = spawnKey.flatMap(words32);
  if (spawn.length > 0 && run.length < POOL) run = [...run, ...Array(POOL - run.length).fill(0)];
  const ent = [...run, ...spawn];
  let hc = INIT_A;
  const hashmix = (value: number) => {
    let v = u32(value ^ hc);
    hc = mul32(hc, MULT_A);
    v = mul32(v, hc);
    return u32(v ^ (v >>> 16));
  };
  const mix = (x: number, y: number) => {
    const r = u32(mul32(MIX_MULT_L, x) - mul32(MIX_MULT_R, y));
    return u32(r ^ (r >>> 16));
  };
  const mixer = Array.from({ length: POOL }, (_, i) => hashmix(i < ent.length ? ent[i] : 0));
  for (let s = 0; s < POOL; s++) for (let d = 0; d < POOL; d++) if (s !== d) mixer[d] = mix(mixer[d], hashmix(mixer[s]));
  for (let s = POOL; s < ent.length; s++) for (let d = 0; d < POOL; d++) mixer[d] = mix(mixer[d], hashmix(ent[s]));
  let h = INIT_B;
  const out: number[] = [];
  for (let i = 0; i < nWords; i++) {
    let v = u32(mixer[i % POOL] ^ h);
    h = mul32(h, MULT_B);
    v = mul32(v, h);
    out.push(u32(v ^ (v >>> 16)));
  }
  return out;
}

/** generate_state(n, uint64): palabras de 32 bits emparejadas en little-endian */
export function seedSequenceState64(entropy: number, spawnKey: number[] = [], n = 4): bigint[] {
  const w = seedSequenceState32(entropy, spawnKey, 2 * n);
  return Array.from({ length: n }, (_, i) => BigInt(w[2 * i]) | (BigInt(w[2 * i + 1]) << 32n));
}

/* ------------------------------------------------------------------ */
/* Generadores                                                         */
/* ------------------------------------------------------------------ */

const M128 = (1n << 128n) - 1n;
const M64 = (1n << 64n) - 1n;
const PCG_MULT = 0x2360ed051fc65da44385df649fccf645n;

/** PCG64 (XSL RR 128/64) sembrado como numpy.random.PCG64(SeedSequence(...)); random() como Generator.random() */
export class PCG64 {
  private s = 0n;
  private inc: bigint;
  constructor(st: bigint[]) {
    const initstate = (st[0] << 64n) | st[1];
    const initseq = (st[2] << 64n) | st[3];
    this.inc = ((initseq << 1n) | 1n) & M128;
    this.step();
    this.s = (this.s + initstate) & M128;
    this.step();
  }
  private step() {
    this.s = (this.s * PCG_MULT + this.inc) & M128;
  }
  next64(): bigint {
    this.step();
    const hi = this.s >> 64n;
    const lo = this.s & M64;
    const rot = hi >> 58n;
    const v = hi ^ lo;
    return ((v >> rot) | (v << ((64n - rot) & 63n))) & M64;
  }
  random(): number {
    return Number(this.next64() >> 11n) * 2 ** -53;
  }
}

export const MINSTD_A = 16807;
export const MINSTD_M = 2147483647;

/** MINSTD (Park y Miller): x ← 16807·x mod (2³¹ − 1). La semilla s da el estado x₀ = (s mod (m − 1)) + 1, nunca 0. */
export class Minstd {
  private x: number;
  constructor(seed: number) {
    this.x = (((seed % (MINSTD_M - 1)) + (MINSTD_M - 1)) % (MINSTD_M - 1)) + 1;
  }
  random(): number {
    // 16807 · x < 2⁴⁶: exacto en doble precisión
    this.x = (MINSTD_A * this.x) % MINSTD_M;
    return this.x / MINSTD_M;
  }
}

export type GenKind = 'minstd' | 'pcg64';
export type Strategy = 'same' | 'plus' | 'spawn';

/** descripción de la semilla de un componente y su flujo */
export interface Component {
  replica: number;
  /** 0 = proceso principal, 1..4 = trabajadores 0..3 */
  index: number;
  label: string;
  seedText: string;
  stream: number[];
}

/**
 * El experimento de la figura: R réplicas, cada una con proceso principal y W trabajadores.
 * same: todo con la semilla de la réplica (raíz + r). plus: la de la réplica más el id del trabajador
 * (np.random.seed(seed + worker_id)), de modo que el trabajador 0 coincide con el principal.
 * spawn: SeedSequence(raíz).spawn(R)[r].spawn(W + 1)[c], es decir, spawn_key = (r, c).
 */
export function buildComponents(gen: GenKind, strategy: Strategy, root: number, n = 12, R = 2, W = 4): Component[] {
  const out: Component[] = [];
  for (let r = 0; r < R; r++) {
    for (let c = 0; c <= W; c++) {
      const label = c === 0 ? 'principal' : `trabajador ${c - 1}`;
      let seedText: string;
      let draw: () => number;
      if (strategy === 'spawn') {
        seedText = `spawn_key = (${r}, ${c})`;
        if (gen === 'pcg64') {
          const g = new PCG64(seedSequenceState64(root, [r, c]));
          draw = () => g.random();
        } else {
          const g = new Minstd(seedSequenceState32(root, [r, c], 1)[0]);
          draw = () => g.random();
        }
      } else {
        const s = root + r + (strategy === 'plus' ? Math.max(0, c - 1) : 0);
        seedText = `semilla ${s}`;
        if (gen === 'pcg64') {
          const g = new PCG64(seedSequenceState64(s));
          draw = () => g.random();
        } else {
          const g = new Minstd(s);
          draw = () => g.random();
        }
      }
      out.push({ replica: r, index: c, label, seedText, stream: Array.from({ length: n }, draw) });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Suma en float32                                                     */
/* ------------------------------------------------------------------ */

const f32 = Math.fround;

/** generador mulberry32 (el mismo que rng() del kit), aquí sin dependencias para poder probarlo con Node */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  return { next, normal };
}

/** N «gradientes» en float32: signo aleatorio y magnitudes de cuatro órdenes distintos */
export function makeValues(N: number, seed = 7): Float32Array {
  const g = mulberry(seed);
  const x = new Float32Array(N);
  for (let i = 0; i < N; i++) x[i] = g.normal() * 10 ** (-3 * g.next());
  return x;
}

/** suma exacta (Neumaier en doble precisión: exacta a efectos de float32 para estos N) */
export function exactSum(x: Float32Array): number {
  let s = 0;
  let c = 0;
  for (let i = 0; i < x.length; i++) {
    const t = s + x[i];
    c += Math.abs(s) >= Math.abs(x[i]) ? s - t + x[i] : x[i] - t + s;
    s = t;
  }
  return s + c;
}

/** suma secuencial en float32 en el orden de una permutación aleatoria: una atómica por elemento */
export function atomicSum(x: Float32Array, seed: number): number {
  const n = x.length;
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  const g = mulberry(seed);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(g.next() * (i + 1));
    const t = idx[i];
    idx[i] = idx[j];
    idx[j] = t;
  }
  let s = 0;
  for (let i = 0; i < n; i++) s = f32(s + x[idx[i]]);
  return s;
}

/** reducción en árbol con orden fijo (como torch.sum): siempre el mismo resultado */
export function treeSum(x: Float32Array): number {
  let a = Array.from(x);
  while (a.length > 1) {
    const b: number[] = [];
    for (let i = 0; i < a.length; i += 2) b.push(i + 1 < a.length ? f32(a[i] + a[i + 1]) : a[i]);
    a = b;
  }
  return a[0] ?? 0;
}

const F32 = new Float32Array(1);
const U32 = new Uint32Array(F32.buffer);

/** patrón de bits de un float32 */
export function bitsOf(v: number): number {
  F32[0] = v;
  return U32[0];
}

/** ulp de float32 en v */
export function ulp32(v: number): number {
  const a = Math.abs(f32(v));
  if (a === 0) return 2 ** -149;
  const e = Math.floor(Math.log2(a));
  return 2 ** (Math.max(e, -126) - 23);
}

/* ------------------------------------------------------------------ */
/* Un entrenamiento diminuto con la suma de gradientes en float32       */
/* ------------------------------------------------------------------ */

export const MLP_H = 16;
export const MLP_N = 64;
const NP = 4 * MLP_H + 1; // W1 (H×2), b1 (H), w2 (H), b2

function trainData() {
  const g = mulberry(11);
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < MLP_N; i++) {
    const a = 2 * g.next() - 1;
    const b = 2 * g.next() - 1;
    X.push([a, b]);
    y.push(Math.sin(3 * a) * Math.cos(2 * b));
  }
  return { X, y };
}

function initParams(seed: number): Float32Array {
  const g = mulberry(seed);
  const v = new Float32Array(NP);
  for (let j = 0; j < 2 * MLP_H; j++) v[j] = g.normal();
  for (let j = 0; j < MLP_H; j++) v[3 * MLP_H + j] = g.normal() / 4;
  return v;
}

export interface TrainRun {
  loss: number[];
  params: Float32Array[];
}

/**
 * Descenso de gradiente con lote completo sobre un MLP 2-16-1 (tanh), regresión de sin(3a)cos(2b).
 * Cada gradiente por ejemplo se redondea a float32 y se acumula en float32 en el orden del ejemplo
 * (orderSeed = null) o en una permutación nueva en cada paso (orderSeed = semilla de la «planificación»).
 */
export function trainRun(lr: number, steps: number, orderSeed: number | null, initSeed = 0, every = 1): TrainRun {
  const { X, y } = trainData();
  const H = MLP_H;
  const n = MLP_N;
  let v = initParams(initSeed);
  const g = orderSeed === null ? null : mulberry(orderSeed);
  const order = Array.from({ length: n }, (_, i) => i);
  const G = new Float32Array(n * NP);
  const acc = new Float32Array(NP);
  const loss: number[] = [];
  const params: Float32Array[] = [];
  const c = f32(lr / n);
  for (let t = 0; t < steps; t++) {
    let L = 0;
    for (let i = 0; i < n; i++) {
      const [a, b] = X[i];
      let out = v[4 * H];
      const h = new Array<number>(H);
      for (let j = 0; j < H; j++) {
        h[j] = Math.tanh(v[2 * j] * a + v[2 * j + 1] * b + v[2 * H + j]);
        out += h[j] * v[3 * H + j];
      }
      const e = out - y[i];
      L += 0.5 * e * e;
      const o = i * NP;
      for (let j = 0; j < H; j++) {
        const dh = e * v[3 * H + j] * (1 - h[j] * h[j]);
        G[o + 2 * j] = dh * a;
        G[o + 2 * j + 1] = dh * b;
        G[o + 2 * H + j] = dh;
        G[o + 3 * H + j] = e * h[j];
      }
      G[o + 4 * H] = e;
    }
    loss.push(L / n);
    if (g) {
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(g.next() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }
    }
    acc.fill(0);
    for (let k = 0; k < n; k++) {
      const o = order[k] * NP;
      for (let p = 0; p < NP; p++) acc[p] = f32(acc[p] + G[o + p]);
    }
    const nv = new Float32Array(NP);
    for (let p = 0; p < NP; p++) nv[p] = f32(v[p] - f32(c * acc[p]));
    v = nv;
    if (t % every === every - 1) params.push(v);
    if (!Number.isFinite(L)) break;
  }
  return { loss, params };
}

/** distancia relativa ‖a − b‖ / ‖a‖ */
export function relDist(a: Float32Array, b: Float32Array): number {
  let d = 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    d += (a[i] - b[i]) ** 2;
    s += a[i] ** 2;
  }
  return Math.sqrt(d / s);
}

/* ------------------------------------------------------------------ */
/* La lotería de semillas                                              */
/* ------------------------------------------------------------------ */

/** cuantil 0.975 de la t de Student con df = 1..40 (scipy.stats.t.ppf); más allá, 1.96 + corrección */
const T975 = [12.7062, 4.3027, 3.1824, 2.7764, 2.5706, 2.4469, 2.3646, 2.306, 2.2622, 2.2281, 2.201, 2.1788, 2.1604, 2.1448, 2.1314, 2.1199, 2.1098, 2.1009, 2.093, 2.086, 2.0796, 2.0739, 2.0687, 2.0639, 2.0595, 2.0555, 2.0518, 2.0484, 2.0452, 2.0423, 2.0395, 2.0369, 2.0345, 2.0322, 2.0301, 2.0281, 2.0262, 2.0244, 2.0227, 2.0211];
export function t975(df: number): number {
  if (df < 1) return Infinity;
  return df <= 40 ? T975[df - 1] : 1.96 + 2.4 / df;
}

export type Rule = 'bestVsOne' | 'best' | 'mean' | 'ci';
export const RULES: { value: Rule; label: string; short: string }[] = [
  { value: 'bestVsOne', label: 'Mejor de k frente a 1 del rival', short: 'mejor de k frente a 1' },
  { value: 'best', label: 'Mejor semilla de cada uno', short: 'mejor semilla' },
  { value: 'mean', label: 'Media de k', short: 'media' },
  { value: 'ci', label: 'Media con IC 95 %', short: 'media con IC 95 %' },
];

export interface Verdict {
  /** 1: gana B; −1: gana A; 0: no se declara ganador */
  winner: 1 | -1 | 0;
  /** lo que se reporta de cada método */
  repA: number;
  repB: number;
  /** intervalo de la diferencia B − A (solo regla ci) */
  lo?: number;
  hi?: number;
}

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const variance = (a: number[]) => {
  const m = mean(a);
  return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
};

export function judge(rule: Rule, A: number[], B: number[]): Verdict {
  if (rule === 'bestVsOne') {
    const repA = A[0];
    const repB = Math.max(...B);
    return { winner: repB > repA ? 1 : -1, repA, repB };
  }
  if (rule === 'best') {
    const repA = Math.max(...A);
    const repB = Math.max(...B);
    return { winner: repB > repA ? 1 : -1, repA, repB };
  }
  const repA = mean(A);
  const repB = mean(B);
  if (rule === 'mean') return { winner: repB > repA ? 1 : -1, repA, repB };
  const k = A.length;
  if (k < 2) return { winner: 0, repA, repB };
  // t de dos muestras con varianza combinada (mismo k en los dos métodos)
  const sp2 = (variance(A) + variance(B)) / 2;
  const half = t975(2 * k - 2) * Math.sqrt((2 * sp2) / k);
  const d = repB - repA;
  const lo = d - half;
  const hi = d + half;
  return { winner: lo > 0 ? 1 : hi < 0 ? -1 : 0, repA, repB, lo, hi };
}

/** un experimento: k semillas de cada método (A: media mu, B: mu + delta; desviación sigma) */
export function experiment(g: ReturnType<typeof mulberry>, k: number, mu: number, sigma: number, delta: number) {
  const A = Array.from({ length: k }, () => mu + sigma * g.normal());
  const B = Array.from({ length: k }, () => mu + delta + sigma * g.normal());
  return { A, B };
}

/** frecuencia con que cada regla declara ganador a B, para k = 1..kMax */
export function winRates(delta: number, sigma: number, kMax: number, reps: number, seed = 3): Record<Rule, [number, number][]> {
  const out = { bestVsOne: [], best: [], mean: [], ci: [] } as Record<Rule, [number, number][]>;
  for (let k = 1; k <= kMax; k++) {
    const g = mulberry(seed * 1000 + k);
    const wins: Record<Rule, number> = { bestVsOne: 0, best: 0, mean: 0, ci: 0 };
    for (let r = 0; r < reps; r++) {
      const { A, B } = experiment(g, k, 0, sigma, delta);
      for (const rule of ['bestVsOne', 'best', 'mean', 'ci'] as Rule[]) if (judge(rule, A, B).winner === 1) wins[rule]++;
    }
    for (const rule of ['bestVsOne', 'best', 'mean', 'ci'] as Rule[]) if (rule !== 'ci' || k >= 2) out[rule].push([k, wins[rule] / reps]);
  }
  return out;
}
