import { useRef, type PointerEvent as RPointerEvent } from 'react';
import { px } from './lib';

/*
  Lienzo de grafos compartido por los interactivos de m08-l18.
  Dibuja vértices y aristas (rectas, curvas cuando hay arista de ida y vuelta, y bucles) con puntas de flecha del color de
  cada arista, deja arrastrar vértices y avisa de los clics. Las coordenadas se redondean a centésimas.
*/

export interface GNode {
  label: string;
  fill?: string;
  textColor?: string;
  stroke?: string;
  strokeWidth?: number;
  /** texto pequeño bajo el vértice */
  sub?: string;
  subColor?: string;
  /** segundo círculo exterior (por ejemplo, punto de articulación) */
  ring?: string;
  dim?: boolean;
}

export interface GEdge {
  u: number;
  v: number;
  color?: string;
  width?: number;
  dash?: string;
  opacity?: number;
  /** letra o texto breve junto a la arista */
  label?: string;
  labelColor?: string;
}

interface Props {
  W: number;
  H: number;
  pos: [number, number][];
  nodes: GNode[];
  edges: GEdge[];
  directed?: boolean;
  onNodeClick?: (v: number) => void;
  onEdgeClick?: (index: number) => void;
  onMove?: (v: number, x: number, y: number) => void;
  /** vértice marcado como origen de una arista que se está dibujando */
  pick?: number | null;
  ariaLabel: string;
  locale?: 'es' | 'en';
}

const SANS = 'var(--font-sans)';

export default function GraphCanvas({ W, H, pos, nodes, edges, directed = true, onNodeClick, onEdgeClick, onMove, pick = null, ariaLabel, locale = 'es' }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ v: number; sx: number; sy: number; moved: boolean } | null>(null);
  const R = W < 420 ? 14 : 16;
  const padX = R + 8;
  const padTop = R + 8;
  const padBot = R + 22;
  const X = (x: number) => px(padX + x * (W - 2 * padX));
  const Y = (y: number) => px(padTop + y * (H - padTop - padBot));
  const P = pos.map(([x, y]) => ({ x: X(x), y: Y(y) }));
  const has = new Set(edges.map((e) => `${e.u}>${e.v}`));

  const down = (e: RPointerEvent, v: number) => {
    if (!onMove && !onNodeClick) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { v, sx: e.clientX, sy: e.clientY, moved: false };
  };
  const move = (e: RPointerEvent) => {
    const dr = drag.current;
    if (!dr || !onMove) return;
    if (!dr.moved && Math.hypot(e.clientX - dr.sx, e.clientY - dr.sy) < 5) return;
    dr.moved = true;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left - padX) / (W - 2 * padX);
    const y = (e.clientY - rect.top - padTop) / (H - padTop - padBot);
    onMove(dr.v, px(Math.min(1, Math.max(0, x))), px(Math.min(1, Math.max(0, y))));
  };
  const up = () => {
    const dr = drag.current;
    drag.current = null;
    if (dr && !dr.moved) onNodeClick?.(dr.v);
  };

  const arrow = (tx: number, ty: number, dx: number, dy: number, color: string, s = 7.5) => {
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const bx = tx - ux * s;
    const by = ty - uy * s;
    return `${px(tx)},${px(ty)} ${px(bx - uy * s * 0.5)},${px(by + ux * s * 0.5)} ${px(bx + uy * s * 0.5)},${px(by - ux * s * 0.5)}`;
  };

  return (
    <svg ref={svgRef} width={W} height={H} role="img" aria-label={ariaLabel} style={{ display: 'block', maxWidth: '100%', touchAction: 'none' }}>
      {edges.map((e, i) => {
        const a = P[e.u];
        const b = P[e.v];
        const color = e.color ?? 'var(--ink-3)';
        const width = e.width ?? 1.8;
        const common = { stroke: color, strokeWidth: width, strokeDasharray: e.dash, opacity: e.opacity ?? 1, fill: 'none', strokeLinecap: 'round' as const };
        let d = '';
        let head = '';
        let lx = 0;
        let ly = 0;
        if (e.u === e.v) {
          const a1 = (-140 * Math.PI) / 180;
          const a2 = (-40 * Math.PI) / 180;
          const s = { x: a.x + R * Math.cos(a1), y: a.y + R * Math.sin(a1) };
          const t = { x: a.x + R * Math.cos(a2), y: a.y + R * Math.sin(a2) };
          const c1 = { x: a.x + (R + 30) * Math.cos((-150 * Math.PI) / 180), y: a.y + (R + 30) * Math.sin((-150 * Math.PI) / 180) };
          const c2 = { x: a.x + (R + 30) * Math.cos((-30 * Math.PI) / 180), y: a.y + (R + 30) * Math.sin((-30 * Math.PI) / 180) };
          d = `M${px(s.x)},${px(s.y)} C${px(c1.x)},${px(c1.y)} ${px(c2.x)},${px(c2.y)} ${px(t.x)},${px(t.y)}`;
          if (directed) head = arrow(t.x, t.y, t.x - c2.x, t.y - c2.y, color);
          lx = a.x + R + 14;
          ly = a.y - R - 10;
        } else {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const curved = directed && has.has(`${e.v}>${e.u}`);
          const off = curved ? 20 : 0;
          const c = { x: (a.x + b.x) / 2 + nx * off, y: (a.y + b.y) / 2 + ny * off };
          const ta = { x: c.x - a.x, y: c.y - a.y };
          const tb = { x: c.x - b.x, y: c.y - b.y };
          const la = Math.hypot(ta.x, ta.y) || 1;
          const lb = Math.hypot(tb.x, tb.y) || 1;
          const s = { x: a.x + (ta.x / la) * (R + 1), y: a.y + (ta.y / la) * (R + 1) };
          const t = { x: b.x + (tb.x / lb) * (R + 2), y: b.y + (tb.y / lb) * (R + 2) };
          d = curved ? `M${px(s.x)},${px(s.y)} Q${px(c.x)},${px(c.y)} ${px(t.x)},${px(t.y)}` : `M${px(s.x)},${px(s.y)} L${px(t.x)},${px(t.y)}`;
          if (directed) head = arrow(t.x, t.y, t.x - c.x, t.y - c.y, color);
          lx = 0.25 * s.x + 0.5 * c.x + 0.25 * t.x + nx * (curved ? 8 : 0) + (curved ? 0 : nx * 9);
          ly = 0.25 * s.y + 0.5 * c.y + 0.25 * t.y + ny * (curved ? 8 : 0) + (curved ? 0 : ny * 9);
        }
        return (
          <g key={`e${i}`}>
            <path d={d} {...common} />
            {head && <polygon points={head} fill={color} stroke="none" opacity={e.opacity ?? 1} />}
            {onEdgeClick && <path d={d} stroke="transparent" strokeWidth={14} fill="none" style={{ cursor: 'pointer' }} onClick={() => onEdgeClick(i)} />}
            {e.label && (
              <text
                x={px(lx)}
                y={px(ly + 3.5)}
                textAnchor="middle"
                style={{ fontFamily: SANS, fontSize: 10.5, fontWeight: 700, fill: e.labelColor ?? color, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round', pointerEvents: 'none' }}
              >
                {e.label}
              </text>
            )}
          </g>
        );
      })}
      {nodes.map((nd, v) => {
        const p = P[v];
        const picked = pick === v;
        return (
          <g
            key={`n${v}`}
            onPointerDown={(e) => down(e, v)}
            onPointerMove={move}
            onPointerUp={up}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNodeClick?.(v);
              }
            }}
            role={onNodeClick ? 'button' : undefined}
            tabIndex={onNodeClick ? 0 : undefined}
            aria-label={`${locale === 'en' ? 'Vertex' : 'Vértice'} ${nd.label}`}
            style={{ cursor: onMove ? 'grab' : onNodeClick ? 'pointer' : 'default', outline: 'none', opacity: nd.dim ? 0.4 : 1 }}
          >
            {nd.ring && <circle cx={p.x} cy={p.y} r={R + 4.5} fill="var(--viz-surface)" stroke={nd.ring} strokeWidth={2.4} />}
            <circle cx={p.x} cy={p.y} r={R} fill={nd.fill ?? 'var(--viz-surface)'} stroke={picked ? 'var(--viz-5)' : (nd.stroke ?? 'var(--ink-3)')} strokeWidth={picked ? 3.4 : (nd.strokeWidth ?? 1.8)} />
            <text x={p.x} y={px(p.y + 4.4)} textAnchor="middle" style={{ fontFamily: SANS, fontSize: 13, fontWeight: 700, fill: nd.textColor ?? 'var(--ink)', pointerEvents: 'none' }}>
              {nd.label}
            </text>
            {nd.sub && (
              <text x={p.x} y={px(p.y + R + 13)} textAnchor="middle" style={{ fontFamily: SANS, fontSize: 10.5, fontWeight: 650, fill: nd.subColor ?? 'var(--ink-2)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}>
                {nd.sub}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
