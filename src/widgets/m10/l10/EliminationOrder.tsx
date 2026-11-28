import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { eliminate, greedyOrder, exactTreewidth, type Edge } from './lib';

/*
  Interactivo 4 de m10-l10: órdenes de eliminación y anchura.
  Pregunta: ¿cuánto cuesta eliminar variables en un orden dado, y cuánto se alejan las heurísticas del óptimo?
  El lector elimina vértices pulsándolos: cada eliminación une a todos sus vecinos aún presentes (aristas de
  relleno, discontinuas) y su grado en ese momento es el tamaño del «cubo» que crea. La anchura del orden es
  el máximo de esos grados. Se compara con min-degree y min-fill (empates por el menor índice) y con la anchura
  de árbol exacta, calculada por programación dinámica sobre subconjuntos (lib.ts, exactTreewidth).
  Datos: grafos fijos (la rejilla, el mapa de Australia de AIMA, un árbol y un grafo aleatorio de 9 vértices
  encontrado por búsqueda en el que min-degree no alcanza el óptimo) o editados por el lector.
*/

type Preset = 'grid' | 'australia' | 'trap' | 'tree';
interface G {
  label: string;
  names: string[];
  pos: [number, number][];
  edges: Edge[];
}
const circle = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [r2(0.5 + 0.42 * Math.sin((2 * Math.PI * i) / n)), r2(0.5 - 0.42 * Math.cos((2 * Math.PI * i) / n))]);
const GRAPHS: Record<Preset, G> = {
  grid: {
    label: 'Rejilla 3×3',
    names: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
    pos: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => [0.15 + 0.35 * (v % 3), 0.12 + 0.38 * Math.floor(v / 3)] as [number, number]),
    edges: [[0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [7, 8], [0, 3], [3, 6], [1, 4], [4, 7], [2, 5], [5, 8]],
  },
  australia: {
    label: 'Australia',
    names: ['WA', 'NT', 'SA', 'Q', 'NSW', 'V', 'T'],
    pos: [[0.12, 0.42], [0.42, 0.12], [0.45, 0.55], [0.75, 0.15], [0.82, 0.52], [0.7, 0.8], [0.78, 0.98]],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [2, 4], [2, 5], [3, 4], [4, 5]],
  },
  tree: {
    label: 'Árbol',
    names: ['X₁', 'X₂', 'X₃', 'X₄', 'X₅', 'X₆', 'X₇', 'X₈'],
    pos: [[0.5, 0.08], [0.27, 0.38], [0.73, 0.38], [0.13, 0.68], [0.4, 0.68], [0.6, 0.68], [0.87, 0.68], [0.4, 0.96]],
    edges: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [4, 7]],
  },
  trap: {
    label: 'Trampa para min-degree',
    names: ['0', '1', '2', '3', '4', '5', '6', '7', '8'],
    pos: circle(9),
    edges: [[0, 1], [0, 7], [0, 8], [1, 2], [1, 4], [2, 4], [2, 5], [2, 7], [3, 4], [3, 5], [3, 7], [5, 6], [6, 8]],
  },
};

type Mode = 'elim' | 'edit';
const key = (e: Edge) => `${Math.min(e[0], e[1])}-${Math.max(e[0], e[1])}`;

export default function EliminationOrder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Árbol":"Tree","Trampa para min-degree":"Min-degree trap"};
  const [preset, setPreset] = useState<Preset>('grid');
  const [edges, setEdges] = useState<Edge[]>(GRAPHS.grid.edges);
  const [order, setOrder] = useState<number[]>([0, 1, 2, 3]);
  const [mode, setMode] = useState<Mode>('elim');
  const [pick, setPick] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();
  const g = GRAPHS[preset];
  const n = g.names.length;

  const res = useMemo(() => eliminate(n, edges, order), [n, edges, order]);
  const md = useMemo(() => greedyOrder(n, edges, 'degree'), [n, edges]);
  const mf = useMemo(() => greedyOrder(n, edges, 'fill'), [n, edges]);
  const mdW = useMemo(() => eliminate(n, edges, md).width, [n, edges, md]);
  const mfW = useMemo(() => eliminate(n, edges, mf).width, [n, edges, mf]);
  const ex = useMemo(() => exactTreewidth(n, edges), [n, edges]);

  const load = (p: Preset) => {
    setPreset(p);
    setEdges(GRAPHS[p].edges);
    setOrder([]);
    setPick(null);
  };
  const click = (v: number) => {
    if (mode === 'elim') {
      if (!order.includes(v)) setOrder([...order, v]);
      return;
    }
    if (pick === null) setPick(v);
    else if (pick === v) setPick(null);
    else {
      const k = key([pick, v]);
      setEdges(edges.some((e) => key(e) === k) ? edges.filter((e) => key(e) !== k) : [...edges, [Math.min(pick, v), Math.max(pick, v)]]);
      setOrder([]);
      setPick(null);
    }
  };

  const W = Math.max(260, width);
  const H = Math.round(Math.min(W * 0.8, 360));
  const pad = 24;
  const P = (v: number): [number, number] => [r2(pad + g.pos[v][0] * (W - 2 * pad)), r2(pad + g.pos[v][1] * (H - 2 * pad))];
  const R = narrow ? 14 : 16;
  const done = order.length === n;
  const lastV = order.length ? order[order.length - 1] : -1;
  // vecinos aún presentes del último eliminado (su cubo)
  const bucket = useMemo(() => {
    if (lastV < 0) return new Set<number>();
    const all = [...edges, ...res.fill.map((f) => f.e)];
    const before = new Set(order.slice(0, -1));
    const nb = new Set<number>();
    all.forEach(([a, b]) => {
      if (a === lastV && !before.has(b) && b !== lastV) nb.add(b);
      if (b === lastV && !before.has(a) && a !== lastV) nb.add(a);
    });
    // solo cuentan los vecinos no eliminados en el momento de eliminarlo
    return nb;
  }, [lastV, edges, res.fill, order]);
  const gone = new Set(order);

  const msg = (() => {
    if (mode === 'edit') return pick === null ? tr("Modo edición: pulsa dos vértices para añadir o quitar la arista entre ellos.", "Edit mode: select two vertices to add or remove the edge between them.") : (locale === 'en' ? `Selected ${g.names[pick]}: select another vertex.` : `Elegido ${g.names[pick]}: pulsa otro vértice.`);
    if (!order.length) return (locale === 'en' ? `Select vertices in the order you want to eliminate them. This graph’s exact treewidth is ${ex.tw}.` : `Pulsa los vértices en el orden en que quieres eliminarlos. La anchura de árbol exacta de este grafo es ${ex.tw}.`);
    const d = res.degrees[res.degrees.length - 1];
    const f = res.fill.filter((x) => x.step === order.length - 1).length;
    const head = (locale === 'en' ? `Eliminating ${g.names[lastV]} left ${d} neighbors: its bucket produces a constraint on ${d} variables${f ? ` and adds ${f} fill edges` : ''}.` : `Al eliminar ${g.names[lastV]} quedaban ${d} vecinos: su cubo genera una restricción sobre ${d} variables${f ? ` y se añaden ${f} aristas de relleno` : ''}.`);
    if (!done) return head;
    if (res.width === ex.tw) return (locale === 'en' ? `${head} Complete order with width ${res.width}: it is optimal.` : `${head} Orden completo con anchura ${res.width}: es óptimo.`);
    return (locale === 'en' ? `${head} Complete order with width ${res.width}, above the treewidth (${ex.tw}). This number is only an upper bound.` : `${head} Orden completo con anchura ${res.width}, por encima de la anchura de árbol (${ex.tw}). Ese número es solo una cota superior.`);
  })();

  return (
    <Widget locale={locale}
      layout="side"
      onReset={() => {
        load('grid');
        setOrder([0, 1, 2, 3]);
        setMode('elim');
      }}
      hint={tr("Elimina los vértices uno a uno pulsándolos, o carga el orden de una heurística. Cambia al modo edición para modificar el grafo.", "Eliminate vertices one at a time by selecting them, or load a heuristic order. Switch to edit mode to modify the graph.")}
      controls={
        <>
          <Segmented<Preset> label={tr("Grafo", "Graph")} value={preset} onChange={load} options={(Object.keys(GRAPHS) as Preset[]).map((k) => ({ value: k, label: tr(GRAPHS[k].label, globalsEn[GRAPHS[k].label] ?? GRAPHS[k].label) }))} />
          <Segmented<Mode>
            label={tr("Al pulsar un vértice", "When selecting a vertex")}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setPick(null);
            }}
            options={[
              { value: 'elim', label: tr("Eliminarlo", "Eliminate it") },
              { value: 'edit', label: tr("Editar aristas", "Edit edges") },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setOrder(order.slice(0, -1))} disabled={!order.length}>
              {tr(" Deshacer ", " Undo ")}</Button>
            <Button onClick={() => setOrder([])} disabled={!order.length}>
              {tr(" Vaciar ", " Clear ")}</Button>
            <Button onClick={() => setOrder(md)}>min-degree</Button>
            <Button onClick={() => setOrder(mf)}>min-fill</Button>
            <Button onClick={() => setOrder(ex.order)}>{tr("Óptimo", "Optimal")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Tu orden", "Your order")} value={order.length ? order.map((v) => g.names[v]).join(' → ') : tr("(vacío)", "(empty)")} />
          <Readout label={tr("Grados al eliminar", "Degrees at elimination")} value={res.degrees.length ? res.degrees.join(', ') : tr("ninguno", "none")} />
          <Readout label={done ? tr("Anchura de tu orden", "Width of your order") : tr("Anchura hasta ahora", "Width so far")} value={String(res.width)} emphasis />
          <Readout label={tr("Aristas de relleno", "Fill edges")} value={String(res.fill.length)} />
          <Readout label={tr("min-degree · min-fill · anchura de árbol", "min-degree · min-fill · treewidth")} value={`${mdW} · ${mfW} · ${ex.tw}`} />
          <Callout tone={done ? (res.width === ex.tw ? 'good' : 'warn') : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', touchAction: 'manipulation' }} role="img" aria-label={tr("Grafo de restricciones con el orden de eliminación", "Constraint graph with elimination order")}>
          {edges.map((e) => {
            const [x1, y1] = P(e[0]);
            const [x2, y2] = P(e[1]);
            const dim = gone.has(e[0]) || gone.has(e[1]);
            return <line key={`o${key(e)}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink-2)" strokeWidth={1.6} opacity={dim ? 0.3 : 0.9} />;
          })}
          {res.fill.map(({ e, step }) => {
            const [x1, y1] = P(e[0]);
            const [x2, y2] = P(e[1]);
            const fresh = step === order.length - 1;
            const dim = gone.has(e[0]) || gone.has(e[1]);
            const cx = r2((x1 + x2) / 2 - 0.15 * (y2 - y1));
            const cy = r2((y1 + y2) / 2 + 0.15 * (x2 - x1));
            return <path key={`f${key(e)}`} d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`} fill="none" stroke={VIZ(8)} strokeWidth={fresh ? 2.6 : 1.8} strokeDasharray="5 4" opacity={dim ? 0.35 : 1} />;
          })}
          {g.names.map((nm, v) => {
            const [x, y] = P(v);
            const k = order.indexOf(v);
            const isGone = k >= 0;
            const inBucket = bucket.has(v);
            const isPick = pick === v;
            return (
              <g key={v} onClick={() => click(v)} style={{ cursor: 'pointer' }} role="button" aria-label={(locale === 'en' ? `vertex ${nm}` : `vértice ${nm}`)}>
                <circle
                  cx={x}
                  cy={y}
                  r={R}
                  fill={isGone ? 'var(--viz-grid)' : inBucket ? 'color-mix(in srgb, var(--accent) 22%, var(--viz-surface))' : 'var(--viz-surface)'}
                  stroke={isPick ? 'var(--accent)' : v === lastV ? VIZ(8) : inBucket ? 'var(--accent)' : VIZ(1)}
                  strokeWidth={isPick || inBucket || v === lastV ? 2.6 : 1.6}
                  opacity={isGone && v !== lastV ? 0.55 : 1}
                />
                <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `650 ${nm.length > 2 ? 9 : 11}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {nm}
                </text>
                {isGone && (
                  <text x={r2(x + R * 0.8)} y={r2(y - R * 0.75)} style={{ font: '700 10px var(--font-sans)', fill: VIZ(8), paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, pointerEvents: 'none' }}>
                    {k + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: tr("arista del grafo", "graph edge"), color: 'var(--ink-2)', kind: 'line' },
            { label: tr("arista de relleno", "fill edge"), color: VIZ(8), kind: 'dash' },
            { label: tr("vecinos del último eliminado: su cubo", "neighbors of the last eliminated vertex: its bucket"), color: 'var(--accent)', kind: 'dot' },
            { label: tr("número rojo: posición en el orden de eliminación", "red number: position in elimination order"), color: VIZ(8), kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
