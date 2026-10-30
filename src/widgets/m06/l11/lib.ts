/*
  Utilidades compartidas por los interactivos de m06-l11 (métodos proximales).
  Re-exporta el núcleo numérico (core.ts) y añade colores, formato y texto SVG en coordenadas matemáticas.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

export * from './core';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Un color por papel, el mismo en todas las figuras y en el texto de la lección. */
export const COL = {
  g: 'var(--ink-2)', // la función no suave original
  quad: 'var(--viz-1)', // la parábola de penalización (x - v)²/(2λ)
  res: 'var(--viz-5)', // resultado: proximal, envolvente
  ista: 'var(--viz-2)', // ISTA: naranja
  fista: 'var(--viz-3)', // FISTA: aguamarina
  cursor: 'var(--viz-7)', // cursores y conjuntos de minimizadores
  shrink: 'var(--viz-8)', // lo que el proximal quita
  truth: 'var(--ink-2)',
};

/** Título pequeño de cada panel dentro de un interactivo. */
export const panelTitle: CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-3)',
  letterSpacing: '0.02em',
  margin: '0 0 0.25rem 0.25rem',
};

/** Notación científica compacta con exponente en superíndice. */
export function sci(v: number): string {
  if (!Number.isFinite(v)) return 'n/d';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return String(Number(v.toPrecision(3))).replace('-', '−');
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${String(Number(m.toPrecision(3))).replace('-', '−')}·10${e < 0 ? '⁻' : ''}${sup}`;
}

/** Número con signo menos tipográfico y n decimales. */
export function f(v: number, n = 2): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : 'n/d';
  const s = Math.abs(v) < 0.5 * 10 ** -n ? (0).toFixed(n) : v.toFixed(n);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Muestrea una función en [a, b] saltándose los valores no finitos. */
export function sample(fn: (x: number) => number, a: number, b: number, n = 300): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    const y = fn(x);
    if (Number.isFinite(y)) out.push([x, y]);
  }
  return out;
}

export const thin = <T,>(a: T[], max: number) => {
  const st = Math.max(1, Math.ceil(a.length / max));
  return a.filter((_, i) => i % st === 0 || i === a.length - 1);
};

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  color,
  size = 12,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  color?: string;
  size?: number;
}) {
  const { sx, sy } = usePlot();
  const style: CSSProperties = {
    fill: color ?? 'var(--ink-2)',
    fontFamily: 'var(--font-sans)',
    fontSize: size,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    paintOrder: 'stroke',
    stroke: 'var(--viz-surface)',
    strokeWidth: 3,
    strokeLinejoin: 'round',
  };
  return createElement(
    'text',
    { x: px(sx(at[0]) + offset[0]), y: px(sy(at[1]) + offset[1]), textAnchor: anchor, dominantBaseline: 'middle', style },
    children,
  );
}
