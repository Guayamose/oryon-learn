/*
  Utilidades compartidas por los interactivos de m11-l16 (AdaBoost y modelado aditivo por etapas).
  Contiene: marco SVG con ejes y rótulos con halo, escalas, colores para canvas, los tres modelos generadores
  explícitos que describe la lección (círculo y XOR en el cuadrado [-1, 1]², esferas anidadas en R¹⁰ del ejemplo
  10.2 de ESL), los aprendices base ponderados (tocón de mínimo error ponderado, árbol de profundidad 2 con Gini
  ponderado, tocón de regresión por mínimos cuadrados ponderados) y los algoritmos de boosting que usan los
  interactivos (AdaBoost discreto y LogitBoost con respuesta truncada). Son los mismos algoritmos que las celdas
  de Python de la lección; los datos se generan aquí con rng(seed) del kit, así que las cifras concretas
  difieren de las de las celdas aunque el comportamiento sea el mismo.
*/
import { createElement as h, useId, type CSSProperties, type ReactNode } from 'react';
import { rng as kitRng } from '@/widgets/kit';

export { useNarrow, useWidth, num, pct, r2, clamp } from '@/widgets/kit';
export const makeRng = kitRng;
export type Rng = ReturnType<typeof kitRng>;

const p2 = (x: number) => Math.round(x * 100) / 100;

/** Número con signo menos tipográfico. */
export const sn = (x: number, digits = 2) => {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const s = x.toFixed(digits);
  return s.startsWith('-') && Number(s) !== 0 ? `−${s.slice(1)}` : s.replace('-', '');
};

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.25rem 0.25rem',
  lineHeight: 1.35,
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;
export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));
export const logScaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((Math.log10(v) - Math.log10(d0)) / (Math.log10(d1) - Math.log10(d0))) * (p1 - p0));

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
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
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
/* Colores para canvas                                                 */
/* ------------------------------------------------------------------ */

export type RGB = [number, number, number];
export function parseColor(c: string): RGB {
  const s = c.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [128, 128, 128];
}
/** Mezcla a sobre b con peso t ∈ [0, 1]. */
export const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(b[0] + (a[0] - b[0]) * t),
  Math.round(b[1] + (a[1] - b[1]) * t),
  Math.round(b[2] + (a[2] - b[2]) * t),
];

/* ------------------------------------------------------------------ */
/* Modelos generadores (los describe el texto de la lección)           */
/* ------------------------------------------------------------------ */

/** Datos por columnas: X[j][i] es la variable j del ejemplo i; y[i] ∈ {−1, +1}. */
export interface Data {
  X: Float64Array[];
  y: Int8Array;
}

export type Kind2D = 'circle' | 'xor';
/** r² del círculo de área 2: la mitad del cuadrado [−1, 1]², clases equilibradas. */
export const R2 = 2 / Math.PI;
export const label2D = (kind: Kind2D, a: number, b: number) => (kind === 'circle' ? (a * a + b * b < R2 ? 1 : -1) : a * b > 0 ? 1 : -1);

/** x uniforme en [−1, 1]²; círculo: +1 dentro del círculo de área 2; XOR: +1 si x₁x₂ > 0. */
export function sample2D(kind: Kind2D, n: number, seed: number): Data {
  const g = makeRng(seed);
  const a = new Float64Array(n);
  const b = new Float64Array(n);
  const y = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    a[i] = 2 * g.uniform() - 1;
    b[i] = 2 * g.uniform() - 1;
    y[i] = label2D(kind, a[i], b[i]);
  }
  return { X: [a, b], y };
}

/** Mediana de una chi-cuadrado con 10 grados de libertad (scipy.stats.chi2.ppf(0.5, 10)). */
export const CHI2_10 = 9.341817765591966;

/** ESL, ecuación (10.2): x ~ N(0, I₁₀), clase +1 si ‖x‖² > mediana de χ²₁₀ (clases equilibradas, error de Bayes 0). */
export function sampleSpheres(n: number, seed: number): Data {
  const g = makeRng(seed);
  const X = Array.from({ length: 10 }, () => new Float64Array(n));
  const y = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < 10; j++) {
      const v = g.normal();
      X[j][i] = v;
      s += v * v;
    }
    y[i] = s > CHI2_10 ? 1 : -1;
  }
  return { X, y };
}

/* ------------------------------------------------------------------ */
/* Aprendices base ponderados                                          */
/* ------------------------------------------------------------------ */

/** Ordenación por variable, hecha una vez: umbrales en los puntos medios entre valores consecutivos distintos. */
export interface Sorted {
  n: number;
  d: number;
  order: Int32Array[];
  thr: Float64Array[]; // thr[j][k], k = 0..n: corte tras los k primeros (k = 0: −∞; k = n: +∞)
  valid: Uint8Array[];
}

export function presort(X: Float64Array[]): Sorted {
  const d = X.length;
  const n = X[0].length;
  const order: Int32Array[] = [];
  const thr: Float64Array[] = [];
  const valid: Uint8Array[] = [];
  for (let j = 0; j < d; j++) {
    const col = X[j];
    const o = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => col[a] - col[b] || a - b);
    const t = new Float64Array(n + 1);
    const v = new Uint8Array(n + 1);
    t[0] = -Infinity;
    t[n] = Infinity;
    v[0] = 1;
    v[n] = 1;
    for (let k = 1; k < n; k++) {
      const a = col[o[k - 1]];
      const b = col[o[k]];
      t[k] = (a + b) / 2;
      v[k] = b > a ? 1 : 0;
    }
    order.push(o);
    thr.push(t);
    valid.push(v);
  }
  return { n, d, order, thr, valid };
}

/** Hoja o corte de segundo nivel: si j = −1 es constante l; si no, x_j > u ? r : l. */
export interface Split {
  j: number;
  u: number;
  l: number;
  r: number;
}
export type Model =
  | { kind: 'stump'; j: number; u: number; s: number }
  | { kind: 'tree2'; j: number; u: number; kids: [Split, Split] }
  | { kind: 'reg'; j: number; u: number; l: number; r: number };

export function predictAt(m: Model, X: ArrayLike<number>[], i: number): number {
  if (m.kind === 'stump') return X[m.j][i] > m.u ? m.s : -m.s;
  if (m.kind === 'reg') return X[m.j][i] > m.u ? m.r : m.l;
  const k = m.kids[X[m.j][i] > m.u ? 1 : 0];
  return k.j < 0 ? k.l : X[k.j][i] > k.u ? k.r : k.l;
}

/** Tocón de mínimo error ponderado: maximiza |r|, r = Σ wᵢ yᵢ h(xᵢ); error ponderado = (Σw − |r|)/2. */
export function fitStump(S: Sorted, y: Int8Array, w: Float64Array): { model: Model; edge: number } {
  let best = -1;
  let bj = 0;
  let bk = 0;
  let bs = 1;
  let tot = 0;
  for (let i = 0; i < S.n; i++) tot += w[i] * y[i];
  for (let j = 0; j < S.d; j++) {
    const o = S.order[j];
    const v = S.valid[j];
    let c = 0;
    for (let k = 0; k <= S.n; k++) {
      if (k > 0) c += w[o[k - 1]] * y[o[k - 1]];
      if (!v[k]) continue;
      const r = tot - 2 * c; // s = +1: derecha +1, izquierda −1
      const a = Math.abs(r);
      if (a > best + 1e-15) {
        best = a;
        bj = j;
        bk = k;
        bs = r >= 0 ? 1 : -1;
      }
    }
  }
  return { model: { kind: 'stump', j: bj, u: S.thr[bj][bk], s: bs }, edge: best };
}

/** Mejor corte de Gini ponderado con pesos por clase wp, wm (nulos fuera del nodo). null si no hay corte válido. */
function giniSplit(S: Sorted, wp: Float64Array, wm: Float64Array): { j: number; u: number } | null {
  let tp = 0;
  let tm = 0;
  for (let i = 0; i < S.n; i++) {
    tp += wp[i];
    tm += wm[i];
  }
  let best = -Infinity;
  let bj = -1;
  let bk = 0;
  for (let j = 0; j < S.d; j++) {
    const o = S.order[j];
    const v = S.valid[j];
    let P = 0;
    let M = 0;
    for (let k = 1; k < S.n; k++) {
      P += wp[o[k - 1]];
      M += wm[o[k - 1]];
      if (!v[k]) continue;
      const L = P + M;
      const R = tp - P + (tm - M);
      if (L <= 0 || R <= 0) continue;
      const g = (P * P + M * M) / L + ((tp - P) * (tp - P) + (tm - M) * (tm - M)) / R;
      if (g > best + 1e-15) {
        best = g;
        bj = j;
        bk = k;
      }
    }
  }
  return bj < 0 ? null : { j: bj, u: S.thr[bj][bk] };
}

/** Árbol de profundidad 2 con Gini ponderado; cada hoja predice la clase de más peso (±1). */
export function fitTree2(S: Sorted, X: Float64Array[], y: Int8Array, w: Float64Array): Model {
  const n = S.n;
  const wp = new Float64Array(n);
  const wm = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (y[i] > 0) wp[i] = w[i];
    else wm[i] = w[i];
  }
  const root = giniSplit(S, wp, wm) ?? { j: 0, u: Infinity };
  const kids: Split[] = [];
  for (const side of [0, 1]) {
    const cp = new Float64Array(n);
    const cm = new Float64Array(n);
    let sp = 0;
    let sm = 0;
    for (let i = 0; i < n; i++) {
      if ((X[root.j][i] > root.u ? 1 : 0) === side) {
        cp[i] = wp[i];
        cm[i] = wm[i];
        sp += wp[i];
        sm += wm[i];
      }
    }
    const sp2 = giniSplit(S, cp, cm);
    if (!sp2) {
      const c = sp >= sm ? 1 : -1;
      kids.push({ j: -1, u: Infinity, l: c, r: c });
      continue;
    }
    let lp = 0;
    let lm = 0;
    let rp = 0;
    let rm = 0;
    for (let i = 0; i < n; i++) {
      if (cp[i] === 0 && cm[i] === 0) continue;
      if (X[sp2.j][i] > sp2.u) {
        rp += cp[i];
        rm += cm[i];
      } else {
        lp += cp[i];
        lm += cm[i];
      }
    }
    kids.push({ j: sp2.j, u: sp2.u, l: lp >= lm ? 1 : -1, r: rp >= rm ? 1 : -1 });
  }
  return { kind: 'tree2', j: root.j, u: root.u, kids: [kids[0], kids[1]] };
}

/** Tocón de regresión por mínimos cuadrados ponderados: hojas = medias ponderadas de z. */
export function fitRegStump(S: Sorted, z: Float64Array, w: Float64Array): Model {
  let Wt = 0;
  let St = 0;
  for (let i = 0; i < S.n; i++) {
    Wt += w[i];
    St += w[i] * z[i];
  }
  let best = -Infinity;
  let bj = 0;
  let bk = 1;
  let bl = 0;
  let br = 0;
  for (let j = 0; j < S.d; j++) {
    const o = S.order[j];
    const v = S.valid[j];
    let W = 0;
    let Sm = 0;
    for (let k = 1; k < S.n; k++) {
      W += w[o[k - 1]];
      Sm += w[o[k - 1]] * z[o[k - 1]];
      if (!v[k] || W <= 0 || Wt - W <= 0) continue;
      const g = (Sm * Sm) / W + ((St - Sm) * (St - Sm)) / (Wt - W);
      if (g > best + 1e-15) {
        best = g;
        bj = j;
        bk = k;
        bl = Sm / W;
        br = (St - Sm) / (Wt - W);
      }
    }
  }
  return { kind: 'reg', j: bj, u: S.thr[bj][bk], l: bl, r: br };
}

/* ------------------------------------------------------------------ */
/* AdaBoost discreto                                                   */
/* ------------------------------------------------------------------ */

export interface AdaRound {
  model: Model;
  eps: number;
  alpha: number; // Infinity si eps = 0
  trainErr: number;
  testErr: number;
  bound: number; // ∏ 2√(ε(1 − ε))
  expBound: number; // exp(−2 Σ γ²)
  missFrac?: number; // error de h_t con los pesos nuevos (siempre 1/2)
}

export interface AdaRun {
  rounds: AdaRound[];
  /** pesos antes de cada ronda (solo si se piden): D[t] es D_{t+1} en notación de la lección (t desde 0) */
  D?: Float64Array[];
  /** márgenes normalizados yᵢ f(xᵢ)/Σα de los ejemplos de entrenamiento tras T rondas, para las T pedidas */
  margins?: Map<number, Float64Array>;
  /** se detuvo porque un aprendiz tuvo error ponderado 0 */
  perfectAt: number;
}

export interface Test {
  X: ArrayLike<number>[];
  y: ArrayLike<number>;
  /** peso de cada punto de test (celdas de una rejilla: 1); el error es la media ponderada */
  m: number;
}

export function runAdaBoost(
  data: Data,
  T: number,
  learner: 'stump' | 'tree2',
  test: Test | null,
  opts: { storeWeights?: boolean; snapshots?: number[] } = {},
): AdaRun {
  const { X, y } = data;
  const S = presort(X);
  const n = S.n;
  let D = new Float64Array(n).fill(1 / n);
  const F = new Float64Array(n);
  const Ft = test ? new Float64Array(test.m) : null;
  const rounds: AdaRound[] = [];
  const Ds: Float64Array[] = [];
  const margins = new Map<number, Float64Array>();
  let bound = 1;
  let sumG2 = 0;
  let sumA = 0;
  let perfectAt = 0;
  if (opts.storeWeights) Ds.push(D.slice());
  for (let t = 0; t < T; t++) {
    const model = learner === 'stump' ? fitStump(S, y, D).model : fitTree2(S, X, y, D);
    const hv = new Int8Array(n);
    let eps = 0;
    for (let i = 0; i < n; i++) {
      hv[i] = predictAt(model, X, i) > 0 ? 1 : -1;
      if (hv[i] !== y[i]) eps += D[i];
    }
    if (eps < 1e-12) {
      // aprendiz perfecto: α = ∞ y el voto queda dominado por él (AdaBoost se detiene)
      perfectAt = t + 1;
      let te = 0;
      if (test && Ft) {
        for (let i = 0; i < test.m; i++) if ((predictAt(model, test.X, i) > 0 ? 1 : -1) !== test.y[i]) te++;
        te /= test.m;
      }
      rounds.push({ model, eps: 0, alpha: Infinity, trainErr: 0, testErr: te, bound: 0, expBound: Math.exp(-2 * (sumG2 + 0.25)), missFrac: 0.5 });
      if (opts.storeWeights) Ds.push(D.slice());
      break;
    }
    const alpha = 0.5 * Math.log((1 - eps) / eps);
    const Dn = new Float64Array(n);
    let Z = 0;
    for (let i = 0; i < n; i++) {
      Dn[i] = D[i] * Math.exp(-alpha * y[i] * hv[i]);
      Z += Dn[i];
    }
    let miss = 0;
    let trainErr = 0;
    for (let i = 0; i < n; i++) {
      Dn[i] /= Z;
      if (hv[i] !== y[i]) miss += Dn[i];
      F[i] += alpha * hv[i];
      if ((F[i] > 0 ? 1 : -1) !== y[i]) trainErr++;
    }
    sumA += alpha;
    bound *= Z;
    const g = 0.5 - eps;
    sumG2 += g * g;
    let testErr = NaN;
    if (test && Ft) {
      let e = 0;
      for (let i = 0; i < test.m; i++) {
        Ft[i] += alpha * (predictAt(model, test.X, i) > 0 ? 1 : -1);
        if ((Ft[i] > 0 ? 1 : -1) !== test.y[i]) e++;
      }
      testErr = e / test.m;
    }
    rounds.push({ model, eps, alpha, trainErr: trainErr / n, testErr, bound, expBound: Math.exp(-2 * sumG2), missFrac: miss });
    D = Dn;
    if (opts.storeWeights) Ds.push(D.slice());
    if (opts.snapshots && opts.snapshots.includes(t + 1)) {
      const m = new Float64Array(n);
      for (let i = 0; i < n; i++) m[i] = (y[i] * F[i]) / sumA;
      margins.set(t + 1, m);
    }
  }
  return { rounds, D: opts.storeWeights ? Ds : undefined, margins, perfectAt };
}

/* ------------------------------------------------------------------ */
/* Boosting frente al ruido: AdaBoost y LogitBoost                      */
/* ------------------------------------------------------------------ */

export interface NoiseRun {
  testErr: Float64Array; // por ronda
  share: Float64Array; // fracción del tirón total que ejercen los ejemplos con etiqueta invertida
  pulls: Map<number, Float64Array>; // tirón normalizado de cada ejemplo tras las rondas pedidas
}

/**
 * method = 'ada': AdaBoost discreto con tocones (tirón = peso Dᵢ ∝ e^{−yᵢF(xᵢ)}).
 * method = 'logit': LogitBoost (Friedman, Hastie y Tibshirani, 2000, algoritmo 3) con tocones de regresión,
 * respuesta de trabajo z = (y* − p)/(p(1 − p)) truncada en ±zmax y pesos p(1 − p); tirón = |wᵢ zᵢ|.
 */
export function runNoise(data: Data, noisy: Uint8Array, T: number, method: 'ada' | 'logit', zmax: number, test: Test, snaps: number[]): NoiseRun {
  const { X, y } = data;
  const S = presort(X);
  const n = S.n;
  const F = new Float64Array(n);
  const Ft = new Float64Array(test.m);
  const testErr = new Float64Array(T);
  const share = new Float64Array(T);
  const pulls = new Map<number, Float64Array>();
  const w = new Float64Array(n);
  const z = new Float64Array(n);
  const pull = new Float64Array(n);
  for (let t = 0; t < T; t++) {
    let tot = 0;
    let mn = Infinity;
    if (method === 'ada') {
      for (let i = 0; i < n; i++) mn = Math.min(mn, y[i] * F[i]);
      for (let i = 0; i < n; i++) {
        w[i] = Math.exp(-(y[i] * F[i] - mn));
        tot += w[i];
      }
      for (let i = 0; i < n; i++) {
        w[i] /= tot;
        pull[i] = w[i];
      }
      const { model } = fitStump(S, y, w);
      let eps = 0;
      for (let i = 0; i < n; i++) if ((predictAt(model, X, i) > 0 ? 1 : -1) !== y[i]) eps += w[i];
      eps = Math.min(Math.max(eps, 1e-12), 1 - 1e-12);
      const a = 0.5 * Math.log((1 - eps) / eps);
      for (let i = 0; i < n; i++) F[i] += a * predictAt(model, X, i);
      for (let i = 0; i < test.m; i++) Ft[i] += a * predictAt(model, test.X, i);
    } else {
      for (let i = 0; i < n; i++) {
        const p = 1 / (1 + Math.exp(-2 * F[i]));
        const wi = Math.max(p * (1 - p), 1e-15);
        const ys = y[i] > 0 ? 1 : 0;
        w[i] = wi;
        z[i] = Math.max(-zmax, Math.min(zmax, (ys - p) / wi));
        pull[i] = Math.abs(wi * z[i]);
        tot += pull[i];
      }
      for (let i = 0; i < n; i++) pull[i] /= tot;
      const model = fitRegStump(S, z, w);
      for (let i = 0; i < n; i++) F[i] += 0.5 * predictAt(model, X, i);
      for (let i = 0; i < test.m; i++) Ft[i] += 0.5 * predictAt(model, test.X, i);
    }
    let sh = 0;
    for (let i = 0; i < n; i++) if (noisy[i]) sh += pull[i];
    share[t] = sh;
    let e = 0;
    for (let i = 0; i < test.m; i++) if ((Ft[i] > 0 ? 1 : -1) !== test.y[i]) e++;
    testErr[t] = e / test.m;
    if (snaps.includes(t)) pulls.set(t, pull.slice());
  }
  return { testErr, share, pulls };
}

/** Rejilla G×G de centros de celda en [−1, 1]² con la etiqueta verdadera: el error sobre ella aproxima el error verdadero. */
export function grid2D(kind: Kind2D, G: number): Test {
  const a = new Float64Array(G * G);
  const b = new Float64Array(G * G);
  const y = new Int8Array(G * G);
  for (let r = 0; r < G; r++)
    for (let c = 0; c < G; c++) {
      const q = r * G + c;
      a[q] = -1 + (2 * (c + 0.5)) / G;
      b[q] = 1 - (2 * (r + 0.5)) / G;
      y[q] = label2D(kind, a[q], b[q]);
    }
  return { X: [a, b], y, m: G * G };
}
