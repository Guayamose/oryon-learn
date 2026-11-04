/* Lecturas sobre la verdad generadora de los conjuntos de data.ts: cuánto ruido hay entre los puntos de grupo y si se mezclan. */
import { bySize } from './core';
import type { Dataset } from './data';

export interface GroupMetrics {
  /** fracción de los puntos de los grupos reales (no del ruido añadido) etiquetados como ruido */
  noise: number;
  /** fracción de los puntos del grupo 1 que comparten cluster con el cluster mayoritario del grupo 0 */
  mix: number;
  /** clusters con al menos 10 puntos */
  big: number;
  clusters: number;
}

export function groupMetrics(ds: Dataset, rawLabels: number[]): GroupMetrics {
  const { labels, sizes } = bySize(rawLabels);
  const real = ds.group.map((g, i) => (g >= 0 ? i : -1)).filter((i) => i >= 0);
  const noise = real.filter((i) => labels[i] < 0).length / real.length;
  const cnt = new Map<number, number>();
  ds.group.forEach((g, i) => {
    if (g === 0 && labels[i] >= 0) cnt.set(labels[i], (cnt.get(labels[i]) ?? 0) + 1);
  });
  const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -9;
  const g1 = ds.group.map((g, i) => (g === 1 ? i : -1)).filter((i) => i >= 0);
  const mix = g1.length ? g1.filter((i) => labels[i] === top).length / g1.length : 0;
  return { noise, mix, big: sizes.filter((s) => s >= 10).length, clusters: sizes.length };
}

/** Criterio de la lección para «este eps separa bien los dos grupos»: poco ruido, sin mezcla y exactamente dos clusters grandes. */
export const isGood = (m: GroupMetrics) => m.noise <= 0.15 && m.mix <= 0.05 && m.big === 2;
