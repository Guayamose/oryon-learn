/*
  Utilidades compartidas por los interactivos de m04-l04 (variables aleatorias, leyes y funciones de distribución).
  Leyes con F, F(x−) y F⁻¹ exactas, la función de Cantor, el diagnóstico de Kolmogorov-Smirnov y tres primitivas
  de dibujo que el kit no trae: curvas monótonas con saltos (con sus puntos abiertos y cerrados), barras y texto SVG.
*/
import { createElement, type CSSProperties, type ReactNode } from 'react';
import { usePlot, Curve, PointMark, Segment, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2, useWidth } from '@/widgets/kit';
export { num } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Leyes                                                               */
/* ------------------------------------------------------------------ */

export interface Atom {
  x: number;
  p: number;
}

/** Una ley en R: función de distribución, límite por la izquierda y función cuantil (inversa generalizada). */
export interface Law {
  key: string;
  label: string;
  /** F(x) = P(X ≤ x), continua por la derecha */
  F: (x: number) => number;
  /** F(x−) = P(X < x) */
  Fl: (x: number) => number;
  /** F⁻¹(u) = inf{x : F(x) ≥ u}, u en (0, 1) */
  Q: (u: number) => number;
  atoms: Atom[];
  /** ventana de dibujo en x */
  view: [number, number];
  /** niveles u en (0,1) donde F tiene un tramo plano (F⁻¹ salta): {u, de, a} */
  flats: { u: number; from: number; to: number }[];
}

const clamp01 = (u: number) => Math.min(1 - 1e-12, Math.max(1e-12, u));

export const expLaw = (rate = 1): Law => ({
  key: 'exp',
  label: 'Exponencial',
  F: (x) => (x < 0 ? 0 : 1 - Math.exp(-rate * x)),
  Fl: (x) => (x <= 0 ? 0 : 1 - Math.exp(-rate * x)),
  Q: (u) => -Math.log(1 - clamp01(u)) / rate,
  atoms: [],
  view: [-0.5, 5.5],
  flats: [],
});

export const cauchyLaw = (): Law => ({
  key: 'cauchy',
  label: 'Cauchy',
  F: (x) => 0.5 + Math.atan(x) / Math.PI,
  Fl: (x) => 0.5 + Math.atan(x) / Math.PI,
  Q: (u) => Math.tan(Math.PI * (clamp01(u) - 0.5)),
  atoms: [],
  view: [-8, 8],
  flats: [],
});

/** Ley discreta con átomos dados (ordenados por posición). */
export function discreteLaw(atoms: Atom[], view: [number, number], key = 'disc', label = 'Discreta'): Law {
  const xs = atoms.map((a) => a.x);
  const cum: number[] = [];
  atoms.reduce((s, a, i) => (cum[i] = s + a.p), 0);
  return {
    key,
    label,
    F: (x) => {
      let s = 0;
      for (let i = 0; i < atoms.length; i++) if (xs[i] <= x) s = cum[i];
      return s;
    },
    Fl: (x) => {
      let s = 0;
      for (let i = 0; i < atoms.length; i++) if (xs[i] < x) s = cum[i];
      return s;
    },
    Q: (u) => {
      for (let i = 0; i < atoms.length; i++) if (u <= cum[i] + 1e-12) return xs[i];
      return xs[xs.length - 1];
    },
    atoms,
    view,
    flats: atoms.slice(0, -1).map((a, i) => ({ u: cum[i], from: xs[i], to: xs[i + 1] })),
  };
}

/** Mezcla 0.3 δ₀ + 0.7 Exp(1): un átomo y una densidad. */
export const mixedLaw = (): Law => ({
  key: 'mixed',
  label: 'Mixta',
  F: (x) => (x < 0 ? 0 : 0.3 + 0.7 * (1 - Math.exp(-x))),
  Fl: (x) => (x <= 0 ? 0 : 0.3 + 0.7 * (1 - Math.exp(-x))),
  Q: (u) => (u <= 0.3 + 1e-12 ? 0 : -Math.log(1 - (u - 0.3) / 0.7)),
  atoms: [{ x: 0, p: 0.3 }],
  view: [-1, 5],
  flats: [],
});

/** Función de Cantor: F(x) = P(X ≤ x) con X = Σ 2·B_k·3^(−k), B_k ~ Bernoulli(1/2) independientes. */
export function cantorF(x: number, digits = 40): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let out = 0;
  let w = 0.5;
  let t = x;
  for (let k = 0; k < digits; k++) {
    t *= 3;
    const d = Math.floor(t);
    t -= d;
    if (d >= 1) out += w;
    if (d === 1) break;
    w /= 2;
  }
  return out;
}

/** Cuantil de Cantor: los dígitos binarios de u pasan a dígitos ternarios 0 o 2. */
export function cantorQ(u: number, digits = 40): number {
  let t = u;
  let w = 1 / 3;
  let out = 0;
  for (let k = 0; k < digits; k++) {
    t *= 2;
    const b = Math.floor(t);
    t -= b;
    out += 2 * b * w;
    w /= 3;
  }
  return out;
}

export const cantorLaw = (): Law => ({
  key: 'cantor',
  label: 'Cantor',
  F: (x) => cantorF(x),
  Fl: (x) => cantorF(x),
  Q: (u) => cantorQ(clamp01(u)),
  atoms: [],
  view: [-0.1, 1.1],
  flats: [],
});

/** Piezas de una ley «a trozos»: átomos y rampas (densidad uniforme en [a, b] con masa m). */
export type Piece = { type: 'atom'; x: number; p: number } | { type: 'ramp'; a: number; b: number; m: number };

/** Ley construida con piezas (el orden de las piezas es el orden en x). Todo exacto, sin bisección. */
export function piecewiseLaw(pieces: Piece[], view: [number, number]): Law {
  const atoms = pieces.filter((p): p is Extract<Piece, { type: 'atom' }> => p.type === 'atom').map((p) => ({ x: p.x, p: p.p }));
  const Fx = (x: number, strict: boolean) => {
    let s = 0;
    for (const p of pieces) {
      if (p.type === 'atom') {
        if (strict ? p.x < x : p.x <= x) s += p.p;
      } else {
        const t = (x - p.a) / (p.b - p.a);
        s += p.m * Math.min(1, Math.max(0, t));
      }
    }
    return s;
  };
  // niveles planos: entre dos piezas consecutivas queda un hueco en x
  const flats: Law['flats'] = [];
  let cum = 0;
  let last: number | null = null;
  for (const p of pieces) {
    const start = p.type === 'atom' ? p.x : p.a;
    const end = p.type === 'atom' ? p.x : p.b;
    const mass = p.type === 'atom' ? p.p : p.m;
    if (last !== null && start > last + 1e-9 && cum > 1e-9 && cum < 1 - 1e-9) {
      const prev = flats[flats.length - 1];
      if (prev && Math.abs(prev.u - cum) < 1e-9) prev.to = start;
      else flats.push({ u: cum, from: last, to: start });
    }
    cum += mass;
    last = end;
  }
  return {
    key: 'pw',
    label: 'A trozos',
    F: (x) => Fx(x, false),
    Fl: (x) => Fx(x, true),
    Q: (u) => {
      let c = 0;
      let lastX = view[0];
      for (const p of pieces) {
        const mass = p.type === 'atom' ? p.p : p.m;
        if (mass <= 0) continue;
        if (u <= c + mass + 1e-12) return p.type === 'atom' ? p.x : p.a + ((u - c) / p.m) * (p.b - p.a);
        c += mass;
        lastX = p.type === 'atom' ? p.x : p.b;
      }
      return lastX;
    },
    atoms,
    view,
    flats,
  };
}

/* ------------------------------------------------------------------ */
/* Diagnóstico                                                         */
/* ------------------------------------------------------------------ */

/** sup |F_n − F| de una muestra: se evalúa en cada valor distinto, a la derecha y a la izquierda. */
export function ksDistance(sorted: number[], F: (x: number) => number, Fl: (x: number) => number): number {
  const n = sorted.length;
  if (n === 0) return 1;
  let d = 0;
  let i = 0;
  while (i < n) {
    const x = sorted[i];
    let j = i;
    while (j < n && sorted[j] === x) j++;
    d = Math.max(d, Math.abs(j / n - F(x)), Math.abs(i / n - Fl(x)));
    i = j;
  }
  return d;
}

/** Normalización de «−0» y texto con signo menos tipográfico, para lecturas. */
export function fx(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/* ------------------------------------------------------------------ */
/* Primitivas de dibujo (dentro de <Plot>)                              */
/* ------------------------------------------------------------------ */

const px = (x: number) => Math.round(x * 100) / 100;

/** Salto de una curva monótona en t: del valor lo (por la izquierda) al valor hi (por la derecha). */
export interface Brk {
  t: number;
  lo: number;
  hi: number;
  /** extremo donde vale la función: 'hi' (continua por la derecha, F) o 'lo' (por la izquierda, F⁻¹) */
  filled: 'hi' | 'lo';
}

/**
 * Curva monótona a trozos con saltos: dibuja cada tramo continuo, el salto en trazo discontinuo y el punto
 * cerrado en el extremo donde la función toma el valor y abierto en el otro.
 */
export function MonoCurve({
  f,
  breaks,
  t0,
  t1,
  color = 'var(--viz-1)',
  width = 2.5,
  samples = 220,
  dots = 4.5,
}: {
  f: (t: number) => number;
  breaks: Brk[];
  t0: number;
  t1: number;
  color?: string;
  width?: number;
  samples?: number;
  dots?: number;
}) {
  const bs = breaks.filter((b) => b.t > t0 - 1e-9 && b.t < t1 + 1e-9).sort((a, b) => a.t - b.t);
  const out: ReactNode[] = [];
  let s = t0;
  let vs = f(t0);
  const seg = (a: number, va: number, b: number, vb: number, key: string) => {
    const n = Math.max(2, Math.round((samples * (b - a)) / (t1 - t0)));
    const pts: Vec2[] = [[a, va]];
    for (let k = 1; k < n; k++) {
      const t = a + ((b - a) * k) / n;
      pts.push([t, f(t)]);
    }
    pts.push([b, vb]);
    out.push(createElement(Curve, { key, points: pts, color, width }));
  };
  bs.forEach((b, i) => {
    seg(s, vs, b.t, b.lo, `c${i}`);
    out.push(createElement(Segment, { key: `j${i}`, from: [b.t, b.lo], to: [b.t, b.hi], color, width: 1.5, dashed: true, opacity: 0.6 }));
    out.push(createElement(PointMark, { key: `lo${i}`, at: [b.t, b.lo], color, r: dots, hollow: b.filled === 'hi' }));
    out.push(createElement(PointMark, { key: `hi${i}`, at: [b.t, b.hi], color, r: dots, hollow: b.filled === 'lo' }));
    s = b.t;
    vs = b.hi;
  });
  seg(s, vs, t1, f(t1), 'cEnd');
  return createElement('g', null, ...out);
}

/** Saltos de F para una ley: uno por átomo. */
export const cdfBreaks = (law: Law): Brk[] => law.atoms.map((a) => ({ t: a.x, lo: law.Fl(a.x), hi: law.F(a.x), filled: 'hi' as const }));
/** Saltos de F⁻¹: uno por tramo plano de F. */
export const quantileBreaks = (law: Law): Brk[] => law.flats.map((f) => ({ t: f.u, lo: f.from, hi: f.to, filled: 'lo' as const }));

/** Barras rectangulares en coordenadas matemáticas: intervalo [x0, x1] y altura h sobre `base`. */
export function Bars({ x0s, x1s, hs, color = 'var(--viz-3)', opacity = 0.85, base = 0, gap = 1 }: { x0s: number[]; x1s: number[]; hs: number[]; color?: string; opacity?: number; base?: number; gap?: number }) {
  const { sx, sy } = usePlot();
  const rects = hs.map((h, i) => {
    if (!(h > 0)) return null;
    const xa = sx(x0s[i]);
    const xb = sx(x1s[i]);
    const ya = sy(base + h);
    const yb = sy(base);
    return createElement('rect', { key: i, x: px(xa + gap / 2), y: px(ya), width: px(Math.max(0.5, xb - xa - gap)), height: px(Math.max(0, yb - ya)), fill: color, opacity });
  });
  return createElement('g', null, ...rects);
}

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

/** Pequeño rótulo de panel encima de un <Plot>. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.1rem 0.25rem',
};

/** Rejilla de dos columnas que colapsa a una en pantallas estrechas. */
export const twoCols = (narrow: boolean): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
  gap: '0.5rem 1rem',
});

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
