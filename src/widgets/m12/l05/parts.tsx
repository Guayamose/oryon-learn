/* Piezas SVG compartidas por los interactivos de m12-l05: puntos núcleo, frontera y ruido, y texto con halo. */
import type { ReactNode } from 'react';
import type { Kind, Pt } from './core';
import { NEUTRAL, TXT, colorOfLabel, p2, type Scale } from './lib';

/** Texto SVG con halo del color de fondo. */
export function SvgText({
  x,
  y,
  children,
  anchor = 'start',
  color = 'var(--ink-2)',
  size = 11,
  weight = 600,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  color?: string;
  size?: number;
  weight?: number;
}) {
  return (
    <text
      x={p2(x)}
      y={p2(y)}
      textAnchor={anchor}
      style={{ ...TXT, fontSize: size, fontWeight: weight, fill: color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round', pointerEvents: 'none' }}
    >
      {children}
    </text>
  );
}

/**
 * Puntos de un diagrama de dispersión. Con `kinds`: núcleo = disco relleno, frontera = anillo del color del cluster,
 * ruido = aspa gris. Sin `kinds`, todos son discos. `faded[i]` apaga un punto.
 */
export function PointMarks({
  pts,
  sx,
  sy,
  labels,
  kinds,
  faded,
  r = 3.7,
  colors,
}: {
  pts: Pt[];
  sx: Scale;
  sy: Scale;
  labels: number[];
  kinds?: Kind[];
  faded?: boolean[];
  r?: number;
  colors?: (l: number) => string;
}) {
  const col = colors ?? colorOfLabel;
  return (
    <g>
      {pts.map((p, i) => {
        const x = sx(p[0]);
        const y = sy(p[1]);
        const l = labels[i];
        const op = faded && faded[i] ? 0.25 : 1;
        const k = kinds ? kinds[i] : l < 0 ? 'noise' : 'core';
        if (k === 'noise')
          return <path key={i} d={`M${p2(x - 2.8)},${p2(y - 2.8)}L${p2(x + 2.8)},${p2(y + 2.8)}M${p2(x - 2.8)},${p2(y + 2.8)}L${p2(x + 2.8)},${p2(y - 2.8)}`} stroke={NEUTRAL} strokeWidth={1.4} strokeLinecap="round" opacity={op} fill="none" />;
        if (k === 'border') return <circle key={i} cx={x} cy={y} r={r - 0.4} fill="var(--viz-surface)" stroke={col(l)} strokeWidth={1.9} opacity={op} />;
        return <circle key={i} cx={x} cy={y} r={r} fill={col(l)} stroke="var(--viz-surface)" strokeWidth={0.9} opacity={op} />;
      })}
    </g>
  );
}
