/*
  Utilidades de los interactivos de m03-l10 (función inversa, función implícita y diferenciación implícita).
  Curvas implícitas con su gradiente, la aplicación z ↦ z², la regresión ridge de dos parámetros con su
  hipergradiente y la capa de punto fijo z = tanh(Wz + x) con gradiente implícito y desenrollado.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Mat2, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato y SVG                                                       */
/* ------------------------------------------------------------------ */

/** Coordenada de píxel redondeada a centésimas (servidor y navegador coinciden). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Número para LaTeX (KaTeX convierte "-" en el signo menos). */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Notación científica legible con signo menos tipográfico: 3.2e−5. */
export function sci(x: number, digits = 1): string {
  if (!Number.isFinite(x)) return '∞';
  if (x === 0) return '0';
  return x.toExponential(digits).replace('e+', 'e').replace(/-/g, '−');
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

/** Polígono relleno en coordenadas matemáticas con coordenadas redondeadas. */
export function FillPath({ points, fill, opacity = 0.15, stroke, width = 0 }: { points: Vec2[]; fill: string; opacity?: number; stroke?: string; width?: number }) {
  const { sx, sy } = usePlot();
  const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(sx(x))},${px(sy(y))}`).join('') + 'Z';
  return createElement('path', { d, fill, fillOpacity: opacity, stroke: stroke ?? 'none', strokeWidth: width, strokeLinejoin: 'round' });
}

/* ------------------------------------------------------------------ */
/* 2×2                                                                 */
/* ------------------------------------------------------------------ */

export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const mtv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[1][0] * v[1], m[0][1] * v[0] + m[1][1] * v[1]];
export const det = (m: Mat2) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
/** Resuelve m x = r (2×2) por la regla de Cramer; null si es singular. */
export function solve2(m: Mat2, r: Vec2): Vec2 | null {
  const D = det(m);
  if (Math.abs(D) < 1e-300) return null;
  return [(r[0] * m[1][1] - m[0][1] * r[1]) / D, (m[0][0] * r[1] - r[0] * m[1][0]) / D];
}
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const nrm = (a: Vec2) => Math.hypot(a[0], a[1]);

/** Norma espectral (valor singular mayor) de una 2×2. */
export function spec2(m: Mat2): number {
  const a = m[0][0] * m[0][0] + m[1][0] * m[1][0];
  const b = m[0][0] * m[0][1] + m[1][0] * m[1][1];
  const c = m[0][1] * m[0][1] + m[1][1] * m[1][1];
  const t = (a + c) / 2;
  return Math.sqrt(t + Math.sqrt(Math.max(0, ((a - c) / 2) ** 2 + b * b)));
}

/** Radio espectral de una 2×2. */
export function rho2(m: Mat2): number {
  const t = m[0][0] + m[1][1];
  const d = det(m);
  const disc = t * t - 4 * d;
  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return Math.max(Math.abs((t + s) / 2), Math.abs((t - s) / 2));
  }
  return Math.sqrt(Math.max(0, d));
}

/* ------------------------------------------------------------------ */
/* Curvas implícitas F(x, y) = 0                                       */
/* ------------------------------------------------------------------ */

export type CurveKey = 'circle' | 'lemniscate' | 'folium' | 'cubic';

export interface ImplicitCurve {
  label: string;
  tex: string;
  F: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  /** muestras densas de la curva, en tramos (cada tramo es una polilínea) */
  samples: () => Vec2[][];
  /** puntos singulares (∇F = 0) sobre la curva */
  singular: Vec2[];
  /** puntos con tangente vertical (F_y = 0, F_x ≠ 0) */
  vertical: Vec2[];
  /** punto inicial */
  start: Vec2;
  view: { x: [number, number]; y: [number, number] };
}

function sampleParam(f: (t: number) => Vec2, a: number, b: number, n: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) out.push(f(a + ((b - a) * i) / n));
  return out;
}

const c13 = Math.cbrt(2);

export const CURVES: Record<CurveKey, ImplicitCurve> = {
  circle: {
    label: 'Círculo',
    tex: 'x^2 + y^2 = 1',
    F: (x, y) => x * x + y * y - 1,
    grad: (x, y) => [2 * x, 2 * y],
    samples: () => [sampleParam((t) => [Math.cos(t), Math.sin(t)], 0, 2 * Math.PI, 720)],
    singular: [],
    vertical: [
      [1, 0],
      [-1, 0],
    ],
    start: [Math.cos(0.9), Math.sin(0.9)],
    view: { x: [-1.6, 1.6], y: [-1.25, 1.25] },
  },
  lemniscate: {
    label: 'Lemniscata de Bernoulli',
    tex: '(x^2 + y^2)^2 = x^2 - y^2',
    F: (x, y) => (x * x + y * y) ** 2 - x * x + y * y,
    grad: (x, y) => [4 * x * (x * x + y * y) - 2 * x, 4 * y * (x * x + y * y) + 2 * y],
    samples: () => [
      sampleParam(
        (t) => {
          const s = Math.sin(t);
          const c = Math.cos(t);
          return [c / (1 + s * s), (s * c) / (1 + s * s)];
        },
        0,
        2 * Math.PI,
        1440,
      ),
    ],
    singular: [[0, 0]],
    vertical: [
      [1, 0],
      [-1, 0],
    ],
    // punto exacto de la curva (parámetro t = 0.6 de la parametrización de arriba)
    start: [Math.cos(0.6) / (1 + Math.sin(0.6) ** 2), (Math.sin(0.6) * Math.cos(0.6)) / (1 + Math.sin(0.6) ** 2)],
    view: { x: [-1.35, 1.35], y: [-0.62, 0.62] },
  },
  folium: {
    label: 'Folium de Descartes',
    tex: 'x^3 + y^3 = 3xy',
    F: (x, y) => x ** 3 + y ** 3 - 3 * x * y,
    grad: (x, y) => [3 * x * x - 3 * y, 3 * y * y - 3 * x],
    samples: () => {
      const f = (t: number): Vec2 => [(3 * t) / (1 + t ** 3), (3 * t * t) / (1 + t ** 3)];
      // t ∈ (−1, 0): rama superior izquierda; t ≥ 0: el bucle; t < −1: rama inferior derecha.
      // se usa t = tan(u) para cubrir t → ∞ con muestras finitas
      const loop = sampleParam((u) => f(Math.tan(u)), -Math.atan(0.72), Math.PI / 2 - 1e-4, 1600);
      const left = sampleParam((u) => f(Math.tan(u)), -Math.PI / 2 + 1e-4, -Math.atan(1.42), 900);
      return [loop, left];
    },
    singular: [[0, 0]],
    vertical: [[c13 * c13, c13]],
    // t = 0.65 en la parametrización: un punto del bucle cerca de la tangente vertical (no el del ejercicio)
    start: [(3 * 0.65) / (1 + 0.65 ** 3), (3 * 0.65 ** 2) / (1 + 0.65 ** 3)],
    view: { x: [-2.4, 2.4], y: [-2.4, 2.4] },
  },
  cubic: {
    label: 'Cúbica y³ = x',
    tex: 'y^3 = x',
    F: (x, y) => y ** 3 - x,
    grad: (_x, y) => [-1, 3 * y * y],
    samples: () => [sampleParam((t) => [t ** 3, t], -1.25, 1.25, 900)],
    singular: [],
    vertical: [[0, 0]],
    start: [0.729, 0.9],
    view: { x: [-1.9, 1.9], y: [-1.3, 1.3] },
  },
};

/** Proyecta p sobre la curva: muestra más cercana y dos pasos de Newton sobre F. */
export function projectToCurve(curve: ImplicitCurve, pts: Vec2[][], p: Vec2): Vec2 {
  let best: Vec2 = pts[0][0];
  let bd = Infinity;
  for (const seg of pts)
    for (const q of seg) {
      const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
  let q: Vec2 = [best[0], best[1]];
  for (let i = 0; i < 3; i++) {
    const g = curve.grad(q[0], q[1]);
    const g2 = g[0] * g[0] + g[1] * g[1];
    if (g2 < 1e-10) break;
    const f = curve.F(q[0], q[1]);
    q = [q[0] - (f * g[0]) / g2, q[1] - (f * g[1]) / g2];
  }
  return q;
}

/**
 * Rama local y = g(x) (si axis = 'y') o x = h(y) (si axis = 'x') que pasa por p, prolongada en las dos direcciones
 * por continuación (paso en la variable libre y Newton en la despejada) hasta que la derivada parcial de la variable
 * despejada se hace casi cero (tangente paralela al eje despejado), Newton deja de converger, la rama se acerca a un
 * punto singular o sale de la vista.
 */
export function localBranch(curve: ImplicitCurve, p: Vec2, axis: 'x' | 'y', span: number, view: { x: [number, number]; y: [number, number] }): Vec2[] {
  const solved = axis === 'y' ? 1 : 0; // índice de la variable despejada
  const free = 1 - solved;
  const g0 = curve.grad(p[0], p[1]);
  const sign0 = Math.sign(g0[solved]);
  const h = span / 500;
  const walk = (dir: number): Vec2[] => {
    const out: Vec2[] = [];
    let q: Vec2 = [p[0], p[1]];
    for (let k = 0; k < 2000; k++) {
      const next: Vec2 = [q[0], q[1]];
      next[free] += dir * h;
      // predictor: tangente
      const g = curve.grad(q[0], q[1]);
      if (Math.abs(g[solved]) > 1e-12) next[solved] += (-g[free] / g[solved]) * dir * h;
      // corrector: Newton sobre la variable despejada
      let ok = false;
      for (let i = 0; i < 12; i++) {
        const gg = curve.grad(next[0], next[1]);
        if (Math.abs(gg[solved]) < 1e-12) break;
        const f = curve.F(next[0], next[1]);
        next[solved] -= f / gg[solved];
        if (Math.abs(f) < 1e-12) {
          ok = true;
          break;
        }
      }
      if (!ok && Math.abs(curve.F(next[0], next[1])) > 1e-8) break;
      const gn = curve.grad(next[0], next[1]);
      const gnorm = Math.hypot(gn[0], gn[1]);
      if (Math.sign(gn[solved]) !== sign0 || Math.abs(gn[solved]) < 0.02 * gnorm) break;
      if (Math.abs(next[solved] - q[solved]) > 40 * h) break;
      if (curve.singular.some((s) => Math.hypot(next[0] - s[0], next[1] - s[1]) < 0.015 * span)) break;
      if (next[0] < view.x[0] - 0.1 || next[0] > view.x[1] + 0.1 || next[1] < view.y[0] - 0.1 || next[1] > view.y[1] + 0.1) break;
      out.push(next);
      q = next;
    }
    return out;
  };
  const back = walk(-1).reverse();
  const fwd = walk(1);
  return [...back, [p[0], p[1]], ...fwd];
}

/* ------------------------------------------------------------------ */
/* z ↦ z²                                                              */
/* ------------------------------------------------------------------ */

export const sq = (p: Vec2): Vec2 => [p[0] * p[0] - p[1] * p[1], 2 * p[0] * p[1]];
/** Df(c) para f(x, y) = (x² − y², 2xy). */
export const Dsq = (c: Vec2): Mat2 => [
  [2 * c[0], -2 * c[1]],
  [2 * c[1], 2 * c[0]],
];

/* ------------------------------------------------------------------ */
/* Ridge con dos parámetros (datos sintéticos)                         */
/* ------------------------------------------------------------------ */

/*
  Estadísticos suficientes de una regresión sintética generada con NumPy (semilla 23):
  x₁ ~ N(0, 1), x₂ = 0.85 x₁ + √(1 − 0.85²)·N(0, 1), y = x₁ + 0.5 x₂ + N(0, 1).
  12 ejemplos de entrenamiento y 400 de validación. H = XᵀX y b = Xᵀy (entrenamiento);
  C = X_vᵀX_v/m, d = X_vᵀy_v/m y e = y_vᵀy_v/m (validación), redondeados a 4 decimales.
  Pérdida de entrenamiento ½‖Xw − y‖² + (λ/2)‖w‖²; de validación ½(wᵀCw − 2dᵀw + e).
*/
export const RIDGE = {
  H: [
    [13.3861, 11.7022],
    [11.7022, 11.4191],
  ] as Mat2,
  b: [14.7114, 11.7148] as Vec2,
  C: [
    [1.0432, 0.8772],
    [0.8772, 1.0015],
  ] as Mat2,
  d: [1.4948, 1.3749] as Vec2,
  e: 3.2018,
  wTrue: [1, 0.5] as Vec2,
};

const Hl = (lam: number): Mat2 => [
  [RIDGE.H[0][0] + lam, RIDGE.H[0][1]],
  [RIDGE.H[1][0], RIDGE.H[1][1] + lam],
];
/** w*(λ) = (H + λI)⁻¹ b */
export const wStar = (lam: number): Vec2 => solve2(Hl(lam), RIDGE.b)!;
/** dw* / dλ = −(H + λI)⁻¹ w* (diferenciación implícita de las ecuaciones normales) */
export const dwStar = (lam: number): Vec2 => {
  const w = wStar(lam);
  const s = solve2(Hl(lam), w)!;
  return [-s[0], -s[1]];
};
export const lossVal = (w: Vec2) => 0.5 * (dot(w, mv(RIDGE.C, w)) - 2 * dot(RIDGE.d, w) + RIDGE.e);
export const gradVal = (w: Vec2): Vec2 => {
  const Cw = mv(RIDGE.C, w);
  return [Cw[0] - RIDGE.d[0], Cw[1] - RIDGE.d[1]];
};
/** Hipergradiente dL_val/dλ por el sistema adjunto: (H + λI) v = ∇L_val(w*), dL/dλ = −vᵀw*. */
export function hypergrad(lam: number): { w: Vec2; v: Vec2; g: number } {
  const w = wStar(lam);
  const v = solve2(Hl(lam), gradVal(w))!;
  return { w, v, g: -dot(v, w) };
}
export const lossTrainRidge = (w: Vec2, lam: number) => {
  // ½‖Xw − y‖² sin el término constante ½yᵀy (no cambia el mínimo): ½wᵀHw − bᵀw + (λ/2)‖w‖²
  return 0.5 * dot(w, mv(RIDGE.H, w)) - dot(RIDGE.b, w) + 0.5 * lam * dot(w, w);
};

/* ------------------------------------------------------------------ */
/* Capa de punto fijo z = tanh(s W₀ z + x)                             */
/* ------------------------------------------------------------------ */

const W0raw: Mat2 = [
  [0.55, -1.0],
  [0.95, 0.25],
];
const s0 = spec2(W0raw);
/** W₀ normalizada a norma espectral 1 (autovalores 0.33 ± 0.80i, de módulo 0.865). */
export const W0: Mat2 = [
  [W0raw[0][0] / s0, W0raw[0][1] / s0],
  [W0raw[1][0] / s0, W0raw[1][1] / s0],
];
/** pérdida L(z*) = cᵀz* */
export const CVEC: Vec2 = [1, -0.6];

export const scaleM = (m: Mat2, s: number): Mat2 => [
  [m[0][0] * s, m[0][1] * s],
  [m[1][0] * s, m[1][1] * s],
];

export const layer = (W: Mat2, z: Vec2, x: Vec2): Vec2 => {
  const a = mv(W, z);
  return [Math.tanh(a[0] + x[0]), Math.tanh(a[1] + x[1])];
};

/** Iterados z₀ = 0, zₖ₊₁ = tanh(Wzₖ + x). */
export function iterate(W: Mat2, x: Vec2, K: number): Vec2[] {
  const zs: Vec2[] = [[0, 0]];
  for (let k = 0; k < K; k++) zs.push(layer(W, zs[k], x));
  return zs;
}

/** Punto fijo por Newton sobre z − tanh(Wz + x) = 0, arrancando desde z0. */
export function fixedPointNewton(W: Mat2, x: Vec2, z0: Vec2): { z: Vec2; ok: boolean } {
  let z: Vec2 = [z0[0], z0[1]];
  for (let i = 0; i < 60; i++) {
    const f = layer(W, z, x);
    const r: Vec2 = [z[0] - f[0], z[1] - f[1]];
    if (Math.hypot(r[0], r[1]) < 1e-14) return { z, ok: true };
    const D: Vec2 = [1 - f[0] * f[0], 1 - f[1] * f[1]];
    const Jm: Mat2 = [
      [1 - D[0] * W[0][0], -D[0] * W[0][1]],
      [-D[1] * W[1][0], 1 - D[1] * W[1][1]],
    ];
    const step = solve2(Jm, r);
    if (!step) return { z, ok: false };
    // paso amortiguado para no saltar lejos
    const sn = Math.hypot(step[0], step[1]);
    const t = sn > 0.5 ? 0.5 / sn : 1;
    z = [z[0] - t * step[0], z[1] - t * step[1]];
  }
  const f = layer(W, z, x);
  return { z, ok: Math.hypot(z[0] - f[0], z[1] - f[1]) < 1e-10 };
}

/** J = ∂f/∂z en z: diag(1 − tanh²) W */
export function jacZ(W: Mat2, z: Vec2, x: Vec2): Mat2 {
  const f = layer(W, z, x);
  const D: Vec2 = [1 - f[0] * f[0], 1 - f[1] * f[1]];
  return [
    [D[0] * W[0][0], D[0] * W[0][1]],
    [D[1] * W[1][0], D[1] * W[1][1]],
  ];
}

/** Gradiente implícito dL/dx con L = cᵀz*: (I − Jᵀ) u = c, dL/dx = diag(1 − z*²) u. */
export function implicitGrad(W: Mat2, zs: Vec2, c: Vec2): Vec2 | null {
  const D: Vec2 = [1 - zs[0] * zs[0], 1 - zs[1] * zs[1]];
  const J: Mat2 = [
    [D[0] * W[0][0], D[0] * W[0][1]],
    [D[1] * W[1][0], D[1] * W[1][1]],
  ];
  const A: Mat2 = [
    [1 - J[0][0], -J[1][0]],
    [-J[0][1], 1 - J[1][1]],
  ];
  const u = solve2(A, c);
  if (!u) return null;
  return [D[0] * u[0], D[1] * u[1]];
}

/** Gradiente dL/dx desenrollando K iteraciones desde z₀ = 0 (retropropagación a través de las K capas). */
export function unrolledGrad(W: Mat2, x: Vec2, c: Vec2, K: number): Vec2 {
  const zs = iterate(W, x, K);
  let gz: Vec2 = [c[0], c[1]];
  const gx: Vec2 = [0, 0];
  for (let k = K - 1; k >= 0; k--) {
    const z1 = zs[k + 1];
    const da: Vec2 = [gz[0] * (1 - z1[0] * z1[0]), gz[1] * (1 - z1[1] * z1[1])];
    gx[0] += da[0];
    gx[1] += da[1];
    gz = mtv(W, da);
  }
  return gx;
}
