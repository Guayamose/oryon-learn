import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Toggle, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { hopcroftKarpFrames, kuhnStats, ladderGraph, randomBGraph, toggleEdge, edgeCount, px, type BGraph, type HKFrame } from './lib';
import { useAnimatedPoints, type Pt } from './anim';

/*
  Interactivo 1 de m08-l22: fases de Hopcroft-Karp.
  Cada fase: BFS por capas desde todos los vértices libres de la izquierda (fotograma «capas»), DFS que encuentra un
  conjunto maximal de caminos aumentantes más cortos disjuntos («caminos») y su inversión simultánea («aumento»).
  Al terminar se muestra el recubrimiento de König que certifica el máximo. Vista bipartita o por capas, y edición
  de aristas con el ratón.
*/

type Preset = 'tres' | 'escalera' | 'imperfecto' | 'azar';
type View = 'bip' | 'capas';

const LEFT = 'abcdefgh';
const nameL = (u: number) => LEFT[u];
const nameR = (v: number) => String(v + 1);
// sin el aguamarina (aristas del grafo de capas) ni el rojo (recubrimiento), para no confundir los caminos con ellos
const PATH_COLORS = [VIZ(5), VIZ(7), VIZ(4), VIZ(2)];

function presetGraph(p: Preset, seed: number): BGraph {
  if (p === 'escalera') return ladderGraph(6);
  if (p === 'tres') return randomBGraph(7, 0.3, 387);
  if (p === 'imperfecto') return randomBGraph(7, 0.25, 270);
  return randomBGraph(7, 0.3, seed);
}

const pathText = (p: number[]) => p.map((x, k) => (k % 2 ? nameR(x) : nameL(x))).join('→');

function explain(f: HKFrame, total: number, edit: boolean, prevM: number, en = false): string {
  if (en) {
    if (edit) return 'Edit mode: click a left vertex and then a right vertex to add or remove that edge. The animation is recomputed when you leave edit mode.';
    const M = f.mL.filter((x) => x >= 0).length;
    if (f.kind === 'start') return `Empty matching. Each phase performs **one** BFS from all free left vertices simultaneously, followed by DFS to find a maximal set of disjoint **shortest** augmenting paths, which are flipped at once. This graph needs ${total} phases.`;
    if (f.kind === 'layers') return `Phase ${f.phase}: layered BFS. The ${f.mL.filter((x) => x < 0).length} free left vertices form layer 0; traversal moves right along free edges and back along matching edges. The first free right vertex appears in layer ${f.Lstar}, so the shortest augmenting paths have ${f.Lstar} edges. Only edges advancing exactly one layer are usable (colored).`;
    if (f.kind === 'paths') return `Phase ${f.phase}: DFS traverses the layered graph and finds ${f.paths.length} disjoint path(s) of length ${f.Lstar}: ${f.paths.map(pathText).join(', ')}. No more fit without sharing vertices: the set is maximal (not necessarily maximum).`;
    if (f.kind === 'augment') return `The ${f.paths.length} path(s) are flipped simultaneously: $|M|$ goes from ${prevM} to ${M}. Every augmenting path now has more than ${f.Lstar} edges: the minimum length strictly increases from one phase to the next.`;
    return `No free right vertex is reachable: there is no augmenting path and, by Berge's theorem, $M$ is maximum with $|M| = ${M}$. Vertices marked by red squares form a vertex cover of size ${M} (König): every edge touches one, so no matching can have more than ${M} edges.`;
  }
  if (edit) return 'Modo edición: pulsa un vértice de la izquierda y después uno de la derecha para añadir o quitar esa arista. La animación se recalcula al salir del modo edición.';
  const M = f.mL.filter((x) => x >= 0).length;
  if (f.kind === 'start')
    return `Emparejamiento vacío. Cada fase hace **una** BFS desde todos los vértices libres de la izquierda a la vez y después una DFS que encuentra un conjunto maximal de caminos aumentantes **más cortos** y disjuntos, que se invierten de golpe. Este grafo necesitará ${total} fases.`;
  if (f.kind === 'layers') {
    const free = f.mL.filter((x) => x < 0).length;
    return `Fase ${f.phase}: BFS por capas. Los ${free} vértices libres de la izquierda forman la capa 0; se avanza hacia la derecha por aristas libres y se vuelve por aristas del emparejamiento. El primer vértice libre de la derecha aparece en la capa ${f.Lstar}, así que los caminos aumentantes más cortos tienen ${f.Lstar} aristas. Solo sirven las aristas que avanzan exactamente una capa (en color).`;
  }
  if (f.kind === 'paths') {
    const list = f.paths.map(pathText).join(', ');
    return `Fase ${f.phase}: la DFS recorre el grafo de capas y encuentra ${f.paths.length === 1 ? 'un camino' : `${f.paths.length} caminos disjuntos`} de longitud ${f.Lstar}: ${list}. Ninguno más cabe sin compartir vértices: el conjunto es maximal (no necesariamente el mayor posible).`;
  }
  if (f.kind === 'augment')
    return `Se invierten ${f.paths.length === 1 ? 'el camino' : `los ${f.paths.length} caminos a la vez`}: $|M|$ pasa de ${prevM} a ${M}. Ahora todo camino aumentante tiene más de ${f.Lstar} aristas: la longitud mínima crece estrictamente de una fase a la siguiente.`;
  return `Ningún vértice libre de la derecha es alcanzable: no hay camino aumentante y, por el teorema de Berge, $M$ es máximo con $|M| = ${M}$. Los vértices con cuadrado rojo forman un recubrimiento por vértices de tamaño ${M} (König): toda arista toca uno, así que ningún emparejamiento puede tener más de ${M} aristas.`;
}

export default function HopcroftKarpPhases({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('tres');
  const [seed, setSeed] = useState(11);
  const [g, setG] = useState<BGraph>(() => presetGraph('tres', 11));
  const [view, setView] = useState<View>('capas');
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const frames = useMemo(() => hopcroftKarpFrames(g), [g]);
  const stepper = useStepper(frames.length, { interval: 1500 });
  const s = edit ? 0 : Math.min(stepper.step, frames.length - 1);
  const f = frames[s];
  const last = frames[frames.length - 1];
  const totalPhases = last.phase;
  const kuhn = useMemo(() => kuhnStats(g), [g]);
  const Mfinal = last.mL.filter((x) => x >= 0).length;
  const Mnow = f.mL.filter((x) => x >= 0).length;
  const prevM = s > 0 ? frames[s - 1].mL.filter((x) => x >= 0).length : 0;

  const load = (p: Preset, sd: number) => {
    setPreset(p);
    setSeed(sd);
    setG(presetGraph(p, sd));
    setSel(null);
    stepper.reset();
  };
  const reset = () => {
    setView('capas');
    setEdit(false);
    load('tres', 11);
  };

  // ---------- geometría ----------
  const n = Math.max(g.nL, g.nR);
  const rowH = narrow ? 38 : 44;
  const top = 40;
  const H = top + n * rowH + 12;
  const useLayers = view === 'capas' && !edit && (f.kind === 'layers' || f.kind === 'paths' || f.kind === 'augment');
  // en la vista por capas, con muchas capas, el radio se ajusta a la anchura de columna para que no se toquen
  const layerCols = f.Lstar + 1 + (f.layerL.some((l) => l < 0) || f.layerR.some((l) => l < 0) ? 1 : 0);
  const colWidth = (W - 2 * (narrow ? 14 : 22)) / Math.max(1, layerCols);
  const rad = useLayers ? Math.max(8, Math.min(narrow ? 11 : 13, px(colWidth / 2 - 3))) : narrow ? 11 : 13;

  const target: Pt[] = useMemo(() => {
    const pts: Pt[] = [];
    if (!useLayers) {
      const xL = px(W * (narrow ? 0.2 : 0.27));
      const xR = px(W * (narrow ? 0.8 : 0.73));
      for (let u = 0; u < g.nL; u++) pts.push([xL, px(top + (u + 0.5) * rowH + ((n - g.nL) * rowH) / 2)]);
      for (let v = 0; v < g.nR; v++) pts.push([xR, px(top + (v + 0.5) * rowH + ((n - g.nR) * rowH) / 2)]);
      return pts;
    }
    const K = f.Lstar + 1;
    const outL = f.layerL.map((l, u) => (l < 0 ? u : -1)).filter((u) => u >= 0);
    const outR = f.layerR.map((l, v) => (l < 0 ? v : -1)).filter((v) => v >= 0);
    const hasOut = outL.length + outR.length > 0;
    const cols = K + (hasOut ? 1 : 0);
    const m = narrow ? 14 : 22;
    const colW = (W - 2 * m) / cols;
    const colX = (k: number) => px(m + (k + 0.5) * colW);
    const members: Array<Array<[number, number]>> = Array.from({ length: cols }, () => []);
    for (let u = 0; u < g.nL; u++) if (f.layerL[u] >= 0) members[f.layerL[u]].push([0, u]);
    for (let v = 0; v < g.nR; v++) if (f.layerR[v] >= 0) members[f.layerR[v]].push([1, v]);
    if (hasOut) {
      outL.forEach((u) => members[K].push([0, u]));
      outR.forEach((v) => members[K].push([1, v]));
    }
    const pos: Pt[] = new Array(g.nL + g.nR);
    members.forEach((list, k) => {
      const step = list.length > n ? (n * rowH) / list.length : rowH;
      const off = (n * rowH - list.length * step) / 2;
      list.forEach(([side, idx], r) => {
        pos[side === 0 ? idx : g.nL + idx] = [colX(k), px(top + off + (r + 0.5) * step)];
      });
    });
    return pos;
  }, [useLayers, W, narrow, g, f, n, rowH]);
  const P = useAnimatedPoints(target);
  const pL = (u: number) => P[u];
  const pR = (v: number) => P[g.nL + v];

  // aristas del grafo de capas
  const isDag = (u: number, v: number) => {
    if (f.layerL[u] < 0 || f.layerR[v] < 0) return false;
    if (f.mL[u] === v) return f.layerL[u] === f.layerR[v] + 1;
    return f.layerR[v] === f.layerL[u] + 1;
  };
  const pathOf = new Map<string, number>();
  f.paths.forEach((p, k) => {
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = i % 2 === 0 ? [p[i], p[i + 1]] : [p[i + 1], p[i]];
      pathOf.set(`${a}-${b}`, k);
    }
  });
  const pathVertL = new Map<number, number>();
  const pathVertR = new Map<number, number>();
  f.paths.forEach((p, k) => p.forEach((x, i) => (i % 2 ? pathVertR.set(x, k) : pathVertL.set(x, k))));
  const showPaths = !edit && (f.kind === 'paths' || f.kind === 'augment');
  const showLayers = !edit && (f.kind === 'layers' || f.kind === 'paths');

  const clickL = (u: number) => {
    if (!edit) return;
    setSel(sel === u ? null : u);
  };
  const clickR = (v: number) => {
    if (!edit || sel === null) return;
    setG(toggleEdge(g, sel, v));
    setSel(null);
  };
  const setEditMode = (on: boolean) => {
    setEdit(on);
    setSel(null);
    if (on) stepper.reset();
  };

  const edges: ReactElement[] = [];
  const over: ReactElement[] = [];
  g.adj.forEach((list, u) =>
    list.forEach((v) => {
      const a = pL(u);
      const b = pR(v);
      if (!a || !b) return;
      const matched = f.mL[u] === v && !edit;
      const pk = showPaths ? pathOf.get(`${u}-${v}`) : undefined;
      const dag = showLayers && isDag(u, v);
      let stroke = 'var(--ink-3)';
      let width = 1.2;
      let opacity = useLayers ? 0.14 : 0.42;
      let dash: string | undefined;
      if (dag) {
        stroke = VIZ(3);
        width = 1.8;
        opacity = 0.9;
      }
      if (matched) {
        stroke = 'var(--ink)';
        width = 4;
        opacity = useLayers && !dag && pk === undefined ? 0.35 : 1;
      }
      if (pk !== undefined) {
        stroke = PATH_COLORS[pk % PATH_COLORS.length];
        width = matched ? 5 : 3.2;
        opacity = 1;
        if (f.kind === 'paths' && !matched) dash = '7 4';
      }
      const el = <line key={`e${u}-${v}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={stroke} strokeWidth={width} strokeOpacity={opacity} strokeDasharray={dash} strokeLinecap="round" />;
      if (pk !== undefined || matched || dag) over.push(el);
      else edges.push(el);
    }),
  );

  // cabeceras
  const headers: ReactElement[] = [];
  if (useLayers) {
    const K = f.Lstar + 1;
    const hasOut = f.layerL.some((l) => l < 0) || f.layerR.some((l) => l < 0);
    const cols = K + (hasOut ? 1 : 0);
    const m = narrow ? 14 : 22;
    const colW = (W - 2 * m) / cols;
    for (let k = 0; k < cols; k++) {
      const x = px(m + (k + 0.5) * colW);
      const label = k < K ? (narrow && cols > 6 ? String(k) : k === 0 ? (en ? 'layer 0' : 'capa 0') : String(k)) : narrow ? '·' : (en ? 'outside' : 'fuera');
      headers.push(
        <text key={`h${k}`} x={x} y={18} textAnchor="middle" style={{ font: `${k === f.Lstar ? 700 : 600} 11px var(--font-sans)`, fill: k === f.Lstar ? VIZ(5) : 'var(--ink-3)' }}>
          {label}
        </text>,
      );
    }
  } else {
    headers.push(
      <text key="hl" x={px(W * (narrow ? 0.2 : 0.27))} y={18} textAnchor="middle" style={{ font: '600 11.5px var(--font-sans)', fill: VIZ(1) }}>
        {en ? 'left' : 'izquierda'}
      </text>,
      <text key="hr" x={px(W * (narrow ? 0.8 : 0.73))} y={18} textAnchor="middle" style={{ font: '600 11.5px var(--font-sans)', fill: VIZ(2) }}>
        {en ? 'right' : 'derecha'}
      </text>,
    );
  }

  const vertex = (side: 0 | 1, i: number) => {
    const p = side === 0 ? pL(i) : pR(i);
    if (!p) return null;
    const col = side === 0 ? VIZ(1) : VIZ(2);
    const matched = !edit && (side === 0 ? f.mL[i] >= 0 : f.mL.includes(i));
    const layer = side === 0 ? f.layerL[i] : f.layerR[i];
    const faded = useLayers && layer < 0;
    const pk = showPaths ? (side === 0 ? pathVertL.get(i) : pathVertR.get(i)) : undefined;
    const inCover = f.kind === 'done' && !edit && f.cover && (side === 0 ? f.cover.L[i] : f.cover.R[i]);
    const selected = edit && side === 0 && sel === i;
    const label = side === 0 ? nameL(i) : nameR(i);
    return (
      <g
        key={`v${side}${i}`}
        transform={`translate(${p[0]}, ${p[1]})`}
        opacity={faded ? 0.35 : 1}
        style={{ cursor: edit ? 'pointer' : 'default' }}
        onClick={() => (side === 0 ? clickL(i) : clickR(i))}
        role={edit ? 'button' : undefined}
        tabIndex={edit ? 0 : undefined}
        aria-label={edit ? (side === 0 ? (en ? `Select vertex ${label}` : `Seleccionar el vértice ${label}`) : (en ? `Add or remove edge to ${label}` : `Añadir o quitar la arista con ${label}`)) : undefined}
        onKeyDown={(e) => {
          if (edit && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            if (side === 0) clickL(i);
            else clickR(i);
          }
        }}
      >
        {inCover && <rect x={-rad - 5} y={-rad - 5} width={2 * rad + 10} height={2 * rad + 10} rx={4} fill="none" stroke={VIZ(8)} strokeWidth={2.4} />}
        {selected && <circle r={rad + 6} fill="none" stroke={VIZ(5)} strokeWidth={2.4} strokeDasharray="4 3" />}
        <circle
          r={rad}
          fill={matched ? `color-mix(in srgb, ${col} 32%, var(--viz-surface))` : 'var(--viz-surface)'}
          stroke={pk !== undefined ? PATH_COLORS[pk % PATH_COLORS.length] : col}
          strokeWidth={pk !== undefined ? 3 : 2}
          strokeDasharray={matched || edit ? undefined : '3 2.5'}
        />
        <text textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 11.5 : 13}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
          {label}
        </text>
        {showLayers && !useLayers && layer >= 0 && (
          <g transform={`translate(${side === 0 ? -rad - 14 : rad + 14}, 0)`}>
            <rect x={-9} y={-8} width={18} height={16} rx={8} fill={layer === f.Lstar ? VIZ(5) : `color-mix(in srgb, ${VIZ(3)} 22%, var(--viz-surface))`} />
            <text textAnchor="middle" dominantBaseline="central" style={{ font: '700 10px var(--font-sans)', fill: layer === f.Lstar ? 'var(--viz-surface)' : 'var(--ink)' }}>
              {layer}
            </text>
          </g>
        )}
      </g>
    );
  };

  const lengths = last.lengths;
  const curPhase = f.phase;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Play the phases or step through them. Switch to the layered view to see the graph used by DFS, and enable editing to add or remove edges.' : 'Reproduce las fases o avanza paso a paso. Cambia a la vista por capas para ver el grafo que usa la DFS, y activa la edición para añadir o quitar aristas.'}
      controls={
        <>
          <Segmented<Preset>
            label={en ? 'Graph' : 'Grafo'}
            value={preset}
            onChange={(p) => load(p, p === 'azar' ? seed + 1 : seed)}
            options={[
              { value: 'tres', label: en ? 'Three phases' : 'Tres fases' },
              { value: 'escalera', label: en ? 'Ladder' : 'Escalera' },
              { value: 'imperfecto', label: en ? 'Not perfect' : 'No perfecto' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
            ]}
          />
          {preset === 'azar' && <Button onClick={() => load('azar', seed + 1)}>{en ? 'Another graph' : 'Otro grafo'}</Button>}
          <Segmented<View>
            label={en ? 'View' : 'Vista'}
            value={view}
            onChange={setView}
            options={[
              { value: 'bip', label: en ? 'Bipartite' : 'Bipartita' },
              { value: 'capas', label: en ? 'Layered' : 'Por capas' },
            ]}
          />
          <Toggle label={en ? 'Edit edges' : 'Editar aristas'} checked={edit} onChange={setEditMode} color={VIZ(5)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Current $|M|$' : '$|M|$ ahora'} value={edit ? '0' : String(Mnow)} color="var(--ink)" emphasis />
          <Readout label={en ? 'Phase' : 'Fase'} value={edit ? '0' : `${curPhase} ${en ? 'of' : 'de'} ${totalPhases}`} />
          <Readout label={en ? 'Shortest path' : 'Camino más corto'} value={!edit && f.Lstar > 0 ? `${f.Lstar} ${en ? 'edges' : 'aristas'}` : '·'} color={VIZ(5)} />
          <Readout label={en ? 'Lengths by phase' : 'Longitudes por fase'} value={lengths.length ? lengths.join(' → ') : '·'} />
          <Readout label={en ? 'Hopcroft–Karp phases' : 'Fases de Hopcroft-Karp'} value={String(totalPhases)} color={VIZ(3)} />
          <Readout label={en ? 'One-at-a-time augmentations' : 'Aumentos de uno en uno'} value={String(kuhn.augments)} color={VIZ(2)} />
          <Readout label={en ? 'Vertices and edges' : 'Vértices y aristas'} value={`${g.nL + g.nR} ${en ? 'and' : 'y'} ${edgeCount(g)}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Bipartite graph with current matching, BFS layers and augmenting paths of the phase' : 'Grafo bipartito con el emparejamiento actual, las capas de la BFS y los caminos aumentantes de la fase'} style={{ display: 'block', maxWidth: '100%' }}>
          {headers}
          {useLayers && (
            <line x1={0} x2={W} y1={28} y2={28} stroke="var(--viz-grid)" strokeWidth={1} />
          )}
          {edges}
          {over}
          {Array.from({ length: g.nL }, (_, u) => vertex(0, u))}
          {Array.from({ length: g.nR }, (_, v) => vertex(1, v))}
        </svg>
        <Legend
          items={[
            { label: en ? 'edge of $M$' : 'arista de $M$', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'layered graph edge' : 'arista del grafo de capas', color: VIZ(3), kind: 'line' },
            { label: en ? 'augmenting paths (one color each)' : 'caminos aumentantes (un color cada uno)', color: VIZ(5), kind: 'dash' },
            { label: en ? 'cover (König)' : 'recubrimiento (König)', color: VIZ(8), kind: 'area' },
          ]}
        />
        {!edit && (
          <div style={{ marginTop: '0.45rem' }}>
            <Player
              locale={locale}
              stepper={stepper}
              label={() => en ? (f.kind === 'start' ? 'start' : f.kind === 'done' ? 'end' : `phase ${f.phase}: ${f.kind === 'layers' ? 'layers' : f.kind === 'paths' ? 'paths' : 'augmentation'}`) : (f.kind === 'start' ? 'inicio' : f.kind === 'done' ? 'fin' : `fase ${f.phase}: ${f.kind === 'layers' ? 'capas' : f.kind === 'paths' ? 'caminos' : 'aumento'}`)}
            />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '5.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain(f, totalPhases, edit, prevM, en)} />
          {!edit && f.kind === 'done' && (
            <div style={{ marginTop: '0.3rem', color: 'var(--ink-3)' }}>
              <RichText text={en ? `Hopcroft–Karp needed ${totalPhases} phases (${totalPhases + 1} graph traversals); the simple algorithm makes one augmentation per edge of $M$, ${Mfinal}, each with its own search.` : `Hopcroft-Karp ha necesitado ${totalPhases} fases (${totalPhases + 1} recorridos del grafo); el algoritmo simple hace un aumento por cada arista de $M$, ${Mfinal}, cada uno con su propia búsqueda.`} />
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}
