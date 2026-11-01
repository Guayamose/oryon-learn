export type Pair = [number, number];

/** Score exacto de una mezcla isotrópica de gaussianas con varianza común. */
export function mixtureScore(point: Pair, centers: Pair[], weights: number[], variance: number): Pair {
  const logs = centers.map(([x,y],i) => Math.log(weights[i]) - ((point[0]-x)**2 + (point[1]-y)**2) / (2*variance));
  const max = Math.max(...logs);
  const probabilities = logs.map(l => Math.exp(l-max));
  const total = probabilities.reduce((a,b)=>a+b,0);
  let x = 0, y = 0;
  for(let i=0;i<centers.length;i++){x += probabilities[i] * centers[i][0]; y += probabilities[i] * centers[i][1];}
  return [(x/total-point[0])/variance,(y/total-point[1])/variance];
}

export const BOARD_CENTERS: Pair[] = Array.from({ length: 16 }, (_, k): Pair => [k % 4 - 1.5, Math.floor(k / 4) - 1.5]).filter((_, k) => (k % 4) % 2 === Math.floor(k / 4) % 2);
export const BOARD_WEIGHTS = BOARD_CENTERS.map(() => 1 / BOARD_CENTERS.length);
export const BOARD_STD = 0.18;
