/*
  Conjuntos de datos sintéticos de los interactivos de m12-l05. Son modelos explícitos y reproducibles (rng(seed) del kit):
  mezclas de nubes gaussianas de densidades distintas, dos lunas y ruido uniforme sobre la caja. Nunca se eligen números a
  mano para que la figura salga bien: lo que se ve es lo que hace el algoritmo con estas muestras.
*/
import { rng } from '@/widgets/kit';
import type { Pt } from './core';

export interface Dataset {
  pts: Pt[];
  /** grupo generador de cada punto (0, 1, 2...); -1 es el ruido uniforme añadido */
  group: number[];
  /** nombre de cada grupo, para las lecturas */
  names: string[];
}

const round = (v: number) => Math.round(v * 1000) / 1000;

type G = ReturnType<typeof rng>;
const blob = (g: G, cx: number, cy: number, s: number, n: number): Pt[] => Array.from({ length: n }, () => [round(cx + s * g.normal()), round(cy + s * g.normal())] as Pt);
const uniform = (g: G, x0: number, x1: number, y0: number, y1: number, n: number): Pt[] =>
  Array.from({ length: n }, () => [round(x0 + (x1 - x0) * g.uniform()), round(y0 + (y1 - y0) * g.uniform())] as Pt);

function build(parts: { pts: Pt[]; group: number }[], names: string[]): Dataset {
  return { pts: parts.flatMap((p) => p.pts), group: parts.flatMap((p) => p.pts.map(() => p.group)), names };
}

/** Dos lunas (70 puntos cada una, ruido gaussiano 0.07) y 14 puntos de ruido uniforme. */
export function moonsNoise(seed = 5101): Dataset {
  const g = rng(seed);
  const up: Pt[] = [];
  const lo: Pt[] = [];
  for (let i = 0; i < 70; i++) {
    const t = Math.PI * g.uniform();
    up.push([round(Math.cos(t) + 0.07 * g.normal()), round(Math.sin(t) + 0.07 * g.normal())]);
  }
  for (let i = 0; i < 70; i++) {
    const t = Math.PI * g.uniform();
    lo.push([round(1 - Math.cos(t) + 0.07 * g.normal()), round(0.5 - Math.sin(t) + 0.07 * g.normal())]);
  }
  return build([{ pts: up, group: 0 }, { pts: lo, group: 1 }, { pts: uniform(g, -1.5, 2.5, -1.0, 1.5, 14), group: -1 }], ['luna superior', 'luna inferior']);
}

/** Un grupo denso (sigma 0.2, 60 puntos) pegado al borde de uno difuso (sigma 0.75, 60 puntos) y 14 puntos de ruido uniforme. */
export function variableDensity(seed = 5107): Dataset {
  const g = rng(seed);
  return build(
    [
      { pts: blob(g, -1.7, 0, 0.2, 60), group: 0 },
      { pts: blob(g, -0.2, 0, 0.75, 60), group: 1 },
      { pts: uniform(g, -3.2, 3.6, -2.4, 2.4, 14), group: -1 },
    ],
    ['grupo denso', 'grupo difuso'],
  );
}

/** Tres nubes de la misma densidad (sigma 0.35, 45 puntos) y 15 puntos de ruido uniforme. */
export function threeEqual(seed = 5103): Dataset {
  const g = rng(seed);
  return build(
    [
      { pts: blob(g, -2.2, 0.6, 0.35, 45), group: 0 },
      { pts: blob(g, 1.6, 1.6, 0.35, 45), group: 1 },
      { pts: blob(g, 0.8, -1.8, 0.35, 45), group: 2 },
      { pts: uniform(g, -3.6, 3.0, -3.0, 3.0, 15), group: -1 },
    ],
    ['nube 1', 'nube 2', 'nube 3'],
  );
}

/** Tres nubes de densidades muy distintas (sigma 0.2, 0.5 y 0.3) y 14 puntos de ruido uniforme: el conjunto de OPTICS. */
export function threeDensities(seed = 5104): Dataset {
  const g = rng(seed);
  return build(
    [
      { pts: blob(g, -2.6, 0.4, 0.2, 40), group: 0 },
      { pts: blob(g, 0.3, 1.5, 0.5, 50), group: 1 },
      { pts: blob(g, 1.9, -1.4, 0.3, 40), group: 2 },
      { pts: uniform(g, -3.6, 3.2, -2.6, 3.0, 14), group: -1 },
    ],
    ['nube densa', 'nube difusa', 'nube media'],
  );
}

/** Para HDBSCAN: un grupo denso, un grupo con dos subgrupos que se tocan, uno difuso y 20 puntos de ruido. */
export function hdbData(seed = 5105): Dataset {
  const g = rng(seed);
  return build(
    [
      { pts: blob(g, -2.7, 0.3, 0.22, 45), group: 0 },
      { pts: blob(g, 0.0, 1.5, 0.3, 35), group: 1 },
      { pts: blob(g, 1.35, 1.1, 0.3, 35), group: 1 },
      { pts: blob(g, 0.6, -1.9, 0.7, 50), group: 2 },
      { pts: uniform(g, -3.6, 3.0, -3.2, 3.0, 20), group: -1 },
    ],
    ['grupo denso', 'grupo con dos subgrupos', 'grupo difuso'],
  );
}

/** Dos nubes gaussianas (sigma 0.42, 18 puntos) unidas por una cadena de 8 puntos: el puente del enlace simple. */
export function bridgeData(seed = 5106): Dataset {
  const g = rng(seed);
  const a = blob(g, -3.3, 0, 0.42, 18);
  const b = blob(g, 3.3, 0.3, 0.42, 18);
  const bridge: Pt[] = Array.from({ length: 8 }, (_, i) => [round(-2.3 + i * 0.657 + 0.05 * g.normal()), round(0.05 + 0.05 * i + 0.08 * g.normal())] as Pt);
  return build([{ pts: a, group: 0 }, { pts: b, group: 1 }, { pts: bridge, group: 2 }], ['nube izquierda', 'nube derecha', 'puente']);
}
