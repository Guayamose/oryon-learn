/*
  Utilidades compartidas por los interactivos de m04-l07 (vectores aleatorios, medidas producto e independencia).
  Tablas conjuntas discretas (marginales, producto de marginales, información mutua, proyección de Sinkhorn sobre
  marginales dadas), valores singulares de matrices pequeñas, momentos de leyes con cola pesada y flujos de números
  pseudoaleatorios con semilla (mulberry32) para estudiar cuándo dos flujos son de verdad independientes.
*/
import type { CSSProperties } from 'react';
import { rng } from '@/widgets/kit';

export { num, r2, useWidth, useNarrow } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato y estilos                                                   */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin «−0». */
export function fx(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Potencia de 10 con exponente tipográfico: 3 → «10³». */
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export const sup = (k: number) => [...String(k)].map((c) => SUP[c] ?? c).join('');

/** Probabilidad pequeña legible: 3.2e-7 → «3.2·10⁻⁷». */
export function sci(x: number, digits = 1): string {
  if (!(x > 0)) return '0';
  if (x >= 0.01) return fx(x, 3);
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return `${m.toFixed(digits)}·10${sup(e)}`;
}

export const svgText: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11.5,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums',
};

export const svgHalo: CSSProperties = {
  ...svgText,
  paintOrder: 'stroke',
  stroke: 'var(--viz-surface)',
  strokeWidth: 3,
  strokeLinejoin: 'round',
};

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.1rem 0.25rem',
};

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/* ------------------------------------------------------------------ */
/* Tablas conjuntas discretas                                          */
/* ------------------------------------------------------------------ */

export type Grid = number[][];

export const zeros = (r: number, c: number): Grid => Array.from({ length: r }, () => new Array(c).fill(0));
export const total = (g: Grid) => g.reduce((s, row) => s + row.reduce((a, b) => a + b, 0), 0);
export const normalize = (g: Grid): Grid => {
  const t = total(g);
  return t > 0 ? g.map((row) => row.map((v) => v / t)) : g;
};
/** Marginal de las filas (suma sobre columnas) y de las columnas (suma sobre filas). */
export const rowSums = (g: Grid) => g.map((row) => row.reduce((a, b) => a + b, 0));
export const colSums = (g: Grid) => g[0].map((_, j) => g.reduce((s, row) => s + row[j], 0));

/** Producto exterior de las marginales: la ley producto con las mismas marginales que g. */
export function productOf(g: Grid): Grid {
  const r = rowSums(g);
  const c = colSums(g);
  return r.map((a) => c.map((b) => a * b));
}

/** Información mutua en bits: KL(P ‖ P_X ⊗ P_Y). Cero si y solo si hay independencia. */
export function mutualInfoBits(g: Grid): number {
  const pr = productOf(g);
  let s = 0;
  for (let i = 0; i < g.length; i++) for (let j = 0; j < g[0].length; j++) if (g[i][j] > 1e-15) s += g[i][j] * Math.log2(g[i][j] / pr[i][j]);
  return Math.max(0, s);
}

/** Distancia en variación total a la ley producto de las marginales. */
export function tvToProduct(g: Grid): number {
  const pr = productOf(g);
  let s = 0;
  for (let i = 0; i < g.length; i++) for (let j = 0; j < g[0].length; j++) s += Math.abs(g[i][j] - pr[i][j]);
  return s / 2;
}

/** Correlación de Pearson de las posiciones (i, j) bajo la tabla g (las filas son «y», las columnas «x»). */
export function posCorr(g: Grid): number {
  const r = rowSums(g);
  const c = colSums(g);
  const mean = (v: number[]) => v.reduce((s, p, k) => s + p * k, 0);
  const mx = mean(c);
  const my = mean(r);
  let vx = 0;
  let vy = 0;
  let cxy = 0;
  c.forEach((p, k) => (vx += p * (k - mx) ** 2));
  r.forEach((p, k) => (vy += p * (k - my) ** 2));
  for (let i = 0; i < g.length; i++) for (let j = 0; j < g[0].length; j++) cxy += g[i][j] * (j - mx) * (i - my);
  return vx > 1e-12 && vy > 1e-12 ? cxy / Math.sqrt(vx * vy) : 0;
}

/**
 * Ajuste proporcional iterativo (Sinkhorn): escala filas y columnas de w ≥ 0 hasta que sus marginales sean r y c.
 * Devuelve la tabla y el mayor error de marginales; si el soporte de w no admite esas marginales, el error no baja.
 */
export function sinkhorn(w: Grid, r: number[], c: number[], iters = 300): { p: Grid; err: number } {
  const R = w.length;
  const C = w[0].length;
  let p = w.map((row) => row.slice());
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < R; i++) {
      const s = p[i].reduce((a, b) => a + b, 0);
      const f = s > 1e-300 ? r[i] / s : 0;
      for (let j = 0; j < C; j++) p[i][j] *= f;
    }
    for (let j = 0; j < C; j++) {
      let s = 0;
      for (let i = 0; i < R; i++) s += p[i][j];
      const f = s > 1e-300 ? c[j] / s : 0;
      for (let i = 0; i < R; i++) p[i][j] *= f;
    }
  }
  // un último reajuste de filas deja el error en las columnas, que es el que se mide
  const rs = rowSums(p);
  const cs = colSums(p);
  let err = 0;
  for (let i = 0; i < R; i++) err = Math.max(err, Math.abs(rs[i] - r[i]));
  for (let j = 0; j < C; j++) err = Math.max(err, Math.abs(cs[j] - c[j]));
  p = p.map((row) => row.slice());
  return { p, err };
}

/* ------------------------------------------------------------------ */
/* Valores singulares de matrices pequeñas                             */
/* ------------------------------------------------------------------ */

/** Autovalores de una matriz simétrica pequeña por el método de Jacobi, ordenados de mayor a menor. */
function symEigenvalues(S: number[][]): number[] {
  const n = S.length;
  const A = S.map((row) => row.slice());
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
      }
    }
  }
  return A.map((row, i) => row[i]).sort((a, b) => b - a);
}

/** Valores singulares de una matriz (de mayor a menor). */
export function singularValues(g: Grid): number[] {
  const R = g.length;
  const C = g[0].length;
  const S: number[][] = Array.from({ length: C }, (_, a) => Array.from({ length: C }, (_, b) => g.reduce((s, row) => s + row[a] * row[b], 0)));
  const ev = symEigenvalues(S);
  void R;
  return ev.map((v) => Math.sqrt(Math.max(0, v)));
}

/** Mayor valor absoluto de un menor 2×2 p_ij p_kl − p_il p_kj (cero si y solo si el rango es uno). */
export function maxMinor(g: Grid): number {
  let m = 0;
  const R = g.length;
  const C = g[0].length;
  for (let i = 0; i < R; i++)
    for (let k = i + 1; k < R; k++)
      for (let j = 0; j < C; j++)
        for (let l = j + 1; l < C; l++) m = Math.max(m, Math.abs(g[i][j] * g[k][l] - g[i][l] * g[k][j]));
  return m;
}

export const frob = (g: Grid) => Math.sqrt(g.reduce((s, row) => s + row.reduce((a, b) => a + b * b, 0), 0));

/* ------------------------------------------------------------------ */
/* Leyes positivas para la fórmula de colas                            */
/* ------------------------------------------------------------------ */

/** Función gamma por la aproximación de Lanczos (suficiente para p en [0.5, 4]). */
export function gamma(z: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const x = z - 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a;
}

export type TailKey = 'exp' | 'unif' | 'pareto' | 'mixed';

export interface PosLaw {
  key: TailKey;
  label: string;
  /** S(t) = P(X > t) */
  S: (t: number) => number;
  /** cuantil de nivel u en (0, 1) */
  Q: (u: number) => number;
  /** E[X^p], con Infinity si no es finita */
  moment: (p: number) => number;
  /** probabilidad del átomo en 0 */
  atom: number;
}

export function posLaw(key: TailKey, alpha = 1.5): PosLaw {
  switch (key) {
    case 'unif':
      return { key, label: 'Uniforme(0, 2)', S: (t) => (t <= 0 ? 1 : t >= 2 ? 0 : 1 - t / 2), Q: (u) => 2 * u, moment: (p) => 2 ** p / (p + 1), atom: 0 };
    case 'pareto':
      return {
        key,
        label: `Pareto(${fx(alpha, 2)})`,
        S: (t) => (t < 1 ? 1 : t ** -alpha),
        Q: (u) => (1 - u) ** (-1 / alpha),
        moment: (p) => (p < alpha ? alpha / (alpha - p) : Infinity),
        atom: 0,
      };
    case 'mixed':
      return { key, label: 'Mixta: átomo en 0 y exponencial', S: (t) => (t < 0 ? 1 : 0.7 * Math.exp(-t)), Q: (u) => (u <= 0.3 ? 0 : -Math.log(1 - (u - 0.3) / 0.7)), moment: (p) => 0.7 * gamma(p + 1), atom: 0.3 };
    default:
      return { key: 'exp', label: 'Exponencial(1)', S: (t) => (t <= 0 ? 1 : Math.exp(-t)), Q: (u) => -Math.log(1 - u), moment: (p) => gamma(p + 1), atom: 0 };
  }
}

/* ------------------------------------------------------------------ */
/* Flujos pseudoaleatorios con semilla                                 */
/* ------------------------------------------------------------------ */

/** Incremento interno de mulberry32: dos semillas separadas por k·STEP dan el mismo flujo desplazado k lugares. */
export const STEP = 0x6d2b79f5;

/** Mezcla de 32 bits (tipo murmur3) para derivar semillas hijas de una semilla y un índice. */
export function hash32(a: number, b: number): number {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export type SeedScheme = 'same' | 'consecutive' | 'overlap' | 'spawn';

/** Semillas (A, B) de los dos procesos para la repetición r y el esquema elegido. */
export function seedPair(scheme: SeedScheme, base: number, r: number): [number, number] {
  const a = hash32(base, r) >>> 0;
  switch (scheme) {
    case 'same':
      return [a, a];
    case 'consecutive':
      return [a, (a + 1) >>> 0];
    case 'overlap':
      return [a, (a + 2 * STEP) >>> 0];
    default:
      return [hash32(base, 2 * r), hash32(base, 2 * r + 1)];
  }
}

export function stream(seed: number, n: number): number[] {
  const g = rng(seed);
  return Array.from({ length: n }, () => g.uniform());
}

export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

/** Estimación de π con m puntos (2m números uniformes): 4 · fracción de puntos dentro del cuarto de círculo. */
export function piHat(u: number[], m: number): number {
  let k = 0;
  for (let i = 0; i < m; i++) if (u[2 * i] ** 2 + u[2 * i + 1] ** 2 < 1) k++;
  return (4 * k) / m;
}
