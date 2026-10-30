// Utilidades de la lección m08-l04 (quicksort, selección y algoritmos de Las Vegas).
// Todo es determinista con semilla: servidor y navegador calculan lo mismo.
import { rng } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Valores teóricos                                                    */
/* ------------------------------------------------------------------ */

export const harmonic = (n: number) => {
  let s = 0;
  for (let k = 1; k <= n; k++) s += 1 / k;
  return s;
};

/** Comparaciones esperadas de quicksort aleatorizado: 2(n+1)H_n - 4n. */
export const expectedQuicksort = (n: number) => 2 * (n + 1) * harmonic(n) - 4 * n;

/** Probabilidad de que los elementos de rangos i < j se comparen: 2 / (j - i + 1). */
export const pairProbability = (i: number, j: number) => 2 / (j - i + 1);

/* ------------------------------------------------------------------ */
/* Entradas                                                            */
/* ------------------------------------------------------------------ */

export type InputKind = 'random' | 'sorted' | 'reversed';

export function makeInput(n: number, kind: InputKind, seed: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  if (kind === 'sorted') return a;
  if (kind === 'reversed') return a.reverse();
  const r = rng(seed * 7919 + 13);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Figura 1: quicksort aleatorizado paso a paso y frecuencias de pares */
/* ------------------------------------------------------------------ */

export interface QSStep {
  arr: number[];
  lo: number;
  hi: number;
  /** posición del pivote (-1 si no hay partición en curso) */
  p: number;
  /** frontera de Lomuto: las posiciones lo..i-1 contienen menores que el pivote */
  i: number;
  /** posición que se examina (-1 si no hay) */
  j: number;
  /** pareja de valores comparada en este paso */
  cmp: [number, number] | null;
  fixed: boolean[];
  comps: number;
  kind: 'start' | 'pivot' | 'cmp' | 'place' | 'end';
}

/** Quicksort aleatorizado con partición de Lomuto (pivote al final); un paso por comparación. */
export function traceQuicksort(values: number[], seed: number): QSStep[] {
  const n = values.length;
  const rand = rng(seed * 104729 + 5).uniform;
  const a = values.slice();
  const fixed: boolean[] = Array(n).fill(false);
  const steps: QSStep[] = [];
  let comps = 0;
  const push = (kind: QSStep['kind'], lo: number, hi: number, p: number, i: number, j: number, cmp: [number, number] | null) =>
    steps.push({ arr: a.slice(), lo, hi, p, i, j, cmp, fixed: fixed.slice(), comps, kind });
  push('start', 0, n - 1, -1, 0, -1, null);
  const rec = (lo: number, hi: number) => {
    if (lo > hi) return;
    if (lo === hi) {
      fixed[lo] = true;
      return;
    }
    const r = lo + Math.floor(rand() * (hi - lo + 1));
    [a[r], a[hi]] = [a[hi], a[r]];
    const pv = a[hi];
    let i = lo;
    push('pivot', lo, hi, hi, i, -1, null);
    for (let j = lo; j < hi; j++) {
      comps++;
      const x = a[j];
      if (x < pv) {
        [a[i], a[j]] = [a[j], a[i]];
        i++;
      }
      push('cmp', lo, hi, hi, i, j, [x, pv]);
    }
    [a[i], a[hi]] = [a[hi], a[i]];
    fixed[i] = true;
    push('place', lo, hi, i, i, -1, null);
    rec(lo, i - 1);
    rec(i + 1, hi);
  };
  rec(0, n - 1);
  push('end', 0, n - 1, -1, 0, -1, null);
  return steps;
}

/** Cuántas veces se compara cada pareja de valores (a < b) en `runs` ejecuciones sobre la misma entrada. */
export function pairCounts(values: number[], runs: number, seed: number): { counts: Float64Array; mean: number; sd: number } {
  const n = values.length;
  const counts = new Float64Array((n + 1) * (n + 1));
  const rand = rng(seed * 15485863 + 11).uniform;
  let sum = 0;
  let sum2 = 0;
  for (let t = 0; t < runs; t++) {
    let c = 0;
    const stack: number[][] = [values];
    while (stack.length) {
      const s = stack.pop()!;
      if (s.length < 2) continue;
      const p = s[Math.floor(rand() * s.length)];
      const lo: number[] = [];
      const hi: number[] = [];
      for (const x of s) {
        if (x === p) continue;
        c++;
        if (x < p) {
          lo.push(x);
          counts[x * (n + 1) + p]++;
        } else {
          hi.push(x);
          counts[p * (n + 1) + x]++;
        }
      }
      stack.push(lo, hi);
    }
    sum += c;
    sum2 += c * c;
  }
  const mean = sum / runs;
  return { counts, mean, sd: Math.sqrt(Math.max(0, sum2 / runs - mean * mean)) };
}

/* ------------------------------------------------------------------ */
/* Figura 2: quicksort con pivote configurable y adversario de McIlroy */
/* ------------------------------------------------------------------ */

export type PivotRule = 'first' | 'median3' | 'random';

export interface QSRun {
  comps: number;
  depth: number;
  /** profundidad de recursión a la que cada elemento (identificado por su posición inicial) se fija */
  depthOf: Int32Array;
}

/**
 * Quicksort (partición de Hoare) sobre identificadores 0..n-1 con un comparador externo `cmp(x, y)`.
 * Solo el comparador decide el orden: así sirve tanto con valores reales como con el adversario.
 */
export function quicksortOracle(n: number, rule: PivotRule, seed: number, cmp: (x: number, y: number) => number): QSRun {
  const a = Array.from({ length: n }, (_, i) => i);
  const rand = rng(seed * 2654435761 + 17).uniform;
  const depthOf = new Int32Array(n);
  let comps = 0;
  let maxDepth = 0;
  const c = (x: number, y: number) => {
    comps++;
    return cmp(x, y);
  };
  const med3 = (x: number, y: number, z: number) => {
    if (c(a[x], a[y]) < 0) {
      if (c(a[y], a[z]) < 0) return y;
      return c(a[x], a[z]) < 0 ? z : x;
    }
    if (c(a[x], a[z]) < 0) return x;
    return c(a[y], a[z]) < 0 ? z : y;
  };
  const rec = (lo: number, hi: number, depth: number) => {
    if (depth > maxDepth) maxDepth = depth;
    if (lo >= hi) {
      if (lo === hi) depthOf[a[lo]] = depth;
      return;
    }
    let r = lo;
    if (rule === 'random') r = lo + Math.floor(rand() * (hi - lo + 1));
    else if (rule === 'median3') r = med3(lo, lo + ((hi - lo) >> 1), hi);
    [a[lo], a[r]] = [a[r], a[lo]];
    const p = a[lo];
    let i = lo - 1;
    let j = hi + 1;
    for (;;) {
      do i++;
      while (c(a[i], p) < 0);
      do j--;
      while (c(a[j], p) > 0);
      if (i >= j) break;
      [a[i], a[j]] = [a[j], a[i]];
    }
    rec(lo, j, depth + 1);
    rec(j + 1, hi, depth + 1);
  };
  rec(0, n - 1, 0);
  return { comps, depth: maxDepth, depthOf };
}

/** Ejecuta el quicksort con valores reales (una permutación de 0..n-1 o 1..n). */
export function runOnInput(input: number[], rule: PivotRule, seed: number): QSRun {
  return quicksortOracle(input.length, rule, seed, (x, y) => input[x] - input[y]);
}

/**
 * El adversario de McIlroy («A killer adversary for quicksort», 1999): decide los valores de forma perezosa mientras
 * el algoritmo compara. Los elementos son «gas» (mayores que todo lo ya fijado) hasta que se comparan con el pivote
 * candidato; entonces se solidifican con el siguiente valor más pequeño. Devuelve la permutación resultante.
 */
export function buildAdversary(n: number, rule: PivotRule, seed: number): number[] {
  const GAS = n;
  const val = new Int32Array(n).fill(GAS);
  let nsolid = 0;
  let candidate = -1;
  const freeze = (x: number) => {
    val[x] = nsolid++;
  };
  quicksortOracle(n, rule, seed, (x, y) => {
    if (val[x] === GAS && val[y] === GAS) {
      if (x === candidate) freeze(x);
      else freeze(y);
    }
    if (val[x] === GAS) candidate = x;
    else if (val[y] === GAS) candidate = y;
    return val[x] - val[y];
  });
  // los elementos que nunca se compararon se fijan al final
  for (let k = 0; k < n; k++) if (val[k] === GAS) freeze(k);
  return Array.from(val, (v) => v + 1);
}

export interface Scenario {
  input: number[];
  run: QSRun;
}

/**
 * Entrada y ejecución de cada escenario. Con pivote aleatorio, el adversario se construye contra la semilla `seed`
 * y el algoritmo se ejecuta con `runSeed` (igual a `seed` si el atacante conoce la semilla).
 */
export function scenario(n: number, rule: PivotRule, kind: 'sorted' | 'random' | 'adversary', seed: number, runSeed: number): Scenario {
  let input: number[];
  if (kind === 'sorted') input = Array.from({ length: n }, (_, i) => i + 1);
  else if (kind === 'random') input = makeInput(n, 'random', seed + 101);
  else input = buildAdversary(n, rule, seed);
  return { input, run: runOnInput(input, rule, runSeed) };
}

/* ------------------------------------------------------------------ */
/* Figura 3: la rejilla de la mediana de medianas                      */
/* ------------------------------------------------------------------ */

export interface MomCell {
  col: number;
  row: number;
  value: number;
  /** lo que garantiza la construcción respecto al pivote */
  kind: 'pivot' | 'less' | 'greater' | 'unknown';
  /** lo que ocurre de verdad con estos datos */
  actual: 'less' | 'greater' | 'pivot';
}

export interface MomGrid {
  cells: MomCell[];
  c: number;
  g: number;
  n: number;
  /** columna y fila (desde abajo) del pivote */
  pc: number;
  pr: number;
  pivot: number;
  /** elementos garantizados menores / mayores (sin contar el pivote) */
  lessGuaranteed: number;
  greaterGuaranteed: number;
  /** rango real del pivote con estos datos (1 = mínimo) */
  rank: number;
}

export function momGrid(c: number, g: number, seed: number): MomGrid {
  const n = c * g;
  const vals = makeInput(n, 'random', seed + 31);
  let groups: number[][] = [];
  for (let k = 0; k < c; k++) groups.push(vals.slice(k * g, (k + 1) * g).sort((x, y) => x - y));
  const h = (g - 1) >> 1;
  groups = groups.sort((u, v) => u[h] - v[h]);
  const m = (c - 1) >> 1;
  const pivot = groups[m][h];
  const cells: MomCell[] = [];
  let less = 0;
  let greater = 0;
  for (let col = 0; col < c; col++) {
    for (let row = 0; row < g; row++) {
      const value = groups[col][row];
      let kind: MomCell['kind'] = 'unknown';
      if (col === m && row === h) kind = 'pivot';
      else if (col <= m && row <= h) kind = 'less';
      else if (col >= m && row >= h) kind = 'greater';
      if (kind === 'less') less++;
      if (kind === 'greater') greater++;
      cells.push({ col, row, value, kind, actual: value < pivot ? 'less' : value > pivot ? 'greater' : 'pivot' });
    }
  }
  return { cells, c, g, n, pc: m, pr: h, pivot, lessGuaranteed: less, greaterGuaranteed: greater, rank: pivot };
}

/** Fracción asintótica que se descarta garantizadamente de cada lado con grupos de g: (g+1)/(4g). */
export const guaranteedFraction = (g: number) => (g + 1) / (4 * g);
/** Fracción máxima que queda tras partir: (3g-1)/(4g). */
export const remainingFraction = (g: number) => (3 * g - 1) / (4 * g);
/** Suma de coeficientes de la recurrencia T(n) = T(n/g) + T(alfa n) + O(n): menor que 1 si y solo si el coste es lineal. */
export const recurrenceSum = (g: number) => 1 / g + remainingFraction(g);

/** Entero con separador de miles de espacio fino (sin depender de la configuración regional). */
export const fmtInt = (x: number) => {
  const s = String(Math.round(Math.abs(x)));
  const out = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return x < 0 ? `−${out}` : out;
};
