// Utilidades de m03-l12 (cálculo vectorial: campos, integrales de línea y teoremas integrales).
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Pequeños ayudantes                                                  */
/* ------------------------------------------------------------------ */

/** Coordenada de SVG redondeada a centésimas (servidor y navegador coinciden). */
export const r2 = (x: number) => Math.round(x * 100) / 100;

export const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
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
        fontSize: 12,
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

/* ------------------------------------------------------------------ */
/* Color para canvas (rampas resueltas)                                */
/* ------------------------------------------------------------------ */

function hexToRgb(h: string): [number, number, number] {
  const s = h.trim();
  if (s.startsWith('rgb')) {
    const m = s.match(/[\d.]+/g) ?? ['0', '0', '0'];
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  }
  let x = s.replace('#', '');
  if (x.length === 3) x = x.split('').map((ch) => ch + ch).join('');
  const n = parseInt(x.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(c1: string, c2: string, t: number): string {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  const u = Math.min(1, Math.max(0, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}

/** Rampa divergente: v ∈ [-1, 1] → neg ... mid ... pos. */
export function diverging(neg: string, mid: string, pos: string, v: number): string {
  return v < 0 ? mix(mid, neg, Math.min(1, -v)) : mix(mid, pos, Math.min(1, v));
}

/* ------------------------------------------------------------------ */
/* Cuadratura de Gauss-Legendre compuesta                              */
/* ------------------------------------------------------------------ */

const GX = [0, 0.5384693101056831, -0.5384693101056831, 0.906179845938664, -0.906179845938664];
const GW = [0.5688888888888889, 0.4786286704993665, 0.4786286704993665, 0.2369268850561891, 0.2369268850561891];

/** ∫ₐᵇ f con n subintervalos y 5 nodos de Gauss-Legendre en cada uno. */
export function integrate(f: (t: number) => number, a: number, b: number, n = 16): number {
  const h = (b - a) / n;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const m = a + (i + 0.5) * h;
    for (let k = 0; k < 5; k++) s += GW[k] * f(m + 0.5 * h * GX[k]);
  }
  return 0.5 * h * s;
}

/** Nodos y pesos de Gauss-Legendre de la cuadratura compuesta sobre [a, b]. */
export function gaussNodes(a: number, b: number, n: number): { t: number; w: number }[] {
  const h = (b - a) / n;
  const out: { t: number; w: number }[] = [];
  for (let i = 0; i < n; i++) {
    const m = a + (i + 0.5) * h;
    for (let k = 0; k < 5; k++) out.push({ t: m + 0.5 * h * GX[k], w: 0.5 * h * GW[k] });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Campos planos                                                       */
/* ------------------------------------------------------------------ */

export type F2 = (p: Vec2) => Vec2;

/** Divergencia por diferencias centradas (la traza del jacobiano). */
export function divNum(F: F2, p: Vec2, h = 1e-4): number {
  const a = F([p[0] + h, p[1]])[0];
  const b = F([p[0] - h, p[1]])[0];
  const c = F([p[0], p[1] + h])[1];
  const d = F([p[0], p[1] - h])[1];
  return (a - b + c - d) / (2 * h);
}

/** Rotacional escalar ∂F₂/∂x − ∂F₁/∂y por diferencias centradas. */
export function curlNum(F: F2, p: Vec2, h = 1e-4): number {
  const a = F([p[0] + h, p[1]])[1];
  const b = F([p[0] - h, p[1]])[1];
  const c = F([p[0], p[1] + h])[0];
  const d = F([p[0], p[1] - h])[0];
  return (a - b - c + d) / (2 * h);
}

export function rk4(F: F2, p: Vec2, h: number): Vec2 {
  const k1 = F(p);
  const k2 = F([p[0] + 0.5 * h * k1[0], p[1] + 0.5 * h * k1[1]]);
  const k3 = F([p[0] + 0.5 * h * k2[0], p[1] + 0.5 * h * k2[1]]);
  const k4 = F([p[0] + h * k3[0], p[1] + h * k3[1]]);
  return [p[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), p[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
}

/* Mezcla gaussiana isótropa: su score ∇log p es un campo conservativo (gradiente de log p). */
export const MIX_MU: Vec2[] = [
  [-1.5, 0.7],
  [1.4, -0.9],
  [0.5, 1.8],
];
export const MIX_W = [0.4, 0.35, 0.25];
export const MIX_SIGMA = 0.8;

function mixResp(p: Vec2): { r: number[]; lse: number } {
  const e = MIX_MU.map((m, k) => Math.log(MIX_W[k]) - ((p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2) / (2 * MIX_SIGMA ** 2));
  const mx = Math.max(...e);
  const ex = e.map((v) => Math.exp(v - mx));
  const s = ex.reduce((a, b) => a + b, 0);
  return { r: ex.map((v) => v / s), lse: mx + Math.log(s) };
}

/** log p(x) de la mezcla, salvo la constante de normalización. */
export function logMix(p: Vec2): number {
  return mixResp(p).lse;
}

/** ∇log p(x) de la mezcla: Σ r_k(x) (μ_k − x) / σ². */
export function mixScore(p: Vec2): Vec2 {
  const { r } = mixResp(p);
  let x = 0;
  let y = 0;
  for (let k = 0; k < r.length; k++) {
    x += (r[k] * (MIX_MU[k][0] - p[0])) / MIX_SIGMA ** 2;
    y += (r[k] * (MIX_MU[k][1] - p[1])) / MIX_SIGMA ** 2;
  }
  return [x, y];
}

/* ------------------------------------------------------------------ */
/* Curvas de Bézier cúbicas                                            */
/* ------------------------------------------------------------------ */

export type Bez = [Vec2, Vec2, Vec2, Vec2];

export function bezPos(b: Bez, t: number): Vec2 {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return [w0 * b[0][0] + w1 * b[1][0] + w2 * b[2][0] + w3 * b[3][0], w0 * b[0][1] + w1 * b[1][1] + w2 * b[2][1] + w3 * b[3][1]];
}

export function bezVel(b: Bez, t: number): Vec2 {
  const u = 1 - t;
  const w0 = 3 * u * u;
  const w1 = 6 * u * t;
  const w2 = 3 * t * t;
  return [
    w0 * (b[1][0] - b[0][0]) + w1 * (b[2][0] - b[1][0]) + w2 * (b[3][0] - b[2][0]),
    w0 * (b[1][1] - b[0][1]) + w1 * (b[2][1] - b[1][1]) + w2 * (b[3][1] - b[2][1]),
  ];
}

/** Trabajo ∫ F·dr a lo largo de la curva y su acumulado en m + 1 puntos (t = i/m). */
export function bezWork(F: F2, b: Bez, m = 100): { total: number; cum: number[] } {
  const cum = [0];
  let acc = 0;
  for (let i = 0; i < m; i++) {
    acc += integrate((t) => {
      const v = bezVel(b, t);
      const f = F(bezPos(b, t));
      return f[0] * v[0] + f[1] * v[1];
    }, i / m, (i + 1) / m, 1);
    cum.push(acc);
  }
  return { total: acc, cum };
}

/** Distancia mínima de una curva de Bézier a un punto (muestreo). */
export function bezMinDist(b: Bez, q: Vec2, m = 200): number {
  let best = Infinity;
  for (let i = 0; i <= m; i++) {
    const p = bezPos(b, i / m);
    best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  return best;
}

/** Variación total del ángulo polar alrededor de q a lo largo de una poligonal (en radianes). */
export function angleSweep(pts: Vec2[], q: Vec2): number {
  let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = Math.atan2(pts[i][1] - q[1], pts[i][0] - q[0]);
    const b = Math.atan2(pts[i + 1][1] - q[1], pts[i + 1][0] - q[0]);
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    s += d;
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Polígonos: fórmula del cordón, número de vueltas, remuestreo        */
/* ------------------------------------------------------------------ */

/** Área con signo (½∮ x dy − y dx) de un polígono cerrado respecto a un origen o. */
export function shoelace(pts: Vec2[], o: Vec2 = [0, 0]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += (a[0] - o[0]) * (b[1] - o[1]) - (b[0] - o[0]) * (a[1] - o[1]);
  }
  return 0.5 * s;
}

/** Número de vueltas de un polígono cerrado alrededor de un punto (regla de los cruces con signo). */
export function windingNumber(pts: Vec2[], p: Vec2): number {
  let wn = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const left = (b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1]);
    if (a[1] <= p[1]) {
      if (b[1] > p[1] && left > 0) wn++;
    } else if (b[1] <= p[1] && left < 0) wn--;
  }
  return wn;
}

/** Remuestrea una poligonal cerrada a n puntos equiespaciados en longitud de arco. */
export function resampleClosed(pts: Vec2[], n: number): Vec2[] {
  const m = pts.length;
  const seg: number[] = [];
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % m];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    total += d;
  }
  if (total < 1e-9) return pts;
  const out: Vec2[] = [];
  let i = 0;
  let acc = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / n;
    while (i < m - 1 && acc + seg[i] < target) {
      acc += seg[i];
      i++;
    }
    const a = pts[i];
    const b = pts[(i + 1) % m];
    const u = seg[i] > 0 ? (target - acc) / seg[i] : 0;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return out;
}

/** n puntos de una curva cerrada paramétrica en sentido creciente de t. */
export function sample(f: (t: number) => Vec2, n: number): Vec2[] {
  return Array.from({ length: n }, (_, i) => f((2 * Math.PI * i) / n));
}

/* ------------------------------------------------------------------ */
/* Score matching 1D: distribuciones con soporte [lo, hi]               */
/* ------------------------------------------------------------------ */

export type DistKey = 'mix' | 'exp' | 'half';

export interface Dist1 {
  label: string;
  lo: number;
  hi: number;
  /** densidad y score verdadero (log p)' dentro del soporte */
  p: (x: number) => number;
  s: (x: number) => number;
}

const gauss = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

export const DISTS: Record<DistKey, Dist1> = {
  mix: {
    label: 'Mezcla de dos gaussianas (soporte ℝ)',
    lo: -7,
    hi: 7,
    p: (x) => 0.4 * gauss(x, -1.3, 0.55) + 0.6 * gauss(x, 1.1, 0.8),
    s: (x) => {
      const a = 0.4 * gauss(x, -1.3, 0.55);
      const b = 0.6 * gauss(x, 1.1, 0.8);
      const p = a + b;
      return p < 1e-300 ? 0 : (a * (-(x + 1.3) / 0.55 ** 2) + b * (-(x - 1.1) / 0.8 ** 2)) / p;
    },
  },
  exp: {
    label: 'Exponencial e⁻ˣ en [0, ∞)',
    lo: 0,
    hi: 14,
    p: (x) => Math.exp(-x),
    s: () => -1,
  },
  half: {
    label: 'Normal truncada en [0, ∞)',
    lo: 0,
    hi: 7,
    p: (x) => 2 * gauss(x, 0, 1),
    s: (x) => -x,
  },
};

export interface Moments1 {
  m1: number;
  m2: number;
  /** ∫ p s*, ∫ x p s*, ½∫ p s*² */
  ps: number;
  xps: number;
  c: number;
  /** p en los extremos del soporte */
  pLo: number;
  pHi: number;
}

/** Momentos de la distribución por cuadratura de Gauss-Legendre (el soporte entero). */
export function moments1(d: Dist1): Moments1 {
  const nodes = gaussNodes(d.lo, d.hi, 280);
  let m1 = 0;
  let m2 = 0;
  let ps = 0;
  let xps = 0;
  let c = 0;
  for (const { t: x, w } of nodes) {
    const p = d.p(x);
    const s = d.s(x);
    m1 += w * p * x;
    m2 += w * p * x * x;
    ps += w * p * s;
    xps += w * p * s * x;
    c += 0.5 * w * p * s * s;
  }
  return { m1, m2, ps, xps, c, pLo: d.p(d.lo), pHi: d.p(d.hi) };
}

/** Objetivo explícito, implícito (Hyvärinen) y término de frontera para s(x) = t1 + t2 x. */
export function sm1(m: Moments1, d: Dist1, t1: number, t2: number) {
  const es2 = t1 * t1 + 2 * t1 * t2 * m.m1 + t2 * t2 * m.m2; // E[s²]
  const ess = t1 * m.ps + t2 * m.xps; // E[s s*]
  const esm = 0.5 * es2 - ess + m.c;
  const ism = 0.5 * es2 + t2;
  const sLo = t1 + t2 * d.lo;
  const sHi = t1 + t2 * d.hi;
  const bnd = m.pHi * sHi - m.pLo * sLo; // [p s] en la frontera del soporte
  return { esm, ism, c: m.c, bnd };
}

/** Minimizadores de los dos objetivos (ecuaciones normales 2×2). */
export function sm1Minimizers(m: Moments1) {
  const det = m.m2 - m.m1 * m.m1;
  const solve = (r1: number, r2: number): Vec2 => [(m.m2 * r1 - m.m1 * r2) / det, (-m.m1 * r1 + r2) / det];
  return { esm: solve(m.ps, m.xps), ism: solve(0, -1) };
}
