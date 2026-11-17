import { rng } from '@/widgets/kit';

export type Sample = { x: number; y: number };
/** X uniforme en [0,1]; P(Y=1|X=x)=0.15+0.7x. */
export function sample(seed: number, n: number): Sample[] {
  const g = rng(seed);
  return Array.from({ length: n }, () => { const x = g.uniform(); return { x, y: g.uniform() < 0.15 + 0.7 * x ? 1 : 0 }; });
}
export function risk(t: number) { return 0.5 - 0.7 * t + 0.7 * t * t; }
/** ERM de umbrales positivos con barrido tras ordenar. */
export function erm(data: Sample[]) {
  const xs = [...data].sort((a, b) => a.x - b.x);
  let errors = xs.reduce((a, s) => a + (1 - s.y), 0);
  let best = errors, cut = 0;
  for (let i = 0; i < xs.length; i++) {
    errors += xs[i].y === 1 ? 1 : -1;
    if (errors < best) { best = errors; cut = i + 1; }
  }
  const t = cut === 0 ? 0 : cut === xs.length ? 1 : (xs[cut - 1].x + xs[cut].x) / 2;
  return { t, err: best / xs.length };
}
