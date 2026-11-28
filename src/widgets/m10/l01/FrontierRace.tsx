import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Select, Segmented, Slider, Button, Readout, Legend, Callout, RichText, useAnimationFrame, useWidth, useNarrow, r2, fmtCount, VIZ } from '@/widgets/kit';
import { parseGrid, bfsDfs, ucs, iddfs, xy, FREE, WALL, MUD, MUD_COST, type Grid, type Trace, type IdTrace } from './lib';

/*
  Interactivo 1 de m10-l01: carrera de fronteras en una rejilla.
  Pregunta: ¿qué hace cada algoritmo ciego con el mismo problema, nodo a nodo?
  El lector dibuja muros y barro (coste 5) y mueve el inicio y la meta. Las cuatro búsquedas (BFS, DFS, coste
  uniforme, profundización iterativa) avanzan con el mismo reloj: un tic por nodo generado. Cada panel muestra los
  expandidos, la frontera, el camino final y sus contadores (generados, memoria pico, pasos y coste).
  Descubre: DFS devuelve caminos absurdos, BFS ignora el barro, coste uniforme no, e IDDFS repite trabajo con una
  memoria mínima (y explota en una sala abierta, donde hay muchísimos caminos simples distintos).
*/

const PRESETS: Record<string, { label: string; rows: string[] }> = {
  maze: {
    label: 'Laberinto con barro',
    rows: [
      '.#.....#.....#...',
      '.#.#.#.#.###.###.',
      '...#.#...#.......',
      '##.#.#.###.###.#.',
      'S..#.#...........',
      '.#.#.#.#.########',
      '.#.#.....#......G',
      '.#.###.#.#.#####.',
      '.....#.#.......#.',
      '.###.#######.###.',
      '......~~~........',
    ],
  },
  perfect: {
    label: 'Laberinto sin ciclos',
    rows: [
      '.....#...........',
      '####.#.###.#####.',
      '...#.#.#...#...#.',
      '.###.###.###.#.#.',
      'S#...#...#.#.#.#.',
      '.#.###.###.#.#.#.',
      '...#...#...#.#..G',
      '.###.#####.#.####',
      '.#.....#...#.#...',
      '.#####.#.###.###.',
      '.......#.........',
    ],
  },
  open: {
    label: 'Sala abierta',
    rows: [
      '.................',
      '.................',
      '.......#.........',
      '.......#.........',
      '.......#.........',
      '.S.....#.......G.',
      '.......#.........',
      '.......#.........',
      '.................',
      '.................',
      '.................',
    ],
  },
};

type Tool = 'wall' | 'mud' | 'erase' | 'start' | 'goal';
const CAP = 120000;

const C = {
  wall: 'color-mix(in srgb, var(--ink-3) 60%, var(--viz-surface))',
  mud: `color-mix(in srgb, ${VIZ(4)} 50%, var(--viz-surface))`,
  exp: `color-mix(in srgb, ${VIZ(1)} 42%, var(--viz-surface))`,
  front: `color-mix(in srgb, ${VIZ(3)} 60%, var(--viz-surface))`,
  path: VIZ(5),
  dfsLine: VIZ(7),
};

interface PanelData {
  key: string;
  title: string;
  sub: string;
  kind: 'graph' | 'id';
  tr: Trace | IdTrace;
}

function center(g: Grid, i: number, cs: number): [number, number] {
  const [x, y] = xy(g, i);
  return [r2((x + 0.5) * cs), r2((y + 0.5) * cs)];
}

function polyline(g: Grid, cells: number[], cs: number) {
  return cells.map((c) => center(g, c, cs).join(',')).join(' ');
}

function Panel({ g, data, T, cs, onPaint, en }: { g: Grid; data: PanelData; T: number; cs: number; onPaint: (i: number, first: boolean) => void; en: boolean }) {
  const W = g.w * cs;
  const H = g.h * cs;
  const tr = data.tr;
  const t = Math.min(T, tr.total);
  const done = T >= tr.total;
  const dragging = useRef(false);

  // estado de cada casilla en el instante t
  const fill: (string | null)[] = new Array(g.w * g.h).fill(null);
  const opac: number[] = new Array(g.w * g.h).fill(1);
  let curPath: number[] = [];
  if (data.kind === 'graph') {
    const gt = tr as Trace;
    for (let i = 0; i < g.w * g.h; i++) {
      if (gt.exp[i] >= 0 && gt.exp[i] <= t) fill[i] = C.exp;
      else if (gt.gen[i] >= 0 && gt.gen[i] <= t) fill[i] = C.front;
    }
  } else {
    const it = tr as IdTrace;
    let k = 0;
    while (k + 1 < it.iterStart.length && it.iterStart[k + 1] <= t) k++;
    const visits = new Array(g.w * g.h).fill(0);
    const startNode = it.iterFirst[k];
    const endNode = k + 1 < it.iterFirst.length ? it.iterFirst[k + 1] : it.nodes.length;
    let last = -1;
    for (let n = startNode; n < endNode; n++) {
      const nd = it.nodes[n];
      if (nd.gen > t) break;
      visits[nd.cell]++;
      if (nd.exp >= 0 && nd.exp <= t) last = n;
    }
    let maxV = 1;
    for (const v of visits) maxV = Math.max(maxV, v);
    for (let i = 0; i < g.w * g.h; i++)
      if (visits[i]) {
        fill[i] = C.exp;
        opac[i] = r2(0.35 + 0.65 * (Math.log(1 + visits[i]) / Math.log(1 + maxV)));
      }
    if (!done && last >= 0) {
      for (let u = last; u >= 0; u = it.nodes[u].parent) curPath.push(it.nodes[u].cell);
      curPath = curPath.reverse();
    }
  }

  const memNow = tr.mem[Math.min(t, tr.mem.length - 1)];
  const expNow = tr.nexp[Math.min(t, tr.nexp.length - 1)];
  const iterNow = data.kind === 'id' ? (() => {
    const it = tr as IdTrace;
    let k = 0;
    while (k + 1 < it.iterStart.length && it.iterStart[k + 1] <= t) k++;
    return k;
  })() : -1;

  const cellAt = (e: RPointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * g.w);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * g.h);
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return -1;
    return y * g.w + x;
  };

  let status: string;
  if (!done) status = `${fmtCount(t)} ${en ? "generated · memory" : "generados · memoria"} ${fmtCount(memNow)}`;
  else if (tr.found) status = `${tr.path.length - 1} ${en ? "steps · cost" : "pasos · coste"} ${tr.cost}`;
  else if (tr.aborted) status = en ? `aborted: over ${fmtCount(CAP)} nodes` : `abortado: más de ${fmtCount(CAP)} nodos`;
  else status = (en ? "no solution" : "sin solución");

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', font: '600 0.8rem var(--font-sans)', color: 'var(--ink)', marginBottom: 2 }}>
        <span>{data.title}</span>
        <span style={{ fontWeight: 500, color: done && tr.found ? 'var(--ink)' : 'var(--ink-3)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{status}</span>
      </div>
      <svg
        width="100%"
        viewBox={`0 0 ${W} ${H}`}
        style={{ display: 'block', touchAction: 'none', cursor: 'crosshair', borderRadius: 4, background: 'var(--viz-surface)', outline: '1px solid var(--viz-grid)' }}
        role="img"
        aria-label={`${data.title}: ${status}`}
        onPointerDown={(e) => {
          const i = cellAt(e);
          if (i < 0) return;
          dragging.current = true;
          (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          onPaint(i, true);
        }}
        onPointerMove={(e) => {
          if (!dragging.current) return;
          const i = cellAt(e);
          if (i >= 0) onPaint(i, false);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {g.cells.map((c, i) => {
          const [x, y] = xy(g, i);
          const base = c === WALL ? C.wall : c === MUD ? C.mud : null;
          return (
            <g key={i}>
              {base && <rect x={r2(x * cs)} y={r2(y * cs)} width={cs} height={cs} fill={base} />}
              {/* en el barro, el estado se dibuja más pequeño para que el marco ámbar siga viéndose */}
              {c !== WALL && fill[i] && (() => {
                const ins = c === MUD ? Math.max(2, cs * 0.22) : 1;
                return <rect x={r2(x * cs + ins)} y={r2(y * cs + ins)} width={r2(cs - 2 * ins)} height={r2(cs - 2 * ins)} rx={2} fill={fill[i]!} opacity={opac[i]} />;
              })()}
            </g>
          );
        })}
        {/* rejilla tenue */}
        {Array.from({ length: g.w - 1 }, (_, k) => (
          <line key={`v${k}`} x1={(k + 1) * cs} x2={(k + 1) * cs} y1={0} y2={H} stroke="var(--viz-grid)" strokeWidth={0.6} />
        ))}
        {Array.from({ length: g.h - 1 }, (_, k) => (
          <line key={`h${k}`} y1={(k + 1) * cs} y2={(k + 1) * cs} x1={0} x2={W} stroke="var(--viz-grid)" strokeWidth={0.6} />
        ))}
        {curPath.length > 1 && <polyline points={polyline(g, curPath, cs)} fill="none" stroke={C.dfsLine} strokeWidth={Math.max(1.5, cs * 0.14)} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />}
        {done && tr.found && <polyline points={polyline(g, tr.path, cs)} fill="none" stroke={C.path} strokeWidth={Math.max(2, cs * 0.2)} strokeLinejoin="round" strokeLinecap="round" />}
        {(() => {
          const [sx, sy] = center(g, g.start, cs);
          const [gx, gy] = center(g, g.goal, cs);
          return (
            <>
              <circle cx={sx} cy={sy} r={r2(cs * 0.32)} fill="var(--ink)" />
              <circle cx={gx} cy={gy} r={r2(cs * 0.3)} fill="var(--viz-surface)" stroke={VIZ(8)} strokeWidth={Math.max(1.5, cs * 0.14)} />
            </>
          );
        })()}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.75rem', font: '400 0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
        <span>gen. {fmtCount(t)}{done ? '' : ` / ${tr.total >= CAP ? '≥' : ''}${fmtCount(tr.total)}`}</span>
        <span>exp. {fmtCount(expNow)}</span>
        <span>{en ? "peak mem." : "mem. pico"} {fmtCount(tr.peak)}</span>
        {iterNow >= 0 && <span>{en ? "limit" : "límite"} {iterNow}</span>}
      </div>
    </div>
  );
}

export default function FrontierRace({locale = 'es'}: {locale?: 'es' | 'en'} = {}) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('maze');
  const [grid, setGrid] = useState<Grid>(() => parseGrid(PRESETS.maze.rows));
  const [tool, setTool] = useState<Tool>('wall');
  const [p, setP] = useState(1); // posición del reloj en escala logarítmica
  const [playing, setPlaying] = useState(false);
  const paintVal = useRef<number>(WALL);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);
  const narrow = useNarrow();

  const panels: PanelData[] = useMemo(() => {
    const b = bfsDfs(grid, false);
    const d = bfsDfs(grid, true);
    const u = ucs(grid);
    const i = iddfs(grid, CAP);
    return [
      { key: 'bfs', title: (en ? "Breadth-first (BFS)" : "Anchura (BFS)"), sub: (en ? "FIFO queue" : "cola FIFO"), kind: 'graph', tr: b },
      { key: 'ucs', title: (en ? "Uniform-cost" : "Coste uniforme"), sub: (en ? "heap by g" : "montículo por g"), kind: 'graph', tr: u },
      { key: 'dfs', title: (en ? "Depth-first (DFS)" : "Profundidad (DFS)"), sub: (en ? "LIFO stack" : "pila LIFO"), kind: 'graph', tr: d },
      { key: 'id', title: (en ? "Iterative deepening" : "Profundización iterativa"), sub: (en ? "tree, no explored set" : "árbol, sin explorados"), kind: 'id', tr: i },
    ];
  }, [grid, en]);

  const Tmax = Math.max(...panels.map((x) => x.tr.total));
  const T = Math.round(Math.pow(Tmax + 1, p) - 1);

  useAnimationFrame(
    (_t, dt) => {
      const np = p + Math.min(dt, 0.05) / 9;
      if (np >= 1) {
        setP(1);
        setPlaying(false);
      } else setP(np);
    },
    playing,
  );

  const edit = (fn: (g: Grid) => Grid) => {
    setGrid((g) => fn(g));
    setPlaying(false);
    setP(1);
  };

  const onPaint = (i: number, first: boolean) => {
    if (tool === 'start' || tool === 'goal') {
      if (!first) return;
      edit((g) => {
        if (g.cells[i] === WALL) return g;
        if (tool === 'start' && i !== g.goal) return { ...g, start: i };
        if (tool === 'goal' && i !== g.start) return { ...g, goal: i };
        return g;
      });
      return;
    }
    if (i === grid.start || i === grid.goal) return;
    if (first) {
      const want = tool === 'wall' ? WALL : tool === 'mud' ? MUD : FREE;
      // un clic sobre una casilla que ya tiene ese terreno la borra
      paintVal.current = grid.cells[i] === want && want !== FREE ? FREE : want;
    }
    const v = paintVal.current;
    if (grid.cells[i] === v) return;
    edit((g) => {
      const cells = g.cells.slice();
      cells[i] = v;
      return { ...g, cells };
    });
  };

  const load = (k: string) => {
    setPreset(k);
    setGrid(parseGrid(PRESETS[k].rows));
    setPlaying(false);
    setP(1);
  };

  const cols = 2;
  const gap = narrow ? 8 : 14;
  const panelW = (width - gap * (cols - 1)) / cols;
  const cs = Math.max(6, Math.floor(panelW / grid.w));

  const [bT, uT, dT, iT] = panels.map((x) => x.tr);
  const callout = (() => {
    if (p < 1) return null;
    const parts: string[] = [];
    if (bT.found && uT.found && bT.cost > uT.cost)
      parts.push(en ? `BFS finds the fewest-step path (${bT.path.length - 1}) but costs ${bT.cost}; uniform-cost takes ${uT.path.length - 1} steps and costs ${uT.cost}.` : `BFS encuentra el camino con menos pasos (${bT.path.length - 1}) pero cuesta ${bT.cost}; coste uniforme da ${uT.path.length - 1} pasos y coste ${uT.cost}.`);
    if (dT.found && bT.found && dT.path.length > bT.path.length) parts.push(en ? `DFS returns ${dT.path.length - 1} steps where ${bT.path.length - 1} would suffice.` : `DFS devuelve ${dT.path.length - 1} pasos donde bastaban ${bT.path.length - 1}.`);
    if (iT.found) parts.push(en ? `IDDFS generates ${fmtCount(iT.total)} nodes (${(iT.total / bT.total).toFixed(1)} times BFS) with peak memory ${iT.peak} versus ${bT.peak}.` : `IDDFS genera ${fmtCount(iT.total)} nodos (${(iT.total / bT.total).toFixed(1)} veces los de BFS) con una memoria pico de ${iT.peak} frente a ${bT.peak}.`);
    if ((iT as IdTrace).aborted) parts.push(en ? `IDDFS exceeds ${fmtCount(CAP)} nodes without reaching the goal: without an explored set, each distinct simple path is a distinct node.` : `IDDFS supera ${fmtCount(CAP)} nodos sin llegar: sin conjunto de explorados, cada camino simple distinto es un nodo distinto.`);
    if (!bT.found) parts.push((en ? "The goal is unreachable." : "La meta es inalcanzable."));
    return parts.join(' ');
  })();

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => load('maze')}
      hint={en ? "Paint walls or mud (cost 5) by dragging on any panel, move the start and goal, and press “Race”." : "Pinta muros o barro (coste 5) arrastrando sobre cualquier panel, mueve el inicio y la meta, y pulsa «Carrera»."}
      controls={
        <>
          <Select label={en ? "Map" : "Mapa"} value={preset} options={Object.keys(PRESETS).map((k) => ({ value: k, label: en ? ({maze:'Maze with mud',perfect:'Acyclic maze',open:'Open room'} as Record<string,string>)[k] : PRESETS[k].label }))} onChange={load} />
          <Segmented
            label={en ? "Tool" : "Herramienta"}
            value={tool}
            onChange={setTool}
            options={[
              { value: 'wall', label: (en ? "Wall" : "Muro") },
              { value: 'mud', label: (en ? "Mud" : "Barro") },
              { value: 'erase', label: (en ? "Erase" : "Borrar") },
              { value: 'start', label: (en ? "Start" : "Inicio") },
              { value: 'goal', label: (en ? "Goal" : "Meta") },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (p >= 1) setP(0);
                setPlaying(!playing);
              }}
            >
              {playing ? (en ? "Pause" : "Pausa") : (en ? "Race" : "Carrera")}
            </Button>
          </div>
          <Slider label={en ? "Clock (logarithmic scale)" : "Reloj (escala logarítmica)"} value={p} min={0} max={1} step={0.001} onChange={(v) => { setPlaying(false); setP(v); }} format={() => `${fmtCount(T)} ${en ? "nodes" : "nodos"}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Nodes generated by each search" : "Nodos generados por cada búsqueda"} value={fmtCount(T)} emphasis />
          <Readout label={`${en ? "Optimal cost (mud" : "Coste óptimo (barro"} = ${MUD_COST})`} value={uT.found ? String(uT.cost) : '−'} />
          {callout && (
            <Callout tone="info">
              <RichText text={callout} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap, width: '100%' } as CSSProperties}>
        {panels.map((d) => (
          <Panel en={en} key={d.key} g={grid} data={d} T={T} cs={cs} onPaint={onPaint} />
        ))}
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: (en ? "expanded (in IDDFS, darker for more visits in the iteration)" : "expandido (en IDDFS, más intenso cuantas más visitas en la iteración)"), color: C.exp, kind: 'area' },
            { label: (en ? "frontier" : "frontera"), color: C.front, kind: 'area' },
            { label: (en ? "returned path" : "camino devuelto"), color: C.path, kind: 'line' },
            { label: (en ? "current IDDFS branch" : "rama actual de IDDFS"), color: C.dfsLine, kind: 'line' },
            { label: `${en ? "mud, cost" : "barro, coste"} ${MUD_COST}`, color: C.mud, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
