/* PROVISIONAL: se sustituye por la salida de la celda del laboratorio. */
export interface HistSet {
  pos: number[];
  same: number[];
  diff: number[];
  fracSame: number;
}
export const HIST_BINS = 40;
export const HIST_N = 5000;
export const HIST_TAUS = [0.05, 0.1, 0.2, 0.5, 1.0];
const flat = Array.from({ length: HIST_BINS }, () => 1 / HIST_BINS);
export const HISTS: Record<number, HistSet> = Object.fromEntries(HIST_TAUS.map((t) => [t, { pos: flat, same: flat, diff: flat, fracSame: 0.1 }]));
