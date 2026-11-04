/*
  Conjuntos de datos sintéticos de los interactivos de m12-l03. Son modelos explícitos y reproducibles (rng(seed) del kit):
  nubes gaussianas, dos lunas, dos barras paralelas y dos nubes de densidad distinta. Nunca se eligen números a mano para
  que la figura salga bien: lo que se ve es lo que hace el algoritmo con estas muestras.
*/
import { rng } from '@/widgets/kit';
import type { Pt } from './core';

export interface Dataset {
  pts: Pt[];
  /** clase generadora de cada punto (0, 1, 2...); -1 marca el ruido añadido */
  group: number[];
}

const round = (v: number) => Math.round(v * 1000) / 1000;

function blob(g: ReturnType<typeof rng>, cx: number, cy: number, sx: number, sy: number, n: number): Pt[] {
  return Array.from({ length: n }, () => [round(cx + sx * g.normal()), round(cy + sy * g.normal())] as Pt);
}

function build(parts: { pts: Pt[]; group: number }[]): Dataset {
  return { pts: parts.flatMap((p) => p.pts), group: parts.flatMap((p) => p.pts.map(() => p.group)) };
}

/** Dos nubes gaussianas unidas por una cadena de ocho puntos (animación y árbol de expansión mínimo). */
export function twoCloudsBridge(): Dataset {
  const g = rng(1203);
  const a = blob(g, -3.3, 0, 0.42, 0.42, 18);
  const b = blob(g, 3.3, 0.3, 0.42, 0.42, 18);
  // puente: ocho puntos casi alineados entre las dos nubes, separados unas 0.66 unidades
  const bridge: Pt[] = Array.from({ length: 8 }, (_, i) => [round(-2.3 + i * 0.657 + 0.05 * g.normal()), round(0.05 + 0.05 * i + 0.08 * g.normal())] as Pt);
  return build([
    { pts: a, group: 0 },
    { pts: b, group: 1 },
    { pts: bridge, group: 2 },
  ]);
}

/** Tres nubes de tamaños distintos. */
export function threeBlobs(): Dataset {
  const g = rng(1301);
  return build([
    { pts: blob(g, -3, 1, 0.6, 0.6, 22), group: 0 },
    { pts: blob(g, 2.6, 2.4, 0.5, 0.5, 16), group: 1 },
    { pts: blob(g, 1, -2.6, 0.45, 0.45, 12), group: 2 },
  ]);
}

/** Tres puntos casi equiláteros: el ejemplo mínimo de una inversión con el enlace por centroides. */
export function triangle(): Dataset {
  return { pts: [[0, 0], [1, 0], [0.5, 0.85]], group: [0, 1, 2] };
}

/** Dos lunas (media luna superior e inferior desplazada) con ruido gaussiano. */
export function twoMoons(seed: number, n: number, noise = 0.07): Dataset {
  const g = rng(seed);
  const h = Math.floor(n / 2);
  const up: Pt[] = [];
  const lo: Pt[] = [];
  for (let i = 0; i < h; i++) {
    const t = Math.PI * (i / (h - 1));
    up.push([round(2.6 * (Math.cos(t) - 0.5) + noise * 2.6 * g.normal()), round(2.6 * (Math.sin(t) - 0.25) + noise * 2.6 * g.normal())]);
  }
  for (let i = 0; i < n - h; i++) {
    const t = Math.PI * (i / (n - h - 1));
    lo.push([round(2.6 * (1 - Math.cos(t) - 0.5) + noise * 2.6 * g.normal()), round(2.6 * (0.5 - Math.sin(t) - 0.25) + noise * 2.6 * g.normal())]);
  }
  return build([
    { pts: up, group: 0 },
    { pts: lo, group: 1 },
  ]);
}

/** Dos barras paralelas: x uniforme en [-4, 4] e y gaussiana de desviación 0.22 alrededor de +-1.4. */
export function twoBars(seed: number, n: number): Dataset {
  const g = rng(seed);
  const h = Math.floor(n / 2);
  const bar = (cy: number, m: number): Pt[] => Array.from({ length: m }, () => [round(-4 + 8 * g.uniform()), round(cy + 0.22 * g.normal())] as Pt);
  return build([
    { pts: bar(1.4, h), group: 0 },
    { pts: bar(-1.4, n - h), group: 1 },
  ]);
}

/** Dos nubes gaussianas de igual tamaño y varianza. */
export function twoBlobs(seed: number, n: number): Dataset {
  const g = rng(seed);
  const h = Math.floor(n / 2);
  return build([
    { pts: blob(g, -2.6, 0, 0.75, 0.75, h), group: 0 },
    { pts: blob(g, 2.6, 0, 0.75, 0.75, n - h), group: 1 },
  ]);
}

/** Una nube pequeña y densa junto a otra grande y difusa. */
export function denseAndDiffuse(seed: number, n: number): Dataset {
  const g = rng(seed);
  const h = Math.floor(n / 3);
  return build([
    { pts: blob(g, -3.4, 0, 0.3, 0.3, h), group: 0 },
    { pts: blob(g, 1.4, 0, 1.15, 1.15, n - h), group: 1 },
  ]);
}

/**
 * Par de puntos de grupos distintos más próximos entre sí, buscado entre los puntos «centrales»: los de la mitad con menor
 * distancia a su tercer vecino más cercano (así el puente no sale de un punto suelto de la cola de una nube).
 */
export function closestAcross(ds: Dataset): { p: Pt; q: Pt; d: number } {
  const n = ds.pts.length;
  const dist = (i: number, j: number) => Math.hypot(ds.pts[i][0] - ds.pts[j][0], ds.pts[i][1] - ds.pts[j][1]);
  const r3 = ds.pts.map((_, i) => {
    const d = ds.pts.map((__, j) => (j === i ? Infinity : dist(i, j))).sort((a, b) => a - b);
    return d[2];
  });
  const cut = [...r3].sort((a, b) => a - b)[Math.floor(n / 2)];
  let best = { p: ds.pts[0], q: ds.pts[1], d: Infinity };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (ds.group[i] < 0 || ds.group[j] < 0 || ds.group[i] === ds.group[j] || r3[i] > cut || r3[j] > cut) continue;
      const d = dist(i, j);
      if (d < best.d) best = { p: ds.pts[i], q: ds.pts[j], d };
    }
  }
  return best;
}

/** Puntos de ruido espaciados por igual en el segmento entre los dos puntos más próximos de grupos distintos. */
export function bridgePoints(ds: Dataset, m: number, seed: number): Pt[] {
  if (m <= 0) return [];
  const { p, q, d } = closestAcross(ds);
  const g = rng(seed);
  return Array.from({ length: m }, (_, i) => {
    const t = (i + 1) / (m + 1);
    return [round(p[0] + (q[0] - p[0]) * t + 0.04 * d * g.normal()), round(p[1] + (q[1] - p[1]) * t + 0.04 * d * g.normal())] as Pt;
  });
}
