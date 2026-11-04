/*
  Utilidades de los interactivos de m11-l22 (recalibrar clasificadores).
  Contiene: marco SVG con ejes y texto con halo (el patrón de m11-l17), los calibradores binarios con las mismas
  reglas que las celdas de la lección (Platt con objetivos suavizados por Newton con backtracking, isotónica con PAV
  sobre el log-odds e interpolación lineal como sklearn, beta como regresión logística sobre (ln s, -ln(1 - s)) con
  a, b >= 0), el modelo generador explícito del primer interactivo y el PAV paso a paso del segundo.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, clamp } from '@/widgets/kit';

const p2 = (x: number) => Math.round(x * 100) / 100;

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco                                             */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));
export const logScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((Math.log(v) - Math.log(d0)) / (Math.log(d1) - Math.log(d0))) * (p1 - p0));

export interface Tick {
  v: number;
  label?: string;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function linearTicks(lo: number, hi: number, target = 5, fmt: (v: number) => string = fmtTick): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) {
    const vv = Number(v.toPrecision(10));
    out.push({ v: vv, label: fmt(vv) });
  }
  return out;
}

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

export function Frame({
  width,
  height,
  m,
  sx,
  sy,
  xTicks,
  yTicks,
  xLabel,
  yLabel,
  ariaLabel,
  children,
  clip = true,
  grid = true,
}: {
  width: number;
  height: number;
  m: Margin;
  sx: Scale;
  sy: Scale;
  xTicks: Tick[];
  yTicks: Tick[];
  xLabel?: string;
  yLabel?: string;
  ariaLabel: string;
  children?: ReactNode;
  clip?: boolean;
  grid?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0 - 2, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0 + 4) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...(grid ? xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      ...(grid ? yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })) : []),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      yTicks.length ? h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }) : null,
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 3, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 + 11, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', clip ? { clipPath: `url(#${id})` } : null, children),
  );
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return h(
    'text',
    {
      x: p2(x),
      y: p2(y),
      textAnchor: anchor,
      style: { ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' },
    },
    children,
  );
}

/** Polilínea SVG a partir de puntos ya escalados. */
export const pathOf = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p2(p[0])},${p2(p[1])}`).join('');

/* ------------------------------------------------------------------ */
/* Funciones numéricas                                                 */
/* ------------------------------------------------------------------ */

export const sigmoid = (t: number) => (t >= 0 ? 1 / (1 + Math.exp(-t)) : Math.exp(t) / (1 + Math.exp(t)));
/** log(1 + e^t) sin desbordamiento. */
export const log1pexp = (t: number) => Math.max(t, 0) + Math.log1p(Math.exp(-Math.abs(t)));
/** ln s y ln(1 - s) a partir del log-odds z = logit(s), sin perder precisión en las colas. */
export const logS = (z: number) => -log1pexp(-z);
export const log1mS = (z: number) => -log1pexp(z);
export const logit = (s: number) => Math.log(s / (1 - s));

function solve(H: number[][], g: number[]): number[] {
  // eliminación gaussiana con pivoteo parcial para sistemas de 2 x 2 o 3 x 3
  const n = g.length;
  const A = H.map((r, i) => [...r, g[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = A[r][n];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

/** min_w sum_i [log(1 + e^{x_i·w}) - t_i x_i·w] por Newton con backtracking (como logistic_newton de la lección). */
export function logisticNewton(X: number[][], t: ArrayLike<number>, maxIter = 60): number[] {
  const d = X[0].length;
  let w = new Array(d).fill(0);
  const F = (w: number[]) => {
    let s = 0;
    for (let i = 0; i < X.length; i++) {
      let z = 0;
      for (let k = 0; k < d; k++) z += X[i][k] * w[k];
      s += log1pexp(z) - t[i] * z;
    }
    return s;
  };
  let f = F(w);
  for (let it = 0; it < maxIter; it++) {
    const g = new Array(d).fill(0);
    const H = Array.from({ length: d }, () => new Array(d).fill(0));
    for (let i = 0; i < X.length; i++) {
      let z = 0;
      for (let k = 0; k < d; k++) z += X[i][k] * w[k];
      const p = sigmoid(z);
      const v = p * (1 - p);
      for (let k = 0; k < d; k++) {
        g[k] += X[i][k] * (p - t[i]);
        for (let l = 0; l < d; l++) H[k][l] += v * X[i][k] * X[i][l];
      }
    }
    for (let k = 0; k < d; k++) H[k][k] += 1e-10;
    const step = solve(H, g).map((v) => -v);
    const gd = g.reduce((s, gk, k) => s + gk * step[k], 0);
    if (-gd < 1e-12) break;
    let a = 1;
    let wn = w.map((wk, k) => wk + a * step[k]);
    let fn = F(wn);
    while (fn > f + 1e-4 * a * gd && a > 1e-10) {
      a /= 2;
      wn = w.map((wk, k) => wk + a * step[k]);
      fn = F(wn);
    }
    w = wn;
    f = fn;
  }
  return w;
}

/** Escalado de Platt sobre la puntuación u (log-odds o probabilidad): p = sigmoid(a u + b). */
export function plattFit(u: ArrayLike<number>, y: ArrayLike<number>): [number, number] {
  let nPos = 0;
  for (let i = 0; i < y.length; i++) nPos += y[i];
  const nNeg = y.length - nPos;
  const tPos = (nPos + 1) / (nPos + 2);
  const tNeg = 1 / (nNeg + 2);
  const X: number[][] = [];
  const t: number[] = [];
  for (let i = 0; i < u.length; i++) {
    X.push([u[i], 1]);
    t.push(y[i] === 1 ? tPos : tNeg);
  }
  const w = logisticNewton(X, t);
  return [w[0], w[1]];
}

/** Calibración beta sobre el log-odds z: logit p = a ln s - b ln(1 - s) + c, con a, b >= 0. */
export function betaFit(z: ArrayLike<number>, y: ArrayLike<number>): [number, number, number] {
  const X: number[][] = [];
  for (let i = 0; i < z.length; i++) X.push([logS(z[i]), -log1mS(z[i]), 1]);
  let w = logisticNewton(X, y);
  if (w[0] < 0) {
    const w2 = logisticNewton(
      X.map((r) => [r[1], r[2]]),
      y,
    );
    w = [0, w2[0], w2[1]];
  } else if (w[1] < 0) {
    const w2 = logisticNewton(
      X.map((r) => [r[0], r[2]]),
      y,
    );
    w = [w2[0], 0, w2[1]];
  }
  return [w[0], w[1], w[2]];
}
export const betaPredict = (abc: [number, number, number], z: number) => sigmoid(abc[0] * logS(z) - abc[1] * log1mS(z) + abc[2]);

/** PAV con pesos (pila de bloques). Devuelve los valores ajustados, uno por dato. */
export function pav(y: ArrayLike<number>, w?: ArrayLike<number>): number[] {
  const val: number[] = [];
  const wt: number[] = [];
  const cnt: number[] = [];
  for (let i = 0; i < y.length; i++) {
    val.push(y[i]);
    wt.push(w ? w[i] : 1);
    cnt.push(1);
    while (val.length > 1 && val[val.length - 2] > val[val.length - 1]) {
      const v = val.pop()!;
      const ww = wt.pop()!;
      const c = cnt.pop()!;
      const k = val.length - 1;
      val[k] = (val[k] * wt[k] + v * ww) / (wt[k] + ww);
      wt[k] += ww;
      cnt[k] += c;
    }
  }
  const out: number[] = [];
  val.forEach((v, k) => {
    for (let j = 0; j < cnt[k]; j++) out.push(v);
  });
  return out;
}

export interface IsoModel {
  u: number[];
  f: number[];
}

/** Calibrador isotónico sobre la puntuación z: agrupa empates, PAV, interpolación lineal y valor del extremo fuera. */
export function isotonicFit(z: ArrayLike<number>, y: ArrayLike<number>): IsoModel {
  const idx = Array.from({ length: z.length }, (_, i) => i).sort((a, b) => z[a] - z[b]);
  const u: number[] = [];
  const ys: number[] = [];
  const ns: number[] = [];
  for (const i of idx) {
    if (u.length && z[i] === u[u.length - 1]) {
      ys[ys.length - 1] += y[i];
      ns[ns.length - 1] += 1;
    } else {
      u.push(z[i]);
      ys.push(y[i]);
      ns.push(1);
    }
  }
  return { u, f: pav(ys.map((s, k) => s / ns[k]), ns) };
}

export function isotonicPredict(m: IsoModel, z: number): number {
  const { u, f } = m;
  if (z <= u[0]) return f[0];
  if (z >= u[u.length - 1]) return f[f.length - 1];
  let lo = 0;
  let hi = u.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (u[mid] <= z) lo = mid;
    else hi = mid;
  }
  const t = (z - u[lo]) / (u[hi] - u[lo]);
  return f[lo] + t * (f[hi] - f[lo]);
}

/* ------------------------------------------------------------------ */
/* Modelo explícito del primer interactivo (lo describe el texto)      */
/* ------------------------------------------------------------------ */

export const SIGMA = 1.8;
export type Distortion = 'calibrado' | 'sobreconfiado' | 'infraconfiado' | 'asimetrico' | 'meseta';

/** Probabilidad verdadera g(s) = P(Y = 1 | s) como función del log-odds z del modelo. */
export function gTrue(kind: Distortion, z: number): number {
  const s = sigmoid(z);
  switch (kind) {
    case 'calibrado':
      return s;
    case 'sobreconfiado':
      return sigmoid(0.5 * z);
    case 'infraconfiado':
      return sigmoid(2 * z);
    case 'asimetrico':
      return sigmoid(1.0 * logS(z) - 0.3 * log1mS(z) + 0.7 * Math.LN2);
    case 'meseta': {
      const u = s - 0.5;
      return 0.5 + (0.45 * Math.sign(u) * Math.max(0, Math.abs(u) - 0.2)) / 0.3;
    }
  }
}

/** Cuadratura sobre z ~ N(0, SIGMA^2) en [-9, 9] con 721 nodos (la misma que la celda). */
export const ZQ = Float64Array.from({ length: 721 }, (_, i) => -9 + (18 * i) / 720);
export const WQ = (() => {
  const w = Float64Array.from(ZQ, (z) => Math.exp(-(z * z) / (2 * SIGMA * SIGMA)));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((v) => v / s);
})();

export interface Sample {
  z: Float64Array;
  y: Float64Array;
}

export function sampleCal(kind: Distortion, n: number, seed: number): Sample {
  const r = rng(seed);
  const z = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    z[i] = r.normal(0, SIGMA);
    y[i] = r.uniform() < gTrue(kind, z[i]) ? 1 : 0;
  }
  return { z, y };
}

export type Calibrator = (z: number) => number;

export interface FitSet {
  platt: Calibrator;
  iso: Calibrator;
  beta: Calibrator;
  plattParams: [number, number];
  betaParams: [number, number, number];
}

/** Ajusta los tres calibradores. plattOn = 'logit' usa el log-odds; 'p' usa la probabilidad s (como sklearn con predict_proba). */
export function fitAll(smp: Sample, plattOn: 'logit' | 'p'): FitSet {
  const u = plattOn === 'logit' ? smp.z : Float64Array.from(smp.z, sigmoid);
  const ab = plattFit(u, smp.y);
  const iso = isotonicFit(smp.z, smp.y);
  const abc = betaFit(smp.z, smp.y);
  return {
    platt: (z) => sigmoid(ab[0] * (plattOn === 'logit' ? z : sigmoid(z)) + ab[1]),
    iso: (z) => isotonicPredict(iso, z),
    beta: (z) => betaPredict(abc, z),
    plattParams: ab,
    betaParams: abc,
  };
}

/** Exceso de Brier E[(ĝ - g)^2] y exceso de log-loss E[KL(g || ĝ)] bajo z ~ N(0, SIGMA^2). */
export function excess(kind: Distortion, cal: Calibrator): { brier: number; kl: number } {
  let b = 0;
  let k = 0;
  for (let i = 0; i < ZQ.length; i++) {
    const g = gTrue(kind, ZQ[i]);
    const q = cal(ZQ[i]);
    b += WQ[i] * (q - g) ** 2;
    const t1 = g > 0 ? (q <= 0 ? Infinity : g * Math.log(g / q)) : 0;
    const t0 = g < 1 ? (q >= 1 ? Infinity : (1 - g) * Math.log((1 - g) / (1 - q))) : 0;
    k += WQ[i] * (t1 + t0);
  }
  return { brier: b, kl: k };
}

/* ------------------------------------------------------------------ */
/* PAV paso a paso (segundo interactivo)                               */
/* ------------------------------------------------------------------ */

export interface Block {
  start: number; // índice del primer dato
  end: number; // índice del último dato (incluido)
  w: number;
  v: number;
}

export interface PavFrame {
  processed: number; // datos ya leídos
  blocks: Block[];
  event: 'inicio' | 'lectura' | 'fusion' | 'fin';
  violation: boolean; // los dos últimos bloques violan la monotonía
  merged?: [Block, Block]; // en una fusión, los dos bloques de partida
  merges: number;
}

export function pavFrames(y: number[], w: number[]): PavFrame[] {
  const frames: PavFrame[] = [{ processed: 0, blocks: [], event: 'inicio', violation: false, merges: 0 }];
  const st: Block[] = [];
  let merges = 0;
  const viol = () => st.length > 1 && st[st.length - 2].v > st[st.length - 1].v;
  for (let i = 0; i < y.length; i++) {
    st.push({ start: i, end: i, w: w[i], v: y[i] });
    frames.push({ processed: i + 1, blocks: st.map((b) => ({ ...b })), event: 'lectura', violation: viol(), merges });
    while (viol()) {
      const B = st.pop()!;
      const A = st.pop()!;
      const M: Block = { start: A.start, end: B.end, w: A.w + B.w, v: (A.v * A.w + B.v * B.w) / (A.w + B.w) };
      st.push(M);
      merges++;
      frames.push({ processed: i + 1, blocks: st.map((b) => ({ ...b })), event: 'fusion', violation: viol(), merged: [A, B], merges });
    }
  }
  frames.push({ processed: y.length, blocks: st.map((b) => ({ ...b })), event: 'fin', violation: false, merges });
  return frames;
}

/** Media ponderada de los y de un tramo [a, b]. */
export function wmean(y: number[], w: number[], a: number, b: number) {
  let s = 0;
  let t = 0;
  for (let i = a; i <= b; i++) {
    s += w[i] * y[i];
    t += w[i];
  }
  return s / t;
}
