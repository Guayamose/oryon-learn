import { useMemo, useState, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Readout, Legend, RichText, Player, useStepper, useWidth } from '@/widgets/kit';
import { arrowHead, bfsSnaps, dfsSnaps, edgeGeom, r2, useMix, vname, type BfsSnap, type DfsSnap, type Edge, type Graph, type Pt } from './lib';

/*
  Interactivo 2 de m01-l14: árboles BFS y DFS lado a lado.
  Pregunta: ¿qué estructura deja cada recorrido, y qué dicen las aristas que no entran en el árbol?
  Desde la raíz elegida (pulsa un vértice), la cola de BFS y la pila de DFS avanzan a la vez, una acción por paso.
  BFS colorea por capas de distancia: sus aristas fuera del árbol unen la misma capa o capas consecutivas. DFS anota
  tiempos de descubrimiento y finalización: en un grafo no dirigido toda arista fuera del árbol es de retroceso y cierra
  un ciclo, que se resalta. «Dibujar como árbol» recoloca los vértices según la profundidad en cada árbol.
*/

const PW = 360;
const PH = 280;
const R = 13;

type PKey = 'rejilla' | 'ciclo' | 'arbol' | 'digrafo';
const PRESETS: Record<PKey, { label: string; directed: boolean; pos: Pt[]; edges: Edge[] }> = {
  rejilla: {
    label: 'Rejilla con atajos',
    directed: false,
    pos: [[45, 50], [135, 35], [225, 50], [315, 35], [55, 140], [150, 135], [240, 145], [320, 135], [110, 235], [255, 240]],
    edges: [[0, 1], [1, 2], [2, 3], [0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [5, 6], [6, 7], [4, 8], [5, 8], [6, 9], [7, 9], [8, 9]],
  },
  ciclo: {
    label: 'Ciclo de 7',
    directed: false,
    pos: Array.from({ length: 7 }, (_, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / 7;
      return [r2(180 + 108 * Math.cos(a)), r2(145 + 108 * Math.sin(a))] as Pt;
    }),
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]],
  },
  arbol: {
    label: 'Árbol con dos atajos',
    directed: false,
    pos: [[180, 35], [95, 105], [265, 105], [45, 185], [130, 185], [215, 185], [315, 185], [95, 255], [255, 255]],
    edges: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [4, 7], [5, 8], [3, 7], [4, 5]],
  },
  digrafo: {
    label: 'Digrafo (cuatro tipos de arista)',
    directed: true,
    pos: [[50, 60], [55, 225], [150, 145], [175, 40], [280, 55], [255, 175], [320, 250], [325, 125]],
    edges: [[0, 1], [1, 2], [2, 0], [0, 2], [0, 3], [3, 2], [3, 4], [4, 5], [5, 3], [5, 6], [6, 7], [7, 4]],
  },
};

const C = {
  bfsTree: 'var(--viz-1)',
  dfsTree: 'var(--viz-7)',
  same: 'var(--viz-2)',
  next: 'var(--ink-3)',
  back: 'var(--viz-8)',
  forward: 'var(--viz-3)',
  cross: 'var(--viz-4)',
};

/** Disposición en árbol: profundidad en vertical; hojas en orden y padres centrados sobre sus hijos. */
function treeLayout(parent: number[], root: number, reached: boolean[], order: number[]): Pt[] {
  const n = parent.length;
  const kids: number[][] = Array.from({ length: n }, () => []);
  const rank = new Map(order.map((v, i) => [v, i]));
  for (let v = 0; v < n; v++) if (parent[v] >= 0) kids[parent[v]].push(v);
  kids.forEach((k) => k.sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)));
  const depth = Array(n).fill(0) as number[];
  const x = Array(n).fill(0) as number[];
  let leaf = 0;
  let maxD = 0;
  const visit = (v: number, d: number) => {
    depth[v] = d;
    maxD = Math.max(maxD, d);
    if (!kids[v].length) {
      x[v] = leaf++;
      return;
    }
    kids[v].forEach((c) => visit(c, d + 1));
    x[v] = (x[kids[v][0]] + x[kids[v][kids[v].length - 1]]) / 2;
  };
  visit(root, 0);
  const left = 30;
  const right = PW - 52; // deja sitio a los rótulos de la derecha
  const dy = Math.min(62, (PH - 56) / Math.max(1, maxD));
  const span = Math.max(1, leaf - 1);
  const out: Pt[] = [];
  let extra = 0;
  for (let v = 0; v < n; v++) {
    if (!reached[v]) {
      out.push([r2(PW - 22 - 30 * extra++), PH - 18]);
      continue;
    }
    const xx = leaf <= 1 ? PW / 2 : left + ((right - left) * x[v]) / span;
    out.push([r2(xx), r2(28 + depth[v] * dy)]);
  }
  return out;
}

interface PanelProps {
  locale: Locale;
  title: string;
  g: Graph;
  pos: Pt[];
  root: number;
  onNode: (v: number) => void;
  edgeStyle: (id: number) => { color: string; width: number; dash?: string; opacity?: number; bend?: number };
  nodeFill: (v: number) => { stroke: string; tint: string | null; ring: boolean; dim: boolean };
  badge: (v: number) => string | null;
  overlay?: ReactNode;
  footer: ReactNode;
  note: string;
}

function Panel({ title, g, pos, root, onNode, edgeStyle, nodeFill, badge, overlay, footer, note, locale }: PanelProps) {
  const hasRev = (u: number, v: number) => g.directed && g.edges.some(([a, b]) => a === v && b === u);
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '650 0.86rem var(--font-sans)', color: 'var(--ink)', margin: '0 0 0.25rem 0.15rem' }}>{title}</div>
      <svg viewBox={`0 0 ${PW} ${PH}`} width="100%" style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={title}>
        {overlay}
        {g.edges.map(([u, v], id) => {
          const s = edgeStyle(id);
          const geo = edgeGeom(pos[u], pos[v], R + 1, R + (g.directed ? 3 : 1), (hasRev(u, v) ? 14 : 0) + (s.bend ?? 0));
          return (
            <g key={id} opacity={s.opacity ?? 1}>
              <path d={geo.d} fill="none" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
              {g.directed && <polygon points={arrowHead(geo.tip, geo.dir, 8 + s.width)} fill={s.color} />}
            </g>
          );
        })}
        {pos.map((p, v) => {
          const f = nodeFill(v);
          const b = badge(v);
          return (
            <g
              key={v}
              onClick={() => onNode(v)}
              style={{ cursor: 'pointer', opacity: f.dim ? 0.45 : 1 }}
              tabIndex={0}
              role="button"
              aria-label={`${locale === 'en' ? 'start at vertex' : 'empezar en el vértice'} ${vname(v)}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNode(v);
                }
              }}
            >
              {f.ring && <circle cx={p[0]} cy={p[1]} r={R + 5} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
              <circle cx={p[0]} cy={p[1]} r={R} fill="var(--viz-surface)" stroke={f.stroke} strokeWidth={v === root ? 3 : 2} />
              {f.tint && <circle cx={p[0]} cy={p[1]} r={R - 1.5} fill={f.tint} opacity={0.28} />}
              <text x={p[0]} y={r2(p[1] + 4.5)} textAnchor="middle" style={{ font: '650 13px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                {vname(v)}
              </text>
              {b && (
                <text
                  x={r2(p[0] > PW - 58 ? p[0] : p[0] + R + 3)}
                  y={r2(p[0] > PW - 58 ? p[1] + R + 13 : p[1] - R + 2)}
                  textAnchor={p[0] > PW - 58 ? 'middle' : 'start'}
                  style={{ font: '600 10.5px var(--font-mono)', fill: 'var(--ink-2)', pointerEvents: 'none', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}
                >
                  {b}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div style={{ minHeight: 26, marginTop: '0.3rem', font: '0.82rem var(--font-sans)', color: 'var(--ink-2)', display: 'flex', flexWrap: 'wrap', gap: '0.25rem', alignItems: 'center' }}>{footer}</div>
      <div style={{ minHeight: 40, font: '0.84rem var(--font-sans)', color: 'var(--ink)' }}>{note}</div>
    </div>
  );
}

const chip = (v: number, accent = false) => (
  <span
    key={v}
    style={{
      display: 'inline-block',
      minWidth: 22,
      padding: '0 5px',
      textAlign: 'center',
      borderRadius: 5,
      border: `1px solid ${accent ? 'var(--accent)' : 'var(--line-strong)'}`,
      background: accent ? 'var(--accent-soft)' : 'var(--viz-surface)',
      font: '600 0.8rem var(--font-mono)',
      color: 'var(--ink)',
    }}
  >
    {vname(v)}
  </span>
);

export default function BfsDfsTrees({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const noteText = (s: string) => !en ? s : s.replace('Cola vacía: fin. Cada vértice alcanzado está en la capa de su distancia a la raíz.', 'Queue empty: finished. Each reached vertex is at the level of its distance from the root.').replace('Pila vacía: fin.', 'Stack empty: finished.').replace('Se descubre ', 'Discover ').replace(' en el instante 1 y se apila.', ' at time 1 and push it.').replace(' y entra en la cola.', ' and enqueue it.').replace('Sale ', 'Dequeue ').replace(' de la cola', ' from the queue').replace('se examinan sus aristas', 'inspect its edges').replace('es nuevo: se descubre en el instante', 'is new: discover it at time').replace('y se baja a él', 'and descend to it').replace('es nuevo:', 'is new:').replace('capa siguiente', 'next level').replace('misma capa', 'same level').replace('a una capa anterior', 'to an earlier level').replace('capa', 'level').replace('padre', 'parent').replace('ya descubierto', 'already discovered').replace('llega a un antecesor que sigue en la pila: arista de retroceso, cierra un ciclo', 'reaches an ancestor still on the stack: back edge, closing a cycle').replace('llega a un descendiente ya terminado: arista de avance', 'reaches a finished descendant: forward edge').replace('llega a un vértice terminado de otra rama: arista transversal', 'reaches a finished vertex in another branch: cross edge').replace('no tiene más aristas: termina en el instante', 'has no more edges: finishes at time').replace('y se desapila', 'and is popped');
  const [pkey, setPkey] = useState<PKey>('rejilla');
  const [root, setRoot] = useState(0);
  const [asTree, setAsTree] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(720);
  const wide = width >= 600;
  const P = PRESETS[pkey];
  const g: Graph = useMemo(() => ({ n: P.pos.length, edges: P.edges, directed: P.directed }), [P]);

  const bfs = useMemo(() => bfsSnaps(g, root, vname), [g, root]);
  const dfs = useMemo(() => dfsSnaps(g, root, vname), [g, root]);
  const total = Math.max(bfs.length, dfs.length);
  // empieza en el final: se ven ya los dos árboles terminados y la clase de cada arista; reproducir vuelve al principio
  const stepper = useStepper(total, { interval: 750, startAtEnd: true });
  const b: BfsSnap = bfs[Math.min(stepper.step, bfs.length - 1)];
  const d: DfsSnap = dfs[Math.min(stepper.step, dfs.length - 1)];
  const bEnd = bfs[bfs.length - 1];
  const dEnd = dfs[dfs.length - 1];

  const mix = useMix(asTree);
  const reached = bEnd.level.map((l) => l >= 0);
  const bfsOrder = useMemo(() => [...Array(g.n).keys()].filter((v) => reached[v]).sort((u, v) => bEnd.level[u] - bEnd.level[v]), [g, bEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  const dfsOrder = useMemo(() => [...Array(g.n).keys()].sort((u, v) => dEnd.d[u] - dEnd.d[v]), [g, dEnd]);
  const bfsTreePos = useMemo(() => treeLayout(bEnd.parent, root, reached, bfsOrder), [bEnd, root, bfsOrder]); // eslint-disable-line react-hooks/exhaustive-deps
  const dfsTreePos = useMemo(() => treeLayout(dEnd.parent, root, reached, dfsOrder), [dEnd, root, dfsOrder]); // eslint-disable-line react-hooks/exhaustive-deps
  const lerpPos = (a: Pt[], t: Pt[]): Pt[] => a.map((p, i) => [r2(p[0] + (t[i][0] - p[0]) * mix), r2(p[1] + (t[i][1] - p[1]) * mix)]);
  const posB = lerpPos(P.pos, bfsTreePos);
  const posD = lerpPos(P.pos, dfsTreePos);

  const choose = (v: number) => {
    setRoot(v);
    stepper.reset();
  };

  // BFS: estilos
  const bfsEdge = (id: number) => {
    const c = b.cls[id];
    const active = b.active === id;
    if (c === 'tree') return { color: C.bfsTree, width: active ? 5 : 3.5 };
    if (c === 'same') return { color: C.same, width: active ? 4 : 2.5, dash: '6 4', bend: r2(40 * mix) };
    if (c === 'next') return { color: C.next, width: active ? 3.5 : 1.8, dash: '6 4', bend: r2(24 * mix) };
    if (c === 'back') return { color: C.next, width: active ? 3.5 : 1.8, dash: '2 4', bend: r2(24 * mix) };
    return { color: 'var(--ink-3)', width: 1.4, opacity: asTree ? 0.35 : 0.7 };
  };
  const bfsNode = (v: number) => ({
    stroke: b.level[v] >= 0 ? C.bfsTree : 'var(--ink-3)',
    tint: b.level[v] >= 0 ? C.bfsTree : null,
    ring: b.current === v,
    dim: !reached[v],
  });

  // DFS: estilos y ciclo de la arista de retroceso activa
  const dfsEdge = (id: number) => {
    const c = d.cls[id];
    const active = d.active === id;
    if (c === 'tree') return { color: C.dfsTree, width: active ? 5 : 3.5 };
    if (c === 'back') return { color: C.back, width: active ? 4.5 : 2.8, dash: '7 4', bend: r2(48 * mix) };
    if (c === 'forward') return { color: C.forward, width: active ? 4.5 : 2.8, dash: '7 4', bend: r2(48 * mix) };
    if (c === 'cross') return { color: C.cross, width: active ? 4.5 : 2.8, dash: '7 4', bend: r2(30 * mix) };
    return { color: 'var(--ink-3)', width: 1.4, opacity: asTree ? 0.35 : 0.7 };
  };
  const dfsNode = (v: number) => ({
    stroke: d.d[v] ? C.dfsTree : 'var(--ink-3)',
    tint: d.f[v] ? C.dfsTree : null,
    ring: d.current === v && d.stack.length > 0,
    dim: !reached[v],
  });

  let cycleOverlay: ReactNode = null;
  if (d.active >= 0 && d.cls[d.active] === 'back') {
    const [eu, ev] = g.edges[d.active];
    // en el no dirigido la arista puede examinarse desde cualquiera de sus extremos: el descendiente es el más profundo
    const [desc, anc] = g.directed ? [eu, ev] : d.d[eu] > d.d[ev] ? [eu, ev] : [ev, eu];
    const path: number[] = [desc];
    for (let x = desc; x !== anc && x >= 0; x = d.parent[x]) path.push(d.parent[x]);
    const pts = [...path, desc].map((v) => posD[v]);
    cycleOverlay = (
      <polygon points={pts.map((p) => `${p[0]},${p[1]}`).join(' ')} fill="var(--viz-8)" opacity={0.12} stroke="var(--viz-8)" strokeOpacity={0.35} strokeWidth={10} strokeLinejoin="round" />
    );
  }

  // lecturas
  const nReach = reached.filter(Boolean).length;
  const mReach = g.edges.filter(([u, v]) => reached[u] && reached[v]).length;
  const layers: number[][] = [];
  bEnd.level.forEach((l, v) => {
    if (l >= 0) (layers[l] ??= []).push(v);
  });
  const dfsDepth = (() => {
    let mx = 0;
    for (let v = 0; v < g.n; v++) {
      if (!reached[v]) continue;
      let k = 0;
      for (let x = v; dEnd.parent[x] >= 0; x = dEnd.parent[x]) k++;
      mx = Math.max(mx, k);
    }
    return mx;
  })();
  const countB = (c: string) => Object.values(bEnd.cls).filter((x) => x === c).length;
  const countD = (c: string) => Object.values(dEnd.cls).filter((x) => x === c).length;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setPkey('rejilla');
        setRoot(0);
        setAsTree(false);
        stepper.reset();
      }}
      hint={en ? 'Select a vertex to start from it and play. Enable “Draw as tree” at the end to see each tree’s shape.' : 'Pulsa un vértice para empezar desde él y reproduce. Activa «Dibujar como árbol» al final para ver la forma de cada árbol.'}
      controls={
        <>
          <Select
            label={en ? 'Graph' : 'Grafo'}
            value={pkey}
            options={(Object.keys(PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? PRESETS[k].label.replace('Rejilla con atajos', 'Grid with shortcuts').replace('Ciclo de 7', '7-cycle').replace('Árbol con dos atajos', 'Tree with two shortcuts').replace('Digrafo (cuatro tipos de arista)', 'Digraph (four edge types)') : PRESETS[k].label }))}
            onChange={(k) => {
              setPkey(k);
              setRoot(0);
              stepper.reset();
            }}
          />
          <Select label={en ? 'Root' : 'Raíz'} value={String(root)} options={P.pos.map((_, v) => ({ value: String(v), label: `${en ? 'vertex' : 'vértice'} ${vname(v)}` }))} onChange={(v) => choose(Number(v))} />
          <Toggle label={en ? 'Draw as tree' : 'Dibujar como árbol'} checked={asTree} onChange={setAsTree} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'BFS levels (0, 1, 2...)' : 'Capas BFS (0, 1, 2...)'} value={layers.map((L) => L.map(vname).join(',')).join(' | ')} />
          <Readout label={en ? 'Tree height: BFS · DFS' : 'Altura del árbol: BFS · DFS'} value={`${layers.length - 1} · ${dfsDepth}`} />
          {g.directed ? (
            <Readout label={en ? 'DFS: back · forward · cross' : 'DFS: retroceso · avance · transversales'} value={`${countD('back')} · ${countD('forward')} · ${countD('cross')}`} />
          ) : (
            <>
              <Readout label={en ? 'BFS non-tree: same level · next' : 'BFS fuera del árbol: misma capa · siguiente'} value={`${countB('same')} · ${countB('next')}`} />
              <Readout label={en ? 'DFS: back = m − n + 1' : 'DFS: retroceso = m − n + 1'} value={`${countD('back')} = ${mReach} − ${nReach} + 1`} emphasis />
            </>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ marginBottom: '0.5rem' }}>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} / ${total}`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: '0.5rem 1rem' }}>
          <Panel
            locale={locale}
            title={en ? 'BFS: queue (first in, first out)' : 'BFS: cola (primero en entrar, primero en salir)'}
            g={g}
            pos={posB}
            root={root}
            onNode={choose}
            edgeStyle={bfsEdge}
            nodeFill={bfsNode}
            badge={(v) => (b.level[v] >= 0 ? `d=${b.level[v]}` : null)}
            footer={
              <>
                <span>{en ? 'Queue:' : 'Cola:'}</span>
                {b.queue.length ? b.queue.map((v, i) => chip(v, i === 0)) : <span style={{ color: 'var(--ink-3)' }}>{en ? 'empty' : 'vacía'}</span>}
              </>
            }
            note={noteText(b.note)}
          />
          <Panel
            locale={locale}
            title={en ? 'DFS: stack (last in, first out)' : 'DFS: pila (último en entrar, primero en salir)'}
            g={g}
            pos={posD}
            root={root}
            onNode={choose}
            edgeStyle={dfsEdge}
            nodeFill={dfsNode}
            badge={(v) => (d.d[v] ? `${d.d[v]}/${d.f[v] || '·'}` : null)}
            overlay={cycleOverlay}
            footer={
              <>
                <span>{en ? 'Stack:' : 'Pila:'}</span>
                {d.stack.length ? d.stack.map((v, i) => chip(v, i === d.stack.length - 1)) : <span style={{ color: 'var(--ink-3)' }}>{en ? 'empty' : 'vacía'}</span>}
              </>
            }
            note={noteText(d.note)}
          />
        </div>
        <Legend
          items={[
            { label: en ? 'BFS tree' : 'árbol BFS', color: C.bfsTree, kind: 'line' },
            { label: en ? 'BFS: same level' : 'BFS: misma capa', color: C.same, kind: 'dash' },
            { label: en ? 'BFS: next level' : 'BFS: capa siguiente', color: C.next, kind: 'dash' },
            ...(g.directed ? [{ label: en ? 'BFS: to an earlier level (dotted)' : 'BFS: a una capa anterior (punteada)', color: C.next, kind: 'dash' as const }] : []),
            { label: en ? 'DFS tree' : 'árbol DFS', color: C.dfsTree, kind: 'line' },
            { label: en ? 'DFS: back edge' : 'DFS: retroceso', color: C.back, kind: 'dash' },
            ...(g.directed
              ? [
                  { label: en ? 'DFS: forward edge' : 'DFS: avance', color: C.forward, kind: 'dash' as const },
                  { label: en ? 'DFS: cross edge' : 'DFS: transversal', color: C.cross, kind: 'dash' as const },
                ]
              : []),
          ]}
        />
        <div style={{ marginTop: '0.3rem', font: '0.8rem var(--font-sans)', color: 'var(--ink-3)' }}>
          <RichText text={en ? 'Next to each vertex: $d$ = distance (BFS) and discovery/finish (DFS).' : 'Junto a cada vértice: $d$ = distancia (BFS) y descubrimiento/finalización (DFS).'} />
        </div>
      </div>
    </Widget>
  );
}
