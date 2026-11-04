import { rng } from '@/widgets/kit';

export const VOL_N = 1000;
export const VOL_YEARS = 3;
export const VOL_STEPS_PER_YEAR = 24;
export const VOL_SEED = 280101;
// E[S(1)/S(0)] = exp(μ) = 1,08, de modo que el rendimiento simple esperado es 8 %.
export const VOL_MU = Math.log1p(.08);

/** Misma muestra browniana al variar σ; incrementos normales iid con varianza Δt. */
export function volatilityBrownian(seed = VOL_SEED): number[][] {
  const random = rng(seed);
  const steps = VOL_YEARS * VOL_STEPS_PER_YEAR;
  const dt = 1 / VOL_STEPS_PER_YEAR;
  return Array.from({ length: VOL_N }, () => {
    const path = [0];
    for (let j = 1; j <= steps; j++) path.push(path[j-1] + Math.sqrt(dt)*random.normal());
    return path;
  });
}

export const volatilityLogWealth = (t: number, brownian: number, sigma: number) =>
  (VOL_MU - sigma*sigma/2)*t + sigma*brownian;

export function volatilitySummary(paths: number[][], sigma: number) {
  const terminal = paths.map(path => Math.exp(volatilityLogWealth(VOL_YEARS,path[path.length-1],sigma)));
  const sorted = [...terminal].sort((a,b) => a-b);
  return {
    sampleMean: terminal.reduce((a,b) => a+b,0)/terminal.length,
    sampleMedian: (sorted[terminal.length/2-1]+sorted[terminal.length/2])/2,
    expected: Math.exp(VOL_MU*VOL_YEARS),
    median: Math.exp((VOL_MU-sigma*sigma/2)*VOL_YEARS),
    logGrowth: VOL_MU-sigma*sigma/2,
  };
}
