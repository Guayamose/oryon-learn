/*
  Datos de los interactivos de m12-l07. Todos son modelos explícitos con semilla (rng del kit): nubes gaussianas de
  desviación 1 con los centros en los vértices de un polígono regular, lunas y anillos como los de make_moons y
  make_circles de scikit-learn y una nube uniforme sin estructura. Nada se elige para que la figura salga bien: lo que
  se ve es lo que hacen los índices con estas muestras.
*/
import { rng } from '@/widgets/kit';
import type { Pt } from './core';

export interface Dataset {
  name: string;
  pts: Pt[];
  /** grupo que generó cada punto */
  group: number[];
  /** número de grupos verdaderos */
  k: number;
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/** K nubes gaussianas isótropas de desviación 1, con los centros en un K-ágono regular de lado `side` (en desviaciones). */
export function polygonBlobs(K: number, side: number, nPer: number, seed: number): Dataset {
  const g = rng(seed);
  const R = K === 1 ? 0 : K === 2 ? side / 2 : side / (2 * Math.sin(Math.PI / K));
  const pts: Pt[] = [];
  const group: number[] = [];
  for (let c = 0; c < K; c++) {
    const ang = (2 * Math.PI * c) / K + Math.PI / 2;
    for (let i = 0; i < nPer; i++) {
      pts.push([round(R * Math.cos(ang) + g.normal()), round(R * Math.sin(ang) + g.normal())]);
      group.push(c);
    }
  }
  return { name: `${K} nubes`, pts, group, k: K };
}

/** Dos lunas como make_moons. */
export function moons(n = 200, noise = 0.08, seed = 7101): Dataset {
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

/** Dos anillos concéntricos como make_circles (radios 1 y 0.45). */
export function rings(n = 200, noise = 0.05, seed = 7102): Dataset {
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
    pts.push([round(0.45 * Math.cos(t) + noise * g.normal()), round(0.45 * Math.sin(t) + noise * g.normal())]);
    group.push(1);
  }
  return { name: 'anillos', pts, group, k: 2 };
}

/** n puntos uniformes en el cuadrado [0, 1]^2: sin estructura de grupos. */
export function uniformSquare(n: number, seed: number): Dataset {
  const g = rng(seed);
  const pts: Pt[] = Array.from({ length: n }, () => [round(g.uniform()), round(g.uniform())] as Pt);
  return { name: 'uniforme', pts, group: new Array(n).fill(0), k: 1 };
}

/** Nubes gaussianas isótropas de desviación 1 con los centros dados (en desviaciones) y `nPer` puntos por nube. */
export function customBlobs(centers: Pt[], nPer: number, seed: number, sep = 1): Dataset {
  const g = rng(seed);
  const pts: Pt[] = [];
  const group: number[] = [];
  centers.forEach((c, j) => {
    for (let i = 0; i < nPer; i++) {
      pts.push([round(c[0] * sep + g.normal()), round(c[1] * sep + g.normal())]);
      group.push(j);
    }
  });
  return { name: `${centers.length} nubes`, pts, group, k: centers.length };
}
