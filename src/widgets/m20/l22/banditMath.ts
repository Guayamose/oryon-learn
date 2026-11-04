import { rng } from '@/widgets/kit';

export type Baseline = 'none' | 'independent' | 'rloo' | 'group' | 'standardized';
export const labels: Record<Baseline, string> = { none: 'sin baseline', independent: 'baseline independiente', rloo: 'RLOO', group: 'media de grupo', standardized: 'media y desviación' };
export function estimate(k: number, group: number, p: number, baseline: Baseline, independent: number) {
  if (baseline === 'none' || baseline === 'independent') {
    const b = baseline === 'none' ? 0 : independent;
    return (k*(1-b)*(1-p) + (group-k)*b*p)/group;
  }
  const centered = k*(group-k)/(group*group);
  if (baseline === 'group') return centered;
  if (baseline === 'rloo') return centered*group/(group-1);
  const fraction = k/group, sd = Math.sqrt(fraction*(1-fraction));
  return sd === 0 ? 0 : centered/sd;
}
export function distribution(group: number, p: number, baseline: Baseline, independent: number) {
  const rows = [] as { k: number; probability: number; estimate: number }[];
  let choose = 1;
  for (let k = 0; k <= group; k++) {
    if (k > 0) choose *= (group-k+1)/k;
    rows.push({ k, probability: choose*p**k*(1-p)**(group-k), estimate: estimate(k, group, p, baseline, independent) });
  }
  const mean = rows.reduce((sum, r) => sum+r.probability*r.estimate, 0);
  const variance = rows.reduce((sum, r) => sum+r.probability*(r.estimate-mean)**2, 0);
  return { rows, mean, variance, truth: p*(1-p) };
}
export function sample(group: number, p: number, baseline: Baseline, independent: number, seed: number, count = 2000) {
  const generator = rng(seed), frequencies = Array(group+1).fill(0) as number[];
  for (let trial = 0; trial < count; trial++) {
    let k = 0;
    for (let j = 0; j < group; j++) if (generator.uniform() < p) k++;
    frequencies[k]++;
  }
  const mean = frequencies.reduce((sum, f, k) => sum+f*estimate(k, group, p, baseline, independent), 0)/count;
  const variance = frequencies.reduce((sum, f, k) => sum+f*(estimate(k, group, p, baseline, independent)-mean)**2, 0)/count;
  return { frequencies, mean, variance, count };
}
export function advantages(rewards: number[], lengths: number[], maxLength = 100) {
  if (rewards.length < 2 || rewards.length !== lengths.length || lengths.some(n => !Number.isInteger(n) || n < 1 || n > maxLength)) throw new Error('Grupo o longitudes inválidos');
  const size = rewards.length, identical = rewards.every(r => r === rewards[0]);
  const mean = identical ? rewards[0] : rewards.reduce((a, b) => a+b, 0)/size;
  const sd = identical ? 0 : Math.sqrt(rewards.reduce((sum, r) => sum+(r-mean)**2, 0)/size);
  return { mean, sd, rows: rewards.map((r, i) => {
    const centered = r-mean, grpo = sd === 0 ? 0 : centered/sd, rloo = centered*size/(size-1);
    return { reward: r, length: lengths[i], grpo, drgrpo: centered, rloo,
      grpoToken: grpo/(size*lengths[i]), drgrpoToken: centered/(size*maxLength), rlooToken: rloo/size };
  }) };
}
