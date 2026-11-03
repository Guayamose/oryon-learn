// Piezas de interfaz compartidas por los interactivos de m11-l05.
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

/** Marcas de un eje horizontal dibujadas a mano (para ejes con etiquetas propias). */
export function XTicks({ ticks, y, label }: { ticks: { at: number; text: string }[]; y: number; label?: { at: Vec2; text: string } }) {
  return (
    <>
      {ticks.map((t) => (
        <PlotText key={t.at} at={[t.at, y]} anchor={t.at === ticks[ticks.length - 1].at ? 'end' : t.at === ticks[0].at ? 'start' : 'middle'} style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
          {t.text}
        </PlotText>
      ))}
      {label && (
        <PlotText at={label.at} anchor="end" style={{ fontWeight: 500, fontSize: 11 }}>
          {label.text}
        </PlotText>
      )}
    </>
  );
}
