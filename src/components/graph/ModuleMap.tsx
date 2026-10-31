import { useMemo, useState } from 'react';
import type { GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';

/** Geometría del mapa: una columna por etapa del itinerario y una fila por módulo o proyecto. */
const COL_W = 196;
const ROW_H = 66;
const HEAD_H = 76;
const DOT_X = 14;
const PAD = 12;

export type Highlight = { kind: 'focus'; id: string } | { kind: 'route'; ids: Set<string> } | null;

interface Props {
  data: GraphData;
  /** fracción completada por el usuario de cada módulo (0 a 1) */
  progress: (moduleId: string) => number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** módulos de una ruta: se resaltan y el resto se atenúa */
  route?: Set<string> | null;
}

/**
 * Mapa de conocimiento: el itinerario en columnas, con los prerrequisitos directos como líneas finas.
 * Al señalar un módulo se iluminan en azul lo que necesita y en tinta lo que se apoya en él; las líneas
 * resaltadas son solo las directas.
 */
export function ModuleMap({ data, progress, selected, onSelect, route }: Props) {
  const [hover, setHover] = useState<string | null>(null);
  const modById = useMemo(() => new Map(data.modules.map((m) => [m.id, m])), [data]);
  const readyById = useMemo(() => {
    const r = new Map<string, number>();
    for (const l of data.lessons) if (l.ready) r.set(l.module, (r.get(l.module) ?? 0) + 1);
    return r;
  }, [data]);

  const layout = useMemo(() => {
    const pos = new Map<string, { x: number; y: number; col: number; row: number }>();
    data.stages.forEach((s, col) =>
      s.items.forEach((id, row) => pos.set(id, { x: PAD + col * COL_W, y: HEAD_H + row * ROW_H + ROW_H / 2, col, row })),
    );
    const rows = Math.max(...data.stages.map((s) => s.items.length));
    return { pos, width: PAD * 2 + data.stages.length * COL_W, height: HEAD_H + rows * ROW_H + PAD };
  }, [data]);

  const graph = useMemo(() => {
    const up = new Map<string, string[]>();
    const down = new Map<string, string[]>();
    for (const e of data.edges) {
      (up.get(e.to) ?? up.set(e.to, []).get(e.to)!).push(e.from);
      (down.get(e.from) ?? down.set(e.from, []).get(e.from)!).push(e.to);
    }
    const walk = (start: string, adj: Map<string, string[]>) => {
      const seen = new Set<string>();
      const st = [start];
      while (st.length) for (const n of adj.get(st.pop()!) ?? []) if (!seen.has(n)) seen.add(n), st.push(n);
      return seen;
    };
    return { up, down, walk };
  }, [data]);

  const focus = hover ?? selected;
  const hl = useMemo(() => {
    if (focus) return { needs: graph.walk(focus, graph.up), opens: graph.walk(focus, graph.down) };
    return null;
  }, [focus, graph]);

  const nodeState = (id: string) => {
    if (hl) return id === focus ? 'focus' : hl.needs.has(id) ? 'needs' : hl.opens.has(id) ? 'opens' : 'dim';
    if (route) return route.has(id) ? 'needs' : 'dim';
    return 'rest';
  };
  const edgeState = (from: string, to: string) => {
    // solo las conexiones directas: los antecesores y sucesores lejanos se marcan en los puntos
    if (hl) return to === focus ? 'needs' : from === focus ? 'opens' : 'dim';
    if (route) return route.has(from) && route.has(to) ? 'needs' : 'dim';
    return 'rest';
  };

  const path = (from: string, to: string) => {
    const a = layout.pos.get(from)!;
    const b = layout.pos.get(to)!;
    const ax = a.x + DOT_X;
    const bx = b.x + DOT_X;
    if (a.col === b.col) {
      // dentro de una etapa: tramo vertical entre puntos contiguos o arco por la izquierda
      if (b.row - a.row === 1) return `M${ax},${a.y + 8} L${bx},${b.y - 8}`;
      const k = 14 + 5 * (b.row - a.row);
      return `M${ax - 7},${a.y} C${ax - k},${a.y} ${bx - k},${b.y} ${bx - 7},${b.y}`;
    }
    // entre etapas: sale tras la etiqueta del origen y llega al punto del destino
    const sx = a.x + COL_W - 18;
    const ex = bx - 9;
    if (b.col - a.col === 1) {
      const dx = Math.max(12, (ex - sx) * 0.5);
      return `M${sx},${a.y} C${sx + dx},${a.y} ${ex - dx},${b.y} ${ex},${b.y}`;
    }
    // si salta etapas, viaja por el pasillo libre entre filas junto al destino y no cruza etiquetas
    const lane = b.y + (a.y <= b.y ? -ROW_H / 2 : ROW_H / 2);
    const r = 10;
    const x1 = sx + 4;
    return `M${sx},${a.y} C${x1 + r},${a.y} ${x1},${lane} ${x1 + r},${lane} L${ex - 2 * r},${lane} C${ex - r},${lane} ${ex - r},${b.y} ${ex},${b.y}`;
  };

  // las líneas resaltadas se dibujan al final para quedar por encima
  const order = { rest: 0, dim: 0, opens: 1, needs: 2 } as const;
  const edges = [...data.edges].sort((x, y) => order[edgeState(x.from, x.to)] - order[edgeState(y.from, y.to)]);

  return (
    <div className={styles.mapScroll}>
      <div className={styles.map} style={{ width: layout.width, height: layout.height }} onPointerLeave={() => setHover(null)}>
        <svg className={styles.mapEdges} width={layout.width} height={layout.height} aria-hidden="true">
          {edges.map((e) => {
            return <path key={`${e.from}>${e.to}`} d={path(e.from, e.to)} data-state={edgeState(e.from, e.to)} />;
          })}
        </svg>

        {data.stages.map((s, col) => (
          <div key={s.id} className={styles.stageHead} style={{ left: PAD + col * COL_W, width: COL_W - 16 }}>
            <span className={styles.stageNum}>{String(col + 1).padStart(2, '0')}</span>
            <span className={styles.stageTitle}>{s.title}</span>
          </div>
        ))}

        {[...layout.pos.entries()].map(([id, p]) => {
          const m = modById.get(id)!;
          const project = m.block === 'bp';
          const ready = readyById.get(id) ?? 0;
          const avail = ready === m.lessons.length ? 'disponible' : ready > 0 ? 'parcial' : 'pendiente';
          const frac = progress(id);
          return (
            <button
              key={id}
              type="button"
              className={styles.mapNode}
              style={{ left: p.x, top: p.y - ROW_H / 2, width: COL_W - 8, height: ROW_H }}
              data-state={nodeState(id)}
              data-avail={avail}
              data-project={project || undefined}
              data-selected={selected === id || undefined}
              aria-pressed={selected === id}
              aria-label={`${project ? 'Proyecto' : 'Módulo'} ${m.code}: ${m.title}`}
              onPointerEnter={() => setHover(id)}
              onFocus={() => setHover(id)}
              onBlur={() => setHover(null)}
              onClick={() => onSelect(selected === id ? null : id)}
            >
              <span className={styles.mark} style={{ '--frac': frac } as React.CSSProperties} aria-hidden="true" />
              <span className={styles.label}>
                <span className={styles.code}>{m.code}</span>
                <span className={styles.name}>{m.title}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
