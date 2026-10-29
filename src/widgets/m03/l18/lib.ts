/*
  Utilidades compartidas por los interactivos de m03-l18 (estabilidad, Lyapunov y flujos de gradiente).
  Integrador RK4 en el plano, jacobiano numérico, clasificación de equilibrios por autovalores,
  formato numérico y texto SVG en coordenadas matemáticas.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, type Mat2, type Vec2 } from '@/widgets/kit';

export type Field = (p: Vec2) => Vec2;

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número para LaTeX (con "-" normal, que KaTeX convierte en menos) y sin "-0". */
export function tn(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  return (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
}

/** Coordenada de píxel a centésimas (SSR y navegador coinciden: sin avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Integración                                                         */
/* ------------------------------------------------------------------ */

export function rk4Step(f: Field, p: Vec2, h: number): Vec2 {
  const k1 = f(p);
  const k2 = f([p[0] + 0.5 * h * k1[0], p[1] + 0.5 * h * k1[1]]);
  const k3 = f([p[0] + 0.5 * h * k2[0], p[1] + 0.5 * h * k2[1]]);
  const k4 = f([p[0] + h * k3[0], p[1] + h * k3[1]]);
  return [p[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), p[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
}

/**
 * Trayectoria con RK4 de paso fijo h durante un tiempo T. Se detiene si sale de la caja `bound`
 * (|x|, |y| mayores que bound) o deja de ser finita. Devuelve un punto cada `every` pasos.
 */
export function integrate(f: Field, p0: Vec2, T: number, h = 0.02, bound = 50, every = 1): Vec2[] {
  const n = Math.ceil(Math.abs(T) / h);
  const hs = Math.sign(T) * h;
  const out: Vec2[] = [p0];
  let p = p0;
  for (let i = 1; i <= n; i++) {
    p = rk4Step(f, p, hs);
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > bound || Math.abs(p[1]) > bound) break;
    if (i % every === 0 || i === n) out.push(p);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Linealización                                                       */
/* ------------------------------------------------------------------ */

/** Jacobiano por diferencias centradas (el de la lección 7). */
export function numJac(f: Field, p: Vec2, eps = 1e-6): Mat2 {
  const fx1 = f([p[0] + eps, p[1]]);
  const fx0 = f([p[0] - eps, p[1]]);
  const fy1 = f([p[0], p[1] + eps]);
  const fy0 = f([p[0], p[1] - eps]);
  return [
    [(fx1[0] - fx0[0]) / (2 * eps), (fy1[0] - fy0[0]) / (2 * eps)],
    [(fx1[1] - fx0[1]) / (2 * eps), (fy1[1] - fy0[1]) / (2 * eps)],
  ];
}

export interface Eig {
  /** parte real de los dos autovalores (iguales si son complejos) */
  re: [number, number];
  /** parte imaginaria (≥ 0) del par si son complejos; 0 si reales */
  im: number;
  complex: boolean;
  /** autovectores reales unitarios (si los hay y son distintos) */
  vecs: [Vec2, Vec2] | null;
}

export function eigJ(J: Mat2): Eig {
  const tr = J[0][0] + J[1][1];
  const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
  const disc = tr * tr - 4 * det;
  if (disc < -1e-12) return { re: [tr / 2, tr / 2], im: Math.sqrt(-disc) / 2, complex: true, vecs: null };
  const s = Math.sqrt(Math.max(0, disc));
  const l1 = (tr + s) / 2;
  const l2 = (tr - s) / 2;
  const vec = (l: number): Vec2 => {
    const a = J[0][0] - l;
    const b = J[0][1];
    let v: Vec2 = Math.abs(a) + Math.abs(b) > 1e-10 ? [-b, a] : [-(J[1][1] - l), J[1][0]];
    const n = Math.hypot(v[0], v[1]);
    if (n < 1e-12) v = [1, 0];
    else v = [v[0] / n, v[1] / n];
    return v;
  };
  return { re: [l1, l2], im: 0, complex: false, vecs: s > 1e-9 ? [vec(l1), vec(l2)] : null };
}

export type EqKind = 'nodo estable' | 'nodo inestable' | 'foco estable' | 'foco inestable' | 'silla' | 'centro lineal' | 'no hiperbólico';

export interface Classification {
  kind: EqKind;
  hyperbolic: boolean;
  verdict: 'asintóticamente estable' | 'inestable' | 'no concluyente';
}

export function classify(J: Mat2, tol = 1e-6): Classification {
  const e = eigJ(J);
  const scale = Math.max(1, Math.abs(J[0][0]), Math.abs(J[0][1]), Math.abs(J[1][0]), Math.abs(J[1][1]));
  const t = tol * scale;
  if (e.complex) {
    if (Math.abs(e.re[0]) <= t) return { kind: 'centro lineal', hyperbolic: false, verdict: 'no concluyente' };
    return e.re[0] < 0 ? { kind: 'foco estable', hyperbolic: true, verdict: 'asintóticamente estable' } : { kind: 'foco inestable', hyperbolic: true, verdict: 'inestable' };
  }
  const [a, b] = e.re;
  if (Math.abs(a) <= t || Math.abs(b) <= t) {
    // con un autovalor positivo la inestabilidad sí se decide (teorema de inestabilidad), pero el retrato no
    if (Math.max(a, b) > t) return { kind: 'no hiperbólico', hyperbolic: false, verdict: 'inestable' };
    return { kind: 'no hiperbólico', hyperbolic: false, verdict: 'no concluyente' };
  }
  if (a > 0 && b > 0) return { kind: 'nodo inestable', hyperbolic: true, verdict: 'inestable' };
  if (a < 0 && b < 0) return { kind: 'nodo estable', hyperbolic: true, verdict: 'asintóticamente estable' };
  return { kind: 'silla', hyperbolic: true, verdict: 'inestable' };
}

/** Autovalores en LaTeX. */
export function eigTex(e: Eig, digits = 2): string {
  if (e.complex) return `\\lambda = ${tn(e.re[0], digits)} \\pm ${tn(e.im, digits)}\\,i`;
  return `\\lambda_1 = ${tn(e.re[0], digits)},\\ \\ \\lambda_2 = ${tn(e.re[1], digits)}`;
}

export const matTex = (m: Mat2, digits = 2) => `\\begin{bmatrix} ${tn(m[0][0], digits)} & ${tn(m[0][1], digits)} \\\\ ${tn(m[1][0], digits)} & ${tn(m[1][1], digits)} \\end{bmatrix}`;

/* ------------------------------------------------------------------ */
/* React                                                               */
/* ------------------------------------------------------------------ */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (contenido costoso o dependiente del navegador). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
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

/** Polilínea con punta de flecha al final, en coordenadas matemáticas, redondeada a centésimas. */
export function TrajPath({ points, color, width = 2, opacity = 1, dashed = false, head = true }: { points: Vec2[]; color: string; width?: number; opacity?: number; dashed?: boolean; head?: boolean }) {
  const { sx, sy } = usePlot();
  if (points.length < 2) return null;
  let d = '';
  for (let i = 0; i < points.length; i++) d += `${i ? 'L' : 'M'}${px(sx(points[i][0]))},${px(sy(points[i][1]))}`;
  let headPath = '';
  if (head) {
    // dirección de la punta: desde un punto unos píxeles atrás
    const n = points.length - 1;
    const x2 = sx(points[n][0]);
    const y2 = sy(points[n][1]);
    let j = n - 1;
    while (j > 0 && Math.hypot(sx(points[j][0]) - x2, sy(points[j][1]) - y2) < 6) j--;
    const x1 = sx(points[j][0]);
    const y1 = sy(points[j][1]);
    if (Math.hypot(x2 - x1, y2 - y1) > 1) {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const hh = 7 + width;
      const w = hh * 0.5;
      const bx = x2 - hh * Math.cos(ang);
      const by = y2 - hh * Math.sin(ang);
      headPath = `M${px(x2)},${px(y2)} L${px(bx - w * Math.sin(ang))},${px(by + w * Math.cos(ang))} L${px(bx + w * Math.sin(ang))},${px(by - w * Math.cos(ang))} Z`;
    }
  }
  return createElement(
    'g',
    { opacity },
    createElement('path', { d, fill: 'none', stroke: color, strokeWidth: width, strokeLinejoin: 'round', strokeLinecap: 'round', strokeDasharray: dashed ? '5 4' : undefined }),
    headPath ? createElement('path', { d: headPath, fill: color }) : null,
  );
}

/** Campo de direcciones: segmentos cortos normalizados (más ligero que VectorField del kit para rejillas densas). */
export function DirectionField({ f, step, len = 0.38, color = 'var(--ink-3)', opacity = 0.55, width = 1.1 }: { f: Field; step: number; len?: number; color?: string; opacity?: number; width?: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  let d = '';
  let heads = '';
  const L = len * step;
  for (let x = Math.ceil(xDomain[0] / step) * step + step / 2; x < xDomain[1]; x += step)
    for (let y = Math.ceil(yDomain[0] / step) * step + step / 2; y < yDomain[1]; y += step) {
      const v = f([x, y]);
      const n = Math.hypot(v[0], v[1]);
      if (!Number.isFinite(n) || n < 1e-9) continue;
      const ux = v[0] / n;
      const uy = v[1] / n;
      const ax = sx(x - 0.5 * L * ux);
      const ay = sy(y - 0.5 * L * uy);
      const bx = sx(x + 0.5 * L * ux);
      const by = sy(y + 0.5 * L * uy);
      d += `M${px(ax)},${px(ay)}L${px(bx)},${px(by)}`;
      const ang = Math.atan2(by - ay, bx - ax);
      const hh = 4;
      const cx = bx - hh * Math.cos(ang);
      const cy = by - hh * Math.sin(ang);
      heads += `M${px(bx)},${px(by)}L${px(cx - 2 * Math.sin(ang))},${px(cy + 2 * Math.cos(ang))}L${px(cx + 2 * Math.sin(ang))},${px(cy - 2 * Math.cos(ang))}Z`;
    }
  return createElement(
    'g',
    { opacity, 'aria-hidden': true },
    createElement('path', { d, stroke: color, strokeWidth: width, fill: 'none', strokeLinecap: 'round' }),
    createElement('path', { d: heads, fill: color }),
  );
}
