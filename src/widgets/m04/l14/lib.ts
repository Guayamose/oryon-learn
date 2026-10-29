/*
  Utilidades compartidas por los interactivos de m04-l14 (la gaussiana multivariante I).
  Álgebra 2×2 (producto, determinante, Cholesky, raíz simétrica, autodescomposición), la ley chi-cuadrado
  (gamma incompleta regularizada) y sus cuantiles, muestras reproducibles, y tres primitivas de dibujo que el
  kit no trae: nube de puntos, texto SVG en coordenadas matemáticas y región rellena con borde.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

export { useNarrow, r2, num, rng, clamp, range, texNum } from '@/widgets/kit';

const px = (x: number) => Math.round(x * 100) / 100;
const q4 = (x: number) => Math.round(x * 10000) / 10000;

/* ------------------------------------------------------------------ */
/* Álgebra 2×2 (matrices como [a, b, c, d] = [[a, b], [c, d]])         */
/* ------------------------------------------------------------------ */

export type M2 = [number, number, number, number];

export const mmul = (A: M2, B: M2): M2 => [
  A[0] * B[0] + A[1] * B[2],
  A[0] * B[1] + A[1] * B[3],
  A[2] * B[0] + A[3] * B[2],
  A[2] * B[1] + A[3] * B[3],
];
export const mT = (A: M2): M2 => [A[0], A[2], A[1], A[3]];
export const mdet = (A: M2) => A[0] * A[3] - A[1] * A[2];
export const mapply = (A: M2, p: Vec2): Vec2 => [A[0] * p[0] + A[1] * p[1], A[2] * p[0] + A[3] * p[1]];
export const rot2 = (t: number): M2 => [Math.cos(t), -Math.sin(t), Math.sin(t), Math.cos(t)];
export const minv = (A: M2): M2 | null => {
  const d = mdet(A);
  return Math.abs(d) < 1e-12 ? null : [A[3] / d, -A[1] / d, -A[2] / d, A[0] / d];
};

/** Covarianza Σ = R diag(s1², s2²) Rᵀ a partir de las desviaciones a lo largo de los ejes y el ángulo del primero. */
export function covFromShape(s1: number, s2: number, phi: number): M2 {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const a11 = s1 * s1 * c * c + s2 * s2 * s * s;
  const a22 = s1 * s1 * s * s + s2 * s2 * c * c;
  const a12 = (s1 * s1 - s2 * s2) * c * s;
  return [a11, a12, a12, a22];
}

/** Autodescomposición de [[a, b], [b, c]]: λ1 ≥ λ2 y el ángulo del autovector de λ1. */
export function eigSym2(a: number, b: number, c: number) {
  const mid = (a + c) / 2;
  const rad = Math.hypot((a - c) / 2, b);
  const phi = 0.5 * Math.atan2(2 * b, a - c);
  return { l1: mid + rad, l2: Math.max(0, mid - rad), phi };
}

/** Factor de Cholesky inferior de una simétrica semidefinida 2×2 (con un pivote nulo se anula la columna). */
export function chol2(S: M2): M2 {
  const l11 = Math.sqrt(Math.max(0, S[0]));
  const l21 = l11 > 1e-9 ? S[2] / l11 : 0;
  const l22 = Math.sqrt(Math.max(0, S[3] - l21 * l21));
  return [l11, 0, l21, l22];
}

/** Raíz cuadrada simétrica Σ^{1/2} = U Λ^{1/2} Uᵀ. */
export function sqrtm2(S: M2): M2 {
  const e = eigSym2(S[0], S[1], S[3]);
  const c = Math.cos(e.phi);
  const s = Math.sin(e.phi);
  const a = Math.sqrt(e.l1);
  const b = Math.sqrt(e.l2);
  return [a * c * c + b * s * s, (a - b) * c * s, (a - b) * c * s, a * s * s + b * c * c];
}

/** Factor de autovectores U Λ^{1/2} (columnas: autovector escalado por √λ). */
export function pcaRoot2(S: M2): M2 {
  const e = eigSym2(S[0], S[1], S[3]);
  const c = Math.cos(e.phi);
  const s = Math.sin(e.phi);
  const a = Math.sqrt(e.l1);
  const b = Math.sqrt(e.l2);
  return [a * c, -b * s, a * s, b * c];
}

/** LaTeX de una matriz 2×2 con `d` decimales. */
export const bmat2 = (A: M2, d = 2) => {
  const f = (x: number) => {
    const r = Number(x.toFixed(d));
    return (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -d ? 0 : r).toFixed(d);
  };
  return String.raw`\begin{bmatrix} ${f(A[0])} & ${f(A[1])} \\ ${f(A[2])} & ${f(A[3])} \end{bmatrix}`;
};

/* ------------------------------------------------------------------ */
/* Normal y chi-cuadrado                                               */
/* ------------------------------------------------------------------ */

export const normPdf = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** erfc con error relativo < 1.2e-7 (Numerical Recipes). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? r : 2 - r;
}
export const normCdf = (z: number) => 0.5 * erfc(-z / Math.SQRT2);

function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/** Gamma incompleta regularizada inferior P(a, x). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  const gln = lgamma(a);
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 0; n < 300; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  let b = x + 1 - a;
  let c = 1 / 1e-300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 300; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gln) * h;
}

/** Función de distribución de la chi-cuadrado con d grados de libertad. */
export const chi2cdf = (x: number, d: number) => gammaP(d / 2, x / 2);

/** P(‖Z‖ ≤ r) para Z ~ N(0, I_d): la cobertura de la bola (elipsoide de Mahalanobis) de radio r. */
export const coverage = (r: number, d: number) => chi2cdf(r * r, d);

/** Radio r con P(χ²_d ≤ r²) = p, por bisección. */
export function chi2Radius(p: number, d: number): number {
  let lo = 0;
  let hi = 2 * Math.sqrt(d) + 12;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (coverage(mid, d) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/* ------------------------------------------------------------------ */
/* Muestras reproducibles                                              */
/* ------------------------------------------------------------------ */

/** n puntos de N(0, I_2) con semilla fija. */
export function stdSample2(n: number, seed: number): Vec2[] {
  const g = rng(seed);
  return Array.from({ length: n }, () => [g.normal(), g.normal()] as Vec2);
}

/** Norma euclídea al cuadrado de n vectores N(0, I_d): muestras de una chi-cuadrado con d grados. */
export function chi2Sample(n: number, d: number, seed: number): number[] {
  const g = rng(seed);
  return Array.from({ length: n }, () => {
    let s = 0;
    for (let k = 0; k < d; k++) {
      const z = g.normal();
      s += z * z;
    }
    return s;
  });
}

/** Color categórico según el sector angular de un punto (8 sectores de 45°): sirve para seguir cada punto al deformar. */
export const sectorColor = (p: Vec2) => {
  const a = Math.atan2(p[1], p[0]);
  const k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 8) % 8;
  return `var(--viz-${[1, 2, 3, 4, 5, 6, 7, 8][k]})`;
};

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */

/** Nube de puntos dentro de un <Plot>; `colors` opcional da un color por punto. */
export function PointCloud({
  points,
  r = 3.2,
  color = 'var(--viz-1)',
  colors,
  opacity = 0.62,
  stroke = 'var(--viz-surface)',
}: {
  points: Vec2[];
  r?: number;
  color?: string;
  colors?: string[];
  opacity?: number;
  stroke?: string;
}) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    null,
    ...points.map((p, i) =>
      createElement('circle', {
        key: i,
        cx: px(sx(p[0])),
        cy: px(sy(p[1])),
        r,
        fill: colors ? colors[i] : color,
        fillOpacity: opacity,
        stroke,
        strokeWidth: 0.6,
        style: { pointerEvents: 'none' },
      }),
    ),
  );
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

/** Región cerrada con relleno translúcido y borde propio (el Polygon del kit no redondea). */
export function Region2({
  points,
  fill = 'var(--viz-1)',
  fillOpacity = 0.1,
  stroke,
  width = 1.5,
  dashed = false,
  opacity = 1,
}: {
  points: Vec2[];
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  width?: number;
  dashed?: boolean;
  opacity?: number;
}) {
  const { sx, sy } = usePlot();
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(sx(q4(x)))},${px(sy(q4(y)))}`).join('') + 'Z';
  return createElement('path', {
    d,
    fill,
    fillOpacity,
    stroke: stroke ?? 'none',
    strokeWidth: width,
    strokeLinejoin: 'round',
    strokeDasharray: dashed ? '5 5' : undefined,
    opacity,
    style: { pointerEvents: 'none' },
  });
}

/** Puntos de la elipse {x : (x − c)ᵀ (A Aᵀ)⁻¹ (x − c) = r²} = imagen por A de la circunferencia de radio r. */
export function ellipsePoints(A: M2, r: number, n = 96, c: Vec2 = [0, 0]): Vec2[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    const p = mapply(A, [r * Math.cos(t), r * Math.sin(t)]);
    return [q4(c[0] + p[0]), q4(c[1] + p[1])] as Vec2;
  });
}

/** Rótulo de panel encima de un <Plot>. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.1rem 0.25rem',
};

export const twoCols = (narrow: boolean): CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
  gap: '0.5rem 1rem',
});
