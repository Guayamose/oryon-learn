/*
  Utilidades compartidas por los interactivos de m02-l24 (matrices aleatorias).
  Formato numérico, ganchos de tamaño, un marco de gráfico SVG propio (el kit no tiene histogramas con
  marcadores verticales ni ejes partidos), muestreadores, leyes límite (semicírculo, Marchenko-Pastur, BBP)
  y distancias entre distribuciones espectrales.
*/
import { createElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/widgets/kit';
import { symEig, tridiagEig } from './eig';

export { symEig, tridiagEig };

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

/** Recorta ceros finales: 2.50 → 2.5, 3.00 → 3. */
export function short(x: number, digits = 2): string {
  return num(x, digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** Redondea una coordenada de píxel a centésimas (evita avisos de hidratación por diferencias de último bit). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

export function useNarrow(query = '(max-width: 560px)'): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const f = () => setNarrow(mq.matches);
    f();
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return narrow;
}

export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const nw = Math.round(e[0].contentRect.width);
      if (nw > 0) setW(nw);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Ejecuta `work` por tandas para no bloquear la interfaz: llama a step(i) para i = 0..count−1 con un respiro
 * (setTimeout 0) entre llamadas y devuelve una función de cancelación.
 */
export function runChunked(count: number, step: (i: number) => void, onDone: () => void): () => void {
  let i = 0;
  let cancelled = false;
  const tick = () => {
    if (cancelled) return;
    if (i >= count) {
      onDone();
      return;
    }
    step(i++);
    setTimeout(tick, 0);
  };
  setTimeout(tick, 0);
  return () => {
    cancelled = true;
  };
}

/* ------------------------------------------------------------------ */
/* Marco de gráfico                                                    */
/* ------------------------------------------------------------------ */

/** Marcas «redondas» de un eje (1, 2, 5 por potencia de 10). */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + 1e-9; t += step) out.push(Number(t.toFixed(10)));
  return out;
}

export interface ChartScales {
  sx: (v: number) => number;
  sy: (v: number) => number;
  /** límites del área de dibujo en píxeles */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  w: number;
  h: number;
}

export interface ChartProps {
  height: number;
  x: [number, number];
  y: [number, number];
  xTicks?: number[];
  yTicks?: number[];
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
  xLabel?: string;
  yLabel?: string;
  /** escala horizontal propia (por ejemplo, un eje partido); recibe el rango en píxeles */
  xScale?: (x0: number, x1: number) => (v: number) => number;
  margin?: Partial<{ top: number; right: number; bottom: number; left: number }>;
  ariaLabel: string;
  /** dibuja la rejilla horizontal */
  grid?: boolean;
  children: (s: ChartScales) => ReactNode;
}

const tickStyle: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };
export const labelStyle: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 600, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' };
/** Texto con halo del color de la superficie, para que se lea sobre barras o curvas. */
export const haloStyle: CSSProperties = {
  ...labelStyle,
  paintOrder: 'stroke',
  stroke: 'var(--viz-surface)',
  strokeWidth: 3,
  strokeLinejoin: 'round',
};

export function Chart({ height, x, y, xTicks, yTicks, xFormat, yFormat, xLabel, yLabel, xScale, margin, ariaLabel, grid = true, children }: ChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>(560);
  const m = { top: 10, right: 14, bottom: xLabel ? 40 : 26, left: yLabel ? 48 : 38, ...margin };
  const x0 = m.left;
  const x1 = Math.max(x0 + 40, width - m.right);
  const y0 = height - m.bottom;
  const y1 = m.top;
  const sx = xScale ? xScale(x0, x1) : (v: number) => x0 + ((v - x[0]) / (x[1] - x[0])) * (x1 - x0);
  const sy = (v: number) => y0 - ((v - y[0]) / (y[1] - y[0])) * (y0 - y1);
  const xt = xTicks ?? niceTicks(x[0], x[1], Math.max(3, Math.floor((x1 - x0) / 80)));
  const yt = yTicks ?? niceTicks(y[0], y[1], 4);
  const xf = xFormat ?? ((v: number) => short(v, 2));
  const yf = yFormat ?? ((v: number) => short(v, 2));
  return createElement(
    'div',
    { ref, style: { width: '100%', minWidth: 0 } },
    createElement(
      'svg',
      { viewBox: `0 0 ${width} ${height}`, width: '100%', height, role: 'img', 'aria-label': ariaLabel, style: { display: 'block', overflow: 'visible' } },
      createElement(
        'g',
        { 'aria-hidden': true },
        grid &&
          yt.map((t) =>
            createElement('line', { key: `gy${t}`, x1: px(x0), x2: px(x1), y1: px(sy(t)), y2: px(sy(t)), stroke: 'var(--viz-grid)', strokeWidth: 1 }),
          ),
        yt.map((t) => createElement('text', { key: `ty${t}`, x: px(x0 - 7), y: px(sy(t) + 4), textAnchor: 'end', style: tickStyle }, yf(t))),
        xt.map((t) => createElement('text', { key: `tx${t}`, x: px(sx(t)), y: px(y0 + 15), textAnchor: 'middle', style: tickStyle }, xf(t))),
        createElement('line', { x1: px(x0), x2: px(x1), y1: px(y0), y2: px(y0), stroke: 'var(--viz-axis)', strokeWidth: 1.25 }),
        xLabel && createElement('text', { x: px((x0 + x1) / 2), y: px(height - 5), textAnchor: 'middle', style: labelStyle }, xLabel),
        yLabel &&
          createElement(
            'text',
            { x: 11, y: px((y0 + y1) / 2), textAnchor: 'middle', transform: `rotate(-90 11 ${px((y0 + y1) / 2)})`, style: labelStyle },
            yLabel,
          ),
      ),
      children({ sx, sy, x0, x1, y0, y1, w: width, h: height }),
    ),
  );
}

/** Histograma de densidad en barras (arrays de bordes y alturas) sobre un Chart. */
export function densityBars(s: ChartScales, hist: { edges: number[]; dens: number[] }, opts: { fill?: string; opacity?: number; stroke?: string } = {}) {
  const { fill = 'var(--viz-1)', opacity = 0.8 } = opts;
  return hist.dens.map((d, i) => {
    const xa = s.sx(hist.edges[i]);
    const xb = s.sx(hist.edges[i + 1]);
    const top = s.sy(d);
    const w = Math.max(0, xb - xa - 1);
    return createElement('rect', { key: i, x: px(xa + 0.5), y: px(top), width: px(w), height: px(Math.max(0, s.y0 - top)), fill, opacity, rx: 1.5 });
  });
}

/** Trazado de una curva y = f(x) muestreada. */
export function curvePath(s: ChartScales, f: (x: number) => number, lo: number, hi: number, n = 200): string {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = lo + ((hi - lo) * i) / n;
    d += `${i === 0 ? 'M' : 'L'}${px(s.sx(t))},${px(s.sy(f(t)))}`;
  }
  return d;
}

/** Densidad empírica en `nb` casillas iguales de [lo, hi]; la masa se normaliza por `total` (permite excluir átomos). */
export function binDensity(values: ArrayLike<number>, lo: number, hi: number, nb: number, total: number) {
  const edges = Array.from({ length: nb + 1 }, (_, i) => lo + ((hi - lo) * i) / nb);
  const counts = new Array(nb).fill(0);
  const w = (hi - lo) / nb;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < lo || v >= hi) continue;
    counts[Math.min(nb - 1, Math.floor((v - lo) / w))]++;
  }
  return { edges, dens: counts.map((c) => c / (total * w)) };
}

/* ------------------------------------------------------------------ */
/* Muestreadores                                                       */
/* ------------------------------------------------------------------ */

export type EntryDist = 'gauss' | 'rademacher' | 't5' | 't3';
export const DIST_LABEL: Record<EntryDist, string> = {
  gauss: 'Gaussiana',
  rademacher: 'Rademacher (±1)',
  t5: 't de Student, ν = 5',
  t3: 't de Student, ν = 3',
};

/** Generador de entradas independientes de media 0 y varianza 1. */
export function entrySampler(r: ReturnType<typeof rng>, dist: EntryDist): () => number {
  if (dist === 'gauss') return () => r.normal();
  if (dist === 'rademacher') return () => (r.uniform() < 0.5 ? -1 : 1);
  const nu = dist === 't5' ? 5 : 3;
  const sc = 1 / Math.sqrt(nu / (nu - 2)); // varianza de t_ν = ν/(ν−2)
  return () => {
    let chi = 0;
    for (let k = 0; k < nu; k++) {
      const g = r.normal();
      chi += g * g;
    }
    return (r.normal() / Math.sqrt(chi / nu)) * sc;
  };
}

/** Matriz de datos p×n (fila principal) con entradas iid de varianza 1. */
export function dataMatrix(p: number, n: number, dist: EntryDist, seed: number): Float64Array {
  const r = rng(seed);
  const draw = entrySampler(r, dist);
  const X = new Float64Array(p * n);
  for (let i = 0; i < X.length; i++) X[i] = draw();
  return X;
}

/** Gram X Xᵀ/n (p×p, simétrica) de una matriz p×n. */
export function gramRows(X: Float64Array, p: number, n: number): Float64Array {
  const S = new Float64Array(p * p);
  for (let i = 0; i < p; i++) {
    const oi = i * n;
    for (let j = 0; j <= i; j++) {
      const oj = j * n;
      let s = 0;
      for (let k = 0; k < n; k++) s += X[oi + k] * X[oj + k];
      s /= n;
      S[i * p + j] = s;
      S[j * p + i] = s;
    }
  }
  return S;
}

/** Gram Xᵀ X/n (n×n) de una matriz p×n. */
export function gramCols(X: Float64Array, p: number, n: number): Float64Array {
  const G = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = 0; k < p; k++) s += X[k * n + i] * X[k * n + j];
      s /= n;
      G[i * n + j] = s;
      G[j * n + i] = s;
    }
  }
  return G;
}

/** Autovalores (ascendentes, p en total) de la covarianza muestral S = X Xᵀ/n de una matriz p×n, con ceros si p > n. */
export function covSpectrum(X: Float64Array, p: number, n: number): Float64Array {
  if (n >= p) return symEig(gramRows(X, p, n), p).values;
  const nz = symEig(gramCols(X, p, n), n).values;
  const out = new Float64Array(p);
  out.set(nz, p - n); // los p − n primeros quedan en 0
  return out;
}

/** Matriz de Wigner n×n (entradas fuera de la diagonal de varianza 1, diagonal de varianza 2), dividida por √n. */
export function wignerMatrix(n: number, seed: number): Float64Array {
  const r = rng(seed);
  const W = new Float64Array(n * n);
  const s = 1 / Math.sqrt(n);
  for (let i = 0; i < n; i++) {
    W[i * n + i] = Math.SQRT2 * r.normal() * s;
    for (let j = 0; j < i; j++) {
      const v = r.normal() * s;
      W[i * n + j] = v;
      W[j * n + i] = v;
    }
  }
  return W;
}

/** Autovalores de una GOE n×n/√n por el modelo tridiagonal de Dumitriu y Edelman (idéntico en distribución). */
export function wignerTridiag(n: number, seed: number): Float64Array {
  const r = rng(seed);
  const d = new Float64Array(n);
  const e = new Float64Array(Math.max(0, n - 1));
  for (let i = 0; i < n; i++) d[i] = Math.SQRT2 * r.normal();
  for (let k = 0; k < n - 1; k++) {
    // χ_m con m = n−1−k grados de libertad: √(suma de m cuadrados gaussianos); para m grande, aproximación exacta vía Wilson-Hilferty no hace falta
    const m = n - 1 - k;
    let q = 0;
    if (m <= 40) {
      for (let t = 0; t < m; t++) {
        const g = r.normal();
        q += g * g;
      }
    } else {
      // χ²_m = 2·Gamma(m/2); Marsaglia-Tsang para la forma m/2
      q = 2 * gammaMT(r, m / 2);
    }
    e[k] = Math.sqrt(q);
  }
  const ev = tridiagEig(d, e);
  const s = 1 / Math.sqrt(n);
  for (let i = 0; i < n; i++) ev[i] *= s;
  return ev;
}

/** Gamma(a, 1) con a ≥ 1 (Marsaglia y Tsang, 2000). */
function gammaMT(r: ReturnType<typeof rng>, a: number): number {
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = r.normal();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = r.uniform();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

/* ------------------------------------------------------------------ */
/* Leyes límite                                                        */
/* ------------------------------------------------------------------ */

export const catalan = (k: number) => {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * 2 * (2 * i + 1)) / (i + 2);
  return Math.round(c);
};

export const semicircleDensity = (x: number) => (Math.abs(x) >= 2 ? 0 : Math.sqrt(4 - x * x) / (2 * Math.PI));
export const semicircleCdf = (x: number) => (x <= -2 ? 0 : x >= 2 ? 1 : 0.5 + (x * Math.sqrt(4 - x * x)) / (4 * Math.PI) + Math.asin(x / 2) / Math.PI);

/** Bordes del bulto de Marchenko-Pastur de varianza s2 y razón γ = p/n. */
export const mpEdges = (g: number, s2 = 1): [number, number] => [s2 * (1 - Math.sqrt(g)) ** 2, s2 * (1 + Math.sqrt(g)) ** 2];

/** Parte continua de la densidad de Marchenko-Pastur. */
export function mpDensity(x: number, g: number, s2 = 1): number {
  const [a, b] = mpEdges(g, s2);
  if (x <= a || x >= b || x <= 0) return 0;
  return Math.sqrt((b - x) * (x - a)) / (2 * Math.PI * g * s2 * x);
}

/** Masa del átomo en 0 (solo si p > n). */
export const mpAtom = (g: number) => (g > 1 ? 1 - 1 / g : 0);

/** Función de distribución de Marchenko-Pastur (incluye el átomo en 0) por cuadratura con el cambio x = a + (b−a) sen²φ. */
export function makeMpCdf(g: number, s2 = 1): (x: number) => number {
  const [a, b] = mpEdges(g, s2);
  const N = 2000;
  const xs = new Float64Array(N + 1);
  const F = new Float64Array(N + 1);
  const atom = mpAtom(g);
  F[0] = atom;
  xs[0] = a;
  let acc = atom;
  for (let k = 0; k < N; k++) {
    const p0 = ((k + 0.5) / N) * (Math.PI / 2);
    const xm = a + (b - a) * Math.sin(p0) ** 2;
    const dx = 2 * (b - a) * Math.sin(p0) * Math.cos(p0) * (Math.PI / 2 / N);
    acc += mpDensity(xm, g, s2) * dx;
    xs[k + 1] = a + (b - a) * Math.sin(((k + 1) / N) * (Math.PI / 2)) ** 2;
    F[k + 1] = acc;
  }
  return (x: number) => {
    if (x < a) return x < 0 ? 0 : atom;
    if (x >= b) return 1;
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }
    const t = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
    return F[lo] + t * (F[hi] - F[lo]);
  };
}

/** Distancia de Kolmogorov entre la distribución empírica de `sorted` (ascendente) y una función de distribución. */
export function ksDistance(sorted: ArrayLike<number>, cdf: (x: number) => number): number {
  const n = sorted.length;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const F = cdf(sorted[i]);
    m = Math.max(m, Math.abs((i + 1) / n - F), Math.abs(i / n - F));
  }
  return m;
}

/** Límite del mayor autovalor muestral en el modelo con pico Σ = I + θ vvᵀ (razón γ = p/n). */
export const spikeEigLimit = (theta: number, g: number) => (theta > Math.sqrt(g) ? (1 + theta) * (1 + g / theta) : (1 + Math.sqrt(g)) ** 2);

/** Límite del solapamiento al cuadrado ⟨v̂, v⟩² entre el autovector muestral del mayor autovalor y el verdadero. */
export const spikeOverlapLimit = (theta: number, g: number) => (theta > Math.sqrt(g) ? (1 - g / (theta * theta)) / (1 + g / theta) : 0);

/** Momento empírico (1/m) Σ λ_i^k. */
export function moment(values: ArrayLike<number>, k: number): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) s += values[i] ** k;
  return s / values.length;
}
