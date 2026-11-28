import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, Legend, Player, RichText, useStepper, useWidth } from '@/widgets/kit';
import GraphCanvas, { type GEdge, type GNode } from './GraphCanvas';
import { BRIDGE_PRESETS, bridgeSteps, countComps, toggleUndirected, type Edge, type Preset } from './lib';

/*
  Interactivo 4 de m08-l18: «Puentes y puntos de articulación con low».
  Pregunta: ¿cómo detecta una sola pasada de DFS qué aristas y qué vértices desconectan el grafo si se quitan?
  Muestra d/low de cada vértice, marca puentes y puntos de articulación al detectarlos y permite comprobar a fuerza bruta,
  quitando una arista o un vértice, que el criterio del low acierta.
*/

const TREE = 'var(--viz-1)';
const BACK = 'var(--viz-2)';
const BRIDGE = 'var(--viz-8)';
const AP = 'var(--viz-5)';

type Mode = 'editar' | 'probar';
type Probe = { t: 'e' | 'v'; id: number } | null;

export default function BridgesLow({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [pi, setPi] = useState(0);
  const base = BRIDGE_PRESETS[pi];
  const [edges, setEdges] = useState<Edge[]>(base.edges);
  const [pos, setPos] = useState<[number, number][]>(base.pos);
  const [mode, setMode] = useState<Mode>('editar');
  const [pick, setPick] = useState<number | null>(null);
  const [probe, setProbe] = useState<Probe>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const n = base.n;
  const L = base.labels;
  const run = useMemo(() => bridgeSteps(n, edges, L, locale), [n, edges, L, locale]);
  const st = useStepper(run.steps.length, { interval: 900, startAtEnd: true });
  const toEnd = () => {
    st.setPlaying(false);
    st.setStep(9999); // se ajusta al último paso: tras editar se ve el resultado, y ▶ o ⏮ lo repiten
  };
  const step = Math.min(st.step, run.steps.length - 1);
  const s = run.steps[step];
  const finished = step >= run.steps.length - 1;
  const comps0 = useMemo(() => countComps(n, edges), [n, edges]);

  const loadPreset = (p: Preset, i: number) => {
    setPi(i);
    setEdges(p.edges);
    setPos(p.pos);
    setPick(null);
    setProbe(null);
    toEnd();
  };
  const edit = (next: Edge[]) => {
    setEdges(next);
    setPick(null);
    setProbe(null);
    toEnd();
  };
  const clickNode = (v: number) => {
    if (mode === 'probar') {
      setProbe(probe && probe.t === 'v' && probe.id === v ? null : { t: 'v', id: v });
      return;
    }
    if (pick === null) setPick(v);
    else if (pick === v) setPick(null);
    else edit(toggleUndirected(edges, pick, v));
  };
  const clickEdge = (i: number) => {
    if (mode === 'probar') setProbe(probe && probe.t === 'e' && probe.id === i ? null : { t: 'e', id: i });
  };

  const nodes: GNode[] = L.map((label, v) => {
    const seen = s.d[v] > 0;
    const removed = probe?.t === 'v' && probe.id === v;
    return {
      label,
      fill: s.stack.includes(v) ? 'color-mix(in srgb, var(--ink-3) 36%, var(--viz-surface))' : seen ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : 'var(--viz-surface)',
      stroke: v === s.cur ? 'var(--viz-5)' : 'var(--ink-3)',
      strokeWidth: v === s.cur ? 3.4 : 1.8,
      sub: seen ? `${s.d[v]}/${s.low[v]}` : undefined,
      subColor: seen && s.low[v] < s.d[v] ? BACK : 'var(--ink-2)',
      ring: s.isAp[v] ? AP : undefined,
      dim: removed,
    };
  });
  const gEdges: GEdge[] = edges.map(([u, v], i) => {
    const removed = (probe?.t === 'e' && probe.id === i) || (probe?.t === 'v' && (probe.id === u || probe.id === v));
    const k = s.kind[i];
    const isBridge = s.bridges.includes(i);
    const cur = s.edge === i;
    let e: GEdge;
    if (isBridge) e = { u, v, color: BRIDGE, width: 4, label: (en?"bridge":"puente") };
    else if (k === 'tree') e = { u, v, color: TREE, width: cur ? 3.6 : 2.6 };
    else if (k === 'back') e = { u, v, color: BACK, width: cur ? 3.2 : 2, dash: '6 3' };
    else e = { u, v, color: 'var(--line-strong)', width: 1.5, dash: '4 3' };
    if (cur && !isBridge) e = { ...e, width: (e.width ?? 2) + 0.8 };
    if (removed) e = { ...e, opacity: 0.18, dash: '2 4' };
    return e;
  });

  // comprobación por fuerza bruta
  let probeText = '';
  let probeTone: 'info' | 'good' | 'warn' = 'info';
  if (probe) {
    const after = probe.t === 'e' ? countComps(n, edges, probe.id) : countComps(n, edges, -1, probe.id);
    const [a, b] = probe.t === 'e' ? edges[probe.id] : [0, 0];
    if (probe.t === 'e') {
      const cuts = after > comps0;
      probeText = `Quitar la arista ${L[a]}-${L[b]}: el grafo pasa de ${comps0} a ${after} componente(s). ${cuts ? 'La arista desconecta algo: es un puente.' : 'Sigue todo conectado como antes: no es un puente.'}`;
      probeTone = cuts ? 'warn' : 'good';
    } else {
      const isolated = edges.every(([u, v]) => u !== probe.id && v !== probe.id);
      const cuts = after > comps0 - (isolated ? 1 : 0);
      probeText = `Quitar el vértice ${L[probe.id]} (y sus aristas): quedan ${after} componente(s) frente a ${comps0}. ${cuts ? 'Separa partes del grafo: es un punto de articulación.' : 'No separa nada: no es un punto de articulación.'}`;
      probeTone = cuts ? 'warn' : 'good';
    }
  }
  if (en && probe) { const after = probe.t === 'e' ? countComps(n, edges, probe.id) : countComps(n, edges, -1, probe.id); if (probe.t === 'e') { const [a,b] = edges[probe.id], cuts = after > comps0; probeText = `Remove edge ${L[a]}-${L[b]}: components change from ${comps0} to ${after}. ${cuts ? 'It disconnects part of the graph: it is a bridge.' : 'Connectivity remains as before: it is not a bridge.'}`; } else { const isolated = edges.every(([u,v]) => u !== probe.id && v !== probe.id), cuts = after > comps0 - (isolated ? 1 : 0); probeText = `Remove vertex ${L[probe.id]} (and its edges): ${after} component(s) remain versus ${comps0}. ${cuts ? 'It separates graph parts: it is an articulation point.' : 'It separates nothing: it is not an articulation point.'}`; } }
  const nb = run.steps[run.steps.length - 1].bridges.length;
  const na = run.steps[run.steps.length - 1].isAp.filter(Boolean).length;
  const H = W < 420 ? 262 : 300;

  return (
    <Widget
      onReset={() => {
        loadPreset(BRIDGE_PRESETS[0], 0);
        setMode('editar');
      }}
      hint={en?"Each vertex shows d/low; low below d (orange) indicates a return upward from the subtree. Choose “Test removal” and click an edge or vertex to check low by brute force. In “Edit”, clicking two vertices toggles an edge.":"Cada vértice muestra d/low; un low menor que d (naranja) indica que el subárbol tiene una vuelta hacia arriba. Pasa a «Probar quitando» y pulsa una arista o un vértice para comprobar a fuerza bruta lo que dice el low. En «Editar», clic en dos vértices alterna la arista."}
      controls={
        <>
          <Segmented<string>
            label={en?"Graph":"Grafo"}
            value={String(pi)}
            options={BRIDGE_PRESETS.map((p, i) => ({ value: String(i), label: en ? ["Two communities", "One ring", "A tree"][i] : p.label }))}
            onChange={(v) => loadPreset(BRIDGE_PRESETS[Number(v)], Number(v))}
          />
          <Segmented<Mode>
            label={en?"Graph click":"Clic en el grafo"}
            value={mode}
            options={[
              { value: 'editar', label: (en?"Edit edges":"Editar aristas") },
              { value: 'probar', label: (en?"Test removal":"Probar quitando") },
            ]}
            onChange={(v) => {
              setMode(v);
              setPick(null);
              setProbe(null);
            }}
          />
          <Button onClick={() => edit([])} title={en?"Remove all edges to draw your own":"Quita todas las aristas para dibujar las tuyas"}>
            {en ? "Clear edges" : "Vaciar aristas"}
          </Button>
          <Legend
            items={[
              { label: (en?"tree edge":"arista de árbol"), color: TREE, kind: 'line' },
              { label: (en?"back edge":"retroceso"), color: BACK, kind: 'dash' },
              { label: (en?"bridge":"puente"), color: BRIDGE, kind: 'line' },
              { label: (en?"articulation point":"punto de articulación"), color: AP, kind: 'dot' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en?"Connected components":"Componentes conexas"} value={String(comps0)} />
          <Readout label={en?"Bridges detected":"Puentes detectados"} value={finished ? String(nb) : `${s.bridges.length} ${en ? "so far" : "hasta ahora"}`} emphasis color={BRIDGE} />
          <Readout label={en?"Articulation points":"Puntos de articulación"} value={finished ? String(na) : `${s.isAp.filter(Boolean).length} ${en ? "so far" : "hasta ahora"}`} emphasis color={AP} />
          <Callout tone={probe ? probeTone : s.tone === 'bridge' || s.tone === 'ap' ? 'warn' : 'info'}>
            <RichText text={probe ? probeText : s.msg} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <GraphCanvas
          locale={locale}
          W={W}
          H={H}
          pos={pos}
          nodes={nodes}
          edges={gEdges}
          directed={false}
          pick={pick}
          onNodeClick={clickNode}
          onEdgeClick={mode === 'probar' ? clickEdge : undefined}
          onMove={(v, x, y) => setPos((p) => p.map((q, i) => (i === v ? [x, y] : q)))}
          ariaLabel={en?"Undirected graph with bridges and articulation points":"Grafo no dirigido con puentes y puntos de articulación"}
        />
      </div>
      <div style={{ padding: '4px 4px 0' }}>
        <Player stepper={st} label={(i) => `${en ? "step" : "paso"} ${i} ${en ? "of" : "de"} ${run.steps.length - 1}`} />
      </div>
    </Widget>
  );
}
