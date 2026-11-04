/*
  Cálculo del interactivo de los axiomas de Kleinberg (m12-l07): tres variantes del enlace simple con distinta regla de
  parada, la transformación de escala y la Gamma-transformación (contraer dentro de los clusters y alejar un cluster).
  Sin dependencias de React: se comprueba en Node.
*/
import { mst, cutMst, pairDist, relabel, type Pt } from './core';

export type Variant = 'k' | 'r' | 'alpha';

/** Diez puntos del plano: A (4 puntos) y B (3) próximos entre sí, y C (3) lejos de ambos. Posiciones fijas, a mano. */
export const BASE: Pt[] = [
  [0, 0],
  [0.5, 0.4],
  [0.9, -0.3],
  [0.4, -0.7],
  [2.5, 0.2],
  [3.0, 0.6],
  [3.3, -0.2],
  [7.0, 6.8],
  [7.5, 7.4],
  [7.8, 6.6],
];
export const BASE_GROUP = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2];

export interface SlResult {
  labels: number[];
  k: number;
  edges: { i: number; j: number; w: number }[];
  accepted: number;
  /** altura del umbral de parada (entre las alturas de fusión) para dibujarlo */
  threshold: number;
  dmax: number;
}

/** Enlace simple con la regla de parada de cada variante: k clusters, distancia r fija o fracción alpha de la distancia máxima. */
export function singleLinkage(pts: Pt[], variant: Variant, param: number): SlResult {
  const n = pts.length;
  const X = pts.map((p) => [p[0], p[1]]);
  const D = pairDist(X);
  let dmax = 0;
  for (let i = 0; i < D.length; i++) dmax = Math.max(dmax, D[i]);
  const edges = mst(D, n);
  let accepted: number;
  let threshold: number;
  if (variant === 'k') {
    accepted = n - Math.max(1, Math.min(n, Math.round(param)));
    const lo = accepted > 0 ? edges[accepted - 1].w : 0;
    const hi = accepted < edges.length ? edges[accepted].w : lo * 1.5;
    threshold = accepted === 0 ? hi / 1.5 : Math.sqrt(lo * hi);
  } else {
    threshold = variant === 'r' ? param : param * dmax;
    accepted = edges.filter((e) => e.w <= threshold).length;
  }
  const labels = cutMst(edges, n, accepted);
  return { labels, k: relabel(labels).k, edges, accepted, threshold, dmax };
}

/** Escala de todas las coordenadas respecto del origen. */
export const scalePts = (pts: Pt[], s: number): Pt[] => pts.map((p) => [p[0] * s, p[1] * s] as Pt);

export interface GammaResult {
  pts: Pt[];
  /** ¿es una Gamma-transformación? (distancias internas no mayores, externas no menores) */
  valid: boolean;
  /** factor con el que se alejan los centroides para compensar la contracción */
  lambda: number;
}

/**
 * Gamma-transformación respecto de la partición `labels`: cada cluster se contrae hacia su centroide por el factor
 * (1 - t); como contraer a la vez todos los clusters puede acercar pares de clusters distintos, los centroides se alejan
 * del centroide global con el menor factor lambda >= 1 que no reduce ninguna distancia entre clusters; por último, el
 * cluster `moved` se desplaza una distancia u alejándose del resto. Se comprueba sobre todos los pares si cumple la
 * definición (las distancias internas no crecen y las externas no decrecen).
 */
export function gammaTransform(pts: Pt[], labels: number[], t: number, moved: number, u: number): GammaResult {
  const k = relabel(labels).k;
  const n = pts.length;
  const cen = Array.from({ length: k }, () => [0, 0, 0]);
  pts.forEach((p, i) => {
    cen[labels[i]][0] += p[0];
    cen[labels[i]][1] += p[1];
    cen[labels[i]][2]++;
  });
  const C = cen.map((c) => [c[0] / c[2], c[1] / c[2]]);
  const G = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const shrunk = pts.map((p, i) => [C[labels[i]][0] + (1 - t) * (p[0] - C[labels[i]][0]), C[labels[i]][1] + (1 - t) * (p[1] - C[labels[i]][1])] as Pt);
  const expand = (lam: number) => shrunk.map((p, i) => [p[0] + (lam - 1) * (C[labels[i]][0] - G[0]), p[1] + (lam - 1) * (C[labels[i]][1] - G[1])] as Pt);
  const interOk = (q: Pt[]) => {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (labels[i] !== labels[j] && dist(q[i], q[j]) < dist(pts[i], pts[j]) - 1e-9) return false;
    return true;
  };
  let lambda = 1;
  while (!interOk(expand(lambda)) && lambda < 40) lambda += 0.02;
  const out = expand(lambda);
  const mv = ((moved % k) + k) % k;
  const on = labels.filter((l) => l !== mv).length;
  if (on > 0 && u > 0) {
    /*
      Dirección de la traslación: la que maximiza el menor coseno entre ella y los vectores q_i - q_j (i del cluster
      que se mueve, j de los demás). Si ese mínimo es >= 0, trasladar en esa dirección no acorta ninguna distancia entre
      clusters, porque |q_i + u e - q_j|^2 = |q_i - q_j|^2 + 2u e·(q_i - q_j) + u^2. Se busca en pasos de un grado.
    */
    let dx = 0;
    let dy = 0;
    let bestMin = -Infinity;
    for (let deg = 0; deg < 360; deg++) {
      const ex = Math.cos((deg * Math.PI) / 180);
      const ey = Math.sin((deg * Math.PI) / 180);
      let mn = Infinity;
      for (let i = 0; i < n; i++) {
        if (labels[i] !== mv) continue;
        for (let j = 0; j < n; j++) {
          if (labels[j] === mv) continue;
          const vx = out[i][0] - out[j][0];
          const vy = out[i][1] - out[j][1];
          mn = Math.min(mn, (ex * vx + ey * vy) / (Math.hypot(vx, vy) || 1));
        }
      }
      if (mn > bestMin + 1e-12) {
        bestMin = mn;
        dx = ex;
        dy = ey;
      }
    }
    out.forEach((p, i) => {
      if (labels[i] === mv) out[i] = [p[0] + u * dx, p[1] + u * dy];
    });
  }
  let valid = true;
  for (let i = 0; i < n && valid; i++)
    for (let j = i + 1; j < n; j++) {
      const d0 = dist(pts[i], pts[j]);
      const d1 = dist(out[i], out[j]);
      if (labels[i] === labels[j] ? d1 > d0 + 1e-9 : d1 < d0 - 1e-9) {
        valid = false;
        break;
      }
    }
  return { pts: out, valid, lambda };
}

/** ¿Son la misma partición (salvo los nombres de los clusters)? */
export function samePartition(a: number[], b: number[]): boolean {
  const ra = relabel(a).labels;
  const rb = relabel(b).labels;
  return ra.every((x, i) => x === rb[i]);
}
