/*
  Utilidades compartidas por los interactivos de m03-l14 (convergencia uniforme y aproximación).
  Formato numérico con signo menos tipográfico, texto SVG en coordenadas matemáticas, polinomios de Bernstein
  con evaluación estable (pesos binomiales desde la moda, sin coeficientes binomiales gigantes) e interpolación
  de Chebyshev por la fórmula baricéntrica.
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin "−0". */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Cifras significativas, con notación científica legible para números muy pequeños o grandes. */
export function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : 'NaN';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e5) return String(Number(x.toPrecision(digits))).replace('-', '−');
  const [m, e] = x.toExponential(digits - 1).split('e');
  return `${m.replace('-', '−')}·10${sup(Number(e))}`;
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (k: number) => String(k).split('').map((c) => SUP[c] ?? c).join('');

/** Redondeo a centésimas para coordenadas de píxel (evita discrepancias de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Texto SVG dentro de un <Plot>                                       */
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
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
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

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Bernstein                                                           */
/* ------------------------------------------------------------------ */

const LOGFACT: number[] = [0];
function logFact(n: number) {
  while (LOGFACT.length <= n) LOGFACT.push(LOGFACT[LOGFACT.length - 1] + Math.log(LOGFACT.length));
  return LOGFACT[n];
}

/**
 * Pesos binomiales b_{n,k}(x) = C(n,k) x^k (1-x)^(n-k), k = 0..n. Se calcula el de la moda en escala logarítmica
 * y los demás con el cociente b_{k+1}/b_k = (n-k)/(k+1) · x/(1-x), hacia arriba y hacia abajo, cortando cuando el
 * peso cae por debajo de 1e-17 veces el máximo. Así no aparecen C(n,k) del orden de 10^300 ni x^k que se anulan.
 */
export function binomWeights(n: number, x: number, out?: Float64Array): Float64Array {
  const w = out && out.length >= n + 1 ? out : new Float64Array(n + 1);
  w.fill(0, 0, n + 1);
  if (x <= 0) {
    w[0] = 1;
    return w;
  }
  if (x >= 1) {
    w[n] = 1;
    return w;
  }
  const m = Math.min(n, Math.max(0, Math.floor((n + 1) * x)));
  const lx = Math.log(x);
  const l1x = Math.log1p(-x);
  const wm = Math.exp(logFact(n) - logFact(m) - logFact(n - m) + m * lx + (n - m) * l1x);
  w[m] = wm;
  const r = x / (1 - x);
  const tiny = wm * 1e-17;
  for (let k = m; k < n; k++) {
    const v = (w[k] * (n - k) * r) / (k + 1);
    if (v < tiny) break;
    w[k + 1] = v;
  }
  for (let k = m; k > 0; k--) {
    const v = (w[k] * k) / ((n - k + 1) * r);
    if (v < tiny) break;
    w[k - 1] = v;
  }
  return w;
}

/** B_n f evaluado en los puntos xs, a partir de las muestras f(k/n). */
export function bernsteinEval(samples: ArrayLike<number>, xs: ArrayLike<number>): Float64Array {
  const n = samples.length - 1;
  const out = new Float64Array(xs.length);
  const w = new Float64Array(n + 1);
  for (let i = 0; i < xs.length; i++) {
    binomWeights(n, xs[i], w);
    let s = 0;
    for (let k = 0; k <= n; k++) if (w[k] !== 0) s += w[k] * samples[k];
    out[i] = s;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Chebyshev (primera especie) en [0, 1], fórmula baricéntrica         */
/* ------------------------------------------------------------------ */

export function chebNodes(n: number): { t: Float64Array; w: Float64Array } {
  const t = new Float64Array(n + 1);
  const w = new Float64Array(n + 1);
  for (let j = 0; j <= n; j++) {
    const th = ((2 * j + 1) * Math.PI) / (2 * n + 2);
    t[j] = (1 + Math.cos(th)) / 2;
    w[j] = (j % 2 === 0 ? 1 : -1) * Math.sin(th);
  }
  return { t, w };
}

/** Interpolante de grado n en los n+1 nodos de Chebyshev, evaluado en xs. */
export function chebInterpEval(f: (x: number) => number, n: number, xs: ArrayLike<number>): Float64Array {
  const { t, w } = chebNodes(n);
  const fv = new Float64Array(n + 1);
  for (let j = 0; j <= n; j++) fv[j] = f(t[j]);
  const out = new Float64Array(xs.length);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    let num_ = 0;
    let den = 0;
    let exact = -1;
    for (let j = 0; j <= n; j++) {
      const d = x - t[j];
      if (d === 0) {
        exact = j;
        break;
      }
      const c = w[j] / d;
      num_ += c * fv[j];
      den += c;
    }
    out[i] = exact >= 0 ? fv[exact] : num_ / den;
  }
  return out;
}

/** Rejilla uniforme de m+1 puntos en [a, b]. */
export function grid(a: number, b: number, m: number): Float64Array {
  const g = new Float64Array(m + 1);
  for (let i = 0; i <= m; i++) g[i] = a + ((b - a) * i) / m;
  return g;
}

/** Pendiente por mínimos cuadrados de log y frente a log x. */
export function loglogSlope(pts: [number, number][]): number {
  const P = pts.filter(([x, y]) => x > 0 && y > 0);
  if (P.length < 2) return NaN;
  const X = P.map((p) => Math.log(p[0]));
  const Y = P.map((p) => Math.log(p[1]));
  const mx = X.reduce((s, v) => s + v, 0) / X.length;
  const my = Y.reduce((s, v) => s + v, 0) / Y.length;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < X.length; i++) {
    sxy += (X[i] - mx) * (Y[i] - my);
    sxx += (X[i] - mx) ** 2;
  }
  return sxy / sxx;
}
