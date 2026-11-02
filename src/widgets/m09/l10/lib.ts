import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades numéricas de los interactivos de m09-l10. Todo se calcula en vivo con los mismos algoritmos que
  las celdas de la lección: coeficientes de Chebyshev por una DCT en puntos de Chebyshev de primera especie,
  Clenshaw, Remez para el grado 3 de eˣ, FFT radix 2, DCT-II y ventanas.
*/

/* ---------------------------------------------------------------- Chebyshev */

/**
 * Coeficientes de Chebyshev del interpolante de f en los N puntos de Chebyshev de primera especie
 * x_j = cos θ_j, θ_j = π (j + 1/2) / N:  c_k = (2/N) Σ_j f(x_j) cos(k θ_j), con c_0 a la mitad.
 * Es una DCT-II; aquí se hace con la suma directa (N ≤ 1024 es instantáneo) y una tabla de cosenos.
 */
export function chebCoeffs(f: (x: number) => number, N: number): number[] {
  const fx = new Float64Array(N);
  for (let j = 0; j < N; j++) fx[j] = f(Math.cos((Math.PI * (j + 0.5)) / N));
  const M = 4 * N; // cos(π m / (2N)) con m módulo 4N
  const tab = new Float64Array(M);
  for (let m = 0; m < M; m++) tab[m] = Math.cos((Math.PI * m) / (2 * N));
  const c: number[] = new Array(N).fill(0);
  for (let k = 0; k < N; k++) {
    let s = 0;
    for (let j = 0; j < N; j++) s += fx[j] * tab[(k * (2 * j + 1)) % M];
    c[k] = (2 / N) * s;
  }
  c[0] /= 2;
  return c;
}

/** Evalúa Σ_{k ≤ n} c_k T_k(x) con la recurrencia de Clenshaw. */
export function clenshaw(c: number[], x: number, n = c.length - 1): number {
  let b1 = 0;
  let b2 = 0;
  for (let k = n; k >= 1; k--) {
    const b0 = 2 * x * b1 - b2 + c[k];
    b2 = b1;
    b1 = b0;
  }
  return x * b1 - b2 + c[0];
}

/** T_k(x) para |x| ≤ 1. */
export const chebT = (k: number, x: number) => Math.cos(k * Math.acos(Math.max(-1, Math.min(1, x))));

/* ---------------------------------------------------------------- Remez (grado n, error absoluto) */

/** Resuelve A y = b por eliminación gaussiana con pivoteo parcial (sistemas pequeños). */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const y = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * y[k];
    y[r] = s / M[r][r];
  }
  return y;
}

export const GRID = 2001;
export const gridX = Array.from({ length: GRID }, (_, i) => -1 + (2 * i) / (GRID - 1));

/** Error e(x) = f(x) − Σ c_k T_k(x) en la rejilla fina. */
export function errorOnGrid(f: (x: number) => number, c: number[]): number[] {
  return gridX.map((x) => f(x) - clenshaw(c, x));
}

export interface Extremum {
  i: number; // índice en la rejilla
  x: number;
  e: number;
}

/**
 * Extremos locales de |e| de signo alterno: parte la rejilla en tramos de signo constante y toma el máximo de |e|
 * en cada uno (incluidos los extremos del intervalo). Es la búsqueda de la celda de Remez de la lección.
 */
export function signedExtrema(e: number[]): Extremum[] {
  const out: Extremum[] = [];
  let start = 0;
  for (let i = 1; i <= e.length; i++) {
    if (i === e.length || Math.sign(e[i]) !== Math.sign(e[i - 1])) {
      let best = start;
      for (let j = start; j < i; j++) if (Math.abs(e[j]) > Math.abs(e[best])) best = j;
      out.push({ i: best, x: gridX[best], e: e[best] });
      start = i;
    }
  }
  return out;
}

/** Puntos de referencia iniciales de Remez: los n + 2 extremos de T_{n+1}. */
export const chebExtremes = (n: number) => Array.from({ length: n + 2 }, (_, i) => -Math.cos((Math.PI * i) / (n + 1)));

/**
 * Un paso de Remez: dados n + 2 puntos de referencia, resuelve p(x_i) + (−1)^i h = f(x_i) en la base de Chebyshev
 * (coeficientes c_0..c_n y nivel h) y devuelve el nuevo polinomio, h y la nueva referencia (los n + 2 extremos
 * alternos del error; si hay más tramos, se quedan los n + 2 consecutivos que contienen el máximo).
 */
export function remezStep(f: (x: number) => number, n: number, ref: number[]) {
  const A = ref.map((x, i) => [...Array.from({ length: n + 1 }, (_, k) => chebT(k, x)), i % 2 === 0 ? 1 : -1]);
  const sol = solve(A, ref.map(f));
  const c = sol.slice(0, n + 1);
  const h = sol[n + 1];
  const e = errorOnGrid(f, c);
  let ext = signedExtrema(e);
  if (ext.length > n + 2) {
    // ventana de n + 2 tramos consecutivos que contiene el extremo global
    let g = 0;
    ext.forEach((p, i) => {
      if (Math.abs(p.e) > Math.abs(ext[g].e)) g = i;
    });
    const s = Math.max(0, Math.min(ext.length - (n + 2), g - Math.floor((n + 1) / 2)));
    ext = ext.slice(s, s + n + 2);
  }
  const next = ext.length === n + 2 ? ext.map((p) => p.x) : ref;
  return { c, h, next };
}

/** Polinomio minimax de grado n de f en [−1, 1] (Remez hasta estabilizar). */
export function minimax(f: (x: number) => number, n: number, iters = 12) {
  let ref = chebExtremes(n);
  let c: number[] = [];
  let h = 0;
  for (let it = 0; it < iters; it++) {
    const s = remezStep(f, n, ref);
    c = s.c;
    h = s.h;
    ref = s.next;
  }
  return { c, h: Math.abs(h), ref };
}

/* ---------------------------------------------------------------- FFT y DCT */

export const bitReverse = (i: number, bits: number) => {
  let r = 0;
  for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1);
  return r;
};

/** FFT radix 2 iterativa in situ (Cooley-Tukey con inversión de bits). n potencia de 2. */
export function fft(re: number[], im: number[]): [number[], number[]] {
  const n = re.length;
  const bits = Math.round(Math.log2(n));
  const R = new Array(n);
  const I = new Array(n);
  for (let i = 0; i < n; i++) {
    const j = bitReverse(i, bits);
    R[j] = re[i];
    I[j] = im[i];
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const ang = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const a = start + k;
        const b = a + half;
        const tr = wr * R[b] - wi * I[b];
        const ti = wr * I[b] + wi * R[b];
        R[b] = R[a] - tr;
        I[b] = I[a] - ti;
        R[a] += tr;
        I[a] += ti;
      }
    }
  }
  return [R, I];
}

/** DFT directa de cualquier longitud (para longitudes que no son potencia de 2). */
export function dft(re: number[], im: number[] = re.map(() => 0), sign = -1): [number[], number[]] {
  const n = re.length;
  const R = new Array(n).fill(0);
  const I = new Array(n).fill(0);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      const a = (sign * 2 * Math.PI * ((k * j) % n)) / n;
      const c = Math.cos(a);
      const s = Math.sin(a);
      R[k] += re[j] * c - im[j] * s;
      I[k] += re[j] * s + im[j] * c;
    }
  }
  return [R, I];
}

/** DCT-II ortonormal: X_k = s_k Σ x_j cos(π k (2j + 1) / (2N)), s_0 = √(1/N), s_k = √(2/N). */
export function dct2(x: number[]): number[] {
  const N = x.length;
  return x.map((_, k) => {
    let s = 0;
    for (let j = 0; j < N; j++) s += x[j] * Math.cos((Math.PI * k * (2 * j + 1)) / (2 * N));
    return s * Math.sqrt((k === 0 ? 1 : 2) / N);
  });
}

/** Inversa de dct2 (DCT-III ortonormal). */
export function idct2(X: number[]): number[] {
  const N = X.length;
  return X.map((_, j) => {
    let s = 0;
    for (let k = 0; k < N; k++) s += X[k] * Math.sqrt((k === 0 ? 1 : 2) / N) * Math.cos((Math.PI * k * (2 * j + 1)) / (2 * N));
    return s;
  });
}

export type WindowKind = 'rect' | 'hann' | 'blackman';
/** Ventanas periódicas de longitud N (las de scipy.signal.get_window con fftbins=True). */
export function windowValues(kind: WindowKind, N: number): number[] {
  return Array.from({ length: N }, (_, n) => {
    const t = (2 * Math.PI * n) / N;
    if (kind === 'hann') return 0.5 - 0.5 * Math.cos(t);
    if (kind === 'blackman') return 0.42 - 0.5 * Math.cos(t) + 0.08 * Math.cos(2 * t);
    return 1;
  });
}

/* ---------------------------------------------------------------- formato y SVG */

/** Notación científica compacta con signo menos tipográfico: 3.2e−11. */
export function sci(x: number, digits = 1): string {
  if (!isFinite(x)) return '∞';
  if (x === 0) return '0';
  const s = x.toExponential(digits).replace('e+', 'e').replace('-', '−');
  return s.replace('e-', 'e−');
}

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
      style: { fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 11, fontVariantNumeric: 'tabular-nums', ...style },
    },
    children,
  );
}

/**
 * Como PlotText, pero fuera del recorte del lienzo: se dibuja directamente en el <svg> del Plot (portal), así que sirve
 * para rótulos de ejes en los márgenes. En el servidor no se dibuja (el svg aún no existe), igual que en el primer
 * render del cliente, de modo que no hay desajuste de hidratación.
 */
export function AxisText(props: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { svg, sx, sy } = usePlot();
  if (!svg) return null;
  const { at, children, anchor = 'middle', offset = [0, 0], style } = props;
  return createPortal(
    createElement(
      'text',
      {
        x: r2(sx(at[0]) + offset[0]),
        y: r2(sy(at[1]) + offset[1]),
        textAnchor: anchor,
        dominantBaseline: 'middle',
        'aria-hidden': true,
        style: { fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: 11, fontVariantNumeric: 'tabular-nums', ...style },
      },
      children,
    ),
    svg,
  );
}

/** true tras el montaje en el cliente: para dibujar lo que depende del redondeo de la máquina (suelos de ruido) solo en el cliente. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
