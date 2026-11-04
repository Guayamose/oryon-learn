import { rng } from '@/widgets/kit';

export type Pair = [number, number]; // ganador, perdedor

export function simulate(scores: number[], perPair: number, seed: number, disconnected: boolean): Pair[] {
  const random = rng(seed), pairs: Pair[] = [];
  for (let i = 0; i < scores.length; i++) for (let j = i + 1; j < scores.length; j++) {
    const p = 1 / (1 + Math.exp(scores[j] - scores[i]));
    for (let n = 0; n < 50; n++) {
      const outcome: Pair = random.uniform() < p ? [i, j] : [j, i];
      if (n < perPair && !(disconnected && (i < 2) !== (j < 2))) pairs.push(outcome);
    }
  }
  return pairs;
}

export function connectivity(pairs: Pair[], k: number) {
  const directed = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => i === j));
  pairs.forEach(([a, b]) => { directed[a][b] = true; });
  const undirected = directed.map((row, i) => row.map((v, j) => v || directed[j][i]));
  for (let t = 0; t < k; t++) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
    directed[i][j] ||= directed[i][t] && directed[t][j];
    undirected[i][j] ||= undirected[i][t] && undirected[t][j];
  }
  return { connected: undirected.every(row => row.every(Boolean)), strong: directed.every(row => row.every(Boolean)) };
}

function solve(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length, a = matrix.map((row, i) => [...row, vector[i]]);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[pivot][i])) pivot = j;
    if (Math.abs(a[pivot][i]) < 1e-12) return null;
    [a[i], a[pivot]] = [a[pivot], a[i]];
    const d = a[i][i];
    for (let j = i; j <= n; j++) a[i][j] /= d;
    for (let row = 0; row < n; row++) if (row !== i) {
      const c = a[row][i];
      for (let j = i; j <= n; j++) a[row][j] -= c * a[i][j];
    }
  }
  return a.map(row => row[n]);
}

export function fit(pairs: Pair[], k: number, ridge: number): number[] | null {
  if (!pairs.length || ridge < 0 || (ridge === 0 && !connectivity(pairs, k).strong)) return null;
  let u = Array(k - 1).fill(0) as number[];
  const full = (v: number[]) => [...v, -v.reduce((a, b) => a + b, 0)];
  const objective = (v: number[]) => {
    const r = full(v);
    const data = pairs.reduce((sum, [win, lose]) => {
      const z = r[lose] - r[win];
      return sum + Math.max(0, z) + Math.log1p(Math.exp(-Math.abs(z)));
    }, 0) / pairs.length;
    return data + ridge * r.reduce((sum, x) => sum + x * x, 0) / 2;
  };
  for (let iteration = 0; iteration < 50; iteration++) {
    const r = full(u), gradient = Array(k - 1).fill(0) as number[];
    const hessian = Array.from({ length: k - 1 }, () => Array(k - 1).fill(0) as number[]);
    for (const [win, lose] of pairs) {
      const z = r[win] - r[lose], p = 1 / (1 + Math.exp(-Math.max(-50, Math.min(50, z))));
      const x = u.map((_, i) => (win === i ? 1 : win === k - 1 ? -1 : 0) - (lose === i ? 1 : lose === k - 1 ? -1 : 0));
      for (let i = 0; i < k - 1; i++) {
        gradient[i] += (p - 1) * x[i] / pairs.length;
        for (let j = 0; j < k - 1; j++) hessian[i][j] += p * (1 - p) * x[i] * x[j] / pairs.length;
      }
    }
    for (let i = 0; i < k - 1; i++) {
      gradient[i] += ridge * (r[i] - r[k - 1]);
      for (let j = 0; j < k - 1; j++) hessian[i][j] += ridge * (1 + (i === j ? 1 : 0));
    }
    if (Math.max(...gradient.map(Math.abs)) < 1e-8) return full(u);
    const step = solve(hessian, gradient);
    if (!step) return null;
    const old = objective(u), slope = step.reduce((sum, x, i) => sum + x * gradient[i], 0);
    let rate = 1, candidate = u.map((x, i) => x - rate * step[i]);
    while (objective(candidate) > old - 1e-4 * rate * slope && rate > 1e-9) {
      rate /= 2; candidate = u.map((x, i) => x - rate * step[i]);
    }
    if (rate <= 1e-9) return null;
    u = candidate;
  }
  return null;
}

export function bootstrap(pairs: Pair[], k: number, ridge: number, seed: number, samples = 80) {
  const random = rng(seed), draws: number[][] = [];
  for (let n = 0; n < samples; n++) {
    const draw = Array.from({ length: pairs.length }, () => pairs[random.int(0, pairs.length - 1)]);
    const estimate = fit(draw, k, ridge);
    if (estimate) draws.push(estimate);
  }
  if (draws.length < 20) return { intervals: null, accepted: draws.length };
  const interval = Array.from({ length: k }, (_, i) => {
    const sorted = draws.map(v => v[i]).sort((a, b) => a - b);
    const quantile = (p: number) => {
      const x = p * (sorted.length - 1), lo = Math.floor(x), hi = Math.ceil(x);
      return sorted[lo] + (x - lo) * (sorted[hi] - sorted[lo]);
    };
    return [quantile(.025), quantile(.975)] as [number, number];
  });
  return { intervals: interval, accepted: draws.length };
}
