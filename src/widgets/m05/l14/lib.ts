/*
  Utilidades compartidas por los interactivos de m05-l14 (tests de permutación y aleatorización).
  Reexporta el marco SVG, las escalas y el formato de m05-l12 (que ya están probados en claro, oscuro y móvil) y añade:
  los conjuntos de datos fijos de los dos primeros interactivos, estadísticos de dos muestras (diferencia de medias,
  diferencia de medianas y t de Welch), enumeración exacta de todas las asignaciones por máscaras de bits (Gosper),
  barajado parcial de Fisher y Yates, la hipergeométrica central y la no central de Fisher.
  Todo es determinista (semillas) y no depende de nada fuera del kit.
*/
import { lgam } from '@/widgets/m05/l12/lib';

export * from '@/widgets/m05/l12/lib';

/* ------------------------------------------------------------------ */
/* Datos fijos                                                        */
/* ------------------------------------------------------------------ */

export interface TwoSample {
  key: string;
  label: string;
  note: string;
  control: number[];
  treated: number[];
}

/** Tiempo (en segundos) hasta completar una tarea con la interfaz antigua (control) y la nueva (tratamiento). */
export const DATASETS: TwoSample[] = [
  {
    key: 'moderate',
    label: 'Efecto moderado',
    note: 'La interfaz nueva parece más rápida: 8 puntos de diferencia de medias.',
    control: [41, 38, 52, 47, 35, 60, 44, 49],
    treated: [35, 31, 44, 39, 47, 33, 36, 37],
  },
  {
    key: 'null',
    label: 'Sin efecto',
    note: 'Los dos grupos salen de lo mismo: la nula es cierta.',
    control: [41, 38, 52, 47, 35, 60, 44, 49],
    treated: [46, 39, 51, 42, 55, 37, 48, 45],
  },
  {
    key: 'outlier',
    label: 'Con un atípico',
    note: 'Un usuario del grupo nuevo tardó 92 s: la media se hunde, la mediana no.',
    control: [41, 38, 52, 47, 35, 60, 44, 49],
    treated: [33, 29, 41, 36, 45, 31, 27, 92],
  },
];

/* ------------------------------------------------------------------ */
/* Estadísticos de dos muestras                                        */
/* ------------------------------------------------------------------ */

export type StatKind = 'mean' | 'median' | 't';

export const STAT_LABEL: Record<StatKind, string> = {
  mean: 'Diferencia de medias',
  median: 'Diferencia de medianas',
  t: 'Estadístico t de Welch',
};

const sum = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
};

export const mean = (a: ArrayLike<number>) => sum(a) / a.length;

export function median(a: ArrayLike<number>): number {
  const s = Array.from(a).sort((x, y) => x - y);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

export function variance(a: ArrayLike<number>): number {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m);
  return s / (a.length - 1);
}

/** Estadístico «tratamiento menos control» (el del grupo b menos el del grupo a). */
export function twoSampleStat(kind: StatKind, a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (kind === 'mean') return mean(b) - mean(a);
  if (kind === 'median') return median(b) - median(a);
  const se = Math.sqrt(variance(a) / a.length + variance(b) / b.length);
  return se > 0 ? (mean(b) - mean(a)) / se : 0;
}

/**
  Todos los valores del estadístico sobre las C(N, n1) asignaciones posibles (n1 datos al grupo «tratamiento»).
  Máscaras de bits con el truco de Gosper; N ≤ 20.
*/
export function enumerateStat(y: number[], n1: number, kind: StatKind): Float64Array {
  const N = y.length;
  const total = Math.round(binom(N, n1));
  const out = new Float64Array(total);
  const a = new Array<number>(N - n1);
  const b = new Array<number>(n1);
  let mask = (1 << n1) - 1;
  const last = 1 << N;
  let k = 0;
  while (mask < last && k < total) {
    let ia = 0;
    let ib = 0;
    for (let i = 0; i < N; i++) {
      if (mask & (1 << i)) b[ib++] = y[i];
      else a[ia++] = y[i];
    }
    out[k++] = twoSampleStat(kind, a, b);
    const c = mask & -mask;
    const r = mask + c;
    mask = (((r ^ mask) >>> 2) / c) | r;
  }
  return out;
}

/** Barajado parcial de Fisher y Yates: deja en idx[0..n1) una muestra uniforme sin reemplazo de {0..N-1}. */
export function partialShuffle(idx: Int32Array | number[], n1: number, g: { uniform: () => number }) {
  const N = idx.length;
  for (let i = 0; i < n1; i++) {
    const j = i + Math.floor(g.uniform() * (N - i));
    const t = idx[i];
    idx[i] = idx[j];
    idx[j] = t;
  }
}

/* ------------------------------------------------------------------ */
/* Combinatoria e hipergeométricas                                     */
/* ------------------------------------------------------------------ */

export function lbinom(n: number, k: number): number {
  if (k < 0 || k > n) return -Infinity;
  return lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1);
}

export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  const kk = Math.min(k, n - k);
  for (let i = 1; i <= kk; i++) r = (r * (n - kk + i)) / i;
  return Math.round(r);
}

/** Función de masa hipergeométrica: k éxitos al elegir n de N con K éxitos en total. */
export const hyperPmf = (N: number, K: number, n: number, k: number) => Math.exp(lbinom(K, k) + lbinom(N - K, n - k) - lbinom(N, n));

/** Hipergeométrica no central de Fisher (odds ratio psi) en el soporte de k: P(k) ∝ C(K, k) C(N-K, n-k) psi^k. */
export function noncentralHyper(N: number, K: number, n: number, psi: number): { lo: number; probs: number[] } {
  const lo = Math.max(0, n - (N - K));
  const hi = Math.min(K, n);
  const w: number[] = [];
  for (let k = lo; k <= hi; k++) w.push(Math.exp(lbinom(K, k) + lbinom(N - K, n - k) + k * Math.log(psi)));
  const s = sum(w);
  return { lo, probs: w.map((v) => v / s) };
}

/* ------------------------------------------------------------------ */
/* Pequeñas utilidades                                                 */
/* ------------------------------------------------------------------ */

/** Fracción «a/b» como texto. */
export const frac = (a: number, b: number) => `${Math.round(a)}/${Math.round(b)}`;
