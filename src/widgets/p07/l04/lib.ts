import { exactScore, learnedScore, type Point } from '@/widgets/p07/l01/model';

/*
  Integradores de la EDO de flujo de probabilidad para la mezcla de p07-l01
  (cuatro centros, varianza 0.09, abar(t) = exp(-8t), final en t = 0.002).
  Coordenadas: y = x / sqrt(abar), s = sqrt((1 - abar) / abar), dy/ds = eps(x, t).
  Es el mismo código que la celda «El campo exacto y los integradores» de la lección.
*/

export type Method = 'euler' | 'heun' | 'ddim' | 'dpm';
export type Field = 'exact' | 'learned';
export type Grid = 'time' | 'karras';
export type { Point };

export const tEnd = .002;
export const alpha = (t: number) => Math.exp(-8 * t);
export const sigma = (t: number) => Math.sqrt((1 - alpha(t)) / alpha(t));
export const time = (s: number) => Math.log1p(s * s) / 8;
const add = (x: Point, y: Point, k: number): Point => [x[0] + k * y[0], x[1] + k * y[1]];
const mul = (x: Point, k: number): Point => [x[0] * k, x[1] * k];

/** Niveles s_0 > s_1 > ... > s_n: uniformes en t o uniformes en s^(1/7) (Karras, rho = 7). */
export function levels(grid: Grid, n: number): number[] {
  const hi = Math.pow(sigma(1), 1 / 7), lo = Math.pow(sigma(tEnd), 1 / 7);
  return Array.from({ length: n + 1 }, (_, i) =>
    grid === 'time' ? sigma(1 - (1 - tEnd) * i / n) : Math.pow(hi + (lo - hi) * i / n, 7));
}

export function run(method: Method, field: Field, grid: Grid, n: number, start: Point): { path: Point[]; nfe: number } {
  const score = field === 'exact' ? exactScore : learnedScore;
  const sig = levels(grid, n);
  const eps = (x: Point, t: number): Point => mul(score(x, t), -Math.sqrt(1 - alpha(t)));
  let x: Point = [start[0], start[1]];
  const path: Point[] = [x];
  let nfe = 0;
  for (let i = 0; i < n; i++) {
    const s = sig[i], q = sig[i + 1], t = time(s), u = time(q);
    const at = Math.sqrt(alpha(t)), au = Math.sqrt(alpha(u));
    const e = eps(x, t); nfe++;
    if (method === 'ddim') {
      const x0 = mul(add(x, e, -Math.sqrt(1 - alpha(t))), 1 / at);
      x = add(mul(x0, au), e, Math.sqrt(1 - alpha(u)));
    } else if (method === 'dpm') {
      const h = Math.log(s / q), tm = time(Math.sqrt(s * q)), am = Math.sqrt(alpha(tm));
      const mid = add(mul(x, am / at), e, -Math.sqrt(1 - alpha(tm)) * Math.expm1(h / 2));
      const em = eps(mid, tm); nfe++;
      x = add(mul(x, au / at), em, -Math.sqrt(1 - alpha(u)) * Math.expm1(h));
    } else {
      const y = mul(x, 1 / at), predictor = add(y, e, q - s);
      if (method === 'heun') {
        const e2 = eps(mul(predictor, au), u); nfe++;
        x = mul(add(y, add(e, e2, 1), (q - s) / 2), au);
      } else x = mul(predictor, au);
    }
    path.push(x);
  }
  return { path, nfe };
}
