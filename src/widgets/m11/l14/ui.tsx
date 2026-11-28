/*
  Piezas de dibujo compartidas por los interactivos de m11-l14: el diagrama de un árbol y la partición del cuadrado
  unidad en rectángulos (hojas sombreadas por su clase mayoritaria, cortes y puntos).
*/
import type { ReactNode } from 'react';
import { CLASS_COLOR, layoutTree, leavesOf, majority, r2, SvgText, type Pt, type TNode } from './lib';

const VAR = ['x₁', 'x₂'];

/** Texto del umbral con dos decimales y sin el cero inicial cuando el espacio es escaso. */
const thr = (t: number, compact: boolean) => (compact ? t.toFixed(2).replace(/^0/, '') : t.toFixed(2));

export function TreeDiagram({
  nodes,
  width,
  locale = 'es',
  cut,
  selected = -1,
  weak = -1,
  onSelect,
  leafLabel = 'gini',
  maxBox = 78,
}: {
  nodes: TNode[];
  width: number;
  locale?: 'es' | 'en';
  cut?: ArrayLike<number | boolean>;
  selected?: number;
  weak?: number;
  onSelect?: (k: number) => void;
  leafLabel?: 'gini' | 'counts';
  maxBox?: number;
}) {
  const { items, nLeaves, depth } = layoutTree(nodes, cut);
  const unit = width / Math.max(1, nLeaves);
  const bw = Math.max(22, Math.min(maxBox, unit - 4));
  const compact = bw < 44;
  const bh = 30;
  const gap = compact ? 40 : 46;
  const H = r2(depth * gap + bh + 8);
  const pos = new Map<number, { x: number; y: number }>();
  for (const it of items) pos.set(it.k, { x: r2(it.x * unit), y: r2(4 + it.depth * gap) });
  const fs = compact ? 9.5 : 10.5;
  return (
    <svg viewBox={`0 0 ${r2(width)} ${H}`} width={r2(width)} height={H} role="img" aria-label={locale === 'en' ? 'Tree diagram' : 'Diagrama del árbol'} style={{ display: 'block', maxWidth: '100%' }}>
      {items
        .filter((it) => it.parent >= 0)
        .map((it) => {
          const a = pos.get(it.parent)!;
          const b = pos.get(it.k)!;
          return <line key={`e${it.k}`} x1={a.x} y1={r2(a.y + bh)} x2={b.x} y2={b.y} stroke="var(--viz-axis)" strokeWidth={1.25} />;
        })}
      {items.map((it) => {
        const nd = nodes[it.k];
        const p = pos.get(it.k)!;
        const x0 = r2(p.x - bw / 2);
        const isSel = it.k === selected;
        const isWeak = it.k === weak;
        if (it.leaf) {
          const c = majority(nd);
          const purity = nd.n ? Math.max(nd.n1, nd.n - nd.n1) / nd.n : 0.5;
          return (
            <g key={it.k} onClick={onSelect ? () => onSelect(it.k) : undefined} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
              <rect x={x0} y={p.y} width={r2(bw)} height={bh} rx={5} fill={CLASS_COLOR[c]} fillOpacity={r2(0.12 + 0.4 * (purity - 0.5) * 2)} stroke={isSel ? 'var(--accent)' : CLASS_COLOR[c]} strokeWidth={isSel ? 2.4 : 1.1} />
              <SvgText x={p.x} y={p.y + 12} anchor="middle" size={fs} color="var(--ink)" halo={false}>
                {leafLabel === 'counts' ? `${nd.n - nd.n1}·${nd.n1}` : `n=${nd.n}`}
              </SvgText>
              <SvgText x={p.x} y={p.y + 24} anchor="middle" size={fs - 0.5} weight={500} color="var(--ink-2)" halo={false}>
                {compact ? nd.imp.toFixed(2).replace(/^0/, '') : `G ${nd.imp.toFixed(2)}`}
              </SvgText>
            </g>
          );
        }
        return (
          <g key={it.k}>
            <rect x={x0} y={p.y} width={r2(bw)} height={bh} rx={5} fill="var(--viz-surface)" stroke={isWeak ? 'var(--viz-8)' : 'var(--ink-3)'} strokeWidth={isWeak ? 2.2 : 1.1} strokeDasharray={isWeak ? '4 3' : undefined} />
            <SvgText x={p.x} y={p.y + 12} anchor="middle" size={fs} color={nd.f === 0 ? 'var(--viz-7)' : 'var(--viz-3)'} halo={false}>
              {compact ? `${VAR[nd.f]} ≤` : `${VAR[nd.f]} ≤ ${thr(nd.t, false)}`}
            </SvgText>
            <SvgText x={p.x} y={p.y + 24} anchor="middle" size={fs - 0.5} weight={500} color="var(--ink-2)" halo={false}>
              {compact ? thr(nd.t, true) : `n=${nd.n}`}
            </SvgText>
          </g>
        );
      })}
    </svg>
  );
}

/** Partición del cuadrado unidad: hojas sombreadas, cortes y puntos, en un SVG de lado W×H dado. */
export function Partition({
  nodes,
  pts,
  W,
  H,
  cut,
  selected = -1,
  weak = -1,
  shade = true,
  pointR = 3.6,
  children,
}: {
  nodes: TNode[];
  pts: Pt[];
  W: number;
  H: number;
  cut?: ArrayLike<number | boolean>;
  selected?: number;
  weak?: number;
  shade?: boolean;
  pointR?: number;
  children?: ReactNode;
}) {
  const sx = (x: number) => r2(x * W);
  const sy = (y: number) => r2((1 - y) * H);
  const leaves = leavesOf(nodes, cut);
  // cortes visibles: los de nodos internos que no estén dentro de una rama podada
  const lines: ReactNode[] = [];
  const st = [0];
  while (st.length) {
    const k = st.pop()!;
    const nd = nodes[k];
    if (nd.f === -1 || (cut && cut[k])) continue;
    const [x0, x1, y0, y1] = nd.box;
    const isWeak = k === weak;
    const stroke = isWeak ? 'var(--viz-8)' : 'var(--ink)';
    const w = isWeak ? 2.4 : Math.max(1, 2.4 - 0.35 * nd.depth);
    lines.push(
      nd.f === 0 ? (
        <line key={k} x1={sx(nd.t)} x2={sx(nd.t)} y1={sy(y0)} y2={sy(y1)} stroke={stroke} strokeWidth={w} strokeDasharray={isWeak ? '5 3' : undefined} />
      ) : (
        <line key={k} y1={sy(nd.t)} y2={sy(nd.t)} x1={sx(x0)} x2={sx(x1)} stroke={stroke} strokeWidth={w} strokeDasharray={isWeak ? '5 3' : undefined} />
      ),
    );
    st.push(nd.l, nd.r);
  }
  return (
    <g>
      {shade &&
        leaves.map((k) => {
          const nd = nodes[k];
          const [x0, x1, y0, y1] = nd.box;
          const c = majority(nd);
          const purity = nd.n ? Math.max(nd.n1, nd.n - nd.n1) / nd.n : 0.5;
          return (
            <rect
              key={`r${k}`}
              x={sx(x0)}
              y={sy(y1)}
              width={r2(sx(x1) - sx(x0))}
              height={r2(sy(y0) - sy(y1))}
              fill={nd.n ? CLASS_COLOR[c] : 'var(--viz-surface)'}
              fillOpacity={nd.n ? r2(0.05 + 0.3 * (purity - 0.5) * 2) : 0}
              stroke={k === selected ? 'var(--accent)' : 'none'}
              strokeWidth={k === selected ? 2.5 : 0}
            />
          );
        })}
      {lines}
      {pts.map((p, i) => (
        <circle key={`p${i}`} cx={sx(p.x)} cy={sy(p.y)} r={pointR} fill={CLASS_COLOR[p.c]} stroke="var(--viz-surface)" strokeWidth={1.2} pointerEvents="none" />
      ))}
      {children}
    </g>
  );
}
