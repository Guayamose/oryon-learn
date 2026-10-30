/*
  Utilidades compartidas por los interactivos de m07-l01 (entropía de Shannon).
  Entropía con la convención 0 log 0 = 0, unidades (bits, nats, hartleys), código de Huffman para el árbol óptimo,
  mejor partición por mitades de probabilidad y redistribución de masa al arrastrar una probabilidad.
*/

/** coordenada SVG redondeada a centésimas: servidor y navegador coinciden y no hay avisos de hidratación */
export const r2 = (x: number) => Math.round(x * 100) / 100;

export type Unit = 'bits' | 'nats' | 'hartleys';

/** factor de conversión desde bits hasta cada unidad (1 bit = ln 2 nats = log10 2 hartleys) */
export const UNIT_FACTOR: Record<Unit, number> = { bits: 1, nats: Math.LN2, hartleys: Math.LOG10E * Math.LN2 };
export const UNIT_NAME: Record<Unit, string> = { bits: 'bits', nats: 'nats', hartleys: 'hartleys' };

/** −x log₂ x con 0 log 0 = 0 */
export const xlog2x = (x: number) => (x > 0 ? -x * Math.log2(x) : 0);

/** entropía en bits de un vector de masas (no hace falta que esté normalizado a 1 salvo que se quiera H) */
export function entropyBits(p: number[]): number {
  let h = 0;
  for (const x of p) h += xlog2x(x);
  return h;
}

/** entropía binaria en bits */
export const h2 = (p: number) => xlog2x(p) + xlog2x(1 - p);

/** entropía conjunta, de las filas (marginal de X) y de las columnas (marginal de Y) de una tabla */
export function tableStats(t: number[][]) {
  const n = t.length;
  const m = t[0].length;
  const px = t.map((row) => row.reduce((a, b) => a + b, 0));
  const py = Array.from({ length: m }, (_, j) => t.reduce((a, row) => a + row[j], 0));
  const HXY = entropyBits(t.flat());
  const HX = entropyBits(px);
  const HY = entropyBits(py);
  // H(Y | X = x) para cada fila con masa positiva
  const HYgx = t.map((row, i) => (px[i] > 1e-12 ? entropyBits(row.map((v) => v / px[i])) : NaN));
  const HYgX = HXY - HX;
  const HXgY = HXY - HY;
  return { n, m, px, py, HXY, HX, HY, HYgx, HYgX, HXgY, I: HY - HYgX };
}

/** profundidades de las hojas de un árbol de Huffman para las probabilidades dadas */
export function huffmanDepths(p: number[]): number[] {
  const n = p.length;
  if (n <= 1) return [0];
  type Item = { w: number; id: number; leaves: number[] };
  let items: Item[] = p.map((w, i) => ({ w, id: i, leaves: [i] }));
  const depth = new Array(n).fill(0);
  let next = n;
  while (items.length > 1) {
    items.sort((a, b) => a.w - b.w || a.id - b.id);
    const [a, b] = items;
    for (const l of [...a.leaves, ...b.leaves]) depth[l] += 1;
    items = [...items.slice(2), { w: a.w + b.w, id: next++, leaves: [...a.leaves, ...b.leaves] }];
  }
  return depth;
}

/** subconjunto de `objs` cuya masa se acerca más a la mitad de la de `objs` (fuerza bruta, como mucho 2^8) */
export function bestHalfSplit(objs: number[], p: number[]): number[] {
  const total = objs.reduce((a, i) => a + p[i], 0);
  let best: number[] = [objs[0]];
  let bestGap = Infinity;
  const k = objs.length;
  for (let mask = 1; mask < (1 << k) - 1; mask++) {
    let s = 0;
    for (let b = 0; b < k; b++) if (mask & (1 << b)) s += p[objs[b]];
    const gap = Math.abs(s - total / 2);
    if (gap < bestGap - 1e-12) {
      bestGap = gap;
      best = objs.filter((_, b) => mask & (1 << b));
    }
  }
  return best;
}

/**
 * Redistribuye una distribución al fijar la masa del elemento i en `target`: el resto se reescala de forma
 * proporcional a partir de la distribución de partida `base`. El elemento arrastrado se queda donde está el puntero.
 */
export function redistribute(base: number[], i: number, target: number, floor = 0): number[] {
  const t = Math.min(1 - floor, Math.max(floor, target));
  const rest = base.reduce((a, v, j) => (j === i ? a : a + v), 0);
  const out = base.map((v, j) => {
    if (j === i) return t;
    if (rest > 1e-12) return (v * (1 - t)) / rest;
    return (1 - t) / (base.length - 1);
  });
  return out;
}

/** matriz como vector plano y vuelta, para redistribuir una tabla conjunta */
export const flat = (t: number[][]) => t.flat();
export const unflat = (v: number[], cols: number): number[][] => {
  const out: number[][] = [];
  for (let i = 0; i < v.length; i += cols) out.push(v.slice(i, i + cols));
  return out;
};

/** número con `d` decimales y signo menos tipográfico */
export const f2 = (x: number, d = 2) => {
  if (!Number.isFinite(x)) return 'n/d';
  const r = Number(x.toFixed(d));
  return (Math.abs(r) < 0.5 * 10 ** -d ? 0 : r).toFixed(d).replace('-', '−');
};
