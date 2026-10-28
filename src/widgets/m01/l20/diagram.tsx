import type { ReactNode } from 'react';
import { arrowHead, edgeGeom, loopAngle, loopGeom, r2, type Pt } from './lib';

/*
  Diagrama de estados de solo lectura para los interactivos de m01-l20 (subconjuntos y minimización).
  Cada arista agrupa ya todas las etiquetas de un par (origen, destino); los pares en los dos sentidos se curvan.
*/

export interface DiagEdge {
  from: number;
  to: number;
  label: string;
  color?: string;
  width?: number;
}

export interface NodeStyle {
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
  /** anillo exterior (por ejemplo, para señalar destinos) */
  ring?: string;
  ringDash?: boolean;
}

export function StateDiagram({
  W,
  H,
  pos,
  names,
  start,
  accept,
  edges,
  R = 18,
  fs = 1,
  nodeStyle,
  ariaLabel,
  maxHeight,
  children,
}: {
  W: number;
  H: number;
  pos: Pt[];
  names: string[];
  start: number;
  accept: boolean[];
  edges: DiagEdge[];
  R?: number;
  fs?: number;
  nodeStyle?: (i: number) => NodeStyle;
  ariaLabel: string;
  maxHeight?: number;
  children?: ReactNode;
}) {
  const n = pos.length;
  const center: Pt = n ? [pos.reduce((s, p) => s + p[0], 0) / n, pos.reduce((s, p) => s + p[1], 0) / n] : [W / 2, H / 2];
  const has = new Set(edges.map((e) => `${e.from}>${e.to}`));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={ariaLabel} style={{ display: 'block', maxHeight, background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--line)' }}>
      {edges.map((g) => {
        const p = pos[g.from];
        const q = pos[g.to];
        if (!p || !q) return null;
        const color = g.color ?? 'var(--ink-3)';
        const w = g.width ?? 1.6;
        let d: string;
        let tip: Pt;
        let dir: Pt;
        let lab: Pt;
        if (g.from === g.to) {
          let ang = loopAngle(p, center);
          if (g.from === start && Math.abs(Math.abs(ang) - Math.PI) < 0.1) ang = -Math.PI / 2;
          const lg = loopGeom(p, R, ang);
          ({ d, tip, dir } = lg);
          lab = [lg.label[0], r2(lg.label[1] + 4 * fs)];
        } else {
          const rev = has.has(`${g.to}>${g.from}`);
          const eg = edgeGeom(p, q, R + 1, R + 3, rev ? 18 : 0);
          ({ d, tip, dir } = eg);
          const off = 9 * fs;
          lab = [r2(eg.mid[0] + eg.normal[0] * off), r2(eg.mid[1] + eg.normal[1] * off + 4 * fs)];
        }
        return (
          <g key={`${g.from}>${g.to}`}>
            <path d={d} fill="none" stroke={color} strokeWidth={w} />
            <polygon points={arrowHead(tip, dir, 8 + w)} fill={color} />
            <text x={lab[0]} y={lab[1]} textAnchor="middle" style={{ font: `650 ${r2(12 * fs)}px var(--font-mono)`, fill: 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4 }}>
              {g.label}
            </text>
          </g>
        );
      })}
      {pos[start] && (
        <g>
          <line x1={r2(pos[start][0] - R - 26)} y1={pos[start][1]} x2={r2(pos[start][0] - R - 2)} y2={pos[start][1]} stroke="var(--ink-2)" strokeWidth={1.8} />
          <polygon points={arrowHead([r2(pos[start][0] - R - 2), pos[start][1]], [1, 0], 9)} fill="var(--ink-2)" />
        </g>
      )}
      {pos.map((p, i) => {
        const st = nodeStyle?.(i) ?? {};
        return (
          <g key={i}>
            {st.ring && <circle cx={p[0]} cy={p[1]} r={R + 5} fill="none" stroke={st.ring} strokeWidth={2.4} strokeDasharray={st.ringDash ? '4 3' : undefined} />}
            <circle cx={p[0]} cy={p[1]} r={R} fill={st.fill ?? 'var(--viz-surface)'} fillOpacity={st.fillOpacity ?? 1} stroke={st.stroke ?? 'var(--ink-2)'} strokeWidth={st.strokeWidth ?? 1.8} />
            {st.fill && st.fillOpacity !== undefined && st.fillOpacity < 1 && <circle cx={p[0]} cy={p[1]} r={R} fill="none" stroke={st.stroke ?? 'var(--ink-2)'} strokeWidth={st.strokeWidth ?? 1.8} />}
            {accept[i] && <circle cx={p[0]} cy={p[1]} r={R - 4.5} fill="none" stroke={st.stroke ?? 'var(--ink-2)'} strokeWidth={1.5} />}
            <text x={p[0]} y={r2(p[1] + 4.4 * fs)} textAnchor="middle" style={{ font: `650 ${r2(12.5 * fs)}px var(--font-sans)`, fill: 'var(--ink)' }}>
              {names[i]}
            </text>
          </g>
        );
      })}
      {children}
    </svg>
  );
}

/** Agrupa transiciones (origen, destino, símbolo) en aristas con etiqueta «0,1». */
export function groupEdges(list: { from: number; to: number; sym: string }[]): DiagEdge[] {
  const m = new Map<string, DiagEdge & { syms: string[] }>();
  for (const e of list) {
    const k = `${e.from}>${e.to}`;
    const g = m.get(k) ?? { from: e.from, to: e.to, label: '', syms: [] };
    if (!g.syms.includes(e.sym)) g.syms.push(e.sym);
    m.set(k, g);
  }
  const order = ['0', '1', 'ε'];
  return [...m.values()].map((g) => ({ from: g.from, to: g.to, label: g.syms.sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(',') }));
}
