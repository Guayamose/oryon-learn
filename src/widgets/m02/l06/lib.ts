// Utilidades compartidas por los interactivos de m02-l06 (determinantes: volumen orientado).
// Álgebra pequeña en 2D y 3D, colores con significado (el signo de la orientación), formato de números
// y primitivas SVG para <Plot> (arco de orientación, ángulo recto, texto, cuadrícula transformada).
// Sin three.js: las utilidades 3D están en lib3d.tsx para no cargarlo en los interactivos 2D.
import { createElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { usePlot, matVec2, type Mat2, type Vec2, type Vec3 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Colores con significado                                             */
/* ------------------------------------------------------------------ */

/**
 * Orientación: escala divergente del sistema de diseño (signo respecto a 0).
 * det > 0 (conserva la orientación) en rojo, det < 0 (la invierte) en azul, det = 0 en gris.
 */
export const SIGN = { pos: 'var(--div-pos)', neg: 'var(--div-neg)', zero: 'var(--ink-3)' };
export const signColor = (d: number, eps = 1e-9) => (d > eps ? SIGN.pos : d < -eps ? SIGN.neg : SIGN.zero);

/* ------------------------------------------------------------------ */
/* Álgebra 2D                                                          */
/* ------------------------------------------------------------------ */

export const I2: Mat2 = [
  [1, 0],
  [0, 1],
];
export const col2 = (m: Mat2, j: 0 | 1): Vec2 => [m[0][j], m[1][j]];
export const fromCols2 = (c1: Vec2, c2: Vec2): Mat2 => [
  [c1[0], c2[0]],
  [c1[1], c2[1]],
];
export const lerpM2 = (a: Mat2, b: Mat2, t: number): Mat2 => [
  [a[0][0] + (b[0][0] - a[0][0]) * t, a[0][1] + (b[0][1] - a[0][1]) * t],
  [a[1][0] + (b[1][0] - a[1][0]) * t, a[1][1] + (b[1][1] - a[1][1]) * t],
];
export const applyPts = (m: Mat2, pts: Vec2[]): Vec2[] => pts.map((p) => matVec2(m, p));

/** Área con signo de un polígono (fórmula del lazo): positiva si los vértices giran en sentido antihorario. */
export function polygonArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

/** Cuadrado unidad [0,1]² (antihorario) y círculo unidad. */
export const UNIT_SQUARE: Vec2[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
export const circlePts = (n = 120, r = 1, c: Vec2 = [0, 0]): Vec2[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)] as Vec2;
  });

/** Valores singulares de una 2×2 (σ₁ ≥ σ₂ ≥ 0) por la fórmula cerrada. */
export function sing2(m: Mat2): [number, number] {
  const [[a, b], [c, d]] = m;
  const s = a * a + b * b + c * c + d * d;
  const det = a * d - b * c;
  const disc = Math.sqrt(Math.max(0, s * s - 4 * det * det));
  const s1 = Math.sqrt((s + disc) / 2);
  const s2 = s1 > 0 ? Math.abs(det) / s1 : 0;
  return [s1, s2];
}

/* ------------------------------------------------------------------ */
/* Álgebra 3D                                                          */
/* ------------------------------------------------------------------ */

export type M3 = number[][];
export const I3 = (): M3 => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
/** det[a b c] con a, b, c como columnas: el producto mixto a · (b × c). */
export const detCols3 = (a: Vec3, b: Vec3, c: Vec3) => dot3(a, cross3(b, c));
export const col3 = (m: M3, j: number): Vec3 => [m[0][j], m[1][j], m[2][j]];
export const fromCols3 = (a: Vec3, b: Vec3, c: Vec3): M3 => [
  [a[0], b[0], c[0]],
  [a[1], b[1], c[1]],
  [a[2], b[2], c[2]],
];
export const det3 = (m: M3) => detCols3(col3(m, 0), col3(m, 1), col3(m, 2));
export const matVec3 = (m: M3, v: Vec3): Vec3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];
export const lerpM = (a: number[][], b: number[][], t: number): number[][] => a.map((r, i) => r.map((v, j) => v + (b[i][j] - v) * t));

/** Proyección ortogonal de v sobre el plano (o la recta) que generan a y b. */
export function projectOntoSpan(v: Vec3, a: Vec3, b: Vec3): Vec3 {
  const na = norm3(a);
  if (na < 1e-12) {
    const nb = norm3(b);
    return nb < 1e-12 ? [0, 0, 0] : scale3(b, dot3(v, b) / (nb * nb));
  }
  const q1 = scale3(a, 1 / na);
  const b2 = sub3(b, scale3(q1, dot3(b, q1)));
  const nb2 = norm3(b2);
  let p = scale3(q1, dot3(v, q1));
  if (nb2 > 1e-9 * Math.max(1, norm3(b))) {
    const q2 = scale3(b2, 1 / nb2);
    p = add3(p, scale3(q2, dot3(v, q2)));
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Número para lecturas: decimales fijos, signo menos tipográfico y sin «−0.00». */
export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞';
  const s = Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits);
  return s.replace('-', '−');
}

/** Igual que num pero con signo explícito: «+2.50», «−1.20», «0.00». */
export function signedNum(x: number, digits = 2): string {
  const s = num(x, digits);
  return s.startsWith('−') || /^0\.?0*$/.test(s) ? s : `+${s}`;
}

/** Número para TeX (sin «−0.00»). */
export function tn(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  return Math.abs(x) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : x.toFixed(digits);
}

/** Matriz en TeX (bmatrix) con decimales fijos. */
export function texM(m: number[][], digits = 2): string {
  return `\\begin{bmatrix} ${m.map((r) => r.map((v) => tn(v, digits)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;
}

/** Vector como texto: «(2.00, −1.00)». */
export function tuple(v: number[], digits = 2): string {
  return `(${v.map((x) => num(x, digits)).join(', ')})`;
}

/** Notación científica en texto con superíndices: «1.0 · 10⁻¹⁰⁰». */
export function sci(x: number, digits = 2): string {
  if (x === 0) return '0';
  if (!Number.isFinite(x)) return num(x);
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / 10 ** e;
  if (Math.abs(Number(m.toFixed(digits - 1))) >= 10) {
    m /= 10;
    e += 1;
  }
  const ms = m.toFixed(digits - 1).replace('-', '−');
  const es = String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
  return `${ms} · 10${es}`;
}

/** Decimales fijos si el número es «normal»; notación científica si es muy grande o muy pequeño. */
export function auto(x: number, digits = 2): string {
  const a = Math.abs(x);
  if (a !== 0 && (a < 10 ** -digits || a >= 1e5)) return sci(x, Math.max(2, digits));
  return num(x, digits);
}

/** Notación científica para TeX: «1.0 \times 10^{-100}». */
export function texSci(x: number, digits = 2): string {
  if (x === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / 10 ** e;
  if (Math.abs(Number(m.toFixed(digits - 1))) >= 10) {
    m /= 10;
    e += 1;
  }
  const ms = m.toFixed(digits - 1);
  return ms === '1' || ms === '1.0' ? `10^{${e}}` : `${ms} \\times 10^{${e}}`;
}

export function texAuto(x: number, digits = 2): string {
  const a = Math.abs(x);
  if (a !== 0 && (a < 10 ** -digits || a >= 1e5)) return texSci(x, Math.max(2, digits));
  return tn(x, digits);
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

/** true en pantallas estrechas (móvil): los planos acercan el dominio y quitan rótulos secundarios. */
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

/** Ancho en píxeles de un elemento (para dibujos SVG propios que se adaptan). */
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
 * true solo en el cliente, tras montar. Lo que se calcula con funciones trascendentes (sin, cos, exp) puede diferir
 * en el último bit entre el servidor (Node) y el navegador, y React avisa de un desajuste de hidratación si esas cifras
 * acaban con todas sus cifras en atributos SVG o en estilos. Los trazados se redondean a centésimas de píxel (Curve,
 * RoundPolygon), lo que basta; las primitivas del kit que escriben la cifra completa (PointMark, Label) se dibujan
 * después de montar.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Primitivas SVG para <Plot>                                          */
/* ------------------------------------------------------------------ */

/**
 * Arco de orientación en el origen (o en `at`): va de la dirección de `from` a la de `to` por el camino corto,
 * con punta de flecha al final. Antihorario si det[from to] > 0, horario si es < 0. Radio en píxeles.
 */
export function OrientationArc({ from, to, at = [0, 0], r = 28, color = 'var(--ink-2)', width = 1.75 }: { from: Vec2; to: Vec2; at?: Vec2; r?: number; color?: string; width?: number }) {
  const { sx, sy } = usePlot();
  const nf = Math.hypot(from[0], from[1]);
  const nt = Math.hypot(to[0], to[1]);
  if (nf < 1e-9 || nt < 1e-9) return null;
  const a0 = Math.atan2(from[1], from[0]);
  const cr = from[0] * to[1] - from[1] * to[0];
  const dt = from[0] * to[0] + from[1] * to[1];
  const delta = Math.atan2(cr, dt); // ángulo con signo en (−π, π]
  if (Math.abs(delta) < 0.06 || Math.abs(Math.abs(delta) - Math.PI) < 1e-6) return null;
  const cx = sx(at[0]);
  const cy = sy(at[1]);
  const head = 7;
  const sgn = Math.sign(delta);
  const aEnd = a0 + delta;
  const aStop = aEnd - (sgn * head * 0.9) / r;
  const p = (a: number): Vec2 => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(aStop);
  const sweep = delta > 0 ? 0 : 1;
  const arc = `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 ${sweep} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  // punta: tangente al círculo en el extremo, en el sentido del recorrido (coordenadas de pantalla)
  const [tx, ty] = p(aEnd);
  const tang: Vec2 = [-Math.sin(aEnd) * sgn, -Math.cos(aEnd) * sgn];
  const nrm: Vec2 = [-tang[1], tang[0]];
  const bx = tx - tang[0] * head;
  const by = ty - tang[1] * head;
  const w = head * 0.55;
  const tri = `M${tx.toFixed(2)},${ty.toFixed(2)} L${(bx + nrm[0] * w).toFixed(2)},${(by + nrm[1] * w).toFixed(2)} L${(bx - nrm[0] * w).toFixed(2)},${(by - nrm[1] * w).toFixed(2)} Z`;
  return createElement(
    'g',
    { 'aria-hidden': 'true' },
    createElement('path', { d: arc, fill: 'none', stroke: color, strokeWidth: width, strokeLinecap: 'round' }),
    createElement('path', { d: tri, fill: color, stroke: color, strokeWidth: 1, strokeLinejoin: 'round' }),
  );
}

/**
 * Polígono relleno como el Polygon del kit, pero con las coordenadas en píxeles redondeadas a centésimas
 * (el del kit escribe todas las cifras y cualquier diferencia de redondeo rompe la hidratación).
 */
export function RoundPolygon({ points, fill = 'var(--viz-1)', fillOpacity = 0.15, stroke, width = 1.5 }: { points: Vec2[]; fill?: string; fillOpacity?: number; stroke?: string; width?: number }) {
  const { sx, sy } = usePlot();
  return createElement('polygon', {
    points: points.map(([x, y]) => `${sx(x).toFixed(2)},${sy(y).toFixed(2)}`).join(' '),
    fill,
    fillOpacity,
    stroke: stroke ?? fill,
    strokeWidth: width,
    strokeLinejoin: 'round',
  });
}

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
  return createElement('path', { d, fill: 'none', stroke: color, strokeWidth: 1.25, 'aria-hidden': 'true' });
}

/** Texto SVG (no KaTeX) en coordenadas matemáticas, con halo del color del lienzo para que se lea sobre cualquier trazo. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: sx(at[0]) + offset[0],
      y: sy(at[1]) + offset[1],
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        pointerEvents: 'none',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3.5,
        strokeLinejoin: 'round',
        ...style,
      },
    },
    children,
  );
}

/**
 * Imagen de la cuadrícula del plano bajo una matriz 2×2, en dos trazados con stroke-opacity
 * (sin las franjas que producen decenas de líneas translúcidas superpuestas en el tema oscuro).
 */
export function LinearGrid({ matrix, step = 1, extent = 12, color = 'var(--viz-1)', opacity = 0.3, width = 1 }: { matrix: Mat2; step?: number; extent?: number; color?: string; opacity?: number; width?: number }) {
  const { sx, sy } = usePlot();
  const lines: string[] = [];
  const axes: string[] = [];
  const seg = (p: Vec2, q: Vec2) => {
    const a = matVec2(matrix, p);
    const b = matVec2(matrix, q);
    return `M${sx(a[0]).toFixed(1)},${sy(a[1]).toFixed(1)}L${sx(b[0]).toFixed(1)},${sy(b[1]).toFixed(1)}`;
  };
  for (let k = -extent; k <= extent + 1e-9; k += step) {
    const out = Math.abs(k) < 1e-9 ? axes : lines;
    out.push(seg([k, -extent], [k, extent]), seg([-extent, k], [extent, k]));
  }
  return createElement(
    'g',
    { 'aria-hidden': 'true', fill: 'none', stroke: color },
    createElement('path', { d: lines.join(''), strokeWidth: width, strokeOpacity: opacity }),
    createElement('path', { d: axes.join(''), strokeWidth: width * 1.6, strokeOpacity: Math.min(1, opacity * 1.8) }),
  );
}

/** Desplazamiento en píxeles para colocar la etiqueta de un vector más allá de su punta. */
export function tipOffset(v: Vec2, px = 20): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  if (n < 1e-9) return [12, -12];
  return [(v[0] / n) * px, (-v[1] / n) * px];
}

/** Desplazamiento perpendicular a un vector junto a su punta: k > 0 a su izquierda, k < 0 a su derecha. */
export function sideOffset(v: Vec2, k: number, widthPad = 10): Vec2 {
  const n = Math.hypot(v[0], v[1]);
  if (n < 1e-9) return [12, -12];
  const px = -v[1] / n;
  const py = -v[0] / n;
  return [px * (k + Math.sign(k) * widthPad * Math.abs(px)), py * k];
}

/** Etiquetas de dos vectores que pueden quedar casi paralelos: si lo están, se separan a lados opuestos. */
export function pairOffsets(c1: Vec2, c2: Vec2, px = 22): [Vec2, Vec2] {
  const n1 = Math.hypot(c1[0], c1[1]);
  const n2 = Math.hypot(c2[0], c2[1]);
  if (n1 < 1e-9 || n2 < 1e-9) return [tipOffset(c1, px), tipOffset(c2, px)];
  const cr = c1[0] * c2[1] - c1[1] * c2[0];
  const dt = c1[0] * c2[0] + c1[1] * c2[1];
  if (Math.abs(cr) / (n1 * n2) > 0.35 || dt < 0) return [tipOffset(c1, px), tipOffset(c2, px)];
  const s = Math.sign(cr) || 1;
  return [sideOffset(c1, -s * px), sideOffset(c2, s * px)];
}

/** Estilo de los botones pequeños de ejemplos dentro de los paneles. */
export const chipStyle: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 12,
  fontWeight: 560,
  padding: '3px 9px',
  borderRadius: 6,
  border: '1px solid var(--line-strong)',
  background: 'var(--viz-surface)',
  color: 'var(--ink-2)',
  cursor: 'pointer',
};

/** Título pequeño encima de un control propio (mismo aspecto que las etiquetas del kit). */
export const labelStyle: CSSProperties = { display: 'block', marginBottom: '0.35rem', color: 'var(--ink-2)', fontWeight: 560 };
