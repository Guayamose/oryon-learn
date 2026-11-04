/*
  Modelo y cálculos del interactivo «Inútiles por separado, decisivas juntas» (m11-l23).
  Modelo explícito: cuatro grupos gaussianos en (x1, x2) con centros (±1, ±1) y desviación s. La clase es el XOR de los
  signos: y = 1 si x1 y x2 tienen signo distinto. El parámetro τ desequilibra los pesos de los grupos para que x1 (y solo x1)
  lleve algo de señal marginal: w(+,−) = w(−,−) = (1 + τ)/4 y w(−,+) = w(+,+) = (1 − τ)/4. Con τ = 0 las dos variables son
  marginalmente independientes de la clase. x3 es ruido puro N(0, 1 + s²), con la misma escala que x1 y x2.
  Árbol: CART con impureza de Gini, profundidad máxima 5 y al menos 8 ejemplos por hoja, entrenado con la muestra y
  evaluado en 2000 ejemplos nuevos del mismo modelo.
*/
import { makeRng, mean, miClass } from './lib';

export interface XorData {
  cols: Float64Array[]; // x1, x2, x3
  y: Int8Array;
}

export function sampleXor(n: number, s: number, tau: number, seed: number): XorData {
  const g = makeRng(seed);
  const x1 = new Float64Array(n);
  const x2 = new Float64Array(n);
  const x3 = new Float64Array(n);
  const y = new Int8Array(n);
  const w = [(1 + tau) / 4, (1 - tau) / 4, (1 - tau) / 4, (1 + tau) / 4]; // (+,−), (−,+), (+,+), (−,−)
  const cx = [1, -1, 1, -1];
  const cy = [-1, 1, 1, -1];
  const sdNoise = Math.sqrt(1 + s * s);
  for (let i = 0; i < n; i++) {
    const u = g.uniform();
    const c = u < w[0] ? 0 : u < w[0] + w[1] ? 1 : u < w[0] + w[1] + w[2] ? 2 : 3;
    x1[i] = cx[c] + s * g.normal();
    x2[i] = cy[c] + s * g.normal();
    x3[i] = sdNoise * g.normal();
    y[i] = c < 2 ? 1 : 0;
  }
  return { cols: [x1, x2, x3], y };
}

/* ------------------------------------------------------------------ */
/* Filtros univariantes                                                */
/* ------------------------------------------------------------------ */

/** Correlación de Pearson entre una variable y la etiqueta (punto-biserial). */
export function corr(x: ArrayLike<number>, y: ArrayLike<number>): number {
  const n = x.length;
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

/** F de ANOVA de un factor con dos grupos: F = r²(n − 2)/(1 − r²). */
export function anovaF(r: number, n: number): number {
  return (r * r * (n - 2)) / Math.max(1e-12, 1 - r * r);
}

export interface Scores {
  r: number[];
  F: number[];
  mi: number[];
  miPair: number;
}

export function scoresOf(d: XorData): Scores {
  const n = d.y.length;
  const r = d.cols.map((c) => Math.abs(corr(c, d.y)));
  const F = r.map((v) => anovaF(v, n));
  const mi = d.cols.map((c) => miClass([c], d.y, 3));
  const miPair = miClass([d.cols[0], d.cols[1]], d.y, 3);
  return { r, F, mi, miPair };
}

/* ------------------------------------------------------------------ */
/* Árbol CART                                                          */
/* ------------------------------------------------------------------ */

type Node = { leaf: true; label: number } | { leaf: false; v: number; t: number; left: Node; right: Node };

const gini = (n1: number, n: number) => (n === 0 ? 0 : 2 * (n1 / n) * (1 - n1 / n));

function grow(cols: Float64Array[], y: Int8Array, idx: number[], vars: number[], depth: number, maxDepth: number, minLeaf: number): Node {
  let n1 = 0;
  for (const i of idx) n1 += y[i];
  const majority = n1 * 2 >= idx.length ? 1 : 0;
  if (depth >= maxDepth || n1 === 0 || n1 === idx.length || idx.length < 2 * minLeaf) return { leaf: true, label: majority };
  const parent = gini(n1, idx.length);
  let bestGain = 1e-9;
  let bv = -1;
  let bt = 0;
  for (const v of vars) {
    const col = cols[v];
    const ord = [...idx].sort((a, b) => col[a] - col[b]);
    let l1 = 0;
    for (let q = 0; q < ord.length - 1; q++) {
      l1 += y[ord[q]];
      const nl = q + 1;
      const nr = ord.length - nl;
      if (nl < minLeaf || nr < minLeaf || col[ord[q]] === col[ord[q + 1]]) continue;
      const g = parent - (nl / ord.length) * gini(l1, nl) - (nr / ord.length) * gini(n1 - l1, nr);
      if (g > bestGain) {
        bestGain = g;
        bv = v;
        bt = (col[ord[q]] + col[ord[q + 1]]) / 2;
      }
    }
  }
  if (bv < 0) return { leaf: true, label: majority };
  const L = idx.filter((i) => cols[bv][i] <= bt);
  const R = idx.filter((i) => cols[bv][i] > bt);
  return { leaf: false, v: bv, t: bt, left: grow(cols, y, L, vars, depth + 1, maxDepth, minLeaf), right: grow(cols, y, R, vars, depth + 1, maxDepth, minLeaf) };
}

export function fitTree(d: XorData, vars: number[]): (x: ArrayLike<number>) => number {
  if (!vars.length) {
    let n1 = 0;
    for (let i = 0; i < d.y.length; i++) n1 += d.y[i];
    const lab = n1 * 2 >= d.y.length ? 1 : 0;
    return () => lab;
  }
  const root = grow(d.cols, d.y, Array.from({ length: d.y.length }, (_, i) => i), vars, 0, 5, 8);
  return (x) => {
    let nd = root;
    while (!nd.leaf) nd = x[nd.v] <= nd.t ? nd.left : nd.right;
    return nd.label;
  };
}

export function testAccuracy(predict: (x: ArrayLike<number>) => number, s: number, tau: number, seed: number, nTest = 2000): number {
  const t = sampleXor(nTest, s, tau, seed);
  let ok = 0;
  const x = new Float64Array(3);
  for (let i = 0; i < nTest; i++) {
    x[0] = t.cols[0][i];
    x[1] = t.cols[1][i];
    x[2] = t.cols[2][i];
    if (predict(x) === t.y[i]) ok++;
  }
  return ok / nTest;
}
