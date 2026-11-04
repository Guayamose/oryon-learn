import { rng } from '@/widgets/kit';

export type QiniRule = 'directa' | 'inversa' | 'azar';
export interface QiniRow { x: number; scoreNoise: number; gamma: number; tau: number; index: number }
export interface QiniResult {
  gain: [number, number][];
  toc: [number, number][];
  ate: number;
  qini: number;
  autoc: number;
  selectedGain: number;
  selectedToc: number;
  selectedTrueGain: number;
}

/** Ensayo aleatorizado, nuisances verdaderas y una prioridad construida antes de ver Y. */
export function qiniSample(seed: number, n = 400): QiniRow[] {
  const random = rng(seed);
  return Array.from({ length: n }, (_, index) => {
    const x = 2 * random.uniform() - 1;
    const scoreNoise = random.normal();
    const treated = random.uniform() < .5 ? 1 : 0;
    const noise = .5 * random.normal();
    const tau = .4 + 1.2 * x;
    const mu0 = x*x;
    const mu1 = mu0 + tau;
    const y = treated ? mu1 + noise : mu0 + noise;
    const gamma = mu1 - mu0 + 2*treated*(y-mu1) - 2*(1-treated)*(y-mu0);
    return { x, scoreNoise, gamma, tau, index };
  });
}

/** G se interpola linealmente entre k/n: equivale a tratar parcialmente la siguiente unidad. */
export function qiniEvaluate(rows: QiniRow[], rule: QiniRule, noiseScale: number, fraction: number): QiniResult {
  const score = (r: QiniRow) => rule === 'azar' ? r.scoreNoise : (rule === 'directa' ? r.x : -r.x) + noiseScale*r.scoreNoise;
  const ordered = [...rows].sort((a,b) => score(b)-score(a) || a.index-b.index);
  const n = ordered.length;
  const ate = ordered.reduce((sum, row) => sum+row.gamma, 0)/n;
  const gain: [number,number][] = [[0,0]];
  const toc: [number,number][] = [[0,ordered[0].gamma-ate]];
  let sum = 0, trueSum = 0, autoc = 0, qini = 0;
  let selectedGain = 0, selectedToc = 0, selectedTrueGain = 0;
  const selected = Math.round(fraction*n);
  for (let k=1; k<=n; k++) {
    const previous = sum;
    sum += ordered[k-1].gamma;
    trueSum += ordered[k-1].tau;
    const q = k/n;
    const g = sum/n;
    gain.push([q,g]);
    toc.push([q,sum/k-ate]);
    // Integrales exactas de G(q)/q - ATE y de G(q) - q*ATE por tramo lineal.
    autoc += (ordered[k-1].gamma-ate)/n;
    if (k>1) autoc += (previous-(k-1)*ordered[k-1].gamma)/n * Math.log(k/(k-1));
    qini += ((previous+sum)/(2*n) - ((k-.5)/n)*ate)/n;
    if (k === selected) {
      selectedGain = g;
      selectedToc = sum/k-ate;
      selectedTrueGain = trueSum/n;
    }
  }
  return { gain, toc, ate, qini, autoc, selectedGain, selectedToc, selectedTrueGain };
}
