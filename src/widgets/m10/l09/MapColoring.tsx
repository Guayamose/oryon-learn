import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Delaunay } from 'd3';
import { Widget, Segmented, Toggle, Slider, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, rng, r2, VIZ } from '@/widgets/kit';
import { neqCSP, solve, type VarSel, type Inference, type TreeNode } from './lib';

/*
  Interactivo 2 de m10-l09: coloreado de mapas con heurísticas.
  Pregunta: ¿cuánto cambian MRV, grado y LCV el árbol que recorre el backtracking?
  Dos mapas: el de Australia de AIMA (con un orden fijo de variables elegido para que el backtracking simple falle)
  y un mapa aleatorio de regiones de Voronoi numeradas al azar (el orden fijo es el de los números, que salta de
  una punta a otra del mapa y hace que el backtracking simple se atasque). El lector activa MRV, el desempate por grado, LCV y la inferencia
  (ninguna, comprobación hacia delante o MAC) y ve, paso a paso, el mapa con la asignación parcial y el árbol de
  búsqueda que se va formando, con contadores de nodos y retrocesos.
  Datos: búsqueda real con el solver de lib.ts (las mismas reglas que las celdas de la lección).
*/

// mismo orden de valores que las celdas de la lección (sorted de las cadenas: azul < rojo < verde)
const COLORS = [VIZ(1), VIZ(8), VIZ(6), VIZ(4)];
const COLOR_NAMES = ['azul', 'rojo', 'verde', 'amarillo'];
const TREE_CAP = 400;
const MAX_NODES = 100000;

interface MapData {
  names: string[];
  polys: [number, number][][];
  label: [number, number][];
  edges: [number, number][];
  w: number;
  h: number;
}

/* Australia (esquema): orden fijo WA, NSW, NT, Q, V, SA, T */
const AUS: MapData = (() => {
  const names = ['WA', 'NSW', 'NT', 'Q', 'V', 'SA', 'T'];
  const polys: [number, number][][] = [
    [[12, 45], [110, 22], [110, 200], [40, 198], [12, 160]],
    [[215, 135], [296, 135], [290, 170], [275, 192], [215, 190]],
    [[110, 22], [185, 15], [185, 110], [110, 110]],
    [[185, 15], [230, 8], [250, 50], [292, 100], [296, 135], [215, 135], [185, 135], [185, 110]],
    [[215, 190], [275, 192], [255, 212], [215, 208]],
    [[110, 110], [185, 110], [185, 135], [215, 135], [215, 208], [180, 192], [150, 206], [110, 200]],
    [[238, 224], [262, 224], [256, 240], [244, 240]],
  ];
  const label: [number, number][] = [[60, 120], [255, 162], [148, 64], [238, 88], [242, 201], [160, 158], [250, 233]];
  const idx = (s: string) => names.indexOf(s);
  const E = [['WA', 'NT'], ['WA', 'SA'], ['NT', 'SA'], ['NT', 'Q'], ['SA', 'Q'], ['SA', 'NSW'], ['SA', 'V'], ['Q', 'NSW'], ['NSW', 'V']];
  return { names, polys, label, edges: E.map(([a, b]) => [idx(a), idx(b)] as [number, number]), w: 305, h: 248 };
})();

function randomMap(n: number, seed: number): MapData {
  const w = 300;
  const h = 210;
  const R = rng(seed);
  const pts: [number, number][] = [];
  const dmin = 0.62 * Math.sqrt((w * h) / n);
  let tries = 0;
  while (pts.length < n && tries < 20000) {
    tries++;
    const p: [number, number] = [6 + R.uniform() * (w - 12), 6 + R.uniform() * (h - 12)];
    if (pts.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= dmin)) pts.push(p);
  }
  // las regiones quedan numeradas en el orden en que se generaron, es decir, al azar: ese es el orden fijo
  const vor = Delaunay.from(pts).voronoi([0, 0, w, h]);
  const polys = pts.map((_, i) => (vor.cellPolygon(i) as [number, number][]).map(([x, y]) => [r2(x), r2(y)] as [number, number]));
  const edges: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) for (const j of vor.neighbors(i)) if (j > i) edges.push([i, j]);
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { names: pts.map((_, i) => String(i + 1)), polys, label: pts.map(([x, y]) => [r2(x), r2(y)]), edges, w, h };
}

/** Posiciones del árbol: hojas en orden DFS, nodos internos centrados sobre sus hijos. */
function layoutTree(tree: TreeNode[]) {
  const kids: number[][] = tree.map(() => []);
  const roots: number[] = [];
  tree.forEach((t, i) => (t.parent >= 0 ? kids[t.parent].push(i) : roots.push(i)));
  const xs = new Array<number>(tree.length).fill(0);
  let slot = 0;
  const rec = (i: number) => {
    if (!kids[i].length) {
      xs[i] = slot++;
      return;
    }
    for (const k of kids[i]) rec(k);
    xs[i] = (xs[kids[i][0]] + xs[kids[i][kids[i].length - 1]]) / 2;
  };
  for (const r of roots) rec(r);
  return { xs, slots: Math.max(1, slot), roots };
}

export default function MapColoring({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const colorName = (i: number) => tr(COLOR_NAMES[i], ['blue', 'red', 'green', 'yellow'][i]);
  const globalsEn: Record<string, string> = {};
  const [which, setWhich] = useState<'aus' | 'rand'>('aus');
  const [nReg, setNReg] = useState(30);
  const [seed, setSeed] = useState(1);
  const [k, setK] = useState<'3' | '4'>('3');
  const [mrv, setMrv] = useState(false);
  const [deg, setDeg] = useState(false);
  const [lcv, setLcv] = useState(false);
  const [inf, setInf] = useState<Inference>('none');
  const [ref, width] = useWidth<HTMLDivElement>(680, 300);
  const narrow = useNarrow();

  const map = useMemo(() => (which === 'aus' ? AUS : randomMap(nReg, seed)), [which, nReg, seed]);
  const nCol = Number(k);
  const csp = useMemo(() => neqCSP(map.names.length, Array(map.names.length).fill((1 << nCol) - 1), map.edges), [map, nCol]);
  const select: VarSel = mrv ? (deg ? 'mrvdeg' : 'mrv') : 'static';
  const res = useMemo(() => solve(csp, { select, lcv: lcv && inf !== 'none', inf, maxNodes: MAX_NODES, treeCap: TREE_CAP }), [csp, select, lcv, inf]);
  const base = useMemo(() => solve(csp, { select: 'static', lcv: false, inf, maxNodes: MAX_NODES }), [csp, inf]);
  const all3 = useMemo(() => solve(csp, { select: 'mrvdeg', lcv: inf !== 'none', inf, maxNodes: MAX_NODES }), [csp, inf]);

  const tree = res.tree;
  const total = Math.max(1, tree.length);
  const st = useStepper(total, { interval: 420, startAtEnd: true });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(total - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res]);
  const step = Math.min(st.step, total - 1);
  const lay = useMemo(() => layoutTree(tree), [tree]);

  // asignación del camino raíz → nodo actual
  const pathSet = new Set<number>();
  const color = new Array<number>(map.names.length).fill(-1);
  if (tree.length) {
    for (let i = step; i >= 0; i = tree[i].parent) {
      pathSet.add(i);
      color[tree[i].x] = tree[i].a;
    }
  }
  const curNode = tree[step];
  const atEnd = step === total - 1;
  const showSolution = atEnd && res.status === 'sol';
  const finalColor = showSolution ? res.assignment : color;

  // geometría
  const W = Math.max(280, width);
  const twoCol = !narrow && W >= 560;
  const mapW = twoCol ? r2(W * 0.44) : W;
  const sc = mapW / map.w;
  const mapH = r2(map.h * sc);
  const treeW = twoCol ? r2(W - mapW - 16) : W;
  const maxDepth = tree.reduce((m, t) => Math.max(m, t.depth), 0);
  const gap = Math.max(6, Math.min(26, 250 / (maxDepth + 1)));
  const treeH = r2(gap * (maxDepth + 1) + 24);
  const TX = (i: number) => r2(8 + ((lay.xs[i] + 0.5) / lay.slots) * (treeW - 16));
  const TY = (d: number) => r2(14 + (d + 1) * gap);
  const rootX = lay.roots.length ? r2((TX(lay.roots[0]) + TX(lay.roots[lay.roots.length - 1])) / 2) : r2(treeW / 2);
  const nodeR = Math.max(2, Math.min(6, (treeW / lay.slots) * 0.38, gap * 0.32));

  const regions: ReactElement[] = map.polys.map((poly, i) => {
    const c = finalColor[i];
    const isCur = !showSolution && curNode && curNode.x === i;
    return (
      <polygon
        key={i}
        points={poly.map(([x, y]) => `${r2(x * sc)},${r2(y * sc)}`).join(' ')}
        fill={c >= 0 ? `color-mix(in srgb, ${COLORS[c]} 62%, var(--viz-surface))` : 'var(--viz-surface)'}
        stroke={isCur ? 'var(--accent)' : 'var(--ink-2)'}
        strokeWidth={isCur ? 2.6 : 1}
        strokeLinejoin="round"
      />
    );
  });
  const labels = map.label.map(([x, y], i) => (
    <text key={i} x={r2(x * sc)} y={r2(y * sc + 4)} textAnchor="middle" style={{ font: `600 ${which === 'aus' ? 11 : narrow ? 8 : 9}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
      {map.names[i]}
    </text>
  ));

  const edges: ReactElement[] = [];
  const nodes: ReactElement[] = [];
  for (let i = 0; i <= step && i < tree.length; i++) {
    const t = tree[i];
    const px = t.parent >= 0 ? TX(t.parent) : rootX;
    const py = t.parent >= 0 ? TY(tree[t.parent].depth) : TY(-1);
    const onPath = pathSet.has(i);
    edges.push(<line key={`e${i}`} x1={px} y1={py} x2={TX(i)} y2={TY(t.depth)} stroke={onPath ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={onPath ? 1.8 : 0.8} opacity={t.fail && !onPath ? 0.55 : 0.9} />);
    nodes.push(
      <g key={`n${i}`}>
        <circle cx={TX(i)} cy={TY(t.depth)} r={nodeR} fill={COLORS[t.a]} opacity={t.fail && !onPath ? 0.45 : 1} stroke={i === step ? 'var(--accent)' : 'none'} strokeWidth={2} />
        {t.wipe && nodeR >= 3 && (
          <g stroke="var(--ink)" strokeWidth={1.2}>
            <line x1={r2(TX(i) - nodeR)} y1={r2(TY(t.depth) + nodeR + 1)} x2={r2(TX(i) + nodeR)} y2={r2(TY(t.depth) + 3 * nodeR + 1)} />
            <line x1={r2(TX(i) + nodeR)} y1={r2(TY(t.depth) + nodeR + 1)} x2={r2(TX(i) - nodeR)} y2={r2(TY(t.depth) + 3 * nodeR + 1)} />
          </g>
        )}
      </g>,
    );
  }

  const statusText = (r: ReturnType<typeof solve>) => (r.status === 'sol' ? (locale === 'en' ? `${r.nodes} nodes, ${r.backtracks} backtracks` : `${r.nodes} nodos, ${r.backtracks} retrocesos`) : r.status === 'unsat' ? (locale === 'en' ? `no solution (${r.nodes} nodes)` : `sin solución (${r.nodes} nodos)`) : (locale === 'en' ? `more than ${MAX_NODES.toLocaleString('es-ES')} nodes` : `más de ${MAX_NODES.toLocaleString('es-ES')} nodos`));
  const curText = curNode
    ? (locale === 'en' ? `Node ${step + 1}: ${map.names[curNode.x]} = ${colorName(curNode.a)} (depth ${curNode.depth + 1}).${curNode.wipe ? ' Inference empties a domain: backtrack immediately.' : curNode.fail ? ' No value of the following variables works: backtrack.' : ''}` : `Nodo ${step + 1}: ${map.names[curNode.x]} = ${colorName(curNode.a)} (profundidad ${curNode.depth + 1}).${curNode.wipe ? ' La inferencia vacía un dominio: se deshace al instante.' : curNode.fail ? ' Ningún valor de las variables siguientes funciona: se deshace.' : ''}`)
    : '';

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setWhich('aus');
        setNReg(30);
        setSeed(1);
        setK('3');
        setMrv(false);
        setDeg(false);
        setLcv(false);
        setInf('none');
      }}
      hint={tr("Activa las heurísticas una a una y compara los contadores; recorre el árbol con el reproductor.", "Enable heuristics one by one and compare counts; use the player to traverse the tree.")}
      controls={
        <>
          <Segmented<'aus' | 'rand'>
            label={tr("Mapa", "Map")}
            value={which}
            onChange={(w) => {
              setWhich(w);
              setK(w === 'aus' ? '3' : '4');
            }}
            options={[
              { value: 'aus', label: 'Australia' },
              { value: 'rand', label: tr("Al azar", "Random") },
            ]}
          />
          <Segmented<Inference>
            label={tr("Inferencia", "Inference")}
            value={inf}
            onChange={setInf}
            options={[
              { value: 'none', label: tr("Ninguna", "None") },
              { value: 'fc', label: tr("Hacia delante", "Forward checking") },
              { value: 'mac', label: 'MAC' },
            ]}
          />
          <Segmented<'3' | '4'>
            label={tr("Colores", "Colors")}
            value={k}
            onChange={setK}
            options={[
              { value: '3', label: '3' },
              { value: '4', label: '4' },
            ]}
          />
          <Toggle label={tr("MRV (variable con menos valores)", "MRV (variable with fewest values)")} checked={mrv} onChange={setMrv} />
          <Toggle label={tr("Grado (desempate de MRV)", "Degree (MRV tie-break)")} checked={deg && mrv} onChange={(v) => setDeg(v)} disabled={!mrv} />
          <Toggle label={tr("LCV (valor menos restrictivo)", "LCV (least constraining value)")} checked={lcv && inf !== 'none'} onChange={setLcv} disabled={inf === 'none'} />
          {which === 'rand' && <Slider label={tr("Regiones", "Regions")} value={nReg} min={10} max={40} step={1} onChange={(v) => setNReg(Math.round(v))} format={(v) => String(Math.round(v))} />}
          {which === 'rand' && (
            <div>
              <Button onClick={() => setSeed(seed + 1)}>{tr("Otro mapa", "Another map")}</Button>
            </div>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={tr("Esta configuración", "This configuration")} value={statusText(res)} emphasis />
          <Readout label={tr("Sin heurísticas (misma inferencia)", "Without heuristics (same inference)")} value={statusText(base)} />
          <Readout label={inf === 'none' ? tr("MRV y grado", "MRV and degree") : tr("MRV, grado y LCV", "MRV, degree and LCV")} value={statusText(all3)} />
          <Readout label={tr("Orden fijo de las variables", "Fixed variable order")} value={which === 'aus' ? 'WA, NSW, NT, Q, V, SA, T' : tr("1, 2, 3... (números al azar)", "1, 2, 3... (random numbers)")} />
          {curNode && (
            <Callout tone={curNode.fail ? 'warn' : 'info'}>
              <RichText text={curText} />
            </Callout>
          )}
          {tree.length >= TREE_CAP && <Callout tone="info">{(locale === 'en' ? `The drawn tree shows the first ${TREE_CAP} nodes; counts cover the full search.` : `El árbol dibujado muestra los primeros ${TREE_CAP} nodos; los contadores son de la búsqueda completa.`)}</Callout>}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ display: 'flex', flexDirection: twoCol ? 'row' : 'column', gap: 16, alignItems: 'flex-start' }}>
          <svg width={mapW} height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} style={{ display: 'block', flex: 'none' }} role="img" aria-label={tr("Mapa con la asignación parcial de colores", "Map with partial color assignment")}>
            {regions}
            {labels}
          </svg>
          <svg width={treeW} height={treeH} viewBox={`0 0 ${treeW} ${treeH}`} style={{ display: 'block', flex: 'none' }} role="img" aria-label={tr("Árbol de búsqueda del backtracking", "Backtracking search tree")}>
            <text x={4} y={11} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
              {tr(" árbol de búsqueda ", " search tree ")}</text>
            <circle cx={rootX} cy={TY(-1)} r={3} fill="var(--ink-2)" />
            {edges}
            {nodes}
          </svg>
        </div>
        <Player locale={locale} stepper={st} label={(s) => (locale === 'en' ? `node ${s + 1} of ${tree.length}${tree.length >= TREE_CAP ? '+' : ''}` : `nodo ${s + 1} de ${tree.length}${tree.length >= TREE_CAP ? '+' : ''}`)} />
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              ...COLORS.slice(0, nCol).map((c, i) => ({ label: colorName(i), color: c, kind: 'dot' as const })),
              { label: tr("camino actual", "current path"), color: 'var(--ink)', kind: 'line' },
              { label: tr("rama deshecha (atenuada)", "backtracked branch (faded)"), color: 'var(--ink-3)', kind: 'line' },
              { label: tr("× la inferencia vacía un dominio", "× inference empties a domain"), color: 'var(--ink)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
