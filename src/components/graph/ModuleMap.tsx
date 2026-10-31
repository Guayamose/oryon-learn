import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';

/**
 * Geometría del mapa: una columna por etapa del itinerario y una fila por módulo o proyecto.
 * El ancho de columna y el alto de fila se calculan con el tamaño disponible para que, en un ordenador,
 * el mapa entero quepa en una pantalla; en pantallas estrechas se desplaza en horizontal.
 */
const HEAD_H = 56;
const DOT_X = 14;
const PAD = 12;
const COL_MIN = 168;
const COL_MAX = 250;
const ROW_MIN = 46;
const ROW_MAX = 64;
const ROW_FREE = 58;

interface Props {
  data: GraphData;
  /** fracción completada por el usuario de cada módulo (0 a 1) */
  progress: (moduleId: string) => number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** módulos de una ruta: se resaltan y el resto se atenúa */
  route?: Set<string> | null;
  /** ajustar el alto de las filas al alto disponible (el contenedor debe tener altura) */
  fit?: boolean;
  /** ficha o leyenda: se coloca en el hueco libre del mapa si cabe; si no, debajo */
  panel?: ReactNode;
}

/**
 * Mapa de conocimiento: el itinerario en columnas, con los prerrequisitos directos como líneas finas.
 * Al señalar un módulo se iluminan en azul lo que necesita y en tinta lo que se apoya en él; las líneas
 * resaltadas son solo las directas.
 */
export function ModuleMap({ data, progress, selected, onSelect, route, fit = false, panel }: Props) {
  const [hover, setHover] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 1200, h: 640 });

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const modById = useMemo(() => new Map(data.modules.map((m) => [m.id, m])), [data]);
  const readyById = useMemo(() => {
    const r = new Map<string, number>();
    for (const l of data.lessons) if (l.ready) r.set(l.module, (r.get(l.module) ?? 0) + 1);
    return r;
  }, [data]);

  const layout = useMemo(() => {
    const n = data.stages.length;
    const rows = Math.max(...data.stages.map((s) => s.items.length));
    const colW = Math.max(COL_MIN, Math.min(COL_MAX, Math.floor((box.w - 2 * PAD) / n)));
    const rowH = fit ? Math.max(ROW_MIN, Math.min(ROW_MAX, Math.floor((box.h - HEAD_H - PAD) / rows))) : ROW_FREE;
    const pos = new Map<string, { x: number; y: number; col: number; row: number }>();
    data.stages.forEach((s, col) => s.items.forEach((id, row) => pos.set(id, { x: PAD + col * colW, y: HEAD_H + row * rowH + rowH / 2, col, row })));
    const width = PAD * 2 + n * colW;
    const height = HEAD_H + rows * rowH + PAD;
    // hueco libre abajo a la izquierda (las primeras etapas son más cortas): ahí va la ficha si cabe
    // y si el mapa entra entero a lo ancho; si hay que desplazarlo, la ficha va debajo
    let slot: { left: number; top: number; width: number; height: number } | null = null;
    for (let k = n - 1; k >= 3 && !slot && width <= box.w + 1; k--) {
      const used = Math.max(...data.stages.slice(0, k).map((s) => s.items.length));
      const free = (rows - used) * rowH;
      if (free >= 150 && k * colW >= 640) slot = { left: PAD, top: HEAD_H + used * rowH + 14, width: k * colW - 40, height: free - 14 };
    }
    return { pos, colW, rowH, width, height, slot };
  }, [data, box, fit]);
  const { colW, rowH } = layout;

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
    const sx = a.x + colW - 18;
    const ex = bx - 9;
    if (b.col - a.col === 1) {
      const dx = Math.max(12, (ex - sx) * 0.5);
      return `M${sx},${a.y} C${sx + dx},${a.y} ${ex - dx},${b.y} ${ex},${b.y}`;
    }
    // si salta etapas, viaja por el pasillo libre entre filas junto al destino y no cruza etiquetas
    const lane = b.y + (a.y <= b.y ? -rowH / 2 : rowH / 2);
    const r = 10;
    const x1 = sx + 4;
    return `M${sx},${a.y} C${x1 + r},${a.y} ${x1},${lane} ${x1 + r},${lane} L${ex - 2 * r},${lane} C${ex - r},${lane} ${ex - r},${b.y} ${ex},${b.y}`;
  };

  // las líneas resaltadas se dibujan al final para quedar por encima
  const order = { rest: 0, dim: 0, opens: 1, needs: 2 } as const;
  const edges = [...data.edges].sort((x, y) => order[edgeState(x.from, x.to)] - order[edgeState(y.from, y.to)]);

  return (
    <>
      {layout.width > box.w + 1 && <p className={styles.scrollHint}>Desliza a los lados para recorrer las {data.stages.length} etapas.</p>}
      <div ref={viewport} className={styles.mapViewport} data-fit={fit || undefined}>
        <div className={styles.map} style={{ width: layout.width, height: layout.height }} onPointerLeave={() => setHover(null)}>
          <svg className={styles.mapEdges} width={layout.width} height={layout.height} aria-hidden="true">
            {edges.map((e) => (
              <path key={`${e.from}>${e.to}`} d={path(e.from, e.to)} data-state={edgeState(e.from, e.to)} />
            ))}
          </svg>

          {data.stages.map((s, col) => (
            <div key={s.id} className={styles.stageHead} style={{ left: PAD + col * colW, width: colW - 16 }}>
              <span className={styles.stageNum}>{String(col + 1).padStart(2, '0')}</span>
              <span className={styles.stageTitle}>{s.title}</span>
            </div>
          ))}

          {[...layout.pos.entries()].map(([id, p]) => {
            const m = modById.get(id)!;
            const project = m.block === 'bp';
            const ready = readyById.get(id) ?? 0;
            const avail = ready === m.lessons.length ? 'disponible' : ready > 0 ? 'parcial' : 'pendiente';
            return (
              <button
                key={id}
                type="button"
                className={styles.mapNode}
                style={{ left: p.x, top: p.y - rowH / 2, width: colW - 8, height: rowH }}
                data-state={nodeState(id)}
                data-avail={avail}
                data-project={project || undefined}
                data-selected={selected === id || undefined}
                aria-pressed={selected === id}
                aria-label={`${project ? 'Proyecto' : 'Módulo'} ${m.code}: ${m.title}`}
                title={m.title}
                onPointerEnter={() => setHover(id)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                onClick={() => onSelect(selected === id ? null : id)}
              >
                <span className={styles.mark} style={{ '--frac': progress(id) } as React.CSSProperties} aria-hidden="true" />
                <span className={styles.label}>
                  <span className={styles.code}>{m.code}</span>
                  <span className={styles.name}>{m.title}</span>
                </span>
              </button>
            );
          })}

          {panel && layout.slot && (
            <div className={styles.slot} style={layout.slot}>
              {panel}
            </div>
          )}
        </div>
      </div>
      {panel && !layout.slot && <div className={styles.below}>{panel}</div>}
    </>
  );
}
