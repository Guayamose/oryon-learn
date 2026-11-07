/*
  Piezas compartidas por los interactivos de m14-l02: geometría de aristas con punta de flecha entre nodos circulares.
*/
import { r2 } from '@/widgets/kit';

export type P2 = [number, number];

/** Segmento entre dos círculos (radios ra, rb) con la punta de flecha en el extremo b. */
export function edgeGeom(a: P2, b: P2, ra: number, rb: number, head = 7, gap = 2) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const s: P2 = [a[0] + ux * (ra + gap), a[1] + uy * (ra + gap)];
  const e: P2 = [b[0] - ux * (rb + gap), b[1] - uy * (rb + gap)];
  // la punta de flecha: triángulo con vértice en e
  const bx = e[0] - ux * head;
  const by = e[1] - uy * head;
  const w = head * 0.45;
  const tri = `${r2(e[0])},${r2(e[1])} ${r2(bx - uy * w)},${r2(by + ux * w)} ${r2(bx + uy * w)},${r2(by - ux * w)}`;
  return { s, e, ux, uy, tri, L };
}

/** Arista dirigida a → b. */
export function Edge({
  a,
  b,
  ra,
  rb,
  color = 'var(--ink-3)',
  width = 1.5,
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
  const g = edgeGeom(a, b, ra, rb, head);
  return (
    <g opacity={opacity}>
      <line x1={r2(g.s[0])} y1={r2(g.s[1])} x2={r2(g.e[0] - g.ux * head * 0.6)} y2={r2(g.e[1] - g.uy * head * 0.6)} stroke={color} strokeWidth={width} strokeDasharray={dashed ? '4 3' : undefined} strokeLinecap="round" />
      {head > 0 && <polygon points={g.tri} fill={color} />}
    </g>
  );
}

/** Texto de nodo con el tipo de letra del sistema de figuras. */
export const nodeFont = { fontFamily: 'var(--font-sans)', fontWeight: 600 } as const;
