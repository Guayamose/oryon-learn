/*
  Utilidades compartidas por los interactivos de m05-l13 (tests paramétricos clásicos).
  Reutiliza el marco SVG, las escalas y las funciones especiales ya probadas en m05-l10 y m05-l11 y añade lo propio de esta
  lección: contrastes t (Student, Welch, pareado) sobre muestras simuladas, χ² de tablas de contingencia con simulación
  condicionada a los márgenes, y las estadísticas de una serie AR(1) (t i.i.d., Newey-West y t con ajuste AR(1)).
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';
export {
  panelTitle,
  twoCols,
  minus,
  f2,
  pctf,
  scaleOf,
  invScaleOf,
  logScaleOf,
  linearTicks,
  Frame,
  SvgText,
  linePath,
  histPath,
  phi,
  Phi,
  lgam,
  chi2sf,
  chi2pdf,
  betaInc,
  gammaSample,
  chi2Sample,
} from '@/widgets/m05/l11/lib';
export type { Scale, Tick, Margin, Gen } from '@/widgets/m05/l11/lib';
export { PhiInv, tSf, tUpper, pfmt } from '@/widgets/m05/l10/lib';

import { Phi } from '@/widgets/m05/l11/lib';
import { PhiInv, tSf } from '@/widgets/m05/l10/lib';

/** Valor p bilateral de un estadístico t con df grados de libertad. */
export const tTwoSided = (t: number, df: number) => (Number.isFinite(t) ? Math.min(1, 2 * tSf(Math.abs(t), df)) : 1);

/** Valor p como texto (notación científica para los muy pequeños). */
export function pText(p: number): string {
  if (!Number.isFinite(p)) return 'no definido';
  if (p >= 0.1) return p.toFixed(2);
  if (p >= 0.001) return p.toFixed(3);
  if (p >= 1e-10) {
    const e = Math.floor(Math.log10(p));
    return `${(p / 10 ** e).toFixed(1)}·10${superscript(e)}`;
  }
  return '< 10⁻¹⁰';
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const superscript = (e: number) => String(e).split('').map((c) => SUP[c] ?? c).join('');

/* ------------------------------------------------------------------ */
/* Estadísticos t sobre muestras                                       */
/* ------------------------------------------------------------------ */

export function meanOf(x: ArrayLike<number>, from = 0, to = x.length): number {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i];
  return s / (to - from);
}

/** Varianza muestral (divisor n − 1). */
export function varOf(x: ArrayLike<number>, from = 0, to = x.length): number {
  const m = meanOf(x, from, to);
  let s = 0;
  for (let i = from; i < to; i++) s += (x[i] - m) * (x[i] - m);
  return s / (to - from - 1);
}

export interface TwoSample {
  diff: number;
  tStudent: number;
  dfStudent: number;
  tWelch: number;
  dfWelch: number;
  pStudent: number;
  pWelch: number;
  /** Error estándar de Student (varianza común) y de Welch. */
  seStudent: number;
  seWelch: number;
}

/** Student y Welch sobre dos muestras contiguas [0, n1) y [n1, n1 + n2) de un mismo vector. */
export function twoSample(z: ArrayLike<number>, n1: number, n2: number): TwoSample {
  const m1 = meanOf(z, 0, n1);
  const m2 = meanOf(z, n1, n1 + n2);
  const v1 = varOf(z, 0, n1);
  const v2 = varOf(z, n1, n1 + n2);
  const diff = m1 - m2;
  const dfS = n1 + n2 - 2;
  const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / dfS;
  const seS = Math.sqrt(sp2 * (1 / n1 + 1 / n2));
  const a = v1 / n1;
  const b = v2 / n2;
  const seW = Math.sqrt(a + b);
  const dfW = (a + b) ** 2 / ((a * a) / (n1 - 1) + (b * b) / (n2 - 1));
  const tS = diff / seS;
  const tW = diff / seW;
  return { diff, tStudent: tS, dfStudent: dfS, tWelch: tW, dfWelch: dfW, pStudent: tTwoSided(tS, dfS), pWelch: tTwoSided(tW, dfW), seStudent: seS, seWelch: seW };
}

/** Cociente entre el error estándar real de la diferencia y el que supone Student (esperado), para σ₁, σ₂, n₁, n₂. */
export function studentSeRatio(n1: number, n2: number, s1: number, s2: number): number {
  const real = s1 * s1 / n1 + s2 * s2 / n2;
  const sp2 = ((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (n1 + n2 - 2);
  return Math.sqrt(real / (sp2 * (1 / n1 + 1 / n2)));
}

/** Grados de libertad de Welch-Satterthwaite con las varianzas verdaderas. */
export function welchDf(n1: number, n2: number, s1: number, s2: number): number {
  const a = (s1 * s1) / n1;
  const b = (s2 * s2) / n2;
  return (a + b) ** 2 / ((a * a) / (n1 - 1) + (b * b) / (n2 - 1));
}

/* ------------------------------------------------------------------ */
/* Tablas de contingencia                                              */
/* ------------------------------------------------------------------ */

export interface Contingency {
  r: number;
  c: number;
  total: number;
  rowSum: number[];
  colSum: number[];
  /** Esperados bajo independencia, fila a fila. */
  E: number[][];
  chi2: number;
  g: number;
  df: number;
  cramerV: number;
}

export function analyseTable(O: number[][]): Contingency {
  const r = O.length;
  const c = O[0].length;
  const rowSum = O.map((row) => row.reduce((a, b) => a + b, 0));
  const colSum = Array.from({ length: c }, (_, j) => O.reduce((a, row) => a + row[j], 0));
  const total = rowSum.reduce((a, b) => a + b, 0);
  const E = O.map((_, i) => colSum.map((cs) => (total > 0 ? (rowSum[i] * cs) / total : 0)));
  let chi2 = 0;
  let g = 0;
  for (let i = 0; i < r; i++)
    for (let j = 0; j < c; j++) {
      if (E[i][j] > 0) chi2 += (O[i][j] - E[i][j]) ** 2 / E[i][j];
      if (O[i][j] > 0 && E[i][j] > 0) g += 2 * O[i][j] * Math.log(O[i][j] / E[i][j]);
    }
  const rows = rowSum.filter((v) => v > 0).length;
  const cols = colSum.filter((v) => v > 0).length;
  const df = Math.max(0, (rows - 1) * (cols - 1));
  const k = Math.min(rows, cols) - 1;
  const cramerV = total > 0 && k > 0 ? Math.sqrt(chi2 / (total * k)) : 0;
  return { r, c, total, rowSum, colSum, E, chi2, g, df, cramerV };
}

/** Residuos de Pearson (O − E)/√E y ajustados (O − E)/√(E(1 − fila/N)(1 − columna/N)). */
export function residuals(O: number[][], t: Contingency) {
  const pearson = O.map((row, i) => row.map((o, j) => (t.E[i][j] > 0 ? (o - t.E[i][j]) / Math.sqrt(t.E[i][j]) : 0)));
  const adjusted = O.map((row, i) =>
    row.map((o, j) => {
      const e = t.E[i][j];
      const den = e * (1 - t.rowSum[i] / t.total) * (1 - t.colSum[j] / t.total);
      return e > 0 && den > 0 ? (o - e) / Math.sqrt(den) : 0;
    }),
  );
  return { pearson, adjusted };
}

/**
  Distribución nula de χ² por permutación de las columnas entre las unidades, que conserva los márgenes (test condicional).
  Devuelve los valores simulados del estadístico.
*/
export function permuteChi2(O: number[][], B: number, seed: number, g: { uniform: () => number }): Float64Array {
  const r = O.length;
  const c = O[0].length;
  const rowSum = O.map((row) => row.reduce((a, b) => a + b, 0));
  const colSum = Array.from({ length: c }, (_, j) => O.reduce((a, row) => a + row[j], 0));
  const N = rowSum.reduce((a, b) => a + b, 0);
  const out = new Float64Array(B);
  if (N === 0) return out;
  const rowOf = new Uint8Array(N);
  let p = 0;
  for (let i = 0; i < r; i++) for (let k = 0; k < rowSum[i]; k++) rowOf[p++] = i;
  const col = new Uint8Array(N);
  p = 0;
  for (let j = 0; j < c; j++) for (let k = 0; k < colSum[j]; k++) col[p++] = j;
  const Eflat = new Float64Array(r * c);
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) Eflat[i * c + j] = (rowSum[i] * colSum[j]) / N;
  const cnt = new Float64Array(r * c);
  void seed;
  for (let b = 0; b < B; b++) {
    for (let k = N - 1; k > 0; k--) {
      const u = Math.floor(g.uniform() * (k + 1));
      const tmp = col[k];
      col[k] = col[u];
      col[u] = tmp;
    }
    cnt.fill(0);
    for (let k = 0; k < N; k++) cnt[rowOf[k] * c + col[k]]++;
    let x = 0;
    for (let q = 0; q < r * c; q++) if (Eflat[q] > 0) x += (cnt[q] - Eflat[q]) ** 2 / Eflat[q];
    out[b] = x;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Series AR(1) y errores estándar robustos                            */
/* ------------------------------------------------------------------ */

/** Serie AR(1) estacionaria de media cero con coeficiente phi y ruido N(0, 1) (el primer valor sale de la ley estacionaria). */
export function ar1Series(n: number, phi: number, g: { normal: () => number }, out?: Float64Array): Float64Array {
  const x = out && out.length === n ? out : new Float64Array(n);
  const sd0 = 1 / Math.sqrt(1 - phi * phi);
  let prev = g.normal() * sd0;
  for (let t = 0; t < n; t++) {
    prev = phi * prev + g.normal();
    x[t] = prev;
  }
  return x;
}

export interface SerialTests {
  tIid: number;
  tNw: number;
  tAr: number;
}

/** Tres estadísticos t de H0: media = 0 para una serie: errores estándar i.i.d., Newey-West (Bartlett) y ajuste AR(1). */
export function serialTests(x: Float64Array, lag: number): SerialTests {
  const n = x.length;
  const m = meanOf(x);
  let s0 = 0;
  for (let i = 0; i < n; i++) s0 += (x[i] - m) * (x[i] - m);
  const s2 = s0 / (n - 1);
  const tIid = m / Math.sqrt(s2 / n);
  let lrv = s0 / n;
  for (let l = 1; l <= lag; l++) {
    let c = 0;
    for (let i = l; i < n; i++) c += (x[i] - m) * (x[i - l] - m);
    lrv += (2 * (1 - l / (lag + 1)) * c) / n;
  }
  const tNw = m / Math.sqrt(Math.max(lrv, 1e-12) / n);
  let c1 = 0;
  for (let i = 1; i < n; i++) c1 += (x[i] - m) * (x[i - 1] - m);
  const ph = Math.max(-0.95, Math.min(0.95, c1 / s0));
  const tAr = m / Math.sqrt((s2 * (1 + ph)) / (1 - ph) / n);
  return { tIid, tNw, tAr };
}

/** Retardo de Newey-West «de manual»: ⌊4 (n/100)^(2/9)⌋. */
export const nwLag = (n: number) => Math.max(1, Math.floor(4 * (n / 100) ** (2 / 9)));

/** Tamaño asintótico del t i.i.d. con una serie AR(1): 2(1 − Φ(1.96/√((1 + φ)/(1 − φ)))). */
export function ar1AsymptoticSize(phi: number, alpha = 0.05): number {
  const lam = (1 + phi) / (1 - phi);
  return 2 * (1 - Phi(PhiInv(1 - alpha / 2) / Math.sqrt(lam)));
}

/* ------------------------------------------------------------------ */
/* Kappa de Cohen con dos anotadores de exactitud simétrica            */
/* ------------------------------------------------------------------ */

export interface KappaModel {
  po: number;
  pe: number;
  kappa: number;
  /** Marginal de la clase positiva de cada anotador. */
  marg: number;
  /** Tabla 2×2 esperada [[++, +−], [−+, −−]] como proporciones. */
  table: number[][];
}

/**
  Dos anotadores independientes dada la clase verdadera, ambos con exactitud a, y prevalencia π de la clase positiva.
  Acuerdo observado po = a² + (1 − a)², constante en π; el acuerdo por azar pe depende de la marginal.
*/
export function kappaModel(pi: number, a: number): KappaModel {
  const marg = pi * a + (1 - pi) * (1 - a);
  const pp = pi * a * a + (1 - pi) * (1 - a) * (1 - a);
  const nn = pi * (1 - a) * (1 - a) + (1 - pi) * a * a;
  const pn = pi * a * (1 - a) + (1 - pi) * (1 - a) * a;
  const po = pp + nn;
  const pe = marg * marg + (1 - marg) * (1 - marg);
  return { po, pe, kappa: (po - pe) / (1 - pe), marg, table: [[pp, pn], [pn, nn]] };
}
