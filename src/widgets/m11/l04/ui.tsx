// Piezas de interfaz compartidas por los interactivos de m11-l04.
import type { CSSProperties, ReactNode } from 'react';
import { usePlot, r2, RichText, type Vec2 } from '@/widgets/kit';

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return (
    <text
      x={r2(sx(at[0]) + offset[0])}
      y={r2(sy(at[1]) + offset[1])}
      textAnchor={anchor}
      dominantBaseline="middle"
      style={{
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 11,
        fontWeight: 500,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      }}
    >
      {children}
    </text>
  );
}

/** Rectángulo en coordenadas matemáticas. */
export function PlotRect({ x0, x1, y0, y1, fill, opacity = 1, stroke, strokeWidth = 1.25, dashed }: { x0: number; x1: number; y0: number; y1: number; fill: string; opacity?: number; stroke?: string; strokeWidth?: number; dashed?: boolean }) {
  const { sx, sy } = usePlot();
  const a = sx(x0);
  const b = sx(x1);
  const c = sy(y1);
  const d = sy(y0);
  return (
    <rect
      x={r2(Math.min(a, b))}
      y={r2(Math.min(c, d))}
      width={r2(Math.abs(b - a))}
      height={r2(Math.abs(d - c))}
      fill={fill}
      fillOpacity={opacity}
      stroke={stroke ?? 'none'}
      strokeWidth={stroke ? strokeWidth : 0}
      strokeDasharray={dashed ? '4 3' : undefined}
    />
  );
}

/** Título pequeño de un panel. */
export function PanelTitle({ text }: { text: string }) {
  return (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.15rem 0 0.25rem 0.15rem' }}>
      <RichText text={text} />
    </div>
  );
}

/** Rejilla de dos paneles que se apila en pantallas estrechas. */
export function TwoPanels({ children, narrow }: { children: ReactNode; narrow: boolean }) {
  return <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? '0.75rem' : '1rem', minWidth: 0 }}>{children}</div>;
}

export function Cell({ children }: { children: ReactNode }) {
  return <div style={{ minWidth: 0 }}>{children}</div>;
}
