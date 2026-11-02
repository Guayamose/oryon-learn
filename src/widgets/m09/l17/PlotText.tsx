import type { CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/** Nube de puntos pequeños sin borde (PointMark lleva un halo blanco que a radio 2 se come el color). */
export function Dots({ pts, r = 2, opacity = 0.85 }: { pts: { x: number; y: number; color: string }[]; r?: number; opacity?: number }) {
  const { sx, sy } = usePlot();
  return (
    <g opacity={opacity}>
      {pts.map((p, i) => (
        <circle key={i} cx={r2(sx(p.x))} cy={r2(sy(p.y))} r={r} fill={p.color} />
      ))}
    </g>
  );
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>, con halo del color de fondo para que se lea sobre los rellenos. */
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
        fontSize: 12,
        fontWeight: 600,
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
