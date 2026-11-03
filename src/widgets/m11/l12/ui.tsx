// Piezas de dibujo compartidas por los interactivos de m11-l12.
import type { CSSProperties } from 'react';
import { usePlot, r2, Polygon, InfiniteLine, PointMark, Segment, type Vec2 } from '@/widgets/kit';
import { levelLine, stripPolygon, type Pt } from './lib';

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

/**
 * Frontera wᵀx + b = 0, bordes del margen wᵀx + b = ±1 y el pasillo entre ellos, recortado al rectángulo visible.
 */
export function Corridor({ w, b, color = 'var(--viz-5)', fill = true, width = 2.5, dashedFrontier = false }: { w: Pt; b: number; xr?: [number, number]; yr?: [number, number]; color?: string; fill?: boolean; width?: number; dashedFrontier?: boolean }) {
  // el dominio real del plano (con escala igual en los dos ejes puede ser mayor que el pedido)
  const { xDomain, yDomain } = usePlot();
  if (!Number.isFinite(w[0]) || Math.hypot(w[0], w[1]) < 1e-9) return null;
  const poly = stripPolygon(w, b, -1, 1, xDomain, yDomain);
  const f0 = levelLine(w, b, 0);
  const fp = levelLine(w, b, 1);
  const fm = levelLine(w, b, -1);
  return (
    <g>
      {fill && poly.length >= 3 && <Polygon points={poly} fill={color} fillOpacity={0.09} width={0} />}
      <InfiniteLine point={fp.point} direction={fp.direction} color={color} width={1.25} dashed opacity={0.85} />
      <InfiniteLine point={fm.point} direction={fm.direction} color={color} width={1.25} dashed opacity={0.85} />
      <InfiniteLine point={f0.point} direction={f0.direction} color={color} width={width} dashed={dashedFrontier} />
    </g>
  );
}

/** Color de cada clase: +1 naranja, −1 azul (como en la regresión logística). */
export const classColor = (yy: number) => (yy > 0 ? 'var(--viz-2)' : 'var(--viz-1)');

/** Anillo que marca un vector soporte. */
export function Ring({ at, color = 'var(--ink)', r = 11, dashed = false }: { at: Pt; color?: string; r?: number; dashed?: boolean }) {
  const { sx, sy } = usePlot();
  return <circle cx={r2(sx(at[0]))} cy={r2(sy(at[1]))} r={r} fill="none" stroke={color} strokeWidth={1.75} strokeDasharray={dashed ? '3 3' : undefined} pointerEvents="none" />;
}

/** Marca de un punto de datos (relleno de su clase). */
export function DataPoint({ at, yy, r = 5, faded = false }: { at: Pt; yy: number; r?: number; faded?: boolean }) {
  const { sx, sy } = usePlot();
  return <circle cx={r2(sx(at[0]))} cy={r2(sy(at[1]))} r={r} fill={classColor(yy)} opacity={faded ? 0.45 : 1} stroke="var(--viz-surface)" strokeWidth={1.25} pointerEvents="none" />;
}

export { PointMark, Segment };
