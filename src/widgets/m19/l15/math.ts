export type Point = [number, number];

/** Mezcla equiprobable de dos normales isotrópicas, calculada en log-espacio. */
export function mixture(point: Point, centers: [Point, Point], sigma: number) {
  const v = sigma * sigma;
  const logs = centers.map(([x, y]) => -((point[0] - x) ** 2 + (point[1] - y) ** 2) / (2 * v));
  const max = Math.max(...logs);
  const a = Math.exp(logs[0] - max), b = Math.exp(logs[1] - max), total = a + b;
  const w = a / total;
  const score: Point = [(w * centers[0][0] + (1 - w) * centers[1][0] - point[0]) / v, (w * centers[0][1] + (1 - w) * centers[1][1] - point[1]) / v];
  return { score, logDensity: max + Math.log(total) - Math.log(2) - Math.log(2 * Math.PI * v) };
}

export const MIX_CENTER = 1.5;
export const MIX_STD = 0.4;
export function mixture1d(y: number, noise: number) {
  const variance = MIX_STD * MIX_STD + noise * noise;
  const r = Math.sqrt(variance);
  const density = (Math.exp(-0.5 * ((y - MIX_CENTER) / r) ** 2) + Math.exp(-0.5 * ((y + MIX_CENTER) / r) ** 2)) / (2 * Math.sqrt(2 * Math.PI) * r);
  return { density, score: (MIX_CENTER * Math.tanh(MIX_CENTER * y / variance) - y) / variance };
}

/** Cuadratura periódica para el prior uniforme sobre un círculo. */
export function circlePosterior(point: Point, sigma: number, radius = 1.5, count = 256) {
  const coords: Point[] = Array.from({ length: count }, (_, i) => [radius * Math.cos(2 * Math.PI * i / count), radius * Math.sin(2 * Math.PI * i / count)]);
  const logs = coords.map(([x, y]) => -((point[0] - x) ** 2 + (point[1] - y) ** 2) / (2 * sigma * sigma));
  const maximum = Math.max(...logs);
  const raw = logs.map(v => Math.exp(v - maximum));
  const sum = raw.reduce((a, b) => a + b, 0);
  const weights = raw.map(v => v / sum);
  const mean: Point = [0, 0];
  const score: Point = [0, 0];
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 2; j++) {
      mean[j] += weights[i] * coords[i][j];
      score[j] += weights[i] * (coords[i][j] - point[j]) / (sigma * sigma);
    }
  }
  return { coords, weights, mean, score, logNormalizer: maximum + Math.log(sum / count) - Math.log(2 * Math.PI * sigma * sigma) };
}
