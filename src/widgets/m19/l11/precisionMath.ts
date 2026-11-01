import { rng, type Vec2 } from '@/widgets/kit';

export const COUNT = 120;
export const CENTERS: Vec2[] = [[-2, 0], [0, 0], [2, 0]];
export const SIGMA = 0.28;
export type Sample = { component: number; noise: Vec2 };

export function sample(seed: number): Sample[] {
  const random = rng(seed);
  return Array.from({ length: COUNT }, () => ({ component: Math.floor(random.uniform() * 3), noise: [random.normal(), random.normal()] }));
}
export function points(samples: Sample[], centers: Vec2[], sigma: number, collapsed = false): Vec2[] {
  return samples.map(({ component, noise }) => {
    const center = centers[collapsed ? 1 : component];
    return [center[0] + sigma * noise[0], center[1] + sigma * noise[1]];
  });
}
const dist2 = (a: Vec2, b: Vec2) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

export function radii(samples: Vec2[], k: number): number[] {
  if (k < 1 || k >= samples.length || !Number.isInteger(k)) throw new Error('k debe estar entre 1 y n − 1');
  return samples.map((p, i) => Math.sqrt(samples.filter((_, j) => j !== i).map((q) => dist2(p, q)).sort((a, b) => a - b)[k - 1]));
}
const inside = (p: Vec2, centers: Vec2[], r: number[]) => centers.some((q, i) => dist2(p, q) <= r[i] ** 2 + 1e-12);

export function moments(points: Vec2[]) {
  const n = points.length;
  const mean: Vec2 = [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
  let a = 0, b = 0, c = 0;
  points.forEach((p) => { const x = p[0] - mean[0], y = p[1] - mean[1]; a += x * x; b += x * y; c += y * y; });
  return { mean, a: a / (n - 1), b: b / (n - 1), c: c / (n - 1) };
}

/** W₂² entre las dos gaussianas ajustadas en 2D; no es FID de imágenes. */
export function fid2(real: Vec2[], fake: Vec2[]): number {
  const p = moments(real), q = moments(fake);
  const dp = Math.max(0, p.a * p.c - p.b * p.b), dq = Math.max(0, q.a * q.c - q.b * q.b);
  const crossTrace = p.a * q.a + 2 * p.b * q.b + p.c * q.c;
  const rootTrace = Math.sqrt(Math.max(0, crossTrace + 2 * Math.sqrt(dp * dq)));
  return Math.max(0, dist2(p.mean, q.mean) + p.a + p.c + q.a + q.c - 2 * rootTrace);
}
export function metrics(real: Vec2[], fake: Vec2[], k: number) {
  const realRadii = radii(real, k), fakeRadii = radii(fake, k);
  return {
    precision: fake.filter((p) => inside(p, real, realRadii)).length / fake.length,
    recall: real.filter((p) => inside(p, fake, fakeRadii)).length / real.length,
    realRadii, fakeRadii, fid: fid2(real, fake),
  };
}
