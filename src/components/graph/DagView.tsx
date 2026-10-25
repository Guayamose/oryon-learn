import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ELK from 'elkjs/lib/elk.bundled.js';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { select } from 'd3-selection';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import styles from './graph.module.css';

export interface DagNode {
  id: string;
  width: number;
  height: number;
}

export interface DagEdge {
  from: string;
  to: string;
  weight?: number;
}

interface Laid {
  nodes: Map<string, { x: number; y: number; w: number; h: number }>;
  edges: { from: string; to: string; d: string; weight: number }[];
  width: number;
  height: number;
}

const elk = new ELK();

/**
 * Grafo dirigido acíclico con disposición por capas (ELK), zoom y desplazamiento.
 * Al pasar sobre un nodo se resaltan sus antecesores y descendientes.
 */
export function DagView({
  nodes,
  edges,
  renderNode,
  direction = 'RIGHT',
  height = 620,
  onSelect,
  selected,
}: {
  nodes: DagNode[];
  edges: DagEdge[];
  renderNode: (id: string, state: { hover: boolean; dim: boolean; selected: boolean }) => ReactNode;
  direction?: 'RIGHT' | 'DOWN';
  height?: number;
  onSelect?: (id: string) => void;
  selected?: string | null;
}) {
  const [laid, setLaid] = useState<Laid | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const key = useMemo(() => nodes.map((n) => n.id).join('|') + '#' + edges.map((e) => `${e.from}>${e.to}`).join('|'), [nodes, edges]);

  useEffect(() => {
    let alive = true;
    const ids = new Set(nodes.map((n) => n.id));
    const graph = {
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': direction,
        'elk.layered.spacing.nodeNodeBetweenLayers': '64',
        'elk.spacing.nodeNode': '18',
        'elk.edgeRouting': 'SPLINES',
        'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
        'elk.layered.cycleBreaking.strategy': 'GREEDY',
      },
      children: nodes.map((n) => ({ id: n.id, width: n.width, height: n.height })),
      edges: edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to).map((e, i) => ({ id: `e${i}`, sources: [e.from], targets: [e.to] })),
    };
    elk.layout(graph).then((res) => {
      if (!alive) return;
      const pos = new Map<string, { x: number; y: number; w: number; h: number }>();
      for (const c of res.children ?? []) pos.set(c.id, { x: c.x ?? 0, y: c.y ?? 0, w: c.width ?? 0, h: c.height ?? 0 });
      const weights = new Map(edges.map((e) => [`${e.from}>${e.to}`, e.weight ?? 1]));
      const out: Laid['edges'] = [];
      for (const e of res.edges ?? []) {
        const s = e.sections?.[0];
        if (!s) continue;
        const pts = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint];
        let d = `M${pts[0].x},${pts[0].y}`;
        if (pts.length === 2) {
          const [a, b] = pts;
          const dx = direction === 'RIGHT' ? (b.x - a.x) / 2 : 0;
          const dy = direction === 'DOWN' ? (b.y - a.y) / 2 : 0;
          d += ` C${a.x + dx},${a.y + dy} ${b.x - dx},${b.y - dy} ${b.x},${b.y}`;
        } else {
          for (let i = 1; i < pts.length; i++) d += ` L${pts[i].x},${pts[i].y}`;
        }
        const from = e.sources[0];
        const to = e.targets[0];
        out.push({ from, to, d, weight: weights.get(`${from}>${to}`) ?? 1 });
      }
      setLaid({ nodes: pos, edges: out, width: res.width ?? 0, height: res.height ?? 0 });
    });
    return () => {
      alive = false;
    };
  }, [key, direction]); // eslint-disable-line react-hooks/exhaustive-deps

  // zoom y desplazamiento
  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;
    const z = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 2.5])
      .on('zoom', (ev) => gRef.current?.setAttribute('transform', ev.transform.toString()));
    select(svgRef.current).call(z).on('dblclick.zoom', null);
    zoomRef.current = z;
  }, []);

  const fit = () => {
    if (!laid || !svgRef.current || !zoomRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    // encaja priorizando que el texto sea legible: si el grafo es muy grande, se ajusta al ancho y se recorre arrastrando
    const kFit = Math.min((r.width - 40) / Math.max(1, laid.width), (r.height - 40) / Math.max(1, laid.height));
    const kWidth = (r.width - 40) / Math.max(1, laid.width);
    const k = Math.min(1.1, kFit >= 0.6 ? kFit : Math.max(kFit, Math.min(0.75, kWidth)));
    const ty = laid.height * k > r.height ? 20 : (r.height - laid.height * k) / 2;
    const t = zoomIdentity.translate((r.width - laid.width * k) / 2, ty).scale(k);
    select(svgRef.current).transition().duration(350).call(zoomRef.current.transform, t);
  };
  useEffect(fit, [laid]); // eslint-disable-line react-hooks/exhaustive-deps

  const related = useMemo(() => {
    const focus = hover ?? selected;
    if (!focus || !laid) return null;
    const up = new Map<string, string[]>();
    const down = new Map<string, string[]>();
    for (const e of laid.edges) {
      (down.get(e.from) ?? down.set(e.from, []).get(e.from)!).push(e.to);
      (up.get(e.to) ?? up.set(e.to, []).get(e.to)!).push(e.from);
    }
    const walk = (start: string, adj: Map<string, string[]>) => {
      const seen = new Set<string>();
      const st = [start];
      while (st.length) {
        const n = st.pop()!;
        for (const m of adj.get(n) ?? []) if (!seen.has(m)) {
          seen.add(m);
          st.push(m);
        }
      }
      return seen;
    };
    const set = new Set([focus, ...walk(focus, up), ...walk(focus, down)]);
    return set;
  }, [hover, selected, laid]);

  const zoomBy = (f: number) => svgRef.current && zoomRef.current && select(svgRef.current).transition().duration(200).call(zoomRef.current.scaleBy, f);

  return (
    <div className={styles.dag} style={{ height }}>
      <div className={styles.dagTools}>
        <button type="button" onClick={() => zoomBy(1.25)} aria-label="Acercar"><ZoomIn size={15} /></button>
        <button type="button" onClick={() => zoomBy(0.8)} aria-label="Alejar"><ZoomOut size={15} /></button>
        <button type="button" onClick={fit} aria-label="Encajar"><Maximize size={15} /></button>
      </div>
      {!laid && <div className={styles.loading}>Calculando la disposición del grafo…</div>}
      <svg ref={svgRef} className={styles.dagSvg} role="img" aria-label="Grafo de dependencias">
        <defs>
          <marker id="dag-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--viz-axis)" />
          </marker>
          <marker id="dag-arrow-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-2)" />
          </marker>
        </defs>
        <g ref={gRef}>
          {laid?.edges.map((e, i) => {
            const on = related ? related.has(e.from) && related.has(e.to) : false;
            const dim = related ? !on : false;
            return (
              <path
                key={i}
                d={e.d}
                fill="none"
                stroke={on ? 'var(--ink-2)' : 'var(--viz-axis)'}
                strokeWidth={Math.min(4, 1 + Math.log2(1 + e.weight) * 0.6) * (on ? 1.3 : 1)}
                opacity={dim ? 0.15 : on ? 1 : 0.75}
                markerEnd={on ? 'url(#dag-arrow-hi)' : 'url(#dag-arrow)'}
              />
            );
          })}
          {laid &&
            [...laid.nodes.entries()].map(([id, p]) => (
              <foreignObject
                key={id}
                x={p.x}
                y={p.y}
                width={p.w}
                height={p.h}
                onPointerEnter={() => setHover(id)}
                onPointerLeave={() => setHover(null)}
                onClick={() => onSelect?.(id)}
                style={{ overflow: 'visible', cursor: onSelect ? 'pointer' : 'default' }}
              >
                {renderNode(id, { hover: hover === id, dim: related ? !related.has(id) : false, selected: selected === id })}
              </foreignObject>
            ))}
        </g>
      </svg>
    </div>
  );
}
