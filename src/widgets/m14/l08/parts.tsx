/*
  Piezas compartidas por los interactivos de m14-l08: aristas dirigidas entre nodos circulares y tipo de letra de nodo.
*/
import { r2 } from '@/widgets/kit';

export type P2 = [number, number];

function edgeGeom(a: P2, b: P2, ra: number, rb: number, head: number, gap = 2) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const s: P2 = [a[0] + ux * (ra + gap), a[1] + uy * (ra + gap)];
  const e: P2 = [b[0] - ux * (rb + gap), b[1] - uy * (rb + gap)];
  const bx = e[0] - ux * head;
  const by = e[1] - uy * head;
  const w = head * 0.45;
  const tri = `${r2(e[0])},${r2(e[1])} ${r2(bx - uy * w)},${r2(by + ux * w)} ${r2(bx + uy * w)},${r2(by - ux * w)}`;
  return { s, e, ux, uy, tri };
}

/** Arista a → b (con punta si `head` > 0). */
export function Edge({
  a,
  b,
  ra,
  rb,
  color = 'var(--ink-3)',
  width = 1.6,
  opacity = 1,
  head = 7,
  dashed = false,
}: {
  a: P2;
  b: P2;
  ra: number;
  rb: number;
  color?: string;
  width?: number;
  opacity?: number;
  head?: number;
  dashed?: boolean;
}) {
  const g = edgeGeom(a, b, ra, rb, head || 0);
  const k = head ? head * 0.6 : 0;
  return (
    <g opacity={opacity}>
      <line
        x1={r2(g.s[0])}
        y1={r2(g.s[1])}
        x2={r2(g.e[0] - g.ux * k)}
        y2={r2(g.e[1] - g.uy * k)}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? '4 3' : undefined}
        strokeLinecap="round"
      />
      {head > 0 && <polygon points={g.tri} fill={color} />}
    </g>
  );
}

export const nodeFont = { fontFamily: 'var(--font-sans)', fontWeight: 600 } as const;
