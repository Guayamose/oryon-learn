import { rng } from '@/widgets/kit';

// Panel equilibrado: 20 clústeres tratados y 20 controles, seis periodos.
export const times = [-3, -2, -1, 0, 1, 2];
export type Cluster = { group: number; shocks: number[] };
export function makeClusters(): Cluster[] {
  const random = rng(2719);
  return Array.from({ length: 40 }, (_, i) => {
    const intercept = random.normal(0, .7), slope = random.normal(0, .15);
    let ar = random.normal(0, .5);
    const shocks = times.map(t => {
      ar = .5 * ar + random.normal(0, .5);
      return intercept + slope * t + ar;
    });
    return { group: i < 20 ? 1 : 0, shocks };
  });
}
export function panel(clusters: Cluster[], trend: number, effect: number): number[][] {
  return clusters.map(c => times.map((t, j) => 4 + .3 * t + c.group * (1 + trend * (t + 1) + (t >= 0 ? effect * (1 + .4 * t) : 0)) + c.shocks[j]));
}
export function contrast(values: number[][], clusters: Cluster[], weights: number[]) {
  const groups = [0, 1].map(group => clusters.flatMap((c, i) => c.group === group ? [values[i].reduce((s, v, j) => s + weights[j] * v, 0)] : []));
  const means = groups.map(g => g.reduce((a, b) => a + b, 0) / g.length);
  const variances = groups.map((g, k) => g.reduce((s, v) => s + (v - means[k]) ** 2, 0) / (g.length - 1));
  return { estimate: means[1] - means[0], se: Math.sqrt(variances[0] / groups[0].length + variances[1] / groups[1].length) };
}
export function coefficients(values: number[][], clusters: Cluster[], reference: number) {
  return times.map((t, index) => {
    const weights = times.map((_, j) => Number(j === index) - Number(times[j] === reference));
    return { t, ...contrast(values, clusters, weights) };
  });
}
