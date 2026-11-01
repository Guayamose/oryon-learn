import data from './batch-points.json';

export type Pair = [number, number];
export type Batch = { points: Pair[]; mean: Pair; variance: Pair; normalized: Pair[] };
const points = data.points as Pair[];
const outlier = data.outlier as Pair;

/** BN por canal con γ=1 y β=0; la varianza usa denominador N. */
export function batchStats(size: number, includeOutlier: boolean, epsilon: number): Batch {
  if (!Number.isInteger(size) || size < 2 || size > points.length || !Number.isFinite(epsilon) || epsilon <= 0) throw new Error('Configuración inválida');
  const batch = includeOutlier ? [...points.slice(0, size), outlier] : points.slice(0, size);
  const mean: Pair = [0, 0];
  for (const p of batch) { mean[0] += p[0]/batch.length; mean[1] += p[1]/batch.length; }
  const variance: Pair = [0, 0];
  for (const p of batch) { variance[0] += (p[0]-mean[0])**2/batch.length; variance[1] += (p[1]-mean[1])**2/batch.length; }
  return { points: batch, mean, variance, normalized: batch.map(p => [
    (p[0]-mean[0])/Math.sqrt(variance[0]+epsilon), (p[1]-mean[1])/Math.sqrt(variance[1]+epsilon),
  ]) };
}
