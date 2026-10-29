/*
  Utilidades compartidas por los interactivos de m04-l12 (esperanza condicional).
  Promedios por piezas de una partición de [0, 1] (la esperanza condicional respecto de una σ-álgebra finita),
  muestreo uniforme en la esfera, y dos primitivas de dibujo que el kit no trae: texto SVG en coordenadas
  matemáticas y un gancho para montar solo en el cliente.
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

export { useNarrow, num, rng, clamp, range } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Particiones de Ω = [0, 1] con la medida uniforme                      */
/* ------------------------------------------------------------------ */

/** Resolución de la rejilla: los cortes se colocan en múltiplos de 1/RES, así los promedios son exactos. */
export const RES = 2400;
/** Paso al que se redondean los cortes que pone el lector (múltiplo de 1/RES). */
export const CUT_STEP = 1 / 200;

/** Valores de Y en los puntos medios de la rejilla. */
export function sampleY(f: (w: number) => number): Float64Array {
  const ys = new Float64Array(RES);
  for (let i = 0; i < RES; i++) ys[i] = f((i + 0.5) / RES);
  return ys;
}

export interface Piece {
  a: number;
  b: number;
  /** promedio de Y en la pieza: el valor de E[Y | G] allí */
  mean: number;
}

/** Índice de rejilla de un corte (los cortes son múltiplos de 1/RES). */
const cutIndex = (c: number) => Math.round(c * RES);

/** E[Y | G] para la partición generada por `cuts` (ordenados, en (0, 1)), con Y dada por sus muestras. */
export function piecesOf(ys: Float64Array, cuts: number[]): Piece[] {
  const bounds = [0, ...cuts.map(cutIndex), RES];
  const out: Piece[] = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const i0 = bounds[k];
    const i1 = bounds[k + 1];
    if (i1 <= i0) continue;
    let s = 0;
    for (let i = i0; i < i1; i++) s += ys[i];
    out.push({ a: i0 / RES, b: i1 / RES, mean: s / (i1 - i0) });
  }
  return out;
}

/** Función escalonada de las piezas evaluada en la rejilla. */
export function stepValues(pieces: Piece[]): Float64Array {
  const z = new Float64Array(RES);
  for (const p of pieces) {
    const i0 = cutIndex(p.a);
    const i1 = cutIndex(p.b);
    for (let i = i0; i < i1; i++) z[i] = p.mean;
  }
  return z;
}

/** Momentos sobre la rejilla (medida uniforme): media, varianza y producto escalar. */
export const gMean = (a: Float64Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
};
export const gDot = (a: Float64Array, b: Float64Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s / a.length;
};
export const gVar = (a: Float64Array) => {
  const m = gMean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return s / a.length;
};

/** Cortes diádicos de nivel k: j / 2^k. */
export const dyadicCuts = (k: number) => Array.from({ length: 2 ** k - 1 }, (_, j) => (j + 1) / 2 ** k);

/** Camino rugoso reproducible (paseo aleatorio suavizado apenas), normalizado a amplitud ~1. */
export function roughPath(seed = 7): (w: number) => number {
  const r = rng(seed);
  const n = RES;
  const v = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) v[i] = v[i - 1] + r.normal() / Math.sqrt(n);
  // quita la tendencia lineal y reescala para que el camino quepa en [−1.2, 1.2]
  const end = v[n];
  let mx = 0;
  for (let i = 0; i <= n; i++) {
    v[i] -= (end * i) / n;
    mx = Math.max(mx, Math.abs(v[i]));
  }
  for (let i = 0; i <= n; i++) v[i] = (1.15 * v[i]) / (mx || 1);
  return (w: number) => v[Math.min(n, Math.max(0, Math.round(w * n)))];
}

/* ------------------------------------------------------------------ */
/* Esfera                                                              */
/* ------------------------------------------------------------------ */

export interface SphereSample {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
}

/** n puntos uniformes en la esfera unidad (Arquímedes: z uniforme en [−1, 1] y longitud uniforme). */
export function sphereSample(n: number, seed = 11): SphereSample {
  const r = rng(seed);
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const zz = 2 * r.uniform() - 1;
    const l = 2 * Math.PI * r.uniform();
    const s = Math.sqrt(Math.max(0, 1 - zz * zz));
    x[i] = s * Math.cos(l);
    y[i] = s * Math.sin(l);
    z[i] = zz;
  }
  return { x, y, z };
}

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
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

/** Rectángulo en coordenadas matemáticas dentro de un <Plot>. */
export function PlotRect({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 0 }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number }) {
  const { sx, sy } = usePlot();
  const X0 = sx(Math.min(x0, x1));
  const X1 = sx(Math.max(x0, x1));
  const Y0 = sy(Math.max(y0, y1));
  const Y1 = sy(Math.min(y0, y1));
  return createElement('rect', {
    x: px(X0),
    y: px(Y0),
    width: px(Math.max(0, X1 - X0)),
    height: px(Math.max(0, Y1 - Y0)),
    fill,
    fillOpacity: opacity,
    stroke,
    strokeWidth,
    style: { pointerEvents: 'none' },
  });
}

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Ancho de un elemento (para elegir cámara y alturas en móvil). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 640) {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w] as const;
}

/** Estilo de los botones pequeños tipo «chip». */
export const chipStyle: CSSProperties = {
  font: '500 0.78rem var(--font-sans)',
  padding: '0.25rem 0.6rem',
  borderRadius: 999,
  border: '1px solid var(--line, var(--viz-grid))',
  background: 'var(--viz-surface)',
  color: 'var(--ink-2)',
  cursor: 'pointer',
};
