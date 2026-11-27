export type Format = 'e4m3' | 'e5m2';
/** Magnitudes finitas positivas y cero en orden de sus patrones de bits. */
export function grid(format: Format): number[] {
  const mb = format === 'e4m3' ? 3 : 2;
  const bias = format === 'e4m3' ? 7 : 15;
  const last = format === 'e4m3' ? 126 : 123;
  return Array.from({length:last+1},(_,bits) => {
    const e = bits >> mb, m = bits % (1 << mb);
    return e === 0 ? m/(1 << mb)*2**(1-bias) : (1+m/(1 << mb))*2**(e-bias);
  });
}
/** Vecino más cercano, empate al patrón par y saturación finita. */
export function quantize(x: number, values: number[]): number {
  const a = Math.abs(x);
  let lo=0, hi=values.length-1;
  while (lo < hi) { const mid = Math.floor((lo+hi)/2); if (values[mid] < a) lo=mid+1; else hi=mid; }
  const upper = lo, lower = Math.max(0,upper-1);
  const dl = a-values[lower], dh = values[upper]-a;
  const index = dh < dl || (dh === dl && upper % 2 === 0) ? upper : lower;
  return Math.sign(x)*values[index];
}
export function qdq(x: number, s: number, values: number[]): number { return s*quantize(x/s,values); }
