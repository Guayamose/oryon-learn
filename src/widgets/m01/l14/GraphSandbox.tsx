import { useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Slider, Button, Readout, Callout, RichText, Tex, Legend, ControlGroup, useWidth } from '@/widgets/kit';
import { adjMatrix, arrowHead, components, edgeGeom, enumerateWalks, matPowers, r2, scc, svgPoint, COMP_COLORS, vname, type Edge, type Pt } from './lib';

/*
  Interactivo 1 de m01-l14: banco de pruebas de grafos.
  Pregunta: ¿qué se puede leer de un grafo con solo contar, y qué cuenta exactamente cada entrada de A^k?
  El lector dibuja vértices (clic en el fondo) y aristas (clic en un vértice y luego en otro), los arrastra, borra
  aristas pulsándolas y conmuta entre dirigido y no dirigido. En vivo: secuencia de grados, comprobación del lema del
  apretón de manos, componentes coloreadas (fuertes en el dirigido) y la matriz A^k. Al pasar el ratón por una entrada
  (i, j) de A^k se listan los paseos de longitud k de i a j que esa entrada cuenta y se dibuja el que se señale.
*/

const W = 480;
const H = 290;
const R0 = 15;
const MAXN = 8;
const KMAX = 6;
const WALKS_SHOWN = 8;

type PKey = 'dos' | 'casa' | 'k4' | 'dir' | 'vacio';
const PRESETS: Record<PKey, { label: string; nodes: Pt[]; edges: Edge[]; directed: boolean }> = {
  dos: {
    label: 'Dos componentes',
    nodes: [[70, 70], [200, 70], [200, 210], [70, 210], [300, 140], [375, 60], [430, 200]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [4, 5], [5, 6]],
    directed: false,
  },
  casa: {
    label: 'Casa (cuadrado con tejado)',
    nodes: [[170, 130], [310, 130], [310, 255], [170, 255], [240, 40]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4]],
    directed: false,
  },
  k4: {
    label: 'Completo K4',
    nodes: [[240, 40], [380, 150], [240, 260], [100, 150]],
    edges: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]],
    directed: false,
  },
  dir: {
    label: 'Digrafo con tres componentes fuertes',
    nodes: [[60, 70], [190, 70], [125, 200], [270, 200], [370, 90], [440, 230]],
    edges: [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 3], [4, 5]],
    directed: true,
  },
  vacio: { label: 'Vacío', nodes: [], edges: [], directed: false },
};

/** Clasifica un paseo: camino, ciclo (cerrado sin repetir vértices) o paseo que repite vértices. */
function walkKind(w: number[], directed: boolean): string {
  const k = w.length - 1;
  if (k === 0) return 'paseo vacío';
  const closed = w[0] === w[k];
  const body = closed ? w.slice(0, -1) : w;
  const distinct = new Set(body).size === body.length;
  if (!distinct) return 'repite vértices';
  if (!closed) return 'camino';
  return k >= 3 || (directed && k >= 1) ? 'ciclo' : 'ida y vuelta';
}

const sameEdge = (a: Edge, b: Edge, directed: boolean) => (a[0] === b[0] && a[1] === b[1]) || (!directed && a[0] === b[1] && a[1] === b[0]);

export default function GraphSandbox({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PKey | 'custom'>('dos');
  const [nodes, setNodes] = useState<Pt[]>(PRESETS.dos.nodes);
  const [edges, setEdges] = useState<Edge[]>(PRESETS.dos.edges);
  const [directed, setDirected] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [k, setK] = useState(2);
  const [cell, setCell] = useState<[number, number] | null>([0, 2]);
  const [walkIdx, setWalkIdx] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; x0: number; y0: number; moved: boolean } | null>(null);
  const [wrapRef, width] = useWidth<HTMLDivElement>(560);
  const narrow = width < 470;
  // en móvil el lienzo se encoge: vértices y rótulos más grandes en unidades del dibujo
  const R = narrow ? 20 : R0;
  const fs = narrow ? 1.3 : 1;

  const n = nodes.length;
  const g = useMemo(() => ({ n, edges, directed }), [n, edges, directed]);
  const A = useMemo(() => adjMatrix(g), [g]);
  const P = useMemo(() => matPowers(A, KMAX), [A]);
  const Ak = P[k];
  const comp = useMemo(() => (directed ? scc(g) : components(g)), [g, directed]);
  const weak = useMemo(() => components(g), [g]);
  const nComp = n ? Math.max(...comp) + 1 : 0;
  const nWeak = n ? Math.max(...weak) + 1 : 0;

  const outDeg = A.map((r) => r.reduce((a, b) => a + b, 0));
  const inDeg = Array.from({ length: n }, (_, j) => A.reduce((a, r) => a + r[j], 0));
  const m = edges.length;
  const degSum = outDeg.reduce((a, b) => a + b, 0);
  const odd = outDeg.filter((d) => d % 2 === 1).length;
  const tr3 = n ? P[3].reduce((a, r, i) => a + r[i], 0) : 0;

  const validCell = cell && cell[0] < n && cell[1] < n ? cell : null;
  const walks = useMemo(() => (validCell ? enumerateWalks(A, P, validCell[0], validCell[1], k, WALKS_SHOWN) : []), [A, P, validCell, k]);
  const total = validCell ? Ak[validCell[0]][validCell[1]] : 0;
  const shownWalk = walks[Math.min(walkIdx, walks.length - 1)] ?? null;

  const markCustom = () => setPreset('custom');

  const loadPreset = (key: PKey) => {
    const p = PRESETS[key];
    setPreset(key);
    setNodes(p.nodes);
    setEdges(p.edges);
    setDirected(p.directed);
    setSel(null);
    setCell(p.nodes.length >= 3 ? [0, 2] : null);
    setWalkIdx(0);
  };

  const toggleEdge = (u: number, v: number) => {
    setEdges((es) => {
      const idx = es.findIndex((e) => sameEdge(e, [u, v], directed));
      if (idx >= 0) return es.filter((_, i) => i !== idx);
      return [...es, [u, v]];
    });
    markCustom();
  };

  const setDir = (d: boolean) => {
    if (!d) {
      // al pasar a no dirigido, u→v y v→u se funden en una sola arista
      const out: Edge[] = [];
      for (const e of edges) if (!out.some((f) => sameEdge(f, e, false))) out.push(e);
      setEdges(out);
    }
    setDirected(d);
    markCustom();
  };

  const removeVertex = (v: number) => {
    setNodes((ns) => ns.filter((_, i) => i !== v));
    setEdges((es) => es.filter(([a, b]) => a !== v && b !== v).map(([a, b]) => [a > v ? a - 1 : a, b > v ? b - 1 : b] as Edge));
    setSel(null);
    setCell(null);
    markCustom();
  };

  const clampPt = (p: Pt): Pt => [r2(Math.min(W - R - 2, Math.max(R + 2, p[0]))), r2(Math.min(H - R - 2, Math.max(R + 2, p[1])))];

  const onBgDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.target !== e.currentTarget && !(e.target as Element).hasAttribute('data-bg')) return;
    if (sel !== null) {
      setSel(null);
      return;
    }
    if (n >= MAXN || !svgRef.current) return;
    const p = clampPt(svgPoint(svgRef.current, e.clientX, e.clientY));
    // no encima de otro vértice
    if (nodes.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.4 * R)) return;
    setNodes((ns) => [...ns, p]);
    markCustom();
  };

  const onNodeDown = (i: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!svgRef.current) return;
    const p = svgPoint(svgRef.current, e.clientX, e.clientY);
    drag.current = { i, x0: p[0], y0: p[1], moved: false };
    svgRef.current.setPointerCapture?.(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !svgRef.current) return;
    const p = svgPoint(svgRef.current, e.clientX, e.clientY);
    if (!d.moved && Math.hypot(p[0] - d.x0, p[1] - d.y0) < 4) return;
    d.moved = true;
    setNodes((ns) => ns.map((q, j) => (j === d.i ? clampPt(p) : q)));
  };

  const clickNode = (i: number) => {
    if (sel === null) setSel(i);
    else if (sel === i) setSel(null);
    else {
      toggleEdge(sel, i);
      setSel(null);
    }
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) markCustom();
    else clickNode(d.i);
  };

  // aristas resaltadas por el paseo señalado: posición en el paseo
  const walkSteps: { u: number; v: number; t: number }[] = shownWalk ? shownWalk.slice(1).map((v, t) => ({ u: shownWalk[t], v, t: t + 1 })) : [];
  const hasReverse = (u: number, v: number) => directed && edges.some(([a, b]) => a === v && b === u);

  const edgeEls = edges.map(([u, v], id) => {
    if (!nodes[u] || !nodes[v]) return null;
    const bend = hasReverse(u, v) ? 16 : 0;
    const geo = edgeGeom(nodes[u], nodes[v], R + 1, R + (directed ? 3 : 1), bend);
    return (
      <g key={`e${id}`}>
        <path d={geo.d} fill="none" stroke="var(--ink-3)" strokeWidth={1.8} />
        {directed && <polygon points={arrowHead(geo.tip, geo.dir, 9)} fill="var(--ink-3)" />}
        <path
          d={geo.d}
          fill="none"
          stroke="transparent"
          strokeWidth={14}
          style={{ cursor: 'pointer' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            setEdges((es) => es.filter((_, j) => j !== id));
            markCustom();
          }}
        >
          <title>{`Quitar la arista ${vname(u)}${directed ? '→' : '-'}${vname(v)}`}</title>
        </path>
      </g>
    );
  });

  // el paseo: cada paso, con su número; los pasos repetidos por la misma arista se separan
  const seenCount = new Map<string, number>();
  const walkEls = walkSteps.map(({ u, v, t }) => {
    const key = directed ? `${u}>${v}` : `${Math.min(u, v)}-${Math.max(u, v)}`;
    const c = seenCount.get(key) ?? 0;
    seenCount.set(key, c + 1);
    const bend = hasReverse(u, v) ? 16 : 0;
    const geo = edgeGeom(nodes[u], nodes[v], R + 1, R + 4, bend);
    const dx = nodes[v][0] - nodes[u][0];
    const dy = nodes[v][1] - nodes[u][1];
    const L = Math.hypot(dx, dy) || 1;
    // etiqueta a un lado de la arista; si se repite, más lejos
    const side = (13 + c * 17) * fs;
    const lab: Pt = [r2(geo.mid[0] - (dy / L) * side), r2(geo.mid[1] + (dx / L) * side)];
    return (
      <g key={`w${t}`} style={{ pointerEvents: 'none' }}>
        <path d={geo.d} fill="none" stroke="var(--viz-5)" strokeWidth={4} opacity={0.85} strokeLinecap="round" />
        <polygon points={arrowHead(geo.tip, geo.dir, 11)} fill="var(--viz-5)" />
        <circle cx={lab[0]} cy={lab[1]} r={r2(8.5 * fs)} fill="var(--viz-5)" />
        <text x={lab[0]} y={r2(lab[1] + 3.8 * fs)} textAnchor="middle" style={{ font: `700 ${r2(11 * fs)}px var(--font-sans)`, fill: 'var(--bg)' }}>
          {t}
        </text>
      </g>
    );
  });

  const nodeEls = nodes.map((p, i) => {
    const c = COMP_COLORS[comp[i] % COMP_COLORS.length];
    const isSel = sel === i;
    const isEnd = validCell && (validCell[0] === i || validCell[1] === i);
    return (
      <g
        key={`n${i}`}
        onPointerDown={onNodeDown(i)}
        style={{ cursor: 'pointer' }}
        tabIndex={0}
        role="button"
        aria-label={`${en ? 'vertex' : 'vértice'} ${vname(i)}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            clickNode(i);
          }
        }}
      >
        {isEnd && <circle cx={p[0]} cy={p[1]} r={R + 5} fill="none" stroke="var(--viz-5)" strokeWidth={2} strokeDasharray={validCell && validCell[0] === i ? undefined : '3 3'} />}
        <circle cx={p[0]} cy={p[1]} r={R} fill="var(--viz-surface)" stroke={isSel ? 'var(--accent)' : c} strokeWidth={isSel ? 3.5 : 2.5} />
        <circle cx={p[0]} cy={p[1]} r={R - 1.5} fill={c} opacity={0.2} />
        <text x={p[0]} y={r2(p[1] + 5 * fs)} textAnchor="middle" style={{ font: `650 ${r2(14 * fs)}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
          {vname(i)}
        </text>
      </g>
    );
  });

  const cellSize = n > 6 ? 34 : 38;
  const hdr: CSSProperties = { font: '600 11px var(--font-sans)', color: 'var(--ink-3)', display: 'flex', alignItems: 'center', justifyContent: 'center' };

  const matrix = (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
        <RichText text={en ? `Matrix $\\mat{A}^{${k}}$: entry $(i, j)$ counts walks of length ${k}` : `Matriz $\\mat{A}^{${k}}$: la entrada $(i, j)$ cuenta paseos de longitud ${k}`} />
      </div>
      {n === 0 ? (
        <div style={{ font: '0.85rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'Select the background to add vertices.' : 'Añade vértices pulsando el fondo.'}</div>
      ) : (
        <div
          role="grid"
          aria-label={en ? `Matrix A to the power ${k}` : `Matriz A elevada a ${k}`}
          style={{ display: 'grid', gridTemplateColumns: `20px repeat(${n}, minmax(${cellSize - 8}px, ${cellSize}px))`, gap: 2, maxWidth: '100%', overflowX: 'auto' }}
          onPointerLeave={() => undefined}
        >
          <span />
          {Array.from({ length: n }, (_, j) => (
            <span key={`h${j}`} style={hdr}>
              {vname(j)}
            </span>
          ))}
          {Ak.map((row, i) => [
            <span key={`r${i}`} style={hdr}>
              {vname(i)}
            </span>,
            ...row.map((x, j) => {
              const on = validCell && validCell[0] === i && validCell[1] === j;
              return (
                <button
                  key={`c${i}-${j}`}
                  type="button"
                  onPointerEnter={() => {
                    setCell([i, j]);
                    setWalkIdx(0);
                  }}
                  onFocus={() => {
                    setCell([i, j]);
                    setWalkIdx(0);
                  }}
                  onClick={() => {
                    setCell([i, j]);
                    setWalkIdx(0);
                  }}
                  aria-label={`${en ? 'entry' : 'entrada'} ${vname(i)}, ${vname(j)}: ${x}`}
                  style={{
                    height: 26,
                    padding: 0,
                    borderRadius: 4,
                    border: on ? '2px solid var(--viz-5)' : '1px solid var(--line)',
                    background: i === j ? 'var(--surface-2, var(--viz-surface))' : 'var(--viz-surface)',
                    color: x ? 'var(--ink)' : 'var(--ink-3)',
                    font: `${x ? 650 : 400} ${x > 999 ? 10 : 12}px var(--font-mono)`,
                    cursor: 'pointer',
                    fontVariantNumeric: 'tabular-nums',
                    opacity: x ? 1 : 0.6,
                  }}
                >
                  {x}
                </button>
              );
            }),
          ])}
        </div>
      )}
    </div>
  );

  const walkList = (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
        {validCell ? (
          <RichText text={en ? `$(\\mat{A}^{${k}})_{${vname(validCell[0])}${vname(validCell[1])}} = ${total}$: ${total === 1 ? 'one walk' : `${total} walks`} from ${vname(validCell[0])} to ${vname(validCell[1])}` : `$(\\mat{A}^{${k}})_{${vname(validCell[0])}${vname(validCell[1])}} = ${total}$: ${total === 1 ? 'un paseo' : `${total} paseos`} de ${vname(validCell[0])} a ${vname(validCell[1])}`} />
        ) : (
          en ? 'Hover over a matrix entry' : 'Pasa el ratón por una entrada de la matriz'
        )}
      </div>
      {validCell && total === 0 && <div style={{ font: '0.84rem var(--font-sans)', color: 'var(--ink-3)' }}>{en ? `None: no walk takes exactly ${k} steps.` : `Ninguno: no se puede ir en exactamente ${k} pasos.`}</div>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
        {walks.map((w, t) => (
          <li key={t}>
            <button
              type="button"
              onPointerEnter={() => setWalkIdx(t)}
              onFocus={() => setWalkIdx(t)}
              onClick={() => setWalkIdx(t)}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '1px 6px',
                borderRadius: 4,
                border: 0,
                background: t === Math.min(walkIdx, walks.length - 1) ? 'var(--accent-soft)' : 'transparent',
                color: 'var(--ink)',
                font: '0.84rem var(--font-mono)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {w.map(vname).join(' → ')}
              <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: '0.74rem' }}> ({en ? ({ 'paseo vacío': 'empty walk', 'repite vértices': 'repeated vertices', camino: 'path', ciclo: 'cycle', 'ida y vuelta': 'there and back' } as Record<string, string>)[walkKind(w, directed)] ?? walkKind(w, directed) : walkKind(w, directed)})</span>
            </button>
          </li>
        ))}
      </ul>
      {total > walks.length && <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>{en ? `and ${total - walks.length} more` : `y ${total - walks.length} más`}</div>}
    </div>
  );

  const seq = (arr: number[]) => `(${[...arr].sort((a, b) => b - a).join(',')})`;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        loadPreset('dos');
        setK(2);
      }}
      hint={en ? 'Select the background to add a vertex; select two vertices to add or remove an edge; select an edge to delete it; drag vertices to move them.' : 'Pulsa el fondo para añadir un vértice; pulsa un vértice y después otro para poner o quitar la arista; pulsa una arista para borrarla; arrastra los vértices para recolocarlos.'}
      controls={
        <>
          <Select
            label={en ? 'Starting graph' : 'Grafo de partida'}
            value={preset}
            options={[...(Object.keys(PRESETS) as PKey[]).map((key) => ({ value: key, label: en ? ({ dos: 'Two components', casa: 'House (square with roof)', k4: 'Complete K4', dir: 'Digraph with three strong components', vacio: 'Empty' } as const)[key] : PRESETS[key].label })), ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Your drawing' : 'Dibujado por ti' }] : [])]}
            onChange={(key) => {
              if (key !== 'custom') loadPreset(key);
            }}
          />
          <Toggle label={en ? 'Directed' : 'Dirigido'} checked={directed} onChange={setDir} />
          <Slider label={en ? 'Walk length $k$' : 'Longitud $k$ de los paseos'} value={k} min={1} max={KMAX} step={1} onChange={(v) => setK(v)} format={(v) => String(v)} color="var(--viz-5)" />
          <ControlGroup>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <Button onClick={() => sel !== null && removeVertex(sel)} disabled={sel === null}>
                {sel === null ? (en ? 'Delete vertex' : 'Borrar vértice') : `${en ? 'Delete vertex' : 'Borrar vértice'} ${vname(sel)}`}
              </Button>
              <Button
                onClick={() => {
                  setEdges([]);
                  setCell(null);
                  markCustom();
                }}
                disabled={!m}
              >
                {en ? 'Remove edges' : 'Quitar aristas'}
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Vertices and edges' : 'Vértices y aristas'} value={`n = ${n},  m = ${m}`} />
          {directed ? (
            <>
              <Readout label={en ? 'Outdegrees' : 'Grados de salida'} value={seq(outDeg)} />
              <Readout label={en ? 'Indegrees' : 'Grados de entrada'} value={seq(inDeg)} />
              <Readout label="$\sum d^+ = \sum d^- = m$" value={`${degSum} = ${inDeg.reduce((a, b) => a + b, 0)} = ${m}`} emphasis />
              <Readout label={en ? 'Weak · strong components' : 'Componentes débiles · fuertes'} value={`${nWeak} · ${nComp}`} />
            </>
          ) : (
            <>
              <Readout label={en ? 'Degree sequence' : 'Secuencia de grados'} value={seq(outDeg)} />
              <Readout label={en ? 'Degree sum' : 'Suma de grados'} value={`${degSum} = 2 · ${m}`} emphasis />
              <Readout label={en ? 'Odd-degree vertices' : 'Vértices de grado impar'} value={`${odd}`} />
              <Readout label={en ? 'Connected components' : 'Componentes conexas'} value={String(nComp)} />
              <Readout label={en ? 'Triangles, $\\tr(\\mat{A}^3)/6$' : 'Triángulos, $\\tr(\\mat{A}^3)/6$'} value={`${tr3} / 6 = ${tr3 / 6}`} />
            </>
          )}
          {sel !== null && (
            <Callout tone="info">
              <RichText text={en ? `Vertex ${vname(sel)} selected: select another to ${directed ? `add or remove the arc ${vname(sel)} → other` : 'add or remove the edge'}, or the background to cancel.` : `Vértice ${vname(sel)} seleccionado: pulsa otro para ${directed ? `poner o quitar el arco ${vname(sel)} → otro` : 'poner o quitar la arista'}, o el fondo para cancelar.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ display: 'block', maxHeight: 340, touchAction: 'none', userSelect: 'none', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--line)' }}
          onPointerDown={onBgDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)}
          role="img"
          aria-label={en ? 'Graph canvas: select the background to add vertices and two vertices to connect them' : 'Lienzo del grafo: pulsa el fondo para añadir vértices y dos vértices para unirlos'}
        >
          <rect data-bg="1" x={0} y={0} width={W} height={H} fill="transparent" />
          {edgeEls}
          {walkEls}
          {nodeEls}
          {n === 0 && (
            <text x={W / 2} y={H / 2} textAnchor="middle" style={{ font: '14px var(--font-sans)', fill: 'var(--ink-3)', pointerEvents: 'none' }}>
              {en ? 'Select here to add vertices' : 'Pulsa aquí para añadir vértices'}
            </text>
          )}
        </svg>
        <div style={{ margin: '0.35rem 0 0.6rem' }}>
          <Legend
            items={[
              { label: en ? (directed ? 'vertex color: its strongly connected component' : 'vertex color: its connected component') : directed ? 'color del vértice: su componente fuertemente conexa' : 'color del vértice: su componente conexa', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'selected walk (numbers give step order)' : 'paseo señalado (los números dan el orden de los pasos)', color: 'var(--viz-5)', kind: 'arrow' },
            ]}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, auto) minmax(0, 1fr)', gap: '0.75rem 1.25rem', alignItems: 'start' }}>
          {matrix}
          {walkList}
        </div>
        {!directed && n > 0 && (
          <div style={{ marginTop: '0.5rem', font: '0.8rem var(--font-sans)', color: 'var(--ink-3)' }}>
            <Tex>{String.raw`\textstyle\sum_v \deg v = 2m`}</Tex> {en ? 'always holds, so the number of odd-degree vertices is even.' : 'vale siempre; por eso el número de vértices de grado impar es par.'}
          </div>
        )}
      </div>
    </Widget>
  );
}
