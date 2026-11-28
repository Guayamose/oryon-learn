import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, Player, useStepper, useWidth, VIZ } from '@/widgets/kit';
import { DSU, geoGraph, kruskalTrace, primTrace, boruvkaTrace, treeWeight, mstEdges, px, num, type Graph } from './lib';

/*
  Interactivo 1 de m08-l20: Kruskal, Prim y Borůvka sobre el mismo grafo geométrico, con un reloj común.
  Cada panel avanza una decisión por tic: Kruskal examina una arista, Prim incorpora un vértice, Borůvka alterna
  «cada fragmento elige» y «se fusionan». Los tres acaban en el mismo árbol, pero con un número muy distinto de pasos.
*/

const PAL = [1, 3, 7, 4, 5, 6, 2, 8];
const compColor = (rank: number) => VIZ(PAL[rank % PAL.length]);
const NEUTRAL_FILL = 'var(--surface-3)';
const FAINT = 'var(--viz-axis)';

/** Rango de color por componente (mayor primero) y si la componente es un vértice suelto. */
function compInfo(g: Graph, treeIds: number[]): { rank: number[]; single: boolean[] } {
  const dsu = new DSU(g.n);
  for (const id of treeIds) dsu.union(g.edges[id].u, g.edges[id].v);
  const size = new Map<number, number>();
  for (let v = 0; v < g.n; v++) size.set(dsu.find(v), (size.get(dsu.find(v)) ?? 0) + 1);
  const order = [...size.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([r]) => r);
  const pos = new Map(order.map((r, i) => [r, i]));
  return {
    rank: Array.from({ length: g.n }, (_, v) => pos.get(dsu.find(v))!),
    single: Array.from({ length: g.n }, (_, v) => size.get(dsu.find(v)) === 1),
  };
}

interface EdgeSpec {
  id: number;
  color: string;
  width: number;
  dash?: string;
  opacity?: number;
  z: number;
}
interface NodeSpec {
  fill: string;
  stroke?: string;
  r?: number;
  ring?: string;
}

function GraphPanel({
  g,
  w,
  h,
  title,
  weight,
  edges,
  nodes,
  text,
  onNode,
  label,
}: {
  g: Graph;
  w: number;
  h: number;
  title: string;
  weight: string;
  edges: EdgeSpec[];
  nodes: NodeSpec[];
  text: string;
  onNode?: (v: number) => void;
  label: string;
}) {
  const pad = 10;
  const X = (x: number) => px(pad + x * (w - 2 * pad));
  const Y = (y: number) => px(pad + y * (h - 2 * pad));
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', font: '600 0.82rem var(--font-sans)', color: 'var(--ink)', marginBottom: 2 }}>
        <span>{title}</span>
        <span style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>{weight}</span>
      </div>
      <svg width={w} height={h} role="img" aria-label={label} style={{ display: 'block', maxWidth: '100%', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--viz-grid)' }}>
        {[...edges]
          .sort((a, b) => a.z - b.z)
          .map((s) => {
            const e = g.edges[s.id];
            return (
              <line
                key={s.id}
                x1={X(g.pts[e.u].x)}
                y1={Y(g.pts[e.u].y)}
                x2={X(g.pts[e.v].x)}
                y2={Y(g.pts[e.v].y)}
                stroke={s.color}
                strokeWidth={s.width}
                strokeDasharray={s.dash}
                strokeLinecap="round"
                opacity={s.opacity ?? 1}
              />
            );
          })}
        {g.pts.map((p, v) => {
          const nd = nodes[v];
          return (
            <g key={v} onClick={onNode ? () => onNode(v) : undefined} style={{ cursor: onNode ? 'pointer' : 'default' }}>
              {nd.ring && <circle cx={X(p.x)} cy={Y(p.y)} r={9.5} fill="none" stroke={nd.ring} strokeWidth={2} />}
              <circle cx={X(p.x)} cy={Y(p.y)} r={nd.r ?? 5.2} fill={nd.fill} stroke={nd.stroke ?? 'var(--viz-surface)'} strokeWidth={1.6} />
              {onNode && <circle cx={X(p.x)} cy={Y(p.y)} r={11} fill="transparent" />}
            </g>
          );
        })}
      </svg>
      <div style={{ marginTop: '0.3rem', minHeight: '5.1em', font: '0.78rem/1.4 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
        {text}
      </div>
    </div>
  );
}

export default function MstThreeAlgorithms({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [n, setN] = useState(14);
  const [seed, setSeed] = useState(3);
  const [root, setRoot] = useState(0);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const wide = W >= 560;

  const g = useMemo(() => geoGraph(n, seed), [n, seed]);
  const mst = useMemo(() => mstEdges(g), [g]);
  const ktrace = useMemo(() => kruskalTrace(g), [g]);
  const r0 = Math.min(root, g.n - 1);
  const ptrace = useMemo(() => primTrace(g, r0), [g, r0]);
  const btrace = useMemo(() => boruvkaTrace(g), [g]);

  const total = Math.max(ktrace.length + 1, ptrace.length, btrace.length);
  const stepper = useStepper(total, { interval: 900 });
  const s = Math.min(stepper.step, total - 1);
  const reset = () => {
    setN(14);
    setSeed(3);
    setRoot(0);
    stepper.reset();
  };
  const newGraph = (nn: number, ss: number) => {
    setN(nn);
    setSeed(ss);
    setRoot(0);
    stepper.reset();
  };

  const gap = 10;
  const pw = wide ? Math.floor((W - 2 * gap) / 3) : W;
  const ph = wide ? Math.round(pw * 0.98) : Math.round(pw * 0.7);
  const M = g.edges.length;

  /* ---------- Kruskal ---------- */
  const kIdx = Math.min(s, ktrace.length);
  const kCur = kIdx > 0 ? ktrace[kIdx - 1] : null;
  const kTree = kCur ? kCur.tree : [];
  const kInfo = compInfo(g, kTree);
  const kEdges: EdgeSpec[] = [];
  const kTreeSet = new Set(kTree);
  const kCycle = new Set(kCur && !kCur.accepted ? kCur.cycle : []);
  for (const e of g.edges) {
    if (kTreeSet.has(e.id)) {
      const isNew = kCur?.accepted && kCur.edge === e.id;
      kEdges.push({ id: e.id, color: isNew ? VIZ(2) : compColor(kInfo.rank[e.u]), width: isNew ? 4.4 : 3.2, z: isNew ? 5 : 3 });
    } else if (kCur && !kCur.accepted && kCur.edge === e.id) {
      kEdges.push({ id: e.id, color: VIZ(8), width: 3.6, dash: '5 4', z: 6 });
    } else if (kCycle.has(e.id)) {
      kEdges.push({ id: e.id, color: VIZ(8), width: 3.6, z: 4 });
    } else if (kCur && e.id < kCur.edge) {
      kEdges.push({ id: e.id, color: FAINT, width: 1.1, dash: '1.5 4', opacity: 0.5, z: 0 });
    } else {
      kEdges.push({ id: e.id, color: FAINT, width: 1.4, z: 1 });
    }
  }
  const kNodes: NodeSpec[] = g.pts.map((_, v) => (kInfo.single[v] ? { fill: NEUTRAL_FILL, stroke: 'var(--ink-3)' } : { fill: compColor(kInfo.rank[v]) }));
  const kDone = kIdx >= ktrace.length;
  let kText = 'Las aristas se examinan de la más ligera a la más pesada. Cada vértice empieza solo.';
  if (kCur) {
    const e = g.edges[kCur.edge];
    kText = kCur.accepted
      ? `Arista ${num(e.w)}: une dos fragmentos distintos. Es la más ligera que sale de cualquiera de ellos, así que es segura y entra.`
      : `Arista ${num(e.w)}: sus extremos ya están unidos por el camino rojo. Cerraría un ciclo del que sería la arista más pesada: se descarta.`;
    if (kDone) kText += ` Árbol completo tras examinar ${ktrace.length} de ${M} aristas.`;
  }

  /* ---------- Prim ---------- */
  const pIdx = Math.min(s, ptrace.length - 1);
  const pCur = ptrace[pIdx];
  const pInfo = pCur.inTree;
  const pEdges: EdgeSpec[] = [];
  let pNext = -1;
  for (const e of g.edges) {
    if (pInfo[e.u] !== pInfo[e.v]) {
      pNext = e.id;
      break;
    }
  }
  const pTreeSet = new Set(pCur.tree);
  for (const e of g.edges) {
    if (pTreeSet.has(e.id)) {
      const isNew = pCur.via === e.id;
      pEdges.push({ id: e.id, color: isNew ? VIZ(2) : VIZ(1), width: isNew ? 4.4 : 3.2, z: isNew ? 5 : 3 });
    } else if (pInfo[e.u] !== pInfo[e.v]) {
      const isNext = e.id === pNext;
      pEdges.push({ id: e.id, color: isNext ? VIZ(2) : VIZ(1), width: isNext ? 3 : 1.6, dash: isNext ? '5 4' : '3 3', opacity: isNext ? 1 : 0.6, z: isNext ? 4 : 2 });
    } else {
      pEdges.push({ id: e.id, color: FAINT, width: 1.4, z: 1 });
    }
  }
  const pNodes: NodeSpec[] = g.pts.map((_, v) => ({
    fill: pInfo[v] ? VIZ(1) : NEUTRAL_FILL,
    stroke: pInfo[v] ? undefined : 'var(--ink-3)',
    ring: v === r0 ? 'var(--ink-2)' : v === pCur.vertex && pIdx > 0 ? VIZ(2) : undefined,
  }));
  const pDone = pCur.tree.length === g.n - 1;
  let pText = `Empieza en el vértice marcado (haz clic en otro para cambiar la raíz). Las líneas discontinuas son las aristas que salen del árbol.`;
  if (pIdx > 0) {
    const e = g.edges[pCur.via];
    pText = `Entra un vértice por la arista ${num(e.w)}, la más ligera que salía del árbol.`;
    if (!pDone) pText += ' En naranja discontinuo, la siguiente.';
    else pText += ` Árbol completo en ${g.n - 1} pasos.`;
  }

  /* ---------- Borůvka ---------- */
  const bIdx = Math.min(s, btrace.length - 1);
  const bCur = btrace[bIdx];
  const bInfo = compInfo(
    g,
    bCur.kind === 'select' ? bCur.tree : bCur.tree,
  );
  const bEdges: EdgeSpec[] = [];
  const bTreeSet = new Set(bCur.tree);
  const bChosen = new Set(bCur.kind === 'select' ? bCur.chosen : []);
  const bNew = new Set(bCur.kind === 'merge' ? bCur.chosen : []);
  for (const e of g.edges) {
    if (bChosen.has(e.id)) {
      bEdges.push({ id: e.id, color: VIZ(2), width: 4.4, z: 5 });
    } else if (bTreeSet.has(e.id)) {
      bEdges.push({ id: e.id, color: bNew.has(e.id) ? compColor(bInfo.rank[e.u]) : compColor(bInfo.rank[e.u]), width: bNew.has(e.id) ? 4.2 : 3.2, z: 3 });
    } else {
      bEdges.push({ id: e.id, color: FAINT, width: 1.4, z: 1 });
    }
  }
  const bNodes: NodeSpec[] = g.pts.map((_, v) => (bInfo.single[v] ? { fill: NEUTRAL_FILL, stroke: 'var(--ink-3)' } : { fill: compColor(bInfo.rank[v]) }));
  const nPhases = btrace[btrace.length - 1].phase;
  const nFragBefore = bCur.comp.reduce((a, c) => Math.max(a, c + 1), 0);
  const bDone = bIdx >= btrace.length - 1;
  let bText = 'Cada vértice es un fragmento. En cada fase, todos los fragmentos eligen a la vez su arista saliente más ligera.';
  if (bCur.kind === 'select') {
    bText = `Fase ${bCur.phase}: ${nFragBefore} fragmentos eligen cada uno su arista saliente más ligera. Salen ${bCur.chosen.length} aristas distintas (alguna la eligen dos fragmentos).`;
  } else if (bCur.kind === 'merge') {
    bText = `Fase ${bCur.phase}: se añaden esas ${bCur.chosen.length} aristas y quedan ${nFragBefore} fragmentos.`;
    if (bDone) bText += ` Árbol completo en ${nPhases} fases, con muchas aristas añadidas a la vez.`;
  }

  const allDone = kDone && pDone && bDone;
  const sameTree =
    JSON.stringify([...kTree].sort((a, b) => a - b)) === JSON.stringify(mst) &&
    JSON.stringify([...pCur.tree].sort((a, b) => a - b)) === JSON.stringify(mst) &&
    JSON.stringify([...bCur.tree].sort((a, b) => a - b)) === JSON.stringify(mst);

  if (en) {
    kText = 'Edges are examined from lightest to heaviest. Each vertex starts alone.';
    if (kCur) { const e = g.edges[kCur.edge]; kText = kCur.accepted ? `Edge ${num(e.w)}: joins two distinct fragments. It is the lightest edge leaving either, so it is safe and added.` : `Edge ${num(e.w)}: its endpoints are already joined by the red path. It would close a cycle where it is the heaviest edge, so it is discarded.`; if (kDone) kText += ` Tree complete after examining ${ktrace.length} of ${M} edges.`; }
    pText = 'Start at the marked vertex (click another to change root). Dashed lines are edges leaving the tree.';
    if (pIdx > 0) { const e = g.edges[pCur.via]; pText = `A vertex enters via edge ${num(e.w)}, the lightest leaving the tree.`; pText += !pDone ? ' The next one is dashed orange.' : ` Tree complete in ${g.n - 1} steps.`; }
    bText = 'Each vertex is a fragment. At each phase, all fragments simultaneously choose their lightest outgoing edge.';
    if (bCur.kind === 'select') bText = `Phase ${bCur.phase}: ${nFragBefore} fragments each choose their lightest outgoing edge. This produces ${bCur.chosen.length} distinct edges (some are chosen by two fragments).`;
    else if (bCur.kind === 'merge') { bText = `Phase ${bCur.phase}: those ${bCur.chosen.length} edges are added, leaving ${nFragBefore} fragments.`; if (bDone) bText += ` Tree complete in ${nPhases} phases, with many edges added at once.`; }
  }
  const panels = [
    <GraphPanel key="k" g={g} w={pw} h={ph} title="Kruskal" weight={`${kTree.length}/${g.n - 1} · ${en ? "weight" : "peso"} ${num(treeWeight(g, kTree))}`} edges={kEdges} nodes={kNodes} text={kText} label={en?"Kruskal on the graph":"Kruskal sobre el grafo"} />,
    <GraphPanel key="p" g={g} w={pw} h={ph} title="Prim" weight={`${pCur.tree.length}/${g.n - 1} · ${en ? "weight" : "peso"} ${num(treeWeight(g, pCur.tree))}`} edges={pEdges} nodes={pNodes} text={pText} onNode={(v) => { setRoot(v); stepper.reset(); }} label={en?"Prim on the graph":"Prim sobre el grafo"} />,
    <GraphPanel key="b" g={g} w={pw} h={ph} title="Borůvka" weight={`${bCur.tree.length}/${g.n - 1} · ${en ? "weight" : "peso"} ${num(treeWeight(g, bCur.tree))}`} edges={bEdges} nodes={bNodes} text={bText} label={en?"Borůvka on the graph":"Borůvka sobre el grafo"} />,
  ];

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en?"Play using the shared clock or step forward. Each title shows tree edges added and accumulated weight. Click a vertex in Prim’s panel to choose its root, and change the graph to check whether all three agree.":"Reproduce con el reloj común o avanza paso a paso. En cada título: aristas añadidas al árbol y peso acumulado. Haz clic en un vértice del panel de Prim para elegir su raíz, y cambia de grafo para comprobar que los tres coinciden siempre."}
      controls={
        <>
          <Slider label={en?"Vertices":"Vértices"} value={n} min={8} max={22} step={1} onChange={(v) => newGraph(v, seed)} format={(v) => String(v)} />
          <Button onClick={() => newGraph(n, seed + 1)}>{en?"Another graph":"Otro grafo"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en?"Graph edges":"Aristas del grafo"} value={`${M} (${en ? "tree" : "árbol"}: ${g.n - 1})`} />
          <Readout label={en?"Minimum tree weight":"Peso del árbol mínimo"} value={num(treeWeight(g, mst))} color={VIZ(1)} emphasis />
          <Readout label={en?"Kruskal, Prim and Borůvka steps":"Pasos de Kruskal, Prim y Borůvka"} value={`${ktrace.length} · ${ptrace.length - 1} · ${nPhases} ${en ? "phases" : "fases"}`} />
          <Readout label={en?"Same tree for all three?":"¿Mismo árbol los tres?"} value={allDone ? (sameTree ? (en?"yes, identical":"sí, idéntico") : 'no') : (en?"when finished":"al terminar")} color={allDone ? VIZ(6) : undefined} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'repeat(3, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: `${wide ? 0.55 : 1}rem ${gap}px` }}>{panels}</div>
        <Legend
          items={[
            { label: (en?"tree edge (color = fragment)":"arista del árbol (color = fragmento)"), color: VIZ(1), kind: 'line' },
            { label: (en?"edge currently considered":"arista que se decide ahora"), color: VIZ(2), kind: 'line' },
            { label: (en?"discarded: would close a cycle":"descartada: cerraría un ciclo"), color: VIZ(8), kind: 'dash' },
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player stepper={stepper} label={(k) => `${en ? "tick" : "tic"} ${Math.min(k, total - 1)} / ${total - 1}`} />
        </div>
      </div>
    </Widget>
  );
}
