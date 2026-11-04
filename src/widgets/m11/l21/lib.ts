import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades de m11-l21 (calibración).
  Todo sale de un modelo explícito que la lección describe y que usan también sus celdas:
  - la log-odds verdadera de cada caso es Z ~ N(MU, S²) y la etiqueta, Y | Z ~ Bern(σ(Z));
  - el modelo reporta p̂ = σ(γ Z + δ): γ = 1 y δ = 0 es el modelo calibrado, γ > 1 sobreconfiado,
    γ < 1 infraconfiado y δ ≠ 0 desplazado. Como p̂ es monótona en Z, E[Y | p̂] = σ(Z) exactamente.
  Las cantidades poblacionales se calculan por cuadratura sobre una rejilla fina de Z.
*/

export const MU = -0.5;
export const S = 1.5;

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const logit = (p: number) => Math.log(p / (1 - p));

/* Colores con significado en toda la lección */
export const C_MODEL = 'var(--viz-1)'; // puntos del diagrama, predicciones del modelo
export const C_GAP = 'var(--viz-8)'; // hueco de calibración, fiabilidad
export const C_RES = 'var(--viz-6)'; // resolución
export const C_UNC = 'var(--ink-3)'; // incertidumbre
export const C_TRUTH = 'var(--ink-2)'; // curva verdadera del modelo
export const C_LOG = 'var(--viz-1)';
export const C_BRIER = 'var(--viz-2)';
export const C_ABS = 'var(--viz-5)';
export const C_01 = 'var(--viz-7)';
export const C_SPH = 'var(--viz-3)';

/* ------------------------------------------------------------------ */
/* Cuadratura de la normal                                              */
/* ------------------------------------------------------------------ */

/** Nodos x y pesos w (suman 1) para E[f(X)] con X ~ N(mu, s²): regla del punto medio en ±8 s. */
export function normalGrid(mu: number, s: number, m = 801) {
  const xs = new Float64Array(m);
  const ws = new Float64Array(m);
  const lo = -8;
  const h = 16 / m;
  let tot = 0;
  for (let i = 0; i < m; i++) {
    const t = lo + (i + 0.5) * h;
    xs[i] = mu + s * t;
    ws[i] = Math.exp(-0.5 * t * t);
    tot += ws[i];
  }
  for (let i = 0; i < m; i++) ws[i] /= tot;
  return { xs, ws };
}

const ZGRID = normalGrid(MU, S);

/** Cantidades poblacionales del modelo p̂ = σ(γ z + δ). */
export function population(gamma: number, delta: number) {
  const { xs, ws } = ZGRID;
  let pi = 0;
  let ce1 = 0;
  let ce2 = 0;
  let varp = 0;
  let logl = 0;
  let brier = 0;
  for (let i = 0; i < xs.length; i++) pi += ws[i] * sigmoid(xs[i]);
  for (let i = 0; i < xs.length; i++) {
    const p = sigmoid(xs[i]);
    const q = sigmoid(gamma * xs[i] + delta);
    ce1 += ws[i] * Math.abs(q - p);
    ce2 += ws[i] * (q - p) ** 2;
    varp += ws[i] * (p - pi) ** 2;
    brier += ws[i] * ((q - p) ** 2 + p * (1 - p));
    const lq = Math.max(1e-300, q);
    const l1q = Math.max(1e-300, 1 - q);
    logl -= ws[i] * (p * Math.log(lq) + (1 - p) * Math.log(l1q));
  }
  return { pi, ce1, ce2, rel: ce2, res: varp, unc: pi * (1 - pi), brier, logl };
}

/**
 * Error de calibración (ℓ1) de la versión agrupada del modelo, en población: lo que estima el ECE con infinitos datos.
 * edges: bordes en el espacio de p̂ (B + 1 valores). Los bins son (e_b, e_{b+1}], el primero cerrado en 0.
 */
export function populationBinned(gamma: number, delta: number, edges: number[]) {
  const { xs, ws } = ZGRID;
  const B = edges.length - 1;
  const w = new Float64Array(B);
  const sq = new Float64Array(B);
  const sp = new Float64Array(B);
  for (let i = 0; i < xs.length; i++) {
    const q = sigmoid(gamma * xs[i] + delta);
    const b = binOf(q, edges);
    w[b] += ws[i];
    sq[b] += ws[i] * q;
    sp[b] += ws[i] * sigmoid(xs[i]);
  }
  let ce = 0;
  for (let b = 0; b < B; b++) if (w[b] > 0) ce += Math.abs(sq[b] - sp[b]);
  return ce;
}

/** Bordes de los cuantiles poblacionales de p̂ = σ(γ Z + δ): monótona en Z, así que son σ(γ q_Z + δ). */
export function populationQuantileEdges(gamma: number, delta: number, B: number) {
  const e = [0];
  for (let b = 1; b < B; b++) e.push(sigmoid(gamma * (MU + S * PhiInv(b / B)) + delta));
  e.push(1);
  return e;
}

/** Φ⁻¹(p), algoritmo de Acklam (error relativo < 1.2e-9). */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ------------------------------------------------------------------ */
/* Muestras y binning                                                   */
/* ------------------------------------------------------------------ */

export interface Sample {
  z: Float64Array;
  y: Uint8Array;
}

/** n casos del modelo: z ~ N(MU, S²), y ~ Bern(σ(z)). Los mismos ruidos para cualquier distorsión. */
export function sampleModel(n: number, seed: number): Sample {
  const R = rng(seed);
  const z = new Float64Array(n);
  const y = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    z[i] = MU + S * R.normal();
    y[i] = R.uniform() < sigmoid(z[i]) ? 1 : 0;
  }
  return { z, y };
}

/** Índice de bin con la convención de sklearn.calibration_curve: searchsorted(edges[1:-1], p, side='left'). */
export function binOf(p: number, edges: number[]) {
  let lo = 0;
  let hi = edges.length - 2; // número de bordes interiores
  // primer índice k en [0, hi] con p <= edges[k + 1]; si no hay, hi
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (p <= edges[mid + 1]) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export const uniformEdges = (B: number) => Array.from({ length: B + 1 }, (_, i) => i / B);

/** Bordes por cuantiles empíricos, con la interpolación lineal de np.percentile. */
export function quantileEdges(sorted: Float64Array, B: number) {
  const n = sorted.length;
  const e: number[] = [];
  for (let b = 0; b <= B; b++) {
    const h = ((n - 1) * b) / B;
    const i = Math.floor(h);
    const f = h - i;
    e.push(i + 1 < n ? sorted[i] + f * (sorted[i + 1] - sorted[i]) : sorted[n - 1]);
  }
  return e;
}

export interface BinStat {
  n: number;
  conf: number; // media de p̂ en el bin
  freq: number; // frecuencia observada de Y = 1
}

export function binStats(p: Float64Array, y: Uint8Array, edges: number[], idx?: Int32Array): BinStat[] {
  const B = edges.length - 1;
  const cnt = new Float64Array(B);
  const sp = new Float64Array(B);
  const sy = new Float64Array(B);
  const m = idx ? idx.length : p.length;
  for (let k = 0; k < m; k++) {
    const i = idx ? idx[k] : k;
    const b = binOf(p[i], edges);
    cnt[b]++;
    sp[b] += p[i];
    sy[b] += y[i];
  }
  return Array.from({ length: B }, (_, b) => ({ n: cnt[b], conf: cnt[b] ? sp[b] / cnt[b] : NaN, freq: cnt[b] ? sy[b] / cnt[b] : NaN }));
}

export function eceOf(stats: BinStat[]) {
  let tot = 0;
  let e = 0;
  let mce = 0;
  let e2 = 0;
  let e2db = 0;
  for (const s of stats) tot += s.n;
  for (const s of stats) {
    if (!s.n) continue;
    const g = Math.abs(s.freq - s.conf);
    e += (s.n / tot) * g;
    e2 += (s.n / tot) * g * g;
    e2db += (s.n / tot) * (g * g - (s.n > 1 ? (s.freq * (1 - s.freq)) / (s.n - 1) : 0));
    mce = Math.max(mce, g);
  }
  return { ece: e, mce, ce2: Math.sqrt(e2), ce2db: Math.sqrt(Math.max(0, e2db)), ce2dbRaw: e2db };
}

/** Percentil q (0..1) con interpolación lineal sobre un array ya ordenado. */
export function pctSorted(a: number[], q: number) {
  const h = (a.length - 1) * q;
  const i = Math.floor(h);
  return i + 1 < a.length ? a[i] + (h - i) * (a[i + 1] - a[i]) : a[a.length - 1];
}

/* ------------------------------------------------------------------ */
/* AUC y puntuaciones                                                   */
/* ------------------------------------------------------------------ */

/** AUC por rangos medios (empates cuentan ½) y número de pares (positivo, negativo) empatados. */
export function aucOf(p: ArrayLike<number>, y: ArrayLike<number>) {
  const n = p.length;
  const ord = Array.from({ length: n }, (_, i) => i).sort((a, b) => p[a] - p[b]);
  let rankSumPos = 0;
  let nPos = 0;
  let tiedPairs = 0;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && p[ord[j + 1]] === p[ord[i]]) j++;
    const avg = (i + j) / 2 + 1;
    let pos = 0;
    for (let k = i; k <= j; k++) if (y[ord[k]]) pos++;
    rankSumPos += pos * avg;
    nPos += pos;
    tiedPairs += pos * (j - i + 1 - pos);
    i = j + 1;
  }
  const nNeg = n - nPos;
  return { auc: (rankSumPos - (nPos * (nPos + 1)) / 2) / (nPos * nNeg), tiedPairs, nPos, nNeg };
}

export function scoresOf(p: ArrayLike<number>, y: ArrayLike<number>) {
  let ll = 0;
  let br = 0;
  let inf = false;
  for (let i = 0; i < p.length; i++) {
    const q = y[i] ? p[i] : 1 - p[i];
    if (q <= 0) inf = true;
    else ll -= Math.log(q);
    br += (y[i] - p[i]) ** 2;
  }
  return { logloss: inf ? Infinity : ll / p.length, brier: br / p.length };
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                               */
/* ------------------------------------------------------------------ */

export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** Rectángulo en coordenadas del Plot. */
export function RectXY({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 1, dash }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number; dash?: string }) {
  const { sx, sy } = usePlot();
  const X0 = sx(Math.min(x0, x1));
  const X1 = sx(Math.max(x0, x1));
  const Y0 = sy(Math.max(y0, y1));
  const Y1 = sy(Math.min(y0, y1));
  return createElement('rect', { x: r2(X0), y: r2(Y0), width: r2(Math.max(0, X1 - X0)), height: r2(Math.max(0, Y1 - Y0)), fill, fillOpacity: opacity, stroke, strokeWidth, strokeDasharray: dash });
}

export const panelTitle: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.35rem 0 0.1rem 0.2rem' };
