import { useEffect, useRef, useState } from 'react';
import { NIL, px, type Pt, type Tree } from './lib';

/*
  Piezas compartidas por los interactivos de m08-l09: interpolación de posiciones (para que las rotaciones se vean
  como un movimiento continuo, con las aristas siguiendo a los nodos) y el dibujo SVG de un árbol binario.
*/

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Interpola las posiciones de los nodos entre dos disposiciones. En SSR y con movimiento reducido devuelve el destino. */
export function useTween(target: Map<number, Pt>, ms = 480): Map<number, Pt> {
  const [cur, setCur] = useState(target);
  const curRef = useRef(target);
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = curRef.current;
    if (reduce || from === target) {
      curRef.current = target;
      setCur(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = ease(t);
      const m = new Map<number, Pt>();
      target.forEach((p, id) => {
        const f = from.get(id) ?? p;
        m.set(id, { x: f.x + (p.x - f.x) * e, y: f.y + (p.y - f.y) * e });
      });
      curRef.current = m;
      setCur(m);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return cur;
}

export type NodeLook = { fill: string; stroke: string; strokeWidth?: number; dashed?: boolean; ink?: string; opacity?: number };

export function TreeSvg({
  tree,
  pos,
  R,
  look,
  sub,
  edgeColor,
  onNode,
  fontSize = 12,
}: {
  tree: Tree;
  pos: Map<number, Pt>;
  R: number;
  look: (id: number) => NodeLook;
  sub?: (id: number) => string | null;
  edgeColor?: (parent: number, child: number) => string | null;
  onNode?: (id: number) => void;
  fontSize?: number;
}) {
  const ids = Object.keys(tree.nodes).map(Number);
  const edges: [number, number][] = [];
  for (const id of ids) {
    const n = tree.nodes[id];
    if (n.l !== NIL) edges.push([id, n.l]);
    if (n.r !== NIL) edges.push([id, n.r]);
  }
  return (
    <g>
      {edges.map(([a, b]) => {
        const pa = pos.get(a);
        const pb = pos.get(b);
        if (!pa || !pb) return null;
        const c = edgeColor?.(a, b) ?? null;
        return <line key={`e${a}-${b}`} x1={px(pa.x)} y1={px(pa.y)} x2={px(pb.x)} y2={px(pb.y)} stroke={c ?? 'var(--ink-3)'} strokeWidth={c ? 2.6 : 1.4} opacity={c ? 1 : 0.75} strokeDasharray={c === 'var(--viz-8)' ? '5 3' : undefined} />;
      })}
      {ids.map((id) => {
        const p = pos.get(id);
        if (!p) return null;
        const L = look(id);
        const s = sub?.(id) ?? null;
        return (
          <g key={`n${id}`} transform={`translate(${px(p.x)} ${px(p.y)})`} onClick={onNode ? () => onNode(id) : undefined} style={{ cursor: onNode ? 'pointer' : undefined }} opacity={L.opacity ?? 1}>
            <circle r={R} fill={L.fill} stroke={L.stroke} strokeWidth={L.strokeWidth ?? 1.5} strokeDasharray={L.dashed ? '3 2' : undefined} />
            <text textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 650, fontSize, fill: L.ink ?? 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
              {tree.nodes[id].key}
            </text>
            {s !== null && (
              <text y={R + 9} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: Math.max(8.5, fontSize - 3), fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                {s}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Mezcla un color con la superficie (para rellenos suaves que funcionan en claro y en oscuro). */
export const soft = (c: string, pct = 30) => `color-mix(in srgb, ${c} ${pct}%, var(--viz-surface))`;
