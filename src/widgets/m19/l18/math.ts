export const STEPS = 1000;
export type Schedule = 'lineal' | 'coseno';
export function schedule(kind: Schedule) {
  const abar = [1];
  const f = (t: number) => Math.cos(((t / STEPS + .008) / 1.008) * Math.PI / 2) ** 2;
  for (let t = 1; t <= STEPS; t++) {
    const beta = kind === 'lineal' ? .0001 + (t - 1) * (.02 - .0001) / (STEPS - 1) : Math.min(.999, 1 - f(t) / f(t - 1));
    abar.push(abar[t - 1] * (1 - beta));
  }
  return abar;
}
export function logsnr(a: number) { return Math.log(a / (1 - a)); }
export function sigmoid(x: number) { return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)); }
