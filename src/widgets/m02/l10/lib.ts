/*
  Utilidades compartidas por los interactivos de m02-l10 (autovalores y autovectores).
  Álgebra 2×2 y 3×3 robusta, aritmética compleja mínima, raíces de polinomios (Durand-Kerner),
  formato numérico con signo menos tipográfico y ganchos de tamaño.
*/
import { createElement, Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { usePlot, type Mat2, type Vec2 } from '@/widgets/kit';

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

/**
 * Redondea una coordenada de píxel a centésimas. Node (SSR) y el navegador pueden diferir en el último bit de
 * Math.sin/hypot..., y React avisa de discrepancias de hidratación si los atributos SVG no coinciden.
 */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Complejos                                                           */
/* ------------------------------------------------------------------ */

export type C = [number, number];
export const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
export const cabs = (a: C) => Math.hypot(a[0], a[1]);

/** "a ± bi" o "a + bi" legible. */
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
/* Álgebra 2×2                                                         */
/* ------------------------------------------------------------------ */

export const col = (m: Mat2, j: 0 | 1): Vec2 => [m[0][j], m[1][j]];
export const tr2 = (m: Mat2) => m[0][0] + m[1][1];
export const det2m = (m: Mat2) => m[0][0] * m[1][1] - m[0][1] * m[1][0];
export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const unit = (v: Vec2): Vec2 => {
  const n = Math.hypot(v[0], v[1]);
  return n < 1e-15 ? [1, 0] : [v[0] / n, v[1] / n];
};

/** Vector no nulo del núcleo de una 2×2 (casi) singular: usa la fila de mayor norma. */
export function kernel2(m: Mat2): Vec2 {
  const r0 = Math.hypot(m[0][0], m[0][1]);
  const r1 = Math.hypot(m[1][0], m[1][1]);
  if (Math.max(r0, r1) < 1e-12) return [1, 0];
  const row = r0 >= r1 ? m[0] : m[1];
  return unit([-row[1], row[0]]);
}

export interface Eig2 {
  /** 'real': dos reales distintos; 'repeated': raíz doble; 'complex': par conjugado */
  kind: 'real' | 'repeated' | 'complex';
  tr: number;
  det: number;
  /** discriminante τ² − 4δ */
  disc: number;
  /** autovalores (λ₁ ≥ λ₂ si son reales; parte real e imaginaria si son complejos) */
  l1: number;
  l2: number;
  im: number;
  /** autovectores unitarios (si son reales); en el caso repetido v2 = v1 si la matriz es defectiva */
  v1: Vec2 | null;
  v2: Vec2 | null;
  /** raíz doble con un solo autovector independiente */
  defective: boolean;
}

/** Autovalores y autovectores de una 2×2 con tratamiento explícito de los casos límite. */
export function eig2x2(m: Mat2, tol = 1e-9): Eig2 {
  const tr = tr2(m);
  const det = det2m(m);
  const disc = tr * tr - 4 * det;
  const scale = Math.max(1, tr * tr, Math.abs(det));
  if (disc < -tol * scale) {
    return { kind: 'complex', tr, det, disc, l1: tr / 2, l2: tr / 2, im: Math.sqrt(-disc) / 2, v1: null, v2: null, defective: false };
  }
  if (Math.abs(disc) <= tol * scale) {
    const l = tr / 2;
    const B: Mat2 = [
      [m[0][0] - l, m[0][1]],
      [m[1][0], m[1][1] - l],
    ];
    const nB = Math.hypot(B[0][0], B[0][1], B[1][0], B[1][1]);
    if (nB < 1e-7 * Math.max(1, Math.abs(l))) {
      return { kind: 'repeated', tr, det, disc: 0, l1: l, l2: l, im: 0, v1: [1, 0], v2: [0, 1], defective: false };
    }
    const v = kernel2(B);
    return { kind: 'repeated', tr, det, disc: 0, l1: l, l2: l, im: 0, v1: v, v2: v, defective: true };
  }
  const s = Math.sqrt(Math.max(0, disc));
  // forma estable: evita la cancelación de τ ± s
  const q = tr >= 0 ? (tr + s) / 2 : (tr - s) / 2;
  let a = q;
  let b = Math.abs(q) > 1e-300 ? det / q : tr - q;
  if (a < b) [a, b] = [b, a];
  const vec = (l: number) =>
    kernel2([
      [m[0][0] - l, m[0][1]],
      [m[1][0], m[1][1] - l],
    ]);
  return { kind: 'real', tr, det, disc, l1: a, l2: b, im: 0, v1: vec(a), v2: vec(b), defective: false };
}

/** Autovector complejo v = u + i w para λ = a − bi (b > 0), con el convenio A[u w] = [u w][[a, −b], [b, a]]. */
export function complexBasis(m: Mat2): { a: number; b: number; u: Vec2; w: Vec2 } | null {
  const e = eig2x2(m);
  if (e.kind !== 'complex') return null;
  const a = e.l1;
  const b = e.im;
  // (A − λI) v = 0 con λ = a − bi: v = (m01, λ − m00) si m01 ≠ 0
  // λ − m00 = (a − m00) − b i  →  u = (m01, a − m00), w = (0, −b)
  let u: Vec2;
  let w: Vec2;
  if (Math.abs(m[0][1]) >= Math.abs(m[1][0])) {
    u = [m[0][1], a - m[0][0]];
    w = [0, -b];
  } else {
    // v = (λ − m11, m10): u = (a − m11, m10), w = (−b, 0)
    u = [a - m[1][1], m[1][0]];
    w = [-b, 0];
  }
  // escala común para que el mayor de los dos mida 1
  const s = Math.max(Math.hypot(...u), Math.hypot(...w)) || 1;
  return { a, b, u: [u[0] / s, u[1] / s], w: [w[0] / s, w[1] / s] };
}

/* ------------------------------------------------------------------ */
/* Polinomios                                                          */
/* ------------------------------------------------------------------ */

/** Coeficientes de det(A − λI) en potencias crecientes de λ para A de 2×2 o 3×3. */
export function charPolyCoeffs(A: number[][]): number[] {
  if (A.length === 2) {
    const tr = A[0][0] + A[1][1];
    const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    return [det, -tr, 1];
  }
  const tr = A[0][0] + A[1][1] + A[2][2];
  const m2 = A[0][0] * A[1][1] - A[0][1] * A[1][0] + A[0][0] * A[2][2] - A[0][2] * A[2][0] + A[1][1] * A[2][2] - A[1][2] * A[2][1];
  const det =
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  // det(A − λI) = −λ³ + tr λ² − m2 λ + det
  return [det, -m2, tr, -1];
}

/** Evalúa un polinomio real (coeficientes crecientes) en x real. */
export const polyEval = (c: number[], x: number) => c.reduceRight((acc, ci) => acc * x + ci, 0);

/** Raíces complejas de un polinomio real (coeficientes crecientes) por Durand-Kerner, con pulido y simetrización conjugada. */
export function polyRoots(c: number[]): C[] {
  const n = c.length - 1;
  const lead = c[n];
  const a = c.map((ci) => ci / lead);
  const ev = (z: C): C => {
    let acc: C = [0, 0];
    for (let k = n; k >= 0; k--) acc = cadd(cmul(acc, z), [a[k], 0]);
    return acc;
  };
  const R = 1 + Math.max(...a.slice(0, n).map(Math.abs));
  let z: C[] = Array.from({ length: n }, (_, k) => {
    const t = (2 * Math.PI * k) / n + 0.4;
    return [0.5 * R * Math.cos(t), 0.5 * R * Math.sin(t)] as C;
  });
  for (let it = 0; it < 400; it++) {
    let delta = 0;
    z = z.map((zi, i) => {
      let den: C = [1, 0];
      for (let j = 0; j < n; j++) if (j !== i) den = cmul(den, csub(zi, z[j]));
      const step = cdiv(ev(zi), den);
      delta = Math.max(delta, cabs(step));
      return csub(zi, step);
    });
    if (delta < 1e-14 * R) break;
  }
  // limpia partes imaginarias minúsculas y fuerza pares conjugados exactos
  const out: C[] = z.map((zi) => (Math.abs(zi[1]) < 1e-7 * Math.max(1, cabs(zi)) ? [zi[0], 0] : zi));
  const reals = out.filter((zi) => zi[1] === 0).sort((p, q) => q[0] - p[0]);
  const pos = out.filter((zi) => zi[1] > 0).sort((p, q) => q[0] - p[0]);
  const res: C[] = [...reals];
  for (const p of pos) res.push(p, [p[0], -p[1]]);
  // si la simetrización falla (raíces con imaginaria negativa sin pareja), devuelve tal cual
  return res.length === n ? res : out;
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

/** true tras el primer montaje en el cliente (para contenido que no debe hidratarse desde el HTML del servidor). */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/**
 * Renderiza sus hijos solo en el cliente. MatrixInput del kit pone `style={{'--col': ...}}` en cada celda y React
 * informa de una discrepancia de hidratación en esa propiedad personalizada; montándolo tras la hidratación se evita.
 */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

export const prefersReducedMotion =() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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

/** Estilo común de las etiquetas pequeñas de los paneles SVG propios. */
export const svgText: CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11.5,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums',
};
