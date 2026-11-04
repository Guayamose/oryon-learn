/*
  Datos de los interactivos de m12-l06. Todo son modelos explícitos con semilla (rng del kit): lunas y anillos como los
  de make_moons y make_circles de scikit-learn, un anillo con dos nubes dentro, tres nubes gaussianas con separación
  ajustable, el grafo de 12 nodos del juego del corte (el mismo que usa la celda de la lección) y la matriz de afinidad
  por bloques. Nada se elige para que la figura salga bien: lo que se ve es lo que hacen los algoritmos con estas muestras.
*/
import { rng } from '@/widgets/kit';
import type { Pt } from './core';

export interface Dataset {
  name: string;
  pts: Pt[];
  /** grupo que generó cada punto */
  group: number[];
  /** número de grupos */
  k: number;
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/** Dos lunas como make_moons: semicírculo superior y semicírculo inferior desplazado, ruido gaussiano. */
export function moons(n = 200, noise = 0.07, seed = 6101): Dataset {
  const g = rng(seed);
  const h = Math.floor(n / 2);
  const pts: Pt[] = [];
  const group: number[] = [];
  for (let i = 0; i < h; i++) {
    const t = (Math.PI * i) / (h - 1);
    pts.push([round(Math.cos(t) + noise * g.normal()), round(Math.sin(t) + noise * g.normal())]);
    group.push(0);
  }
  for (let i = 0; i < n - h; i++) {
    const t = (Math.PI * i) / (n - h - 1);
    pts.push([round(1 - Math.cos(t) + noise * g.normal()), round(0.5 - Math.sin(t) + noise * g.normal())]);
    group.push(1);
  }
  return { name: 'lunas', pts, group, k: 2 };
}

/** Dos anillos concéntricos como make_circles (radios 1 y factor), ruido gaussiano. */
export function rings(n = 200, factor = 0.45, noise = 0.045, seed = 6102): Dataset {
  const g = rng(seed);
  const h = Math.floor(n / 2);
  const pts: Pt[] = [];
  const group: number[] = [];
  for (let i = 0; i < h; i++) {
    const t = (2 * Math.PI * i) / h;
    pts.push([round(Math.cos(t) + noise * g.normal()), round(Math.sin(t) + noise * g.normal())]);
    group.push(0);
  }
  for (let i = 0; i < n - h; i++) {
    const t = (2 * Math.PI * i) / (n - h);
    pts.push([round(factor * Math.cos(t) + noise * g.normal()), round(factor * Math.sin(t) + noise * g.normal())]);
    group.push(1);
  }
  return { name: 'anillos', pts, group, k: 2 };
}

/** Un anillo de radio 1.6 que rodea dos nubes gaussianas (tres grupos). */
export function ringBlobs(seed = 6103): Dataset {
  const g = rng(seed);
  const pts: Pt[] = [];
  const group: number[] = [];
  for (let i = 0; i < 120; i++) {
    const t = (2 * Math.PI * i) / 120;
    pts.push([round(1.6 * Math.cos(t) + 0.06 * g.normal()), round(1.6 * Math.sin(t) + 0.06 * g.normal())]);
    group.push(0);
  }
  for (const [cx, gi] of [
    [-0.6, 1],
    [0.6, 2],
  ] as const)
    for (let i = 0; i < 55; i++) {
      pts.push([round(cx + 0.2 * g.normal()), round(0.2 * g.normal())]);
      group.push(gi);
    }
  return { name: 'anillo y dos nubes', pts, group, k: 3 };
}

/**
 * Tres nubes gaussianas de desviación 1 y 50 puntos cada una, con centros en los vértices de un triángulo equilátero de
 * lado `side`. El ruido z se sortea una vez, así que al mover el lado los puntos se desplazan de forma continua.
 */
export function threeBlobsNoise(seed = 6104): Pt[] {
  const g = rng(seed);
  return Array.from({ length: 150 }, () => [g.normal(), g.normal()] as Pt);
}
export function threeBlobs(z: Pt[], side: number): Dataset {
  const R = side / Math.sqrt(3);
  const C: Pt[] = [0, 1, 2].map((j) => [R * Math.cos(Math.PI / 2 + (2 * Math.PI * j) / 3), R * Math.sin(Math.PI / 2 + (2 * Math.PI * j) / 3)]);
  const group = z.map((_, i) => Math.floor(i / 50));
  return { name: 'tres nubes', pts: z.map((p, i) => [C[group[i]][0] + p[0], C[group[i]][1] + p[1]] as Pt), group, k: 3 };
}

/* ------------------------------------------------------------------ */
/* Grafo del juego del corte (idéntico al de la celda de la lección)    */
/* ------------------------------------------------------------------ */

/**
 * Doce nodos: un octaedro (nodos 0 a 5, todos de grado 4), un triángulo (6, 7, 8) unido al octaedro por dos aristas de
 * peso 0.3 y una cola 8-9-10-11 con pesos 0.6, 0.5 y 0.4. Las posiciones solo sirven para dibujarlo.
 */
export const CUT_EDGES: [number, number, number][] = [
  [0, 1, 1],
  [1, 2, 1],
  [2, 3, 1],
  [3, 4, 1],
  [4, 5, 1],
  [5, 0, 1],
  [0, 2, 1],
  [1, 3, 1],
  [2, 4, 1],
  [3, 5, 1],
  [4, 0, 1],
  [5, 1, 1],
  [6, 7, 1],
  [7, 8, 1],
  [8, 6, 1],
  [8, 9, 0.6],
  [9, 10, 0.5],
  [10, 11, 0.4],
  [2, 6, 0.3],
  [3, 7, 0.3],
];
export const CUT_N = 12;
export const CUT_POS: Pt[] = [
  [1.0, 2.6],
  [0.0, 1.6],
  [1.0, 0.6],
  [2.4, 0.6],
  [3.4, 1.6],
  [2.4, 2.6],
  [4.2, -0.5],
  [5.3, 0.1],
  [5.6, -1.1],
  [6.9, -1.4],
  [8.1, -1.0],
  [9.2, -0.4],
];

/* ------------------------------------------------------------------ */
/* Matriz de afinidad por bloques                                       */
/* ------------------------------------------------------------------ */

export const BLOCK_SIZES = [20, 15, 10];

/**
 * Afinidad ideal W0 (pesos uniformes en [0.5, 1] dentro de cada bloque y 0 entre bloques) y ruido simétrico E con
 * entradas uniformes en [0, 1] fuera de la diagonal. La matriz que se perturba es W(t) = W0 + t E.
 */
export function blockAffinity(seed = 6105): { n: number; group: number[]; W0: Float64Array; E: Float64Array } {
  const g = rng(seed);
  const group = BLOCK_SIZES.flatMap((s, b) => new Array<number>(s).fill(b));
  const n = group.length;
  const W0 = new Float64Array(n * n);
  const E = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const w = group[i] === group[j] ? 0.5 + 0.5 * g.uniform() : 0;
      W0[i * n + j] = W0[j * n + i] = w;
      const e = g.uniform();
      E[i * n + j] = E[j * n + i] = e;
    }
  return { n, group, W0, E };
}
