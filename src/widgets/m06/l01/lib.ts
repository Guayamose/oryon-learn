/*
  Utilidades compartidas por los interactivos de m06-l01 (formulación y optimalidad):
  formato, texto SVG sobre un <Plot>, familias de funciones de dos variables con su gradiente, hessiano y puntos
  críticos, y clasificación de un punto crítico por la inercia del hessiano.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato y SVG                                                       */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico y sin «−0». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
}

/** Número para LaTeX. */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toFixed(digits);
}

/** Recorta ceros finales: 2.50 → 2.5. */
export function short(x: number, digits = 2): string {
  return num(x, digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** Redondeo a centésimas para coordenadas SVG calculadas a mano (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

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

/** '#rrggbb' + alfa → 'rgba(...)' (para canvas, que no entiende var()). */
export function hexA(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/* ------------------------------------------------------------------ */
/* Hessiano 2×2 simétrico y clasificación                              */
/* ------------------------------------------------------------------ */

export type Mat = [[number, number], [number, number]];
export type Kind = 'min' | 'max' | 'saddle' | 'degenerate';

export interface Eig {
  /** autovalores, l[0] ≥ l[1] */
  l: [number, number];
  /** autovectores unitarios asociados */
  v: [Vec2, Vec2];
}

export function eigSym(H: Mat): Eig {
  const a = H[0][0];
  const b = (H[0][1] + H[1][0]) / 2;
  const c = H[1][1];
  const m = (a + c) / 2;
  const d = Math.hypot((a - c) / 2, b);
  const l1 = m + d;
  const l2 = m - d;
  let v1: Vec2;
  if (Math.abs(b) > 1e-14 * Math.max(1, Math.abs(a), Math.abs(c))) {
    const n = Math.hypot(l1 - c, b);
    v1 = [(l1 - c) / n, b / n];
  } else v1 = a >= c ? [1, 0] : [0, 1];
  return { l: [l1, l2], v: [v1, [-v1[1], v1[0]]] };
}

/** Inercia (positivos, negativos, nulos) con una tolerancia relativa explícita. */
export function inertia(l: [number, number], rel = 1e-9): { pos: number; neg: number; zero: number } {
  const tol = rel * Math.max(1, Math.abs(l[0]), Math.abs(l[1]));
  let pos = 0;
  let neg = 0;
  let zero = 0;
  for (const x of l) {
    if (x > tol) pos++;
    else if (x < -tol) neg++;
    else zero++;
  }
  return { pos, neg, zero };
}

export function kindOf(l: [number, number], rel = 1e-9): Kind {
  const { pos, neg, zero } = inertia(l, rel);
  if (zero > 0) return 'degenerate';
  if (neg === 0) return 'min';
  if (pos === 0) return 'max';
  return 'saddle';
}

export const KIND_LABEL: Record<Kind, string> = {
  min: 'mínimo local estricto',
  max: 'máximo local estricto',
  saddle: 'punto de silla',
  degenerate: 'degenerado: la prueba no decide',
};

export const KIND_COLOR: Record<Kind, string> = {
  min: 'var(--viz-1)',
  max: 'var(--viz-8)',
  saddle: 'var(--viz-2)',
  degenerate: 'var(--viz-7)',
};

/** Índice (número de autovalores negativos). */
export const indexOf = (l: [number, number], rel = 1e-9) => inertia(l, rel).neg;

/* ------------------------------------------------------------------ */
/* Familias de funciones de dos variables                              */
/* ------------------------------------------------------------------ */

export interface Fam {
  id: string;
  label: string;
  /** fórmula en LaTeX */
  tex: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  hess: (x: number, y: number) => Mat;
  x: [number, number];
  y: [number, number];
  /** valor de recorte para dibujar la superficie en 3D */
  cap: number;
  /** puntos críticos (todos los de la ventana) */
  crit: Vec2[];
  /** separación de niveles para las curvas de nivel del modelo cuadrático */
  dl: number;
  /** qué ocurre de verdad en el punto crítico degenerado, si lo hay */
  truth?: string;
  /** f es coerciva (para el recuento de Morse) */
  coercive?: boolean;
}

/** Afina un punto crítico con unas iteraciones de Newton. */
function polish(f: Fam, p: Vec2): Vec2 {
  let [x, y] = p;
  for (let i = 0; i < 8; i++) {
    const g = f.grad(x, y);
    const H = f.hess(x, y);
    const det = H[0][0] * H[1][1] - H[0][1] * H[1][0];
    if (Math.abs(det) < 1e-12) break;
    x -= (H[1][1] * g[0] - H[0][1] * g[1]) / det;
    y -= (-H[1][0] * g[0] + H[0][0] * g[1]) / det;
  }
  return [x, y];
}

const himmelblau: Fam = {
  id: 'himmelblau',
  label: 'Himmelblau',
  tex: '(x^2+y-11)^2+(x+y^2-7)^2',
  f: (x, y) => (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2,
  grad: (x, y) => [4 * x * (x * x + y - 11) + 2 * (x + y * y - 7), 2 * (x * x + y - 11) + 4 * y * (x + y * y - 7)],
  hess: (x, y) => [
    [12 * x * x + 4 * y - 42, 4 * x + 4 * y],
    [4 * x + 4 * y, 12 * y * y + 4 * x - 26],
  ],
  x: [-5, 5],
  y: [-5, 5],
  cap: 400,
  crit: [],
  dl: 30,
  coercive: true,
};
himmelblau.crit = (
  [
    [3, 2],
    [-2.805118, 3.131313],
    [-3.77931, -3.283186],
    [3.584428, -1.848127],
    [-0.270845, -0.923039],
    [-3.073026, -0.081353],
    [0.086678, 2.884255],
    [3.385154, 0.073852],
    [-0.127961, -1.953715],
  ] as Vec2[]
).map((p) => polish(himmelblau, p));

const rosenbrock: Fam = {
  id: 'rosenbrock',
  label: 'Rosenbrock',
  tex: '(1-x)^2+100\\,(y-x^2)^2',
  f: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
  grad: (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
  hess: (x, y) => [
    [2 - 400 * (y - x * x) + 800 * x * x, -400 * x],
    [-400 * x, 200],
  ],
  x: [-2, 2],
  y: [-1, 3],
  cap: 500,
  crit: [[1, 1]],
  dl: 40,
  coercive: true,
};

const monkey: Fam = {
  id: 'monkey',
  label: 'Silla de mono',
  tex: 'x^3-3xy^2',
  f: (x, y) => x ** 3 - 3 * x * y * y,
  grad: (x, y) => [3 * x * x - 3 * y * y, -6 * x * y],
  hess: (x, y) => [
    [6 * x, -6 * y],
    [-6 * y, -6 * x],
  ],
  x: [-1.5, 1.5],
  y: [-1.5, 1.5],
  cap: 3,
  crit: [[0, 0]],
  dl: 0.4,
  truth: 'Es una silla degenerada: sobre cada rayo $f = r^3\\cos 3\\theta$, que cambia de signo seis veces alrededor del origen (tres colinas y tres valles). No es extremo, pero el hessiano, que es nulo, no lo dice.',
};

const quartic: Fam = {
  id: 'quartic',
  label: 'x⁴ + y²',
  tex: 'x^4+y^2',
  f: (x, y) => x ** 4 + y * y,
  grad: (x, y) => [4 * x ** 3, 2 * y],
  hess: (x) => [
    [12 * x * x, 0],
    [0, 2],
  ],
  x: [-1.5, 1.5],
  y: [-1.5, 1.5],
  cap: 5,
  crit: [[0, 0]],
  dl: 0.25,
  truth: 'Aquí sí hay un mínimo, y global: $x^4 + y^2 \\ge 0$ con igualdad solo en el origen. Es un mínimo estricto aunque el hessiano $\\mathrm{diag}(0, 2)$ solo sea semidefinido.',
  coercive: true,
};

const cubic: Fam = {
  id: 'cubic',
  label: 'x³ + y²',
  tex: 'x^3+y^2',
  f: (x, y) => x ** 3 + y * y,
  grad: (x, y) => [3 * x * x, 2 * y],
  hess: (x) => [
    [6 * x, 0],
    [0, 2],
  ],
  x: [-1.5, 1.5],
  y: [-1.5, 1.5],
  cap: 4,
  crit: [[0, 0]],
  dl: 0.3,
  truth: 'Aquí no hay ni mínimo ni máximo: sobre el eje $x$, $f = x^3$ cambia de signo en el origen. Tiene exactamente el mismo gradiente y el mismo hessiano en el origen que $x^4 + y^2$.',
};

const peano: Fam = {
  id: 'peano',
  label: 'Peano',
  tex: '(y-x^2)(y-3x^2)',
  f: (x, y) => (y - x * x) * (y - 3 * x * x),
  grad: (x, y) => [-8 * x * y + 12 * x ** 3, 2 * y - 4 * x * x],
  hess: (x, y) => [
    [-8 * y + 36 * x * x, -8 * x],
    [-8 * x, 2],
  ],
  x: [-1, 1],
  y: [-0.4, 2.4],
  cap: 6,
  crit: [[0, 0]],
  dl: 0.12,
  truth: 'El origen no es mínimo local, aunque lo es sobre cada recta que pasa por él. Entre las parábolas $y = x^2$ y $y = 3x^2$ la función es negativa y llega arbitrariamente cerca del origen (por ejemplo, $f(x, 2x^2) = -x^4$).',
};

export const FAMS: Fam[] = [himmelblau, rosenbrock, monkey, quartic, cubic, peano];
export const famById = (id: string) => FAMS.find((f) => f.id === id) ?? FAMS[0];

/** Superficie cuadrática ½(λa·u² + λb·v²) con (u, v) = coordenadas giradas φ. */
export function quadFam(la: number, lb: number, phi: number): Fam {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const H: Mat = [
    [la * c * c + lb * s * s, (la - lb) * c * s],
    [(la - lb) * c * s, la * s * s + lb * c * c],
  ];
  return {
    id: 'quad',
    label: 'Cuadrática',
    tex: '\\tfrac12(\\lambda_1 u^2+\\lambda_2 v^2)',
    f: (x, y) => 0.5 * (x * (H[0][0] * x + H[0][1] * y) + y * (H[1][0] * x + H[1][1] * y)),
    grad: (x, y) => [H[0][0] * x + H[0][1] * y, H[1][0] * x + H[1][1] * y],
    hess: () => H,
    x: [-2.5, 2.5],
    y: [-2.5, 2.5],
    cap: 9,
    crit: [[0, 0]],
    dl: 0.5,
  };
}

/** Paso de Newton: a − H⁻¹ g, o null si H es singular. */
export function newtonTarget(H: Mat, g: Vec2, a: Vec2, tol = 1e-9): Vec2 | null {
  const det = H[0][0] * H[1][1] - H[0][1] * H[1][0];
  const scale = Math.max(1e-12, Math.abs(H[0][0] * H[1][1]) + Math.abs(H[0][1] * H[1][0]));
  if (Math.abs(det) < tol * scale) return null;
  return [a[0] - (H[1][1] * g[0] - H[0][1] * g[1]) / det, a[1] - (-H[1][0] * g[0] + H[0][0] * g[1]) / det];
}
