/*
  Utilidades compartidas por los interactivos de m11-l02 (regresión lineal).
  Álgebra 2×2 simétrica, ajustes de una recta por mínimos cuadrados y por mínima desviación absoluta,
  generadores de datos con semilla (todos los datos de las figuras salen de aquí: modelos explícitos que
  describe el texto) y una etiqueta SVG para los planos.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, r2, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Texto dentro de un Plot                                             */
/* ------------------------------------------------------------------ */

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
/* Álgebra 2×2 simétrica                                               */
/* ------------------------------------------------------------------ */

/** Autovalores (l1 ≥ l2) y autovectores unitarios de [[a, b], [b, c]]. */
export function symEig(a: number, b: number, c: number): { l1: number; l2: number; v1: Vec2; v2: Vec2 } {
  const m = (a + c) / 2;
  const d = Math.hypot((a - c) / 2, b);
  const l1 = m + d;
  const l2 = m - d;
  let v1: Vec2;
  if (Math.abs(b) > 1e-14 * (Math.abs(a) + Math.abs(c) + 1)) {
    v1 = [b, l1 - a];
  } else v1 = a >= c ? [1, 0] : [0, 1];
  const n = Math.hypot(v1[0], v1[1]);
  v1 = [v1[0] / n, v1[1] / n];
  return { l1, l2, v1, v2: [-v1[1], v1[0]] };
}

/* ------------------------------------------------------------------ */
/* Ajustes de una recta y = b + a x                                    */
/* ------------------------------------------------------------------ */

export interface Line {
  b: number;
  a: number;
}

/** Mínimos cuadrados con término independiente (forma centrada, estable). */
export function fitLS(xs: number[], ys: number[]): Line {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
  }
  const a = sxx > 0 ? sxy / sxx : 0;
  return { b: my - a * mx, a };
}

/**
 * Mínima desviación absoluta exacta para una recta: el problema es un programa lineal y siempre hay una solución
 * óptima que pasa por dos de los puntos (un vértice), así que basta con probar todos los pares. O(n³) con n pequeño.
 */
export function fitLAD(xs: number[], ys: number[]): Line {
  const n = xs.length;
  let best: Line = fitLS(xs, ys);
  let bestS = sad(xs, ys, best);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(xs[j] - xs[i]) < 1e-9) continue;
      const a = (ys[j] - ys[i]) / (xs[j] - xs[i]);
      const l = { b: ys[i] - a * xs[i], a };
      const s = sad(xs, ys, l);
      if (s < bestS - 1e-12) {
        best = l;
        bestS = s;
      }
    }
  return best;
}

export const residuals = (xs: number[], ys: number[], l: Line) => xs.map((x, i) => ys[i] - l.b - l.a * x);
export const rss = (xs: number[], ys: number[], l: Line) => residuals(xs, ys, l).reduce((s, r) => s + r * r, 0);
export const sad = (xs: number[], ys: number[], l: Line) => residuals(xs, ys, l).reduce((s, r) => s + Math.abs(r), 0);

export type Noise = 'gauss' | 'laplace';

/**
 * Log-verosimilitud perfilada de una recta: la escala se sustituye por su estimador de máxima verosimilitud dada la
 * recta (σ̂² = RSS/n para el ruido gaussiano, b̂ = SAD/n para el de Laplace).
 */
export function profileLogLik(xs: number[], ys: number[], l: Line, noise: Noise): { ll: number; scale: number } {
  const n = xs.length;
  if (noise === 'gauss') {
    const s2 = Math.max(rss(xs, ys, l) / n, 1e-12);
    return { ll: -(n / 2) * (Math.log(2 * Math.PI * s2) + 1), scale: Math.sqrt(s2) };
  }
  const b = Math.max(sad(xs, ys, l) / n, 1e-12);
  return { ll: -n * (Math.log(2 * b) + 1), scale: b };
}

/** Densidad del ruido de media 0: gaussiana de desviación típica s o Laplace de escala s. */
export const noisePdf = (r: number, s: number, noise: Noise) =>
  noise === 'gauss' ? Math.exp(-(r * r) / (2 * s * s)) / (Math.sqrt(2 * Math.PI) * s) : Math.exp(-Math.abs(r) / s) / (2 * s);

/* ------------------------------------------------------------------ */
/* Datos (modelos explícitos, con semilla)                             */
/* ------------------------------------------------------------------ */

/**
 * Nube del interactivo del modelo de ruido: 12 puntos de y = 1 + 0.5 x + 0.35 ε, ε ~ N(0, 1), con x equiespaciado
 * en [0.6, 9.4], y dos atípicos que el lector arrastra.
 */
export function noiseCloud(): { xs: number[]; ys: number[] } {
  const g = rng(11);
  const xs = Array.from({ length: 12 }, (_, i) => r2(0.6 + 0.8 * i));
  const ys = xs.map((x) => 1 + 0.5 * x + 0.35 * g.normal());
  return { xs, ys };
}
export const OUTLIERS_INIT: Vec2[] = [
  [7.0, 0.4],
  [8.6, 0.9],
];

/**
 * Datos del interactivo de condicionamiento: n = 40 valores u estandarizados exactamente (media 0, varianza 1, con
 * divisor n) y respuestas y = 1 + 0.8 x + 0.5 ε con x = m + s u. Así XᵀX/n = [[1, m], [m, m² + s²]].
 */
export function gdBase(): { u: number[]; eps: number[] } {
  const g = rng(5);
  const n = 40;
  const raw = Array.from({ length: n }, () => g.normal());
  const mu = raw.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(raw.reduce((s, v) => s + (v - mu) ** 2, 0) / n);
  const u = raw.map((v) => (v - mu) / sd);
  const eps = Array.from({ length: n }, () => g.normal());
  return { u, eps };
}

/**
 * Flujo del interactivo LMS: x_t ~ N(0, 1) y ruido ε_t ~ N(0, 1) con semilla fija. La respuesta se construye en el
 * widget con la relación vigente en cada instante.
 */
export function lmsStream(T: number): { xs: number[]; eps: number[] } {
  const g = rng(23);
  const xs: number[] = [];
  const eps: number[] = [];
  for (let t = 0; t < T; t++) {
    xs.push(g.normal());
    eps.push(g.normal());
  }
  return { xs, eps };
}
