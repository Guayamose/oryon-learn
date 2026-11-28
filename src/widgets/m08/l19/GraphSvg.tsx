import type { Locale } from '@/lib/i18n';
import { px } from './lib';

/* Dibujo de un grafo dirigido con aristas rectas o curvas (si existe la arista inversa). Compartido por los interactivos de m08-l19. */

export interface NodeVis {
  label: string;
  fill?: string;
  stroke?: string;
  sw?: number;
  /** texto sobre el nodo (distancia, potencial...) */
  sub?: string;
  subColor?: string;
  /** coloca el texto debajo del nodo en lugar de encima */
  below?: boolean;
}

export interface EdgeVis {
  color?: string;
  width?: number;
  dash?: string;
  opacity?: number;
  label?: string;
  labelColor?: string;
  labelBold?: boolean;
}

export interface GraphSvgProps {
  width: number;
  height: number;
  pos: [number, number][];
  edges: { u: number; v: number }[];
  nodes: NodeVis[];
  edgeVis: EdgeVis[];
  selected?: number;
  onSelect?: (k: number) => void;
  ariaLabel: string;
  locale?: Locale;
  narrow?: boolean;
  padX?: number;
  padY?: number;
}

const halo = { paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

export default function GraphSvg({ width, height, pos, edges, nodes, edgeVis, selected = -1, onSelect, ariaLabel, locale = 'es', narrow = false, padX, padY }: GraphSvgProps) {
  const r = narrow ? 15 : 17;
  const px0 = padX ?? (narrow ? 26 : 34);
  const py0 = padY ?? (narrow ? 30 : 34);
  const P = pos.map(([x, y]) => [px(px0 + x * (width - 2 * px0)), px(py0 + y * (height - 2 * py0))] as [number, number]);
  const has = new Set(edges.map((e) => `${e.u}>${e.v}`));

  return (
    <svg width={width} height={height} role="img" aria-label={ariaLabel} style={{ display: 'block', maxWidth: '100%' }}>
      {edges.map((e, k) => {
        const [x0, y0] = P[e.u];
        const [x1, y1] = P[e.v];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        const curved = has.has(`${e.v}>${e.u}`);
        const off = curved ? 0.2 * len : 0;
        const cx = (x0 + x1) / 2 + (-dy / len) * off;
        const cy = (y0 + y1) / 2 + (dx / len) * off;
        // dirección de salida y de llegada
        const d0x = cx - x0 || dx;
        const d0y = cy - y0 || dy;
        const l0 = Math.hypot(d0x, d0y) || 1;
        const d1x = x1 - cx || dx;
        const d1y = y1 - cy || dy;
        const l1 = Math.hypot(d1x, d1y) || 1;
        const sx = x0 + (d0x / l0) * (r + 1);
        const sy = y0 + (d0y / l0) * (r + 1);
        const tx = x1 - (d1x / l1) * (r + 3);
        const ty = y1 - (d1y / l1) * (r + 3);
        const v = edgeVis[k] ?? {};
        const color = v.color ?? 'var(--ink-3)';
        const sw = v.width ?? 1.6;
        const ux = d1x / l1;
        const uy = d1y / l1;
        const ah = 5 + sw * 1.6;
        const hx1 = tx - ux * ah + -uy * ah * 0.5;
        const hy1 = ty - uy * ah + ux * ah * 0.5;
        const hx2 = tx - ux * ah - -uy * ah * 0.5;
        const hy2 = ty - uy * ah - ux * ah * 0.5;
        const path = curved ? `M ${px(sx)} ${px(sy)} Q ${px(cx)} ${px(cy)} ${px(tx)} ${px(ty)}` : `M ${px(sx)} ${px(sy)} L ${px(tx)} ${px(ty)}`;
        const nx = -dy / len;
        const ny = dx / len;
        // en las aristas curvas la etiqueta se aparta del trazo, hacia el lado en que se curva, para que no choque con la de la arista inversa
        const mx = curved ? 0.25 * sx + 0.5 * cx + 0.25 * tx + nx * 9 : (sx + tx) / 2;
        const my = curved ? 0.25 * sy + 0.5 * cy + 0.25 * ty + ny * 9 : (sy + ty) / 2;
        const anchor = curved ? (nx > 0.4 ? 'start' : nx < -0.4 ? 'end' : 'middle') : 'middle';
        const isSel = k === selected;
        return (
          <g key={k} opacity={v.opacity ?? 1}>
            {isSel && <path d={path} fill="none" stroke="var(--accent)" strokeWidth={sw + 6} opacity={0.22} strokeLinecap="round" />}
            <path d={path} fill="none" stroke={color} strokeWidth={sw} strokeDasharray={v.dash} strokeLinecap="round" />
            <polygon points={`${px(tx)},${px(ty)} ${px(hx1)},${px(hy1)} ${px(hx2)},${px(hy2)}`} fill={color} />
            {v.label !== undefined && (
              <text x={px(mx)} y={px(my)} textAnchor={anchor} dominantBaseline="central" style={{ ...halo, font: `${v.labelBold ? 700 : 600} ${narrow ? 11 : 12}px var(--font-sans)`, fill: v.labelColor ?? 'var(--ink-2)', pointerEvents: 'none' }}>
                {v.label}
              </text>
            )}
            {onSelect && (
              <path
                d={path}
                fill="none"
                stroke="transparent"
                strokeWidth={18}
                style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                onClick={() => onSelect(k)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    onSelect(k);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={locale === 'en' ? `Select edge ${nodes[e.u]?.label}→${nodes[e.v]?.label}` : `Seleccionar la arista ${nodes[e.u]?.label}→${nodes[e.v]?.label}`}
              />
            )}
          </g>
        );
      })}
      {nodes.map((n, i) => {
        const [x, y] = P[i];
        const below = n.below ?? pos[i][1] > 0.6;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={n.fill ?? 'var(--viz-surface)'} stroke={n.stroke ?? 'var(--ink-3)'} strokeWidth={n.sw ?? 1.8} style={{ transition: 'fill 0.3s, stroke 0.3s' }} />
            <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 12 : 13.5}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
              {n.label}
            </text>
            {n.sub !== undefined && (
              <text x={x} y={below ? y + r + 13 : y - r - 6} textAnchor="middle" style={{ ...halo, font: `700 ${narrow ? 11 : 12}px var(--font-sans)`, fill: n.subColor ?? 'var(--ink)', pointerEvents: 'none' }}>
                {n.sub}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
