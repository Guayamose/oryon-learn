import { RUNS, FLOOR } from './data';

/** Curva media de las semillas de una anchura y un horizonte: x = log10 C (FLOPs, proxy 6ND), y = pérdida. */
export interface Run { w: number; n: number; steps: number; x: number[]; y: number[] }
export interface Winner { x: number; loss: number; run: Run; fraction: number; flanked: boolean }

export const runs: Run[] = RUNS.map(([w, n, steps, x, y]) => ({ w, n, steps, x, y }));
export const floor = FLOOR;
export const widths = [...new Set(runs.map((r) => r.w))].sort((a, b) => a - b);

/** Interpolación lineal en log C dentro del soporte; fuera devuelve null (nunca extrapola). */
export function interp(r: Run, x: number): number | null {
  const xs = r.x;
  if (x < xs[0] || x > xs[xs.length - 1]) return null;
  let i = 1;
  while (i < xs.length - 1 && xs[i] < x) i++;
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1] || 1);
  return r.y[i - 1] + t * (r.y[i] - r.y[i - 1]);
}

/** Envolvente observada en x = log10 C entre las anchuras disponibles (al menos dos tamaños candidatos). */
export function winnerAt(x: number, avail: number[]): Winner | null {
  let best: Winner | null = null;
  const sizes = new Set<number>();
  for (const r of runs) {
    if (!avail.includes(r.w)) continue;
    const l = interp(r, x);
    if (l === null) continue;
    sizes.add(r.n);
    if (!best || l < best.loss || (l === best.loss && r.n < best.run.n)) {
      best = { x, loss: l, run: r, fraction: 10 ** (x - r.x[r.x.length - 1]), flanked: false };
    }
  }
  if (!best || sizes.size < 2) return null;
  best.flanked = Math.min(...sizes) < best.run.n && best.run.n < Math.max(...sizes);
  return best;
}

/** Rango diseñado de presupuestos finales, el mismo que usa el laboratorio: 1e9 a 3.2e10 FLOPs. */
export const X0 = 9;
export const X1 = Math.log10(3.2e10);

/** La misma regla que el laboratorio: mayor tramo contiguo con ganador flanqueado; recta por mínimos cuadrados. */
export function analyse(avail: number[], samples = 300) {
  const pts = Array.from({ length: samples }, (_, i) => winnerAt(X0 + ((X1 - X0) * i) / (samples - 1), avail));
  let span: number[] = [];
  let cur: number[] = [];
  pts.forEach((p, i) => {
    if (p && p.flanked) cur.push(i);
    else { if (cur.length > span.length) span = cur; cur = []; }
  });
  if (cur.length > span.length) span = cur;
  const sel = span.map((i) => pts[i]!);
  let a = NaN, k = NaN;
  if (sel.length >= 2) {
    const xs = sel.map((p) => p.x), ys = sel.map((p) => Math.log10(p.run.n));
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
    let sxy = 0, sxx = 0;
    xs.forEach((v, i) => { sxy += (v - mx) * (ys[i] - my); sxx += (v - mx) ** 2; });
    a = sxx > 0 ? sxy / sxx : NaN;
    k = my - a * mx;
  }
  const decades = sel.length ? sel[sel.length - 1].x - sel[0].x : 0;
  const sizes = new Set(sel.map((p) => p.run.w)).size;
  return { pts, sel, a, k, decades, sizes };
}
