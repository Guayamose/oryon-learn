/*
  Utilidades compartidas por los interactivos de m04-l01 (espacios de probabilidad y axiomas de Kolmogórov).
  Probabilidades en rejilla (Venn), colisiones de hashes (exacta, aproximada, cota de la unión y simulación)
  y densidad natural de subconjuntos de ℕ.
*/

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Probabilidad con 3 decimales; las muy pequeñas en notación científica. */
export function fp(p: number, digits = 3): string {
  if (!Number.isFinite(p)) return '∞';
  if (p === 0) return '0';
  if (Math.abs(p) < 0.5 * 10 ** -digits) {
    const [mant, exp] = p.toExponential(1).split('e');
    const sup = exp
      .replace('+', '')
      .split('')
      .map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]))
      .join('');
    return `${mant.replace('-', '−')} × 10${sup}`;
  }
  return p.toFixed(digits).replace('-', '−');
}

/** Entero o potencia de 10 legible: 77162 → «7.7 × 10⁴», 1200 → «1 200». */
export function fcount(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (n < 1e4) return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  const sup = String(e)
    .split('')
    .map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])
    .join('');
  return `${m.toFixed(1)} × 10${sup}`;
}

/* ------------------------------------------------------------------ */
/* Venn en rejilla: Ω = [0,1]² con probabilidad uniforme (área)         */
/* ------------------------------------------------------------------ */

export interface Disc {
  x: number;
  y: number;
  r: number;
}

/** Radio de un disco de área p (área proporcional a la probabilidad). */
export const radiusFor = (p: number) => Math.sqrt(p / Math.PI);

/**
 * Probabilidad de cada una de las 8 regiones (índice = máscara de pertenencia: bit 0 = A, bit 1 = B, bit 2 = C),
 * midiendo el área con una rejilla G×G de centros de celda. Todas las cantidades derivadas salen de los mismos
 * recuentos, así que las identidades (inclusión-exclusión) se cumplen exactamente sobre esa medida discreta.
 */
export function vennRegions(discs: Disc[], G = 240): number[] {
  const counts = new Array(8).fill(0);
  const r2 = discs.map((d) => d.r * d.r);
  for (let j = 0; j < G; j++) {
    const y = (j + 0.5) / G;
    for (let i = 0; i < G; i++) {
      const x = (i + 0.5) / G;
      let m = 0;
      for (let k = 0; k < 3; k++) {
        const dx = x - discs[k].x;
        const dy = y - discs[k].y;
        if (dx * dx + dy * dy <= r2[k]) m |= 1 << k;
      }
      counts[m]++;
    }
  }
  return counts.map((c) => c / (G * G));
}

/** P de la intersección de los sucesos indicados por la máscara `sub` (los que contienen todos sus bits). */
export function probOfAll(regions: number[], sub: number): number {
  let s = 0;
  for (let m = 0; m < 8; m++) if ((m & sub) === sub) s += regions[m];
  return s;
}

export interface Bonferroni {
  p: [number, number, number];
  S1: number;
  S2: number;
  S3: number;
  union: number;
}

export function bonferroni3(regions: number[]): Bonferroni {
  const p: [number, number, number] = [probOfAll(regions, 1), probOfAll(regions, 2), probOfAll(regions, 4)];
  const S1 = p[0] + p[1] + p[2];
  const S2 = probOfAll(regions, 3) + probOfAll(regions, 5) + probOfAll(regions, 6);
  const S3 = probOfAll(regions, 7);
  let union = 0;
  for (let m = 1; m < 8; m++) union += regions[m];
  return { p, S1, S2, S3, union };
}

/* ------------------------------------------------------------------ */
/* Colisiones en un hash de b bits                                      */
/* ------------------------------------------------------------------ */

/** log P(sin colisión) = Σ_{i<n} log(1 − i/N), con log1p para no perder precisión. */
export function lnNoCollision(n: number, N: number): number {
  if (n > N) return -Infinity;
  let s = 0;
  for (let i = 1; i < n; i++) s += Math.log1p(-i / N);
  return s;
}

/** P(al menos una colisión) exacta al insertar n elementos uniformes e independientes en N cubos. */
export function pCollisionExact(n: number, N: number): number {
  const l = lnNoCollision(n, N);
  return l === -Infinity ? 1 : -Math.expm1(l);
}

/**
 * Curva exacta en una lista creciente de valores n, con una sola pasada acumulada.
 * Devuelve P(colisión) en cada n.
 */
export function pCollisionCurve(ns: number[], N: number): number[] {
  const out: number[] = [];
  let acc = 0;
  let i = 1;
  let cur = 1;
  for (const n of ns) {
    if (n > N) {
      out.push(1);
      continue;
    }
    while (cur < n) {
      acc += Math.log1p(-i / N);
      i++;
      cur++;
    }
    out.push(-Math.expm1(acc));
  }
  return out;
}

export const pCollisionApprox = (n: number, N: number) => -Math.expm1(-(n * n) / (2 * N));
export const pCollisionUnion = (n: number, N: number) => Math.min(1, (n * (n - 1)) / (2 * N));

/** Tiempo de la primera colisión al insertar valores uniformes de b bits (b ≤ 32). */
export function firstCollision(b: number, uniform: () => number): number {
  const N = 2 ** b;
  const seen = new Set<number>();
  let t = 0;
  for (;;) {
    t++;
    const v = Math.floor(uniform() * N);
    if (seen.has(v)) return t;
    seen.add(v);
    if (t > N) return t;
  }
}

/** n espaciados geométricamente, enteros y estrictamente crecientes. */
export function geomGrid(lo: number, hi: number, count: number): number[] {
  const out: number[] = [];
  let last = 0;
  for (let k = 0; k < count; k++) {
    const v = Math.max(lo, Math.round(lo * (hi / lo) ** (k / (count - 1))));
    if (v > last) {
      out.push(v);
      last = v;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Densidad natural de subconjuntos de ℕ                                */
/* ------------------------------------------------------------------ */

export type SetKind = 'evens' | 'multiples' | 'squares' | 'primes' | 'tail' | 'point' | 'blocks' | 'all';

let sieve: Uint8Array | null = null;
function primeSieve(limit: number): Uint8Array {
  if (sieve && sieve.length > limit) return sieve;
  const s = new Uint8Array(limit + 1).fill(1);
  s[0] = 0;
  s[1] = 0;
  for (let p = 2; p * p <= limit; p++) if (s[p]) for (let q = p * p; q <= limit; q += p) s[q] = 0;
  sieve = s;
  return s;
}

/** ¿k ∈ A? (k ≥ 1). `param` es el módulo, el umbral de la cola o el punto, según el conjunto. */
export function inSet(kind: SetKind, k: number, param: number): boolean {
  switch (kind) {
    case 'evens':
      return k % 2 === 0;
    case 'multiples':
      return k % param === 0;
    case 'squares': {
      const s = Math.round(Math.sqrt(k));
      return s * s === k;
    }
    case 'primes':
      return primeSieve(1_000_000)[k] === 1;
    case 'tail':
      return k > param;
    case 'point':
      return k === param;
    case 'blocks': {
      // ⋃_j [4^j, 2·4^j): los k cuyo bit más significativo está en una posición par
      const j = 31 - Math.clz32(k);
      return j % 2 === 0;
    }
    case 'all':
      return true;
  }
}

/** Frecuencia relativa f_N(A) = |A ∩ {1..N}| / N en los N de la lista (creciente). */
export function densityCurve(kind: SetKind, param: number, ns: number[]): number[] {
  const out: number[] = [];
  let count = 0;
  let k = 0;
  for (const n of ns) {
    while (k < n) {
      k++;
      if (inSet(kind, k, param)) count++;
    }
    out.push(count / n);
  }
  return out;
}

/** Densidad natural teórica (null si no existe). */
export function densityLimit(kind: SetKind, param: number): number | null {
  switch (kind) {
    case 'evens':
      return 0.5;
    case 'multiples':
      return 1 / param;
    case 'squares':
    case 'primes':
    case 'point':
      return 0;
    case 'tail':
    case 'all':
      return 1;
    case 'blocks':
      return null;
  }
}
