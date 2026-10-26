/*
  Utilidades compartidas por los interactivos de m02-l23 (matrices estructuradas y Fourier).
  Aritmética compleja mínima, DFT con la convención de NumPy, matrices circulantes y de Toeplitz,
  formato numérico con signo menos tipográfico y ganchos de tamaño.
*/
import { createElement, Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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

/** Número para LaTeX (con "-" normal, que KaTeX convierte en menos). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Recorta ceros finales: 2.50 → 2.5, 3.00 → 3. */
export function short(x: number, digits = 2): string {
  return num(x, digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** Redondea a centésimas una coordenada de píxel (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/**
 * Redondea a la millonésima. Math.sin/cos pueden diferir en el último bit entre Node (servidor) y el navegador;
 * las primitivas del kit (Arrow, Segment) escriben sus coordenadas sin redondear, y React avisaría de un fallo de
 * hidratación. Todo vector que salga de una función trigonométrica y vaya a esas primitivas pasa por aquí.
 */
export const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/* ------------------------------------------------------------------ */
/* Complejos                                                           */
/* ------------------------------------------------------------------ */

export type C = [number, number];
export const TWO_PI = 2 * Math.PI;
export const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cscale = (a: C, s: number): C => [a[0] * s, a[1] * s];
export const cconj = (a: C): C => [a[0], -a[1]];
export const cabs = (a: C) => Math.hypot(a[0], a[1]);
export const carg = (a: C) => Math.atan2(a[1], a[0]);
/** e^{iθ} */
export const cexp = (theta: number): C => [Math.cos(theta), Math.sin(theta)];

/** "a ± bi" legible, con signo menos tipográfico. */
export function cfmt(z: C, digits = 2): string {
  const im = Math.abs(z[1]) < 0.5 * 10 ** -digits ? 0 : z[1];
  if (im === 0) return num(z[0], digits);
  return `${num(z[0], digits)} ${im < 0 ? '−' : '+'} ${num(Math.abs(im), digits)}i`;
}

/** Igual que cfmt pero en LaTeX. */
export function ctex(z: C, digits = 2): string {
  const im = Math.abs(z[1]) < 0.5 * 10 ** -digits ? 0 : z[1];
  if (im === 0) return tn(z[0], digits);
  return `${tn(z[0], digits)} ${im < 0 ? '-' : '+'} ${tn(Math.abs(im), digits)}\\,i`;
}

/* ------------------------------------------------------------------ */
/* DFT (convención de NumPy: X_m = Σ_k x_k e^{-2πi mk/n}) y matrices   */
/* ------------------------------------------------------------------ */

/** DFT directa, O(n²): n es pequeño en los interactivos. */
export function dft(x: ArrayLike<number> | C[]): C[] {
  const n = x.length;
  const out: C[] = [];
  for (let m = 0; m < n; m++) {
    let re = 0;
    let im = 0;
    for (let k = 0; k < n; k++) {
      const xk = x[k];
      const v: C = typeof xk === 'number' ? [xk, 0] : (xk as C);
      const th = (-TWO_PI * ((m * k) % n)) / n;
      const c = Math.cos(th);
      const s = Math.sin(th);
      re += v[0] * c - v[1] * s;
      im += v[0] * s + v[1] * c;
    }
    out.push([r6(re), r6(im)]);
  }
  return out;
}

/** Onda de Fourier de frecuencia m: w_m[k] = e^{+2πi mk/n} (columna m de F*). */
export function fourierWave(m: number, n: number): C[] {
  return Array.from({ length: n }, (_, k) => cexp((TWO_PI * ((m * k) % n)) / n));
}

/** Circulante de primera columna c: C[j][k] = c[(j − k) mod n]. */
export function circulantMatrix(c: number[]): number[][] {
  const n = c.length;
  return Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, k) => c[(((j - k) % n) + n) % n]));
}

export type ConvMode = 'full' | 'causal' | 'circular';

/**
 * Matriz de la convolución con el núcleo h sobre señales de longitud n.
 *  - full: (n + m − 1) × n, Toeplitz, salida completa;
 *  - causal: n × n, Toeplitz triangular inferior (las n primeras salidas);
 *  - circular: n × n, circulante (la señal se envuelve).
 */
export function convMatrix(h: number[], n: number, mode: ConvMode): number[][] {
  const m = h.length;
  const rows = mode === 'full' ? n + m - 1 : n;
  return Array.from({ length: rows }, (_, j) =>
    Array.from({ length: n }, (_, k) => {
      if (mode === 'circular') {
        const l = (((j - k) % n) + n) % n;
        return l < m ? h[l] : 0;
      }
      const l = j - k;
      return l >= 0 && l < m ? h[l] : 0;
    }),
  );
}

export const matvec = (M: number[][], x: number[]) => M.map((row) => row.reduce((s, v, k) => s + v * x[k], 0));

export const maxAbs = (M: number[][] | number[]) => {
  let m = 0;
  for (const r of M) {
    if (typeof r === 'number') m = Math.max(m, Math.abs(r));
    else for (const v of r) m = Math.max(m, Math.abs(v));
  }
  return m;
};

/**
 * Relleno de una celda de matriz con signo, intensidad según |v|/vmax. Por defecto azul positivo y naranja
 * negativo; `colors` = [positivo, negativo] permite usar el color del vector que generan las entradas.
 */
export function heatStyle(v: number, vmax: number, colors: [string, string] = ['var(--viz-1)', 'var(--viz-2)']): { fill: string; opacity: number } {
  const t = vmax > 0 ? Math.min(1, Math.abs(v) / vmax) : 0;
  if (t < 1e-9) return { fill: 'var(--viz-grid)', opacity: 0.18 };
  return { fill: v >= 0 ? colors[0] : colors[1], opacity: 0.14 + 0.82 * t };
}

/* ------------------------------------------------------------------ */
/* Ganchos y SVG                                                       */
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

/** true tras el primer montaje en el cliente. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (MatrixInput del kit no hidrata bien desde el HTML del servidor). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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

/** Estilo común de las etiquetas pequeñas de los paneles SVG propios. */
export const svgText: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11.5,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums',
};

/** Título pequeño de un panel dentro de una figura. */
export const panelTitle: CSSProperties = {
  font: '600 0.78rem var(--font-sans)',
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.15rem 0.25rem',
};
