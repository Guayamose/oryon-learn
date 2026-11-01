import { rng } from '@/widgets/kit';

export type Vec = [number, number];
export type Mode = 'global' | 'component';
export type Sample = { point: Vec; component: number };
export const CENTERS: Vec[] = [[-1.7, -1.0], [1.7, -1.0], [0, 1.8]];
export const WEIGHTS = [0.55, 0.3, 0.15];
export const SIGMA = 0.35;
export const COUNT = 384;
export const RADIUS = 0.16;
export const MEAN: Vec = [CENTERS.reduce((a, p, i) => a + p[0] * WEIGHTS[i], 0), CENTERS.reduce((a, p, i) => a + p[1] * WEIGHTS[i], 0)];

/** Muestras independientes de una mezcla explícita, sin red ni resultados prefijados. */
export function sample(seed: number): Sample[] {
  const random = rng(seed);
  return Array.from({ length: COUNT }, () => {
    const u = random.uniform();
    const component = u < WEIGHTS[0] ? 0 : u < WEIGHTS[0] + WEIGHTS[1] ? 1 : 2;
    const center = CENTERS[component];
    return { point: [center[0] + random.normal(0, SIGMA), center[1] + random.normal(0, SIGMA)], component };
  });
}
export function truncate(sample: Sample, psi: number, mode: Mode): Vec {
  const pivot = mode === 'global' ? MEAN : CENTERS[sample.component];
  return [pivot[0] + psi * (sample.point[0] - pivot[0]), pivot[1] + psi * (sample.point[1] - pivot[1])];
}
function within(point: Vec, others: Vec[], squaredRadius: number) {
  return others.some((other) => (point[0] - other[0]) ** 2 + (point[1] - other[1]) ** 2 <= squaredRadius);
}
/** Dos tasas de vecino más próximo con un radio fijo, no el estimador PR de k vecinos. */
export function metrics(real: Vec[], generated: Vec[], radius = RADIUS) {
  if (!real.length || !generated.length || radius < 0) throw new Error('Se necesitan muestras y un radio no negativo');
  const r2 = radius * radius;
  const precision = generated.reduce((n, p) => n + Number(within(p, real, r2)), 0) / generated.length;
  const coverage = real.reduce((n, p) => n + Number(within(p, generated, r2)), 0) / real.length;
  return { precision, coverage };
}
export function curves(real: Vec[], base: Sample[], mode: Mode) {
  return Array.from({ length: 21 }, (_, i) => {
    const psi = i / 20;
    return { psi, ...metrics(real, base.map((x) => truncate(x, psi, mode))) };
  });
}
