// Utilidades compartidas por los interactivos de m03-l01 (límites, continuidad y derivada).
import { createElement, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePlot, type Vec2 } from '@/widgets/kit';

/**
 * El <Plot> del kit recorta todos sus hijos al área interior, así que las cifras de un eje dibujadas en el margen
 * desaparecen. Esto las pinta en el propio <svg>, fuera del recorte (solo en cliente; en SSR no hay svg aún).
 */
export function Unclipped({ children }: { children: ReactNode }) {
  const { svg } = usePlot();
  return svg ? createPortal(createElement('g', { 'aria-hidden': true, style: { pointerEvents: 'none' } }, children), svg) : null;
}

const tickStyle: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', fontVariantNumeric: 'tabular-nums' };

/** Cifras de un eje vertical en el margen izquierdo (con líneas de rejilla opcionales). */
export function AxisLabelsY({ values, label, grid = true }: { values: number[]; label: (v: number) => string; grid?: boolean }) {
  const { sx, sy, xDomain } = usePlot();
  return createElement(
    'g',
    null,
    grid ? values.map((v) => createElement('line', { key: `g${v}`, x1: px(sx(xDomain[0])), x2: px(sx(xDomain[1])), y1: px(sy(v)), y2: px(sy(v)), stroke: 'var(--viz-grid)', strokeWidth: 1 })) : null,
    createElement(
      Unclipped,
      null,
      values.map((v) =>
        createElement('text', { key: `t${v}`, x: px(sx(xDomain[0]) - 6), y: px(sy(v)), textAnchor: 'end', dominantBaseline: 'middle', style: tickStyle }, label(v)),
      ),
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

export const px = (x: number) => Math.round(x * 100) / 100;

/** Número con `digits` cifras significativas en notación científica legible: 2.3 × 10⁻⁸. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -3 && e <= 3) {
    const d = Math.max(0, digits - 1 - e);
    return x.toFixed(d).replace('-', '−');
  }
  const m = x / 10 ** e;
  const sup = String(e)
    .split('')
    .map((c) => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' })[c] ?? c)
    .join('');
  return `${m.toFixed(digits - 1).replace('-', '−')} × 10${sup}`;
}

/** Versión LaTeX de `sci`. */
export function sciTex(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -3 && e <= 3) return x.toFixed(Math.max(0, digits - 1 - e));
  return `${(x / 10 ** e).toFixed(digits - 1)} \\times 10^{${e}}`;
}

/* ------------------------------------------------------------------ */
/* Rangos exactos en intervalos (para dibujar oscilaciones sin aliasing) */
/* ------------------------------------------------------------------ */

/** Mínimo y máximo exactos de sin(u) para u en [u1, u2]. */
export function sinRange(u1: number, u2: number): [number, number] {
  if (u2 < u1) [u1, u2] = [u2, u1];
  if (u2 - u1 >= 2 * Math.PI) return [-1, 1];
  let lo = Math.min(Math.sin(u1), Math.sin(u2));
  let hi = Math.max(Math.sin(u1), Math.sin(u2));
  // ¿contiene π/2 + 2πk (máximo) o 3π/2 + 2πk (mínimo)?
  const kMax = Math.ceil((u1 - Math.PI / 2) / (2 * Math.PI));
  if (Math.PI / 2 + 2 * Math.PI * kMax <= u2) hi = 1;
  const kMin = Math.ceil((u1 - (3 * Math.PI) / 2) / (2 * Math.PI));
  if ((3 * Math.PI) / 2 + 2 * Math.PI * kMin <= u2) lo = -1;
  return [lo, hi];
}

/** Rango de sin(1/x) para x en [x1, x2] con 0 < x1 < x2 (o ambos negativos). */
export function sinInvRange(x1: number, x2: number): [number, number] {
  if (x1 > 0) return sinRange(1 / x2, 1 / x1);
  // x negativos: sin(1/x) = −sin(1/|x|)
  const [lo, hi] = sinRange(1 / -x1, 1 / -x2);
  return [-hi, -lo];
}

/** Rango del producto p(x)·sin(1/x) en [x1, x2] (un signo), con p ≥ 0 monótona en |x|. Aproximado por columnas. */
export function ampSinInvRange(amp: (x: number) => number, x1: number, x2: number): [number, number] {
  const [lo, hi] = sinInvRange(x1, x2);
  const a1 = amp(x1);
  const a2 = amp(x2);
  const c = [a1 * lo, a1 * hi, a2 * lo, a2 * hi];
  return [Math.min(...c), Math.max(...c)];
}

/** Rango aproximado de una función suave en [x1, x2] (extremos y tres puntos interiores). */
export function smoothRange(f: (x: number) => number, x1: number, x2: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i <= 4; i++) {
    const v = f(x1 + ((x2 - x1) * i) / 4);
    if (!Number.isFinite(v)) continue;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}

export type RangeFn = (x1: number, x2: number) => [number, number] | null;

/* ------------------------------------------------------------------ */
/* Gráfica por columnas de píxel                                       */
/* ------------------------------------------------------------------ */

interface Col {
  x: number;
  lo: number;
  hi: number;
}

/**
 * Dibuja una función a partir de su rango en cada columna de píxel: en zonas donde oscila más deprisa que la
 * resolución, la gráfica se convierte en una banda maciza en lugar de un dibujo engañoso (aliasing).
 * `highlight` repinta en otro color las partes de las columnas de [x0, x1] que salen de la franja [lo, hi].
 */
export function RangeGraph({
  range,
  color = 'var(--viz-1)',
  width = 2,
  domain,
  opacity = 1,
  highlight,
  step = 1,
}: {
  range: RangeFn;
  color?: string;
  width?: number;
  domain?: [number, number];
  opacity?: number;
  highlight?: { x0: number; x1: number; lo: number; hi: number; color: string };
  step?: number;
}) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const ySpan = yDomain[1] - yDomain[0];
  const yLo = yDomain[0] - 0.5 * ySpan;
  const yHi = yDomain[1] + 0.5 * ySpan;
  const a = Math.max(xDomain[0], domain ? domain[0] : -Infinity);
  const b = Math.min(xDomain[1], domain ? domain[1] : Infinity);
  if (!(b > a)) return null;
  const pxA = sx(a);
  const pxB = sx(b);
  const n = Math.max(2, Math.ceil((pxB - pxA) / step));
  const cols: (Col | null)[] = [];
  for (let i = 0; i < n; i++) {
    const x1 = a + ((b - a) * i) / n;
    const x2 = a + ((b - a) * (i + 1)) / n;
    const r = range(x1, x2);
    if (!r || !Number.isFinite(r[0]) || !Number.isFinite(r[1])) {
      cols.push(null);
      continue;
    }
    cols.push({ x: (x1 + x2) / 2, lo: Math.max(yLo, Math.min(yHi, r[0])), hi: Math.max(yLo, Math.min(yHi, r[1])) });
  }
  // trazo: recorre cada columna de lo a hi o de hi a lo, el extremo más cercano primero
  let d = '';
  let pen = false;
  let last = 0;
  for (const c of cols) {
    if (!c) {
      pen = false;
      continue;
    }
    const X = px(sx(c.x));
    const yl = px(sy(c.lo));
    const yh = px(sy(c.hi));
    const first = !pen ? yl : Math.abs(yl - last) <= Math.abs(yh - last) ? yl : yh;
    const second = first === yl ? yh : yl;
    d += `${pen ? 'L' : 'M'}${X},${first}`;
    if (Math.abs(second - first) > 0.3) d += `L${X},${second}`;
    last = second;
    pen = true;
  }
  let hd = '';
  if (highlight) {
    for (const c of cols) {
      if (!c || c.x <= highlight.x0 || c.x >= highlight.x1) continue;
      const X = px(sx(c.x));
      if (c.hi > highlight.hi) hd += `M${X},${px(sy(Math.max(c.lo, highlight.hi)))}L${X},${px(sy(c.hi))}`;
      if (c.lo < highlight.lo) hd += `M${X},${px(sy(c.lo))}L${X},${px(sy(Math.min(c.hi, highlight.lo)))}`;
    }
  }
  return createElement(
    'g',
    { opacity },
    createElement('path', { d, fill: 'none', stroke: color, strokeWidth: width, strokeLinejoin: 'round', strokeLinecap: 'round' }),
    hd ? createElement('path', { d: hd, fill: 'none', stroke: highlight!.color, strokeWidth: Math.max(width + 1.5, 3), strokeLinecap: 'round' }) : null,
  );
}

/** Rectángulo en coordenadas matemáticas. */
export function Rect({ x0, x1, y0, y1, fill, fillOpacity = 0.12, stroke, width = 1.5, dashed }: { x0: number; x1: number; y0: number; y1: number; fill?: string; fillOpacity?: number; stroke?: string; width?: number; dashed?: boolean }) {
  const { sx, sy } = usePlot();
  const X0 = px(sx(Math.min(x0, x1)));
  const X1 = px(sx(Math.max(x0, x1)));
  const Y0 = px(sy(Math.max(y0, y1)));
  const Y1 = px(sy(Math.min(y0, y1)));
  return createElement('rect', {
    x: X0,
    y: Y0,
    width: px(Math.max(0, X1 - X0)),
    height: px(Math.max(0, Y1 - Y0)),
    fill: fill ?? 'none',
    fillOpacity: fill ? fillOpacity : undefined,
    stroke: stroke ?? 'none',
    strokeWidth: width,
    strokeDasharray: dashed ? '5 4' : undefined,
  });
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, con halo del lienzo). */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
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

/** Marcas de un eje logarítmico (potencias de 10) dibujadas a mano: rejilla y cifras 10^k. */
export function LogAxisX({ from, to, every = 1, y, label }: { from: number; to: number; every?: number; y: number; label?: (k: number) => string }) {
  const { sx, sy, yDomain } = usePlot();
  const lines: ReactNode[] = [];
  const texts: ReactNode[] = [];
  for (let k = Math.ceil(from); k <= to; k += every) {
    lines.push(createElement('line', { key: `g${k}`, x1: px(sx(k)), x2: px(sx(k)), y1: px(sy(yDomain[0])), y2: px(sy(yDomain[1])), stroke: 'var(--viz-grid)', strokeWidth: 1 }));
    texts.push(createElement('text', { key: `t${k}`, x: px(sx(k)), y: px(sy(y) + 14), textAnchor: 'middle', style: tickStyle }, label ? label(k) : `10${supStr(k)}`));
  }
  return createElement('g', { 'aria-hidden': true }, lines, createElement(Unclipped, null, texts));
}

export function supStr(k: number): string {
  const m: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(k)
    .split('')
    .map((c) => m[c] ?? c)
    .join('');
}

/* ------------------------------------------------------------------ */
/* Funciones de activación                                             */
/* ------------------------------------------------------------------ */

export const sigmoid = (x: number) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)));
export const softplus = (x: number) => (x > 30 ? x : Math.log1p(Math.exp(x)));

/** erf con el algoritmo de Abramowitz y Stegun 7.1.26 (error < 1.5e-7; suficiente para dibujar). */
export function erf(x: number): number {
  const s = Math.sign(x);
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
export const gelu = (x: number) => x * Phi(x);
export const dgelu = (x: number) => Phi(x) + x * phi(x);

/* ------------------------------------------------------------------ */
/* Raíces                                                              */
/* ------------------------------------------------------------------ */

/** Raíces de g en (a, b): cambios de signo en una malla fina refinados por bisección. */
export function rootsIn(g: (x: number) => number, a: number, b: number, n = 1500): number[] {
  const out: number[] = [];
  let x0 = a + (b - a) * 1e-9;
  let g0 = g(x0);
  for (let i = 1; i <= n; i++) {
    const x1 = a + ((b - a) * i) / n - (i === n ? (b - a) * 1e-9 : 0);
    const g1 = g(x1);
    if (Number.isFinite(g0) && Number.isFinite(g1)) {
      if (g0 === 0) out.push(x0);
      else if (g0 * g1 < 0) {
        let lo = x0;
        let hi = x1;
        let glo = g0;
        for (let k = 0; k < 60; k++) {
          const m = 0.5 * (lo + hi);
          const gm = g(m);
          if (gm === 0) {
            lo = hi = m;
            break;
          }
          if (glo * gm < 0) hi = m;
          else {
            lo = m;
            glo = gm;
          }
        }
        out.push(0.5 * (lo + hi));
      }
    }
    x0 = x1;
    g0 = g1;
  }
  return out;
}

export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
