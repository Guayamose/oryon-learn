// Utilidades compartidas por los interactivos de m02-l07 (productos internos, normas y alta dimensión).
// Colores con significado, formato numérico, normas ℓp y sus bolas unidad, primitivas SVG propias
// (ángulo recto, texto en el plano), log-gamma para las densidades exactas y medida de contenedores.

import {
  createElement,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Colores con significado (docs/NOTATION.md)                           */
/* ------------------------------------------------------------------ */

export const C = {
  x: 'var(--viz-1)', // vector principal x (azul)
  y: 'var(--viz-8)', // vector secundario y (rojo)
  result: 'var(--viz-5)', // resultado: producto interno, solución, reconstrucción (magenta)
  b1: 'var(--viz-2)', // primer vector de la base (naranja)
  b2: 'var(--viz-3)', // segundo vector de la base (aguamarina)
  b3: 'var(--viz-7)', // tercero (violeta)
  ball: 'var(--viz-1)', // bola unidad de la norma estudiada
  ref: 'var(--ink-3)', // referencias recesivas
  truth: 'var(--ink-2)', // teoría, valor exacto
};

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número compacto para LaTeX: hasta `digits` decimales sin ceros sobrantes. */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  if (Math.abs(x) < 0.5 * 10 ** -digits) return '0';
  let s = x.toFixed(digits);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

/** Como num, con el signo menos tipográfico, para texto plano. */
export const numU = (x: number, digits = 2) => num(x, digits).replace('-', '−').replace('\\infty', '∞');

/** Número con decimales fijos y signo menos tipográfico (lecturas que no deben bailar de anchura). */
export function fixU(x: number, digits = 2): string {
  if (Number.isNaN(x)) return '…';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (Math.abs(x) < 0.5 * 10 ** -digits) return (0).toFixed(digits);
  const s = x.toFixed(digits);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Coeficiente delante de un término: paréntesis en los negativos. */
export const coef = (x: number, digits = 2) => (x < 0 && Math.abs(x) >= 0.5 * 10 ** -digits ? `(${num(x, digits)})` : num(x, digits));

/** Vector columna en LaTeX con números compactos. */
export const texCol = (v: number[], digits = 2) => `\\begin{bmatrix} ${v.map((x) => num(x, digits)).join(' \\\\ ')} \\end{bmatrix}`;

/** Exponente p legible (∞ incluido). */
export function fmtP(p: number, digits = 2): string {
  if (!Number.isFinite(p)) return '∞';
  return numU(p, digits);
}

/**
 * Redondeo a 1e-9. Las funciones trascendentes (cos, pow...) pueden diferir en el último bit entre Node (render en
 * el servidor) y el navegador; como Polygon y PointMark escriben las coordenadas sin redondear, cualquier diferencia
 * rompe la hidratación. Redondear la geometría antes de dibujarla la hace idéntica en ambos lados.
 */
export const r9 = (x: number) => Math.round(x * 1e9) / 1e9;
export const r9v = (v: Vec2): Vec2 => [r9(v[0]), r9(v[1])];

/* ------------------------------------------------------------------ */
/* Normas ℓp en el plano                                               */
/* ------------------------------------------------------------------ */

/** ‖v‖_p para p > 0 (p = Infinity da el máximo). Para p < 1 no es una norma, pero la fórmula se evalúa igual. */
export function lpNorm(v: number[], p: number): number {
  if (!Number.isFinite(p)) return Math.max(...v.map(Math.abs));
  // se factoriza el máximo para no desbordar con p grandes
  const m = Math.max(...v.map(Math.abs));
  if (m === 0) return 0;
  let s = 0;
  for (const c of v) s += Math.abs(c / m) ** p;
  return m * s ** (1 / p);
}

/** Exponente dual q con 1/p + 1/q = 1 (p = 1 → ∞, p = ∞ → 1). Solo tiene sentido para p ≥ 1. */
export function dualExp(p: number): number {
  if (!Number.isFinite(p)) return 1;
  if (Math.abs(p - 1) < 1e-12) return Infinity;
  return p / (p - 1);
}

/**
 * Esfera unidad de ℓp en el plano, {x : ‖x‖_p = r}, como polígono cerrado. Parametrización de superelipse
 * x = sgn(cos t)|cos t|^{2/p}, y = sgn(sin t)|sin t|^{2/p}, que reparte bien los puntos tanto en las puntas
 * de la estrella (p < 1) como cerca de las esquinas (p grande). Para p = ∞ devuelve el cuadrado exacto.
 */
export function lpSphere(p: number, r = 1, n = 480): Vec2[] {
  if (!Number.isFinite(p) || p > 400) {
    const rr = r9(r);
    return [
      [rr, -rr],
      [rr, rr],
      [-rr, rr],
      [-rr, -rr],
      [rr, -rr],
    ];
  }
  const e = 2 / p;
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    const c = Math.cos(t);
    const s = Math.sin(t);
    pts.push([r9(r * Math.sign(c) * Math.abs(c) ** e), r9(r * Math.sign(s) * Math.abs(s) ** e)]);
  }
  return pts;
}

/**
 * Maximizador de yᵀx sobre la bola ‖x‖_p ≤ 1 (p ≥ 1) en el plano. Devuelve el punto y, si el máximo se alcanza
 * en todo un lado de la bola (empates en p = 1 o coordenadas nulas en p = ∞), el segmento de maximizadores.
 */
export function lpArgmax(y: Vec2, p: number, tol = 1e-9): { x: Vec2; edge: [Vec2, Vec2] | null } {
  const ay = [Math.abs(y[0]), Math.abs(y[1])];
  const sg = (v: number) => (v >= 0 ? 1 : -1);
  if (ay[0] < tol && ay[1] < tol) return { x: [0, 0], edge: null };
  if (Math.abs(p - 1) < 1e-9) {
    if (Math.abs(ay[0] - ay[1]) < tol * Math.max(1, ay[0]))
      return { x: [sg(y[0]) * 0.5, sg(y[1]) * 0.5], edge: [[sg(y[0]), 0], [0, sg(y[1])]] };
    return ay[0] > ay[1] ? { x: [sg(y[0]), 0], edge: null } : { x: [0, sg(y[1])], edge: null };
  }
  if (!Number.isFinite(p)) {
    if (ay[0] < tol) return { x: [0, sg(y[1])], edge: [[-1, sg(y[1])], [1, sg(y[1])]] };
    if (ay[1] < tol) return { x: [sg(y[0]), 0], edge: [[sg(y[0]), -1], [sg(y[0]), 1]] };
    return { x: [sg(y[0]), sg(y[1])], edge: null };
  }
  const q = dualExp(p);
  const nq = lpNorm(y, q);
  // x_i = sgn(y_i) (|y_i| / ‖y‖_q)^{q-1}: así ‖x‖_p = 1 y yᵀx = ‖y‖_q
  const x: Vec2 = r9v([sg(y[0]) * (ay[0] / nq) ** (q - 1), sg(y[1]) * (ay[1] / nq) ** (q - 1)]);
  return { x, edge: null };
}

/* ------------------------------------------------------------------ */
/* Deslizador de p: lineal en 1/p                                      */
/* ------------------------------------------------------------------ */

/** El deslizador recorre u = 2 − 1/p: u = 0 es p = 1/2, u = 1 es p = 1, u = 1.5 es p = 2 y u = 2 es p = ∞. */
export const pFromU = (u: number) => (u >= 1.995 ? Infinity : 1 / (2 - u));
export const uFromP = (p: number) => (Number.isFinite(p) ? 2 - 1 / p : 2);

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

/** log Γ(x) para x > 0 (aproximación de Lanczos, g = 7, error relativo ~1e-15). */
export function lgamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const xx = x - 1;
  let a = c[0];
  const t = xx + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (xx + i);
  return 0.5 * Math.log(2 * Math.PI) + (xx + 0.5) * Math.log(t) - t + Math.log(a);
}

/* ------------------------------------------------------------------ */
/* Álgebra pequeña en R³                                               */
/* ------------------------------------------------------------------ */

export type V3 = [number, number, number];
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const norm3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Base ortonormal del espacio generado por unos vectores de R³ (Gram-Schmidt con tolerancia relativa).
 * Los vectores que no aportan una dirección nueva (respecto a la mayor longitud) se descartan.
 */
export function orthonormalSpan(vs: V3[], rtol = 1e-6): V3[] {
  const scale = Math.max(1e-12, ...vs.map(norm3));
  const out: V3[] = [];
  for (const v of vs) {
    let w = v;
    for (const q of out) w = sub3(w, scale3(q, dot3(w, q)));
    for (const q of out) w = sub3(w, scale3(q, dot3(w, q))); // segunda pasada: reortogonalización
    const n = norm3(w);
    if (n > rtol * scale) out.push(scale3(w, 1 / n));
  }
  return out;
}

/** Completa una base ortonormal de R³ a partir de una lista ortonormal de 0, 1 o 2 vectores. */
export function completeBasis(qs: V3[]): V3[] {
  const out = [...qs];
  const cands: V3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (const c of cands) {
    if (out.length === 3) break;
    let w = c;
    for (const q of out) w = sub3(w, scale3(q, dot3(w, q)));
    const n = norm3(w);
    if (n > 1e-6) out.push(scale3(w, 1 / n));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Medida del contenedor                                               */
/* ------------------------------------------------------------------ */

/** Ancho en píxeles de un elemento (para decidir disposiciones en pantallas estrechas). */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(initial = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => {
      const v = Math.round(e[0].contentRect.width);
      if (v > 0) setW(v);
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ------------------------------------------------------------------ */
/* Primitivas SVG para <Plot>                                          */
/* ------------------------------------------------------------------ */

/** Marca de ángulo recto en `at`, con un lado a lo largo de `u` y el otro a lo largo de `v` (coordenadas matemáticas). */
export function RightAngleMark({ at, u, v, size = 9, color = 'var(--ink-3)' }: { at: Vec2; u: Vec2; v: Vec2; size?: number; color?: string }) {
  const { sx, sy } = usePlot();
  const nu = Math.hypot(u[0], u[1]);
  const nv = Math.hypot(v[0], v[1]);
  if (nu < 1e-9 || nv < 1e-9) return null;
  const du: Vec2 = [(u[0] / nu) * size, (-u[1] / nu) * size];
  const dv: Vec2 = [(v[0] / nv) * size, (-v[1] / nv) * size];
  const x = sx(at[0]);
  const y = sy(at[1]);
  const d = `M${x + du[0]},${y + du[1]} L${x + du[0] + dv[0]},${y + du[1] + dv[1]} L${x + dv[0]},${y + dv[1]}`;
  return createElement('path', { d, fill: 'none', stroke: color, strokeWidth: 1.25 });
}

/** Texto SVG pequeño (no KaTeX) en coordenadas matemáticas, en tinta secundaria y con halo del color del lienzo. */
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
      x: sx(at[0]) + offset[0],
      y: sy(at[1]) + offset[1],
      textAnchor: anchor,
      style: {
        fill: 'var(--ink-3)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11.5,
        fontWeight: 560,
        pointerEvents: 'none',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        ...style,
      },
    },
    children,
  );
}

/** Estilo de los botones pequeños de preajustes dentro de los paneles. */
export const chipStyle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 12,
  fontWeight: 560,
  padding: '3px 9px',
  borderRadius: 6,
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--line-strong)',
  background: 'var(--viz-surface)',
  color: 'var(--ink-2)',
  cursor: 'pointer',
};

/** Estilo de un chip activo (preajuste seleccionado). */
export const chipActive: CSSProperties = {
  ...chipStyle,
  background: 'var(--accent-soft)',
  borderColor: 'var(--accent)',
  color: 'var(--ink)',
};

/** Estilo del rótulo pequeño de un panel dentro del lienzo. */
export const panelTitle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 12.5,
  fontWeight: 650,
  color: 'var(--ink-2)',
  margin: '2px 2px 6px',
};
