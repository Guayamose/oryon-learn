/*
  Piezas de dibujo compartidas por los interactivos de m08-l21: aristas curvas con punta de flecha dibujada a mano
  (sin <marker>, para que tome cualquier color del tema), etiquetas legibles sobre el trazo y vértices pulsables.
  Colores comunes de la lección:
    flujo en una arista            --viz-1 (azul)
    arco residual directo           --viz-3 (aguamarina)
    arco residual inverso           --viz-2 (naranja)
    camino aumentante               --viz-5 (magenta)
    aristas del corte mínimo        --viz-8 (rojo)
*/

import type { ReactNode } from 'react';
import { px } from './lib';

export const C_FLOW = 'var(--viz-1)';
export const C_FWD = 'var(--viz-3)';
export const C_BACK = 'var(--viz-2)';
export const C_PATH = 'var(--viz-5)';
export const C_CUT = 'var(--viz-8)';

export type P2 = [number, number];

export const txt = {
  fontFamily: 'var(--font-sans)',
  fontSize: 11,
  fill: 'var(--ink-2)',
  fontVariantNumeric: 'tabular-nums' as const,
};

/** Geometría de una arista curva de a a b, recortada por los círculos de radio r; bend en píxeles. */
export function edgeGeom(a: P2, b: P2, r: number, bend: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  const c: P2 = [(a[0] + b[0]) / 2 + nx * bend * 2, (a[1] + b[1]) / 2 + ny * bend * 2];
  const unit = (p: P2, q: P2): P2 => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  };
  const us = unit(a, c);
  const ue = unit(b, c);
  const s: P2 = [a[0] + us[0] * r, a[1] + us[1] * r];
  const e: P2 = [b[0] + ue[0] * r, b[1] + ue[1] * r];
  const mid: P2 = [0.25 * s[0] + 0.5 * c[0] + 0.25 * e[0], 0.25 * s[1] + 0.5 * c[1] + 0.25 * e[1]];
  const tan = unit(c, e);
  const d = `M${px(s[0])},${px(s[1])} Q${px(c[0])},${px(c[1])} ${px(e[0])},${px(e[1])}`;
  return { d, s, e, c, mid, tan, normal: [nx, ny] as P2 };
}

export function arrowHead(at: P2, dir: P2, size: number) {
  const [x, y] = at;
  const [ux, uy] = dir;
  const bx = x - ux * size;
  const by = y - uy * size;
  const w = size * 0.55;
  return `${px(x)},${px(y)} ${px(bx - uy * w)},${px(by + ux * w)} ${px(bx + uy * w)},${px(by - ux * w)}`;
}

/** Etiqueta con halo del color del fondo para que se lea sobre las líneas. */
export function Tag({ at, children, color = 'var(--ink-2)', size = 11, weight = 600, anchor = 'middle' }: { at: P2; children: ReactNode; color?: string; size?: number; weight?: number; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text
      x={px(at[0])}
      y={px(at[1] + size * 0.36)}
      textAnchor={anchor}
      style={{ ...txt, fontSize: size, fontWeight: weight, fill: color, stroke: 'var(--viz-surface)', strokeWidth: 3.5, paintOrder: 'stroke', strokeLinejoin: 'round' }}
    >
      {children}
    </text>
  );
}

export interface EdgeArrowProps {
  a: P2;
  b: P2;
  r: number;
  bend?: number;
  color: string;
  width?: number;
  dashed?: boolean;
  opacity?: number;
  head?: boolean;
  label?: string;
  labelColor?: string;
  /** desplazamiento de la etiqueta a lo largo de la normal (px) */
  labelShift?: number;
  underlay?: { color: string; width: number; opacity: number };
  onClick?: () => void;
  ariaLabel?: string;
}

export function EdgeArrow({ a, b, r, bend = 0, color, width = 2, dashed, opacity = 1, head = true, label, labelColor, labelShift = 0, underlay, onClick, ariaLabel }: EdgeArrowProps) {
  const g = edgeGeom(a, b, r, bend);
  const hs = 6 + width * 1.2;
  // la línea termina antes de la punta para que no asome bajo ella
  const eLine: P2 = head ? [g.e[0] - g.tan[0] * hs * 0.7, g.e[1] - g.tan[1] * hs * 0.7] : g.e;
  const dLine = `M${px(g.s[0])},${px(g.s[1])} Q${px(g.c[0])},${px(g.c[1])} ${px(eLine[0])},${px(eLine[1])}`;
  const lab: P2 = [g.mid[0] + g.normal[0] * labelShift, g.mid[1] + g.normal[1] * labelShift];
  return (
    <g
      opacity={opacity}
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? ariaLabel : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {onClick && <path d={g.d} stroke="transparent" strokeWidth={16} fill="none" />}
      {underlay && <path d={g.d} stroke={underlay.color} strokeWidth={underlay.width} strokeOpacity={underlay.opacity} fill="none" strokeLinecap="round" />}
      <path d={dLine} stroke={color} strokeWidth={width} fill="none" strokeDasharray={dashed ? '5 4' : undefined} strokeLinecap="round" />
      {head && <polygon points={arrowHead(g.e, g.tan, hs)} fill={color} />}
      {label !== undefined && <Tag at={lab} color={labelColor ?? color}>{label}</Tag>}
    </g>
  );
}

export function NodeDot({
  at,
  r,
  label,
  fill = 'var(--viz-surface)',
  stroke = 'var(--ink-2)',
  strokeWidth = 1.6,
  onClick,
  ariaLabel,
  ring,
}: {
  at: P2;
  r: number;
  label: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  onClick?: () => void;
  ariaLabel?: string;
  ring?: string;
}) {
  return (
    <g
      onClick={onClick}
      style={onClick ? { cursor: 'pointer', outline: 'none' } : undefined}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? ariaLabel ?? `vértice ${label}` : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {ring && <circle cx={px(at[0])} cy={px(at[1])} r={px(r + 5)} fill="none" stroke={ring} strokeWidth={2} strokeDasharray="3 3" />}
      <circle cx={px(at[0])} cy={px(at[1])} r={px(r)} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      <text x={px(at[0])} y={px(at[1] + 4.2)} textAnchor="middle" style={{ ...txt, fontSize: 12.5, fontWeight: 700, fill: 'var(--ink)', pointerEvents: 'none' }}>
        {label}
      </text>
    </g>
  );
}
