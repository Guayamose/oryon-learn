import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GraphData } from '@/lib/graph-types';
import styles from './graph.module.css';
import type { Locale } from '@/lib/i18n';

/**
 * Geometría del mapa: una columna por etapa del itinerario y una fila por módulo o proyecto.
 * El ancho de columna y el alto de fila se calculan con el tamaño disponible para que, en un ordenador,
 * el mapa entero quepa en una pantalla; en pantallas estrechas se desplaza en horizontal.
 */
const HEAD_H = 62;
const PAD = 14;
const DOT_X = 12;
const LABEL_X = 28;
const COL_MIN = 168;
const COL_MAX = 240;
const ROW_MIN = 38;
const ROW_MAX = 56;
const ROW_FREE = 48;

interface Props {
  locale?: Locale;
  data: GraphData;
  /** fracción completada por el usuario de cada módulo (0 a 1) */
  progress: (moduleId: string) => number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** módulos de una ruta: se resaltan con sus dependencias y el resto se atenúa */
  route?: Set<string> | null;
  /** ajustar el alto de las filas al alto disponible (el contenedor debe tener altura) */
  fit?: boolean;
  /** ficha o leyenda: se coloca en el hueco libre del mapa si cabe; si no, debajo */
  panel?: ReactNode;
}

type Pt = { x: number; y: number; col: number; row: number };

/**
 * Mapa de conocimiento como un flujo. En reposo, una línea recorre el itinerario en orden (con partículas que
 * avanzan por ella y en azul el tramo ya completado). Al señalar un módulo aparecen sus dependencias reales:
 * en azul lo que necesita y en tinta lo que abre; sus antecesores y sucesores lejanos se tiñen.
 */
export function ModuleMap({ data, progress, selected, onSelect, route, fit = false, panel, locale = 'es' }: Props) {
  const [hover, setHover] = useState<string | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 1200, h: 640 });
  const labels = useRef(new Map<string, HTMLSpanElement>());
  const [labelW, setLabelW] = useState(new Map<string, number>());
  const routePath = useRef<SVGPathElement>(null);
  const [flow, setFlow] = useState<{ n: number; dur: number } | null>(null);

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
    const rowH = fit ? Math.max(ROW_MIN, Math.min(ROW_MAX, Math.floor((box.h - HEAD_H - PAD - 28) / rows))) : ROW_FREE;
    const colX = (c: number) => PAD + c * colW;
    const pos = new Map<string, Pt>();
    data.stages.forEach((s, col) => s.items.forEach((id, row) => pos.set(id, { x: colX(col) + DOT_X, y: HEAD_H + row * rowH + rowH / 2, col, row })));
    const width = PAD * 2 + n * colW;
    const height = HEAD_H + rows * rowH + PAD + 28;

    // el recorrido: baja por cada etapa y vuelve a subir por el pasillo hasta la siguiente
    const order = data.stages.flatMap((s) => s.items);
    const segs: { from: string; to: string; d: string }[] = [];
    for (let i = 0; i + 1 < order.length; i++) {
      const a = pos.get(order[i])!;
      const b = pos.get(order[i + 1])!;
      if (a.col === b.col) {
        segs.push({ from: order[i], to: order[i + 1], d: `M${a.x},${a.y} L${b.x},${b.y}` });
        continue;
      }
      const g = colX(b.col) - 6;
      const yb = a.y + 24;
      const yt = b.y - 22;
      const r = 9;
      segs.push({
        from: order[i],
        to: order[i + 1],
        d: `M${a.x},${a.y} L${a.x},${yb - r} Q${a.x},${yb} ${a.x + r},${yb} L${g - r},${yb} Q${g},${yb} ${g},${yb - r} L${g},${yt + r} Q${g},${yt} ${g + 4},${yt} L${b.x - 4},${yt} Q${b.x},${yt} ${b.x},${yt + 4} L${b.x},${b.y}`,
      });
    }
    const first = pos.get(order[0])!;
    const full = `M${first.x},${first.y}` + segs.map((s) => s.d.replace(/^M[^L]+/, '')).join('');

    // hueco libre abajo a la izquierda (las primeras etapas son más cortas): ahí va la ficha si cabe
    // y si el mapa entra entero a lo ancho; si hay que desplazarlo, la ficha va debajo
    let slot: { left: number; top: number; width: number; height: number } | null = null;
    for (let k = n - 1; k >= 3 && !slot && width <= box.w + 1; k--) {
      const used = Math.max(...data.stages.slice(0, k).map((s) => s.items.length));
      const top = HEAD_H + used * rowH + 30;
      const free = height - PAD - top;
      if (free >= 150 && k * colW >= 640) slot = { left: PAD, top, width: k * colW - 40, height: free };
    }
    return { pos, colW, rowH, colX, width, height, segs, full, slot };
  }, [data, box, fit]);
  const { colW, rowH, pos } = layout;

  // anchura real de cada etiqueta: las dependencias salen justo detrás del texto
  useLayoutEffect(() => {
    const m = new Map<string, number>();
    for (const [id, el] of labels.current) m.set(id, el.offsetWidth);
    setLabelW(m);
  }, [layout]);

  // partículas a lo largo del recorrido (sin movimiento si el sistema pide reducirlo)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !routePath.current) return setFlow(null);
    const len = routePath.current.getTotalLength();
    setFlow({ n: Math.round(len / 70), dur: len / 32 });
  }, [layout]);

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
    return { walk, up, down };
  }, [data]);

  const focus = hover ?? selected;
  const hl = useMemo(() => (focus ? { needs: graph.walk(focus, graph.up), opens: graph.walk(focus, graph.down) } : null), [focus, graph]);

  const nodeState = (id: string) => {
    if (hl) return id === focus ? 'focus' : hl.needs.has(id) ? 'needs' : hl.opens.has(id) ? 'opens' : 'dim';
    if (route) return route.has(id) ? 'needs' : 'dim';
    return 'rest';
  };

  // dependencias visibles: las directas del módulo señalado, o las de la ruta
  const deps = hl
    ? data.edges.filter((e) => e.to === focus || e.from === focus).map((e) => ({ ...e, kind: e.to === focus ? 'needs' : 'opens' }))
    : route
      ? data.edges.filter((e) => route.has(e.from) && route.has(e.to)).map((e) => ({ ...e, kind: 'route' }))
      : [];

  const depPath = (from: string, to: string) => {
    const a = pos.get(from)!;
    const b = pos.get(to)!;
    if (a.col === b.col) {
      // dentro de una etapa: arco por la izquierda de la línea, sin salir del pasillo
      const k = Math.min(34, 14 + 3 * Math.abs(b.row - a.row));
      return `M${a.x - 8},${a.y} C${a.x - k},${a.y} ${b.x - k},${b.y} ${b.x - 8},${b.y}`;
    }
    const sx = a.x - DOT_X + LABEL_X + (labelW.get(from) ?? colW - LABEL_X - 20) + 6;
    const ex = b.x - 9;
    const dx = Math.max(24, (ex - sx) * 0.5);
    return `M${sx},${a.y} C${sx + dx},${a.y} ${ex - dx},${b.y} ${ex},${b.y}`;
  };

  const doneSeg = (s: { from: string; to: string }) => progress(s.from) >= 1 && progress(s.to) >= 1;

  return (
    <>
      {layout.width > box.w + 1 && <p className={styles.scrollHint}>{locale === 'en' ? `Swipe horizontally to explore the ${data.stages.length} stages.` : `Desliza a los lados para recorrer las ${data.stages.length} etapas.`}</p>}
      <div ref={viewport} className={styles.mapViewport} data-fit={fit || undefined}>
        <div
          className={styles.map}
          style={{ width: layout.width, height: layout.height }}
          data-focus={hl || route ? '' : undefined}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => e.target === e.currentTarget && onSelect(null)}
        >
          <svg className={styles.mapEdges} width={layout.width} height={layout.height} aria-hidden="true">
            <path ref={routePath} className={styles.route} d={layout.full} />
            {layout.segs.filter(doneSeg).map((s) => (
              <path key={`${s.from}>${s.to}`} className={styles.routeDone} d={s.d} />
            ))}
            {flow && (
              <g className={styles.particles}>
                {Array.from({ length: flow.n }, (_, i) => (
                  <circle key={i} r={1.7}>
                    <animateMotion dur={`${flow.dur}s`} begin={`-${((i * flow.dur) / flow.n).toFixed(2)}s`} repeatCount="indefinite" path={layout.full} />
                  </circle>
                ))}
              </g>
            )}
          </svg>

          {data.stages.map((s, col) => (
            <div key={s.id} className={styles.stageHead} style={{ left: layout.colX(col), width: colW - 18 }}>
              <span className={styles.stageNum}>{String(col + 1).padStart(2, '0')}</span>
              <span className={styles.stageTitle}>{s.title}</span>
            </div>
          ))}

          {[...pos.entries()].map(([id, p]) => {
            const m = modById.get(id)!;
            const project = m.block === 'bp';
            const ready = readyById.get(id) ?? 0;
            const avail = ready === m.lessons.length ? 'disponible' : ready > 0 ? 'parcial' : 'pendiente';
            return (
              <button
                key={id}
                type="button"
                className={styles.mapNode}
                style={{ left: p.x - DOT_X, top: p.y - rowH / 2, width: colW - 12, height: rowH }}
                data-state={nodeState(id)}
                data-avail={avail}
                data-project={project || undefined}
                data-selected={selected === id || undefined}
                aria-pressed={selected === id}
                aria-label={`${project ? (locale === 'en' ? 'Project' : 'Proyecto') : (locale === 'en' ? 'Module' : 'Módulo')} ${m.code}: ${m.title}`}
                title={m.title}
                onPointerEnter={() => setHover(id)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                onClick={() => onSelect(selected === id ? null : id)}
              >
                <span className={styles.mark} style={{ '--frac': progress(id) } as React.CSSProperties} aria-hidden="true" />
                <span
                  className={styles.label}
                  style={{ maxWidth: colW - LABEL_X - 18 }}
                  ref={(el) => {
                    if (el) labels.current.set(id, el);
                    else labels.current.delete(id);
                  }}
                >
                  <span className={styles.code}>{m.code}</span> <span className={styles.name}>{m.short}</span>
                </span>
              </button>
            );
          })}

          {deps.length > 0 && (
            <svg className={styles.mapDeps} width={layout.width} height={layout.height} aria-hidden="true">
              {deps.map((e) => (
                <g key={`${e.from}>${e.to}`} data-kind={e.kind}>
                  <path className={styles.halo} d={depPath(e.from, e.to)} />
                  <path d={depPath(e.from, e.to)} />
                </g>
              ))}
            </svg>
          )}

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
