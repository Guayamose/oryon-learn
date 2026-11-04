/*
  Conjuntos de datos de los interactivos de m12-l08. Todos son modelos explícitos con semilla: o mezclas gaussianas con los
  parámetros escritos aquí (la «verdad» de la que sale la muestra), o las dos lunas de core.ts. Nada está elegido a mano punto a punto.
*/
import { rng } from '@/widgets/kit';
import { covFrom, moons, sampleGmm, type Gmm } from './core';

/** Mezcla de tres elipses giradas: dos próximas a la izquierda (se solapan un poco) y una a la derecha. */
export const EM_TRUTH: Gmm = {
  pi: [0.35, 0.33, 0.32],
  mu: [
    [-3.2, 1.6],
    [-1.9, -1.3],
    [3.3, 0.2],
  ],
  cov: [covFrom(1.3, 0.45, 0.25), covFrom(1.2, 0.5, -0.35), covFrom(1.0, 0.7, 1.0)],
};
export const EM_N = 180;
export const EM_SEED = 7;

let emCache: { X: Float64Array; z: Int32Array } | null = null;
/** 180 puntos de EM_TRUTH con la semilla 7. */
export function emData(): { X: Float64Array; z: Int32Array } {
  if (!emCache) emCache = sampleGmm(EM_TRUTH, EM_N, rng(EM_SEED));
  return emCache;
}

/** Tres nubes casi esféricas de desviación 1 para la lección de k-means como límite de EM. */
export const LIMIT_TRUTH: Gmm = {
  pi: [1 / 3, 1 / 3, 1 / 3],
  mu: [
    [-3.4, 1.0],
    [0.4, -2.2],
    [3.4, 1.6],
  ],
  cov: [covFrom(1, 1, 0), covFrom(1, 1, 0), covFrom(1, 1, 0)],
};
export const LIMIT_N = 150;
export const LIMIT_SEED = 11;

let limCache: { X: Float64Array; z: Int32Array } | null = null;
export function limitData(): { X: Float64Array; z: Int32Array } {
  if (!limCache) limCache = sampleGmm(LIMIT_TRUTH, LIMIT_N, rng(LIMIT_SEED));
  return limCache;
}

export type SelKey = 'tilted' | 'spheres' | 'moons';

export interface SelData {
  key: SelKey;
  label: string;
  desc: string;
  /** entrenamiento y validación (mitades independientes del mismo modelo generador) */
  train: Float64Array;
  valid: Float64Array;
  nTrain: number;
  nValid: number;
  /** número de componentes de la verdad (null si la verdad no es una mezcla gaussiana) */
  trueK: number | null;
}

const TILTED: Gmm = {
  pi: [0.4, 0.35, 0.25],
  mu: [
    [-3.0, -0.6],
    [0.0, 1.8],
    [3.2, -0.4],
  ],
  cov: [covFrom(1.5, 0.35, 0.7), covFrom(1.6, 0.4, -0.5), covFrom(1.2, 0.35, 1.2)],
};

const SPHERES: Gmm = {
  pi: [0.3, 0.3, 0.2, 0.2],
  mu: [
    [-3, -2.5],
    [-3, 2.5],
    [2.5, -2.5],
    [3, 2.5],
  ],
  cov: [covFrom(0.8, 0.8, 0), covFrom(1.1, 1.1, 0), covFrom(0.7, 0.7, 0), covFrom(0.9, 0.9, 0)],
};

const cache: Partial<Record<SelKey, SelData>> = {};

export function selData(key: SelKey, nEach = 150): SelData {
  const hit = cache[key];
  if (hit) return hit;
  let train: Float64Array;
  let valid: Float64Array;
  let desc: string;
  let label: string;
  let trueK: number | null;
  if (key === 'moons') {
    train = moons(nEach, 0.1, rng(31)).X;
    valid = moons(nEach, 0.1, rng(32)).X;
    label = 'Dos lunas';
    desc = 'Dos lunas con ruido 0.1: cada grupo es una curva, no una gaussiana.';
    trueK = null;
  } else {
    const truth = key === 'tilted' ? TILTED : SPHERES;
    train = sampleGmm(truth, nEach, rng(key === 'tilted' ? 21 : 41)).X;
    valid = sampleGmm(truth, nEach, rng(key === 'tilted' ? 22 : 42)).X;
    label = key === 'tilted' ? 'Elipses giradas' : 'Cuatro esferas';
    desc = key === 'tilted' ? 'Mezcla de tres gaussianas con covarianzas completas distintas.' : 'Mezcla de cuatro gaussianas esféricas de radios distintos.';
    trueK = truth.pi.length;
  }
  const out: SelData = { key, label, desc, train, valid, nTrain: nEach, nValid: nEach, trueK };
  cache[key] = out;
  return out;
}
