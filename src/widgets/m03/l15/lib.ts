/*
  Utilidades compartidas por los interactivos de m03-l15 (series y transformada de Fourier).
  Formato numérico con signo menos tipográfico, texto SVG en coordenadas matemáticas, funciones periódicas de
  ejemplo con sus coeficientes exactos, sumas parciales tabuladas y transformadas de las funciones del interactivo
  de convolución. Convención de la transformada: f̂(ξ) = ∫ f(x) e^{−2πixξ} dx (frecuencia ordinaria).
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

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (k: number) => String(k).split('').map((c) => SUP[c] ?? c).join('');

/** Cifras significativas, con notación científica legible para números muy pequeños o grandes. */
export function sig(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : 'NaN';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e5) return String(Number(x.toPrecision(digits))).replace('-', '−');
  const [m, e] = x.toExponential(digits - 1).split('e');
  return `${m.replace('-', '−')}·10${sup(Number(e))}`;
}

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

/** Etiqueta pequeña de eje (sin negrita). */
export const tickStyle: CSSProperties = { fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' };

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Funciones periódicas en [−π, π) y sus coeficientes                  */
/* ------------------------------------------------------------------ */

/**
 * Serie real: f ~ a₀/2 + Σ_{k≥1} (a_k cos kx + b_k sin kx). Guardamos a[0..K], b[0..K] (b[0] = 0).
 * energy = (1/2π)∫|f|² (normalizada), para medir el error en L² por Parseval.
 */
export interface Periodic {
  f: (x: number) => number; // definida en todo R (extensión periódica)
  a: Float64Array;
  b: Float64Array;
  energy: number;
  /** saltos dentro de un periodo: posición, límite por la izquierda, límite por la derecha */
  jumps: { at: number; left: number; right: number }[];
}

export const KMAX = 64;
export const TAU = 2 * Math.PI;
/** reduce x a [−π, π) */
export const wrapPi = (x: number) => x - TAU * Math.floor((x + Math.PI) / TAU);

export type PresetKey = 'square' | 'saw' | 'tri' | 'smooth';
export const R_SMOOTH = 0.5;

export function presetPeriodic(key: PresetKey): Periodic {
  const a = new Float64Array(KMAX + 1);
  const b = new Float64Array(KMAX + 1);
  if (key === 'square') {
    for (let k = 1; k <= KMAX; k += 2) b[k] = 4 / (Math.PI * k);
    return {
      f: (x) => {
        const t = wrapPi(x);
        return t === 0 || t === -Math.PI ? 0 : t > 0 ? 1 : -1;
      },
      a,
      b,
      energy: 1,
      jumps: [
        { at: 0, left: -1, right: 1 },
        { at: Math.PI, left: 1, right: -1 },
      ],
    };
  }
  if (key === 'saw') {
    for (let k = 1; k <= KMAX; k++) b[k] = ((k % 2 === 1 ? 2 : -2) / (Math.PI * k));
    return {
      f: (x) => {
        const t = wrapPi(x);
        return t === -Math.PI ? 0 : t / Math.PI;
      },
      a,
      b,
      energy: 1 / 3,
      jumps: [{ at: Math.PI, left: 1, right: -1 }],
    };
  }
  if (key === 'tri') {
    for (let k = 1; k <= KMAX; k += 2) a[k] = -8 / (Math.PI * Math.PI * k * k);
    return { f: (x) => (2 / Math.PI) * Math.abs(wrapPi(x)) - 1, a, b, energy: 1 / 3, jumps: [] };
  }
  // suave (analítica): Σ r^k cos kx = (r cos x − r²)/(1 − 2r cos x + r²)
  const r = R_SMOOTH;
  for (let k = 1; k <= KMAX; k++) a[k] = r ** k;
  return {
    f: (x) => (r * Math.cos(x) - r * r) / (1 - 2 * r * Math.cos(x) + r * r),
    a,
    b,
    energy: (0.5 * r * r) / (1 - r * r),
    jumps: [],
  };
}

/** Coeficientes de una función muestreada en M puntos equiespaciados de [−π, π) (regla del trapecio = DFT). */
export function sampledPeriodic(samples: Float64Array): Periodic {
  const M = samples.length;
  const a = new Float64Array(KMAX + 1);
  const b = new Float64Array(KMAX + 1);
  let mean = 0;
  let e = 0;
  for (let j = 0; j < M; j++) {
    mean += samples[j];
    e += samples[j] * samples[j];
  }
  a[0] = (2 * mean) / M;
  for (let k = 1; k <= KMAX; k++) {
    let sc = 0;
    let ss = 0;
    for (let j = 0; j < M; j++) {
      const x = -Math.PI + (TAU * j) / M;
      sc += samples[j] * Math.cos(k * x);
      ss += samples[j] * Math.sin(k * x);
    }
    a[k] = (2 * sc) / M;
    b[k] = (2 * ss) / M;
  }
  const f = (x: number) => {
    const t = ((wrapPi(x) + Math.PI) / TAU) * M;
    const j = Math.floor(t);
    const u = t - j;
    return samples[j % M] * (1 - u) + samples[(j + 1) % M] * u;
  };
  const left = samples[M - 1];
  const right = samples[0];
  // la interpolación lineal cierra el periodo con un tramo de anchura 2π/M: si los extremos difieren, es un salto
  const jumps = Math.abs(left - right) > 0.08 ? [{ at: Math.PI, left, right }] : [];
  return { f, a, b, energy: e / M, jumps };
}

/** Tabla de cos(kx), sin(kx) para una rejilla fija, k = 0..KMAX. */
export function trigTable(xs: Float64Array) {
  const n = xs.length;
  const C = new Float64Array(n * (KMAX + 1));
  const S = new Float64Array(n * (KMAX + 1));
  for (let i = 0; i < n; i++)
    for (let k = 0; k <= KMAX; k++) {
      C[i * (KMAX + 1) + k] = Math.cos(k * xs[i]);
      S[i * (KMAX + 1) + k] = Math.sin(k * xs[i]);
    }
  return { C, S };
}

/** Suma parcial S_N en los puntos de la tabla. */
export function partialSum(P: Periodic, N: number, tab: { C: Float64Array; S: Float64Array }, n: number): Float64Array {
  const out = new Float64Array(n);
  const W = KMAX + 1;
  for (let i = 0; i < n; i++) {
    let s = P.a[0] / 2;
    for (let k = 1; k <= N; k++) s += P.a[k] * tab.C[i * W + k] + P.b[k] * tab.S[i * W + k];
    out[i] = s;
  }
  return out;
}

/** Suma parcial en un punto cualquiera. */
export function partialAt(P: Periodic, N: number, x: number): number {
  let s = P.a[0] / 2;
  for (let k = 1; k <= N; k++) s += P.a[k] * Math.cos(k * x) + P.b[k] * Math.sin(k * x);
  return s;
}

/**
 * Sobreoscilación de S_N junto a un salto, como fracción del salto: mayor exceso por encima del límite lateral,
 * buscado en una ventana de anchura proporcional a 1/N a cada lado.
 */
export function gibbsOvershoot(P: Periodic, N: number): { frac: number; at: number; value: number } | null {
  if (N < 1 || !P.jumps.length) return null;
  let best = { frac: -Infinity, at: 0, value: 0 };
  const w = (3 * Math.PI) / (N + 1);
  const steps = 240;
  for (const j of P.jumps) {
    const J = j.right - j.left;
    if (Math.abs(J) < 1e-9) continue;
    const s = Math.sign(J);
    for (let i = 1; i <= steps; i++) {
      const d = (w * i) / steps;
      const vr = partialAt(P, N, j.at + d);
      const fr = (s * (vr - j.right)) / Math.abs(J);
      // tolerancia: con picos iguales (saltos simétricos) se queda el primero encontrado, el de la derecha de x = 0
      if (fr > best.frac + 1e-9) best = { frac: fr, at: j.at + d, value: vr };
      const vl = partialAt(P, N, j.at - d);
      const fl = (s * (j.left - vl)) / Math.abs(J);
      if (fl > best.frac + 1e-9) best = { frac: fl, at: j.at - d, value: vl };
    }
  }
  return Number.isFinite(best.frac) ? best : null;
}

/** Amplitud del armónico k: √(a_k² + b_k²). */
export const amp = (P: Periodic, k: number) => Math.hypot(P.a[k], P.b[k]);

/** Pendiente por mínimos cuadrados de log y frente a log x. */
export function loglogSlope(pts: [number, number][]): number {
  const Q = pts.filter(([x, y]) => x > 0 && y > 1e-12);
  if (Q.length < 2) return NaN;
  const X = Q.map((p) => Math.log(p[0]));
  const Y = Q.map((p) => Math.log(p[1]));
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

/* ------------------------------------------------------------------ */
/* Funciones de masa 1 para la convolución y sus transformadas         */
/* ------------------------------------------------------------------ */

export type ShapeKey = 'rect' | 'gauss' | 'exp';

/** sinc normalizada: sin(πu)/(πu). */
export const sinc = (u: number) => (Math.abs(u) < 1e-8 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u));

/** Densidad de masa 1 con parámetro de anchura w (rect: anchura total; gauss: σ; exp: τ). */
export function shapeFn(kind: ShapeKey, w: number): (x: number) => number {
  if (kind === 'rect') return (x) => (Math.abs(x) <= w / 2 ? 1 / w : 0);
  if (kind === 'gauss') return (x) => Math.exp((-x * x) / (2 * w * w)) / (w * Math.sqrt(TAU));
  return (x) => (x >= 0 ? Math.exp(-x / w) / w : 0);
}

/** Transformada (parte real, parte imaginaria) en la convención e^{−2πixξ}. */
export function shapeFT(kind: ShapeKey, w: number): (xi: number) => Vec2 {
  if (kind === 'rect') return (xi) => [sinc(w * xi), 0];
  if (kind === 'gauss') return (xi) => [Math.exp(-2 * Math.PI * Math.PI * w * w * xi * xi), 0];
  // 1/(1 + 2πiτξ) = (1 − 2πiτξ)/(1 + 4π²τ²ξ²)
  return (xi) => {
    const t = TAU * w * xi;
    const d = 1 + t * t;
    return [1 / d, -t / d];
  };
}

/** Varianza de la densidad (para comprobar que las varianzas se suman al convolucionar). */
export function shapeVar(kind: ShapeKey, w: number): number {
  if (kind === 'rect') return (w * w) / 12;
  if (kind === 'gauss') return w * w;
  return w * w;
}

export const SHAPE_LABEL: Record<ShapeKey, string> = { rect: 'Rectángulo', gauss: 'Gaussiana', exp: 'Exponencial' };
export const SHAPE_PARAM: Record<ShapeKey, string> = { rect: 'Anchura', gauss: '$\\sigma$', exp: '$\\tau$' };
