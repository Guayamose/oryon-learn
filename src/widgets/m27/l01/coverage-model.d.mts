type RandomGenerator = { normal: (mu?: number, sigma?: number) => number };
export function simulateCoverage(args: {
  kind: 'homocedastica' | 'heterocedastica' | 'colas';
  n: number;
  repetitions: number;
  seed: number;
  rng: (seed: number) => RandomGenerator;
}): {
  slopes: Float64Array;
  repetitions: number;
  n: number;
  classicCoverage: number;
  hc0Coverage: number;
  classicInterval: [number, number];
  hc0Interval: [number, number];
  pairedDifference: number;
  pairedDifferenceSE: number;
  scaledMSE: number;
  classicLimit: number;
};
