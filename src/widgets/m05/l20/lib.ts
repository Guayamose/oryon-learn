/*
  Utilidades compartidas por los interactivos de m05-l20 (modelos lineales generalizados).
  Contiene: estilos y formato, un marco SVG con ejes, caminos SVG, la normal estándar, familias y enlaces
  de un GLM (media, varianza, validez), generadores aleatorios (Poisson, binomial, gamma), un IRLS para la
  regresión logística con dos predictores y ajustes de recuentos con un predictor (Poisson, binomial negativa
  con α por momentos, varianzas de cuasi-verosimilitud y sándwich).
  Todo es determinista (semillas) y sin dependencias fuera del kit.
*/
import { createElement as h, useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';

export { useNarrow, useWidth, rng, clamp } from '@/widgets/kit';

/**
 * true solo tras montar en el cliente. Sirve para no prerrenderizar en el servidor lo que depende de
 * errores de redondeo del orden de la precisión de la máquina (normas de 1e−16 en escala log), que
 * pueden diferir entre Node y el navegador y romper la hidratación.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export const p2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Estilos y formato                                                   */
/* ------------------------------------------------------------------ */

export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.2rem 0.25rem',
  lineHeight: 1.35,
};

export const minus = (s: string) => s.replace(/-/g, '−');
export const f2 = (x: number, d = 2) => (Number.isFinite(x) ? minus((Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d)) : x > 0 ? '∞' : x < 0 ? '−∞' : 'no definido');
export const pctf = (x: number, d = 1) => (Number.isFinite(x) ? `${minus((100 * x).toFixed(d))} %` : 'no definido');
/** Número en notación científica compacta: 3.2e−7. */
export const sci = (x: number, d = 1) => {
  if (!Number.isFinite(x)) return 'no definido';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e <= 3) return f2(x, Math.max(0, d + 1 - e));
  return `${minus((x / 10 ** e).toFixed(d))}e${minus(String(e))}`;
};

/* ------------------------------------------------------------------ */
/* Escalas, marcas y marco SVG                                         */
/* ------------------------------------------------------------------ */

export type Scale = (v: number) => number;

export const scaleOf =
  (d0: number, d1: number, p0: number, p1: number): Scale =>
  (v) =>
    p2(p0 + ((v - d0) / (d1 - d0)) * (p1 - p0));

export const logScaleOf = (d0: number, d1: number, p0: number, p1: number): Scale => {
  const a = Math.log10(d0);
  const b = Math.log10(d1);
  return (v) => p2(p0 + ((Math.log10(v) - a) / (b - a)) * (p1 - p0));
};

export interface Tick {
  v: number;
  label?: string;
  minor?: boolean;
}

const fmtTick = (v: number) => {
  const r = Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6));
  const s = String(r);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
};

export function linearTicks(lo: number, hi: number, target = 5): Tick[] {
  const raw = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
  const out: Tick[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push({ v: Number(v.toPrecision(10)), label: fmtTick(v) });
  return out;
}

/** Marcas de potencias de 10 entre lo y hi, con etiqueta «10^k» compacta. */
export function decadeTicks(lo: number, hi: number, label: (e: number) => string): Tick[] {
  const out: Tick[] = [];
  for (let e = Math.ceil(Math.log10(lo) - 1e-9); e <= Math.floor(Math.log10(hi) + 1e-9); e++) out.push({ v: 10 ** e, label: label(e) });
  return out;
}

export interface Margin {
  l: number;
  r: number;
  t: number;
  b: number;
}

export interface FrameProps {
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
  overlay?: ReactNode;
}

const TXT: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Marco con rejilla, ejes y marcas; los hijos se recortan al área interior. */
export function Frame({ width, height, m, sx, sy, xTicks, yTicks, xLabel, yLabel, ariaLabel, children, overlay }: FrameProps) {
  const id = useId().replace(/:/g, '');
  const x0 = m.l;
  const x1 = width - m.r;
  const y0 = m.t;
  const y1 = height - m.b;
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', maxWidth: '100%' } },
    h('defs', null, h('clipPath', { id }, h('rect', { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) }))),
    h(
      'g',
      { 'aria-hidden': true },
      ...xTicks.map((t, i) => h('line', { key: `gx${i}`, x1: sx(t.v), x2: sx(t.v), y1: y0, y2: y1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1 })),
      ...yTicks.map((t, i) => h('line', { key: `gy${i}`, y1: sy(t.v), y2: sy(t.v), x1: x0, x2: x1, stroke: 'var(--viz-grid)', strokeWidth: t.minor ? 0.5 : 1 })),
      h('line', { x1: x0, x2: x1, y1: y1, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      h('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
      ...xTicks.filter((t) => t.label).map((t, i) => h('text', { key: `tx${i}`, x: sx(t.v), y: y1 + 15, textAnchor: 'middle', style: TXT }, t.label)),
      ...yTicks.filter((t) => t.label).map((t, i) => h('text', { key: `ty${i}`, x: x0 - 6, y: p2(sy(t.v) + 3.8), textAnchor: 'end', style: TXT }, t.label)),
      xLabel ? h('text', { x: p2((x0 + x1) / 2), y: height - 5, textAnchor: 'middle', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, xLabel) : null,
      yLabel ? h('text', { x: x0 + 4, y: y0 - 6, textAnchor: 'start', style: { ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' } }, yLabel) : null,
    ),
    h('g', { clipPath: `url(#${id})` }, children),
    overlay ?? null,
  );
}

/** Texto SVG con halo del color de fondo. */
export function SvgText({ x, y, children, anchor = 'start', color = 'var(--ink-2)', size = 11, weight = 600 }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; size?: number; weight?: number }) {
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

const PX_LIM = 5000;
const cy = (y: number) => Math.max(-PX_LIM, Math.min(PX_LIM, y));

/** Polilínea; corta en los puntos no finitos. */
export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${cy(sx(xs[i]))},${cy(sy(y))}`;
    pen = true;
  }
  return d;
}

/** Banda entre lo(x) y hi(x); corta en los puntos no finitos (un polígono por tramo). */
export function bandPaths(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, sx: Scale, sy: Scale): string {
  let out = '';
  let seg: number[] = [];
  const flush = () => {
    if (seg.length >= 2) {
      let d = '';
      seg.forEach((i, k) => (d += `${k ? 'L' : 'M'}${sx(xs[i])},${cy(sy(hi[i]))}`));
      for (let k = seg.length - 1; k >= 0; k--) d += `L${sx(xs[seg[k]])},${cy(sy(lo[seg[k]]))}`;
      out += `${d}Z`;
    }
    seg = [];
  };
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(lo[i]) && Number.isFinite(hi[i])) seg.push(i);
    else flush();
  }
  flush();
  return out;
}

/* ------------------------------------------------------------------ */
/* Normal estándar                                                     */
/* ------------------------------------------------------------------ */

export const SQ2PI = Math.sqrt(2 * Math.PI);
export const phi = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}
export const Phi = (x: number) => 0.5 * erfc(-x / Math.SQRT2);
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  // Acklam, refinado con un paso de Newton
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x: number;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = Phi(x) - p;
  return x - e / Math.max(phi(x), 1e-300);
}

/* ------------------------------------------------------------------ */
/* Familias y enlaces                                                  */
/* ------------------------------------------------------------------ */

export type FamKey = 'normal' | 'binomial' | 'poisson' | 'gamma';
export type LinkKey = 'identity' | 'logit' | 'probit' | 'log' | 'inverse';

export interface Link {
  label: string;
  /** g(μ) en TeX */
  gTex: string;
  /** g⁻¹(η) en TeX */
  invTex: string;
  inv: (eta: number) => number;
}

export const LINKS: Record<LinkKey, Link> = {
  identity: { label: 'identidad', gTex: '\\mu', invTex: '\\eta', inv: (e) => e },
  logit: { label: 'logit', gTex: '\\log\\frac{\\mu}{1-\\mu}', invTex: '\\frac{1}{1+e^{-\\eta}}', inv: (e) => 1 / (1 + Math.exp(-e)) },
  probit: { label: 'probit', gTex: '\\Phi^{-1}(\\mu)', invTex: '\\Phi(\\eta)', inv: (e) => Phi(e) },
  log: { label: 'log', gTex: '\\log\\mu', invTex: 'e^{\\eta}', inv: (e) => Math.exp(e) },
  inverse: { label: 'inversa', gTex: '1/\\mu', invTex: '1/\\eta', inv: (e) => 1 / e },
};

export interface Family {
  label: string;
  /** función de varianza V(μ) en TeX */
  VTex: string;
  V: (mu: number) => number;
  /** dispersión φ usada en la simulación */
  phi: number;
  canonical: LinkKey;
  /** texto del enlace canónico (la inversa canónica de la gamma es −1/μ; statsmodels usa 1/μ) */
  canonicalTex: string;
  /** rango de medias válido */
  valid: (mu: number) => boolean;
  rangeTex: string;
}

export const FAMILIES: Record<FamKey, Family> = {
  normal: { label: 'normal', VTex: '1', V: () => 1, phi: 0.36, canonical: 'identity', canonicalTex: '\\mu', valid: (m) => Number.isFinite(m), rangeTex: '\\mu \\in \\R' },
  binomial: { label: 'binomial', VTex: '\\mu(1-\\mu)', V: (m) => m * (1 - m), phi: 1 / 12, canonical: 'logit', canonicalTex: '\\log\\frac{\\mu}{1-\\mu}', valid: (m) => m > 0 && m < 1, rangeTex: '0 < \\mu < 1' },
  poisson: { label: 'Poisson', VTex: '\\mu', V: (m) => m, phi: 1, canonical: 'log', canonicalTex: '\\log\\mu', valid: (m) => m > 0 && Number.isFinite(m), rangeTex: '\\mu > 0' },
  gamma: { label: 'gamma', VTex: '\\mu^2', V: (m) => m * m, phi: 0.25, canonical: 'inverse', canonicalTex: '-1/\\mu', valid: (m) => m > 0 && Number.isFinite(m), rangeTex: '\\mu > 0' },
};

/** Número de ensayos de la binomial de la figura (se dibuja la proporción y/m, con φ/peso = 1/m). */
export const BIN_M = 12;

/* ------------------------------------------------------------------ */
/* Generadores aleatorios                                              */
/* ------------------------------------------------------------------ */

export interface Gen {
  uniform: () => number;
  normal: (mu?: number, sigma?: number) => number;
}

/** Cuantil de la Poisson de media mu en u (búsqueda secuencial; mu moderada). */
export function poissonQuantile(mu: number, u: number): number {
  let k = 0;
  let p = Math.exp(-mu);
  let F = p;
  while (u > F && k < 2000) {
    k++;
    p *= mu / k;
    F += p;
  }
  return k;
}

/** Cuantil de la binomial(m, p) en u. */
export function binomQuantile(m: number, pr: number, u: number): number {
  let F = 0;
  let pk = (1 - pr) ** m;
  for (let k = 0; k <= m; k++) {
    F += pk;
    if (u <= F) return k;
    pk *= ((m - k) / (k + 1)) * (pr / (1 - pr));
  }
  return m;
}

/** Gamma(forma a, escala 1) por Marsaglia y Tsang. */
export function gammaDraw(a: number, g: Gen): number {
  if (a < 1) return gammaDraw(a + 1, g) * g.uniform() ** (1 / a);
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x = g.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = g.uniform();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/** Poisson de media mu (Knuth en escala logarítmica por tramos, válido para mu moderada). */
export function poissonDraw(mu: number, g: Gen): number {
  if (mu <= 0) return 0;
  if (mu > 200) return Math.max(0, Math.round(mu + Math.sqrt(mu) * g.normal()));
  return poissonQuantile(mu, g.uniform());
}

/* ------------------------------------------------------------------ */
/* Álgebra pequeña                                                     */
/* ------------------------------------------------------------------ */

/** Resuelve A x = b para A simétrica definida positiva pequeña (Cholesky); null si falla. */
export function solveSPD(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const L = A.map((r) => r.map(() => 0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 1e-300) return null;
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  }
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k];
    y[i] = s / L[i][i];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Regresión logística con dos predictores: IRLS y descenso por gradiente */
/* ------------------------------------------------------------------ */

export interface LogitData {
  x1: Float64Array;
  x2: Float64Array;
  y: Float64Array;
}

export interface IrlsState {
  beta: number[];
  /** media, peso y respuesta de trabajo calculados con beta (los que usa el paso siguiente) */
  mu: Float64Array;
  w: Float64Array;
  z: Float64Array;
  eta: Float64Array;
  deviance: number;
  /** norma de la puntuación media ‖Xᵀ(y − μ)‖/n */
  grad: number;
}

const sigm = (e: number) => (e >= 0 ? 1 / (1 + Math.exp(-e)) : Math.exp(e) / (1 + Math.exp(e)));

export function logitState(d: LogitData, beta: number[]): IrlsState {
  const n = d.y.length;
  const mu = new Float64Array(n);
  const w = new Float64Array(n);
  const z = new Float64Array(n);
  const eta = new Float64Array(n);
  let dev = 0;
  let g0 = 0;
  let g1 = 0;
  let g2 = 0;
  for (let i = 0; i < n; i++) {
    const e = beta[0] + beta[1] * d.x1[i] + beta[2] * d.x2[i];
    const m = sigm(e);
    eta[i] = e;
    mu[i] = m;
    const wi = Math.max(m * (1 - m), 1e-300);
    w[i] = wi;
    z[i] = e + (d.y[i] - m) / wi;
    // desviación binaria: −2 log p(y | μ), estable para |η| grande
    const ll = d.y[i] > 0.5 ? -Math.log1p(Math.exp(-Math.abs(e))) - Math.max(0, -e) : -Math.log1p(Math.exp(-Math.abs(e))) - Math.max(0, e);
    dev -= 2 * ll;
    const r = d.y[i] - m;
    g0 += r;
    g1 += r * d.x1[i];
    g2 += r * d.x2[i];
  }
  return { beta, mu, w, z, eta, deviance: dev, grad: Math.hypot(g0, g1, g2) / n };
}

/** Un paso de IRLS: mínimos cuadrados ponderados de z sobre X con pesos w. */
export function irlsStep(d: LogitData, s: IrlsState): number[] {
  const n = d.y.length;
  const A = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const b = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const xi = [1, d.x1[i], d.x2[i]];
    for (let j = 0; j < 3; j++) {
      b[j] += s.w[i] * xi[j] * s.z[i];
      for (let k = 0; k < 3; k++) A[j][k] += s.w[i] * xi[j] * xi[k];
    }
  }
  return solveSPD(A, b) ?? s.beta;
}

/** Iteraciones de IRLS desde β = 0 (incluye el estado inicial). */
export function irlsPath(d: LogitData, maxIter: number): IrlsState[] {
  const out: IrlsState[] = [logitState(d, [0, 0, 0])];
  for (let t = 0; t < maxIter; t++) {
    const nb = irlsStep(d, out[out.length - 1]);
    out.push(logitState(d, nb));
  }
  return out;
}

/** Descenso por gradiente sobre la log-verosimilitud media; devuelve la norma del gradiente tras cada paso. */
export function gdPath(d: LogitData, lr: number, maxIter: number, tol: number): { grad: Float64Array; hit: number } {
  const n = d.y.length;
  const grad = new Float64Array(maxIter + 1);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let hit = -1;
  for (let t = 0; t <= maxIter; t++) {
    let g0 = 0;
    let g1 = 0;
    let g2 = 0;
    for (let i = 0; i < n; i++) {
      const r = d.y[i] - sigm(b0 + b1 * d.x1[i] + b2 * d.x2[i]);
      g0 += r;
      g1 += r * d.x1[i];
      g2 += r * d.x2[i];
    }
    g0 /= n;
    g1 /= n;
    g2 /= n;
    grad[t] = Math.hypot(g0, g1, g2);
    if (hit < 0 && grad[t] < tol) hit = t;
    b0 += lr * g0;
    b1 += lr * g1;
    b2 += lr * g2;
  }
  return { grad, hit };
}

/* ------------------------------------------------------------------ */
/* Recuentos con un predictor: Poisson, binomial negativa, cuasi y sándwich */
/* ------------------------------------------------------------------ */

export interface CountFit {
  b0: number;
  b1: number;
  /** errores estándar de b1: modelo, cuasi (φ̂ de Pearson) y sándwich */
  se: number;
  seQuasi: number;
  seSand: number;
  deviance: number;
  pearson: number;
  alpha: number;
  ok: boolean;
}

/**
 * Ajuste por IRLS de log μ = b0 + b1 x con varianza μ + α μ² (α = 0: Poisson).
 * Devuelve también la desviación de Poisson y el estadístico de Pearson con esa varianza.
 */
export function fitCounts(x: ArrayLike<number>, y: ArrayLike<number>, alpha: number, start?: [number, number]): CountFit {
  const n = y.length;
  let b0 = 0;
  let b1 = 0;
  if (start) [b0, b1] = start;
  else {
    let s = 0;
    for (let i = 0; i < n; i++) s += y[i];
    b0 = Math.log(Math.max(s / n, 0.1));
  }
  let ok = true;
  let a00 = 0;
  let a01 = 0;
  let a11 = 0;
  for (let it = 0; it < 40; it++) {
    a00 = 0;
    a01 = 0;
    a11 = 0;
    let r0 = 0;
    let r1 = 0;
    for (let i = 0; i < n; i++) {
      const m = Math.exp(b0 + b1 * x[i]);
      const w = m / (1 + alpha * m); // (dμ/dη)² / V(μ) con V = μ + αμ²
      const z = b0 + b1 * x[i] + (y[i] - m) / m;
      a00 += w;
      a01 += w * x[i];
      a11 += w * x[i] * x[i];
      r0 += w * z;
      r1 += w * z * x[i];
    }
    const det = a00 * a11 - a01 * a01;
    if (!(det > 0)) {
      ok = false;
      break;
    }
    const n0 = (a11 * r0 - a01 * r1) / det;
    const n1 = (a00 * r1 - a01 * r0) / det;
    const ch = Math.abs(n0 - b0) + Math.abs(n1 - b1);
    b0 = n0;
    b1 = n1;
    if (!Number.isFinite(b0) || !Number.isFinite(b1) || Math.abs(b0) > 50) {
      ok = false;
      break;
    }
    if (ch < 1e-10) break;
  }
  // información en el óptimo, desviación, Pearson y carne del sándwich
  a00 = 0;
  a01 = 0;
  a11 = 0;
  let m00 = 0;
  let m01 = 0;
  let m11 = 0;
  let dev = 0;
  let pear = 0;
  for (let i = 0; i < n; i++) {
    const m = Math.exp(b0 + b1 * x[i]);
    const v = m + alpha * m * m;
    const w = (m * m) / v;
    a00 += w;
    a01 += w * x[i];
    a11 += w * x[i] * x[i];
    const u = ((y[i] - m) * m) / v; // contribución a la puntuación (sin x)
    m00 += u * u;
    m01 += u * u * x[i];
    m11 += u * u * x[i] * x[i];
    dev += 2 * ((y[i] > 0 ? y[i] * Math.log(y[i] / m) : 0) - (y[i] - m));
    pear += ((y[i] - m) * (y[i] - m)) / v;
  }
  const det = a00 * a11 - a01 * a01;
  const i00 = a11 / det;
  const i01 = -a01 / det;
  const i11 = a00 / det;
  const v11 = i11; // var(b1) con φ = 1
  // sándwich: B M B, componente (1, 1)
  const sand = i01 * (i01 * m00 + i11 * m01) + i11 * (i01 * m01 + i11 * m11);
  const phiHat = pear / (n - 2);
  void i00;
  return { b0, b1, se: Math.sqrt(v11), seQuasi: Math.sqrt(v11 * phiHat), seSand: Math.sqrt(Math.max(sand, 0)), deviance: dev, pearson: pear, alpha, ok };
}

/** α por momentos (regresión auxiliar de Cameron y Trivedi): α̂ = Σ[(y − μ)² − y] / Σ μ², truncado en 0. */
export function alphaMoments(x: ArrayLike<number>, y: ArrayLike<number>, b0: number, b1: number): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < y.length; i++) {
    const m = Math.exp(b0 + b1 * x[i]);
    num += (y[i] - m) * (y[i] - m) - y[i];
    den += m * m;
  }
  return Math.max(0, num / den);
}

/** Binomial negativa: alterna α por momentos y el IRLS con varianza μ + αμ². */
export function fitNegBin(x: ArrayLike<number>, y: ArrayLike<number>, pois: CountFit): CountFit {
  let alpha = alphaMoments(x, y, pois.b0, pois.b1);
  let fit = fitCounts(x, y, alpha, [pois.b0, pois.b1]);
  for (let r = 0; r < 2; r++) {
    alpha = alphaMoments(x, y, fit.b0, fit.b1);
    fit = fitCounts(x, y, alpha, [fit.b0, fit.b1]);
  }
  return fit;
}
